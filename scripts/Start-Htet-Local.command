#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Htet Studio Local Bridge Launcher (MacBook Apple Silicon / Intel)
# Auto-syncs bridge scripts, stops duplicate listeners, verifies Ollama/venv/
# ffmpeg/LanguageTool, and runs Htet Studio Local Bridge on http://127.0.0.1:4891
# ==============================================================================

TARGET_ROOT="$(cd "$(dirname "$0")" && pwd)"
export HTET_LOCAL_DIR="$TARGET_ROOT"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

BOLD='\033[1m'
GREEN='\033[0;32m'
AMBER='\033[0;33m'
ROSE='\033[0;31m'
RESET='\033[0m'

clear 2>/dev/null || true
echo -e "${BOLD}╔══════════════════════════════════════════════════════════════╗${RESET}"
echo -e "${BOLD}║       🌸 Htet Studio Local AI & Voice Bridge (v9.3)        ║${RESET}"
echo -e "${BOLD}╚══════════════════════════════════════════════════════════════╝${RESET}"
echo ""
echo "Workspace : $TARGET_ROOT"

# 1. Ensure clean workspace directory tree
mkdir -p \
  "$TARGET_ROOT/local" \
  "$TARGET_ROOT/cloud" \
  "$TARGET_ROOT/web" \
  "$TARGET_ROOT/audio" \
  "$TARGET_ROOT/ai/models" \
  "$TARGET_ROOT/ai/tts" \
  "$TARGET_ROOT/ai/prompts" \
  "$TARGET_ROOT/ai/hf-cache" \
  "$TARGET_ROOT/engines" \
  "$TARGET_ROOT/bridge"

# 2. Sync latest bridge scripts from workspace repo if available & newer
REPO_BRIDGE_CANDIDATES=(
  "$HOME/Downloads/ထက်၂/local-bridge"
  "$(dirname "$TARGET_ROOT")/local-bridge"
)
for REPO_BRIDGE in "${REPO_BRIDGE_CANDIDATES[@]}"; do
  if [ -d "$REPO_BRIDGE" ]; then
    for F in server.mjs ai_runner.py; do
      if [ -f "$REPO_BRIDGE/$F" ] && { [ ! -f "$TARGET_ROOT/bridge/$F" ] || [ "$REPO_BRIDGE/$F" -nt "$TARGET_ROOT/bridge/$F" ]; }; then
        cp "$REPO_BRIDGE/$F" "$TARGET_ROOT/bridge/$F"
        echo -e "${GREEN}✓ Synced updated $F from repository${RESET}"
      fi
    done
    break
  fi
done

# 3. Verify Node.js runtime
if ! command -v node >/dev/null 2>&1; then
  echo -e "${ROSE}✕ Node.js is required. Installing via Homebrew...${RESET}"
  if command -v brew >/dev/null 2>&1; then
    brew install node
  else
    echo "Please install Homebrew (https://brew.sh) or Node.js first."
    read -r -p "Press Enter to exit..."
    exit 1
  fi
fi

# 4. Stop any stale Bridge instance listening on port 4891 so startup never hits EADDRINUSE
EXISTING_PIDS="$(lsof -tiTCP:4891 -sTCP:LISTEN 2>/dev/null || true)"
if [ -n "$EXISTING_PIDS" ]; then
  echo -e "${AMBER}↻ Stopping previous Local Bridge on port 4891 (PID: $EXISTING_PIDS)...${RESET}"
  kill $EXISTING_PIDS 2>/dev/null || true
  sleep 1
fi

# 5. Prepare isolated Python venv & verify core AI/TTS runtime libraries
VENV_PY="$TARGET_ROOT/ai/venv/bin/python"
if [ ! -x "$VENV_PY" ] && command -v python3 >/dev/null 2>&1; then
  echo "Creating isolated Python virtual environment in ai/venv..."
  python3 -m venv "$TARGET_ROOT/ai/venv"
  "$VENV_PY" -m pip install --upgrade pip >/dev/null 2>&1 || true
fi

if [ -x "$VENV_PY" ]; then
  MISSING_PKGS="$("$VENV_PY" -c '
import importlib.util as u
need = [("huggingface_hub","huggingface_hub"), ("onnxruntime","onnxruntime"), ("numpy","numpy"), ("edge_tts","edge-tts"), ("soundfile","soundfile")]
print(" ".join(pip for mod, pip in need if u.find_spec(mod) is None))
' 2>/dev/null || true)"
  if [ -n "$MISSING_PKGS" ]; then
    echo -e "${AMBER}⬇ Installing missing runtime packages ($MISSING_PKGS) in background...${RESET}"
    (
      echo $$ > "$TARGET_ROOT/bridge/pip-setup.pid"
      "$VENV_PY" -m pip install $MISSING_PKGS > "$TARGET_ROOT/bridge/pip-setup.log" 2>&1 || true
      rm -f "$TARGET_ROOT/bridge/pip-setup.pid"
    ) &
  fi
fi

# 6. Auto-install Harper offline English grammar engine if npm exists & missing
if [ ! -d "$TARGET_ROOT/engines/node_modules/harper.js" ] && command -v npm >/dev/null 2>&1; then
  echo "Installing Harper Offline Grammar (harper.js)..."
  (cd "$TARGET_ROOT/engines" && npm install --no-audit --no-fund harper.js >/dev/null 2>&1) || true
fi

# 7. Start Ollama daemon with htet.uk CORS allowlist if installed
if command -v ollama >/dev/null 2>&1; then
  if ! curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
    echo "Starting Ollama background daemon for https://htet.uk/studio ..."
    OLLAMA_ORIGINS="https://htet.uk,https://official.htet.uk,http://127.0.0.1:*,http://localhost:*" \
      nohup ollama serve > "$TARGET_ROOT/bridge/ollama.log" 2>&1 &
    for _ in $(seq 1 16); do
      if curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
        break
      fi
      sleep 0.5
    done
  fi
  echo -e "${GREEN}✓ Ollama Ready${RESET} (http://127.0.0.1:11434)"
else
  echo -e "${AMBER}• Ollama not installed yet (optional for local LLMs)${RESET}"
fi

# 8. Start LanguageTool local HTTP server if installed & port 8081 is free
if command -v languagetool-server >/dev/null 2>&1; then
  if ! curl -sf http://127.0.0.1:8081/v2/languages >/dev/null 2>&1; then
    nohup languagetool-server --port 8081 --allow-origin > "$TARGET_ROOT/bridge/languagetool.log" 2>&1 &
    echo -e "${GREEN}✓ LanguageTool Server starting on :8081${RESET}"
  else
    echo -e "${GREEN}✓ LanguageTool Server already running on :8081${RESET}"
  fi
fi

# 9. Summary & Launch Bridge
command -v ffmpeg >/dev/null 2>&1 && echo -e "${GREEN}✓ ffmpeg Ready${RESET} ($(command -v ffmpeg))" || echo -e "${AMBER}• ffmpeg not found (use Web Studio '1-Click Setup' button to install)${RESET}"
echo ""
echo -e "${BOLD}Live Bridge URL :${RESET} http://127.0.0.1:4891"
echo -e "${BOLD}Studio URL      :${RESET} https://htet.uk/studio"
echo -e "${BOLD}Saved Audio Dir :${RESET} $TARGET_ROOT/audio"
echo ""
echo "Keep this Terminal window open (or minimize it) while writing in Htet Studio."
echo "Press Ctrl+C to stop cleanly."
echo "────────────────────────────────────────────────────────────────"

exec node "$TARGET_ROOT/bridge/server.mjs"
