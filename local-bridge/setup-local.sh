#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_ROOT="${HTET_LOCAL_DIR:-$HOME/HtetStudioLocal}"

echo "=================================================="
echo "  Htet Studio — MacBook Local + Cloud + Web Setup "
echo "=================================================="
echo "Root folder: $TARGET_ROOT"

mkdir -p \
  "$TARGET_ROOT/local" \
  "$TARGET_ROOT/cloud" \
  "$TARGET_ROOT/web" \
  "$TARGET_ROOT/audio" \
  "$TARGET_ROOT/ai/models" \
  "$TARGET_ROOT/ai/tts" \
  "$TARGET_ROOT/ai/hf-cache" \
  "$TARGET_ROOT/ai/prompts" \
  "$TARGET_ROOT/engines" \
  "$TARGET_ROOT/bridge"

cp "$SCRIPT_DIR/server.mjs" "$TARGET_ROOT/bridge/server.mjs"
cp "$SCRIPT_DIR/ai_runner.py" "$TARGET_ROOT/bridge/ai_runner.py"
cp "$SCRIPT_DIR/README.md" "$TARGET_ROOT/README.md"

cat > "$TARGET_ROOT/ai/models/Modelfile.sea-lion-v5" << 'EOF'
# If you download Nemotron-SEA-LION-v5-E4B-Q4_K_M.gguf into ~/HtetStudioLocal/ai/models/:
#   cd ~/HtetStudioLocal/ai/models && ollama create sea-lion-v5-4b -f Modelfile.sea-lion-v5
# Or pull directly from Hugging Face via Ollama:
#   ollama pull hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M
FROM ./Nemotron-SEA-LION-v5-E4B-Q4_K_M.gguf
PARAMETER num_ctx 8192
PARAMETER temperature 0.45
SYSTEM "You are Htet Studio's bilingual Burmese and English research and editorial assistant."
EOF

cat > "$TARGET_ROOT/ai/prompts/editorial-presets.json" << 'EOF'
[
  {
    "id": "translate-mm-en",
    "label": "🇲🇲↔🇬🇧 Academic Translate",
    "system": "Translate accurately between Burmese (Myanmar Unicode) and academic English while preserving nuance, terminology, and citations."
  },
  {
    "id": "proofread-mm",
    "label": "✍️ Proofread Burmese",
    "system": "Proofread the Burmese prose for spelling, grammar, clarity, and academic flow without altering the author's voice or meaning."
  },
  {
    "id": "abstract-keywords",
    "label": "📝 Generate Abstract & Keywords",
    "system": "Generate concise bilingual Abstracts (Burmese + English) and 6-10 academic Keywords from the manuscript text."
  },
  {
    "id": "methodology-extract",
    "label": "🔬 Research Methodology Check",
    "system": "Review or summarize the Research Design, Research Questions, Theoretical Framework, Data Sources, and Research Limitations clearly."
  }
]
EOF

cat > "$TARGET_ROOT/Start-Htet-Local.command" << 'EOF'
#!/usr/bin/env bash
set -e
TARGET_ROOT="$(cd "$(dirname "$0")" && pwd)"
echo "Starting Htet Studio Local Bridge for https://htet.uk/studio ..."

if command -v ollama >/dev/null 2>&1; then
  if ! curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
    echo "Launching Ollama background daemon with htet.uk origin allowlist..."
    OLLAMA_ORIGINS="https://htet.uk,https://official.htet.uk,http://127.0.0.1:*,http://localhost:*" \
      nohup ollama serve > "$TARGET_ROOT/bridge/ollama.log" 2>&1 &
    sleep 2
  fi
fi

export HTET_LOCAL_DIR="$TARGET_ROOT"
exec node "$TARGET_ROOT/bridge/server.mjs"
EOF

chmod +x "$TARGET_ROOT/Start-Htet-Local.command"

echo ""
echo "✓ MacBook Local + Cloud + Web workspace created at:"
echo "    $TARGET_ROOT"
echo "    ├── local/                  (Private local drafts & notes)"
echo "    ├── cloud/                  (D1 & R2 synced snapshots)"
echo "    ├── web/                    (Static web build & HTML exports)"
echo "    ├── ai/models/              (SEA-LION v5 Nemotron 4B GGUF & Modelfile)"
echo "    ├── bridge/server.mjs       (Loopback bridge -> https://htet.uk/studio)"
echo "    └── Start-Htet-Local.command"
echo ""
echo "Next steps:"
echo "  1. Double-click $TARGET_ROOT/Start-Htet-Local.command (or run: node \"$TARGET_ROOT/bridge/server.mjs\")"
echo "  2. Open https://htet.uk/studio -> Tab 'Local + AI'"
echo "  3. Pull SEA-LION v5 Nemotron 4B when >= 6.5 GB disk space is free:"
echo "     ollama pull hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M"
