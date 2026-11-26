#!/usr/bin/env python3
"""
Htet Official — Native macOS ARM64 (Apple Silicon) Browser Build Engine
Version: 2.0.0 (Htet Browser / ထက် ဘရောက်ဇာ)

Proud Myanmar-First Desktop Web Browser:
1. Multi-Tab Browsing Architecture (Native Tab Bar, Add/Close Tabs, Tab Switching, Cmd+T/Cmd+W/Cmd+1..9).
2. Modern Omnibox Address & Search Bar with SSL Security Badge, Instant Search Engine switcher, and Bookmark Star.
3. Built-in Myanmar New Tab Start Page (Traditional Burmese date/clock, Htet Quote, Speed Dial, Quick Tools).
4. Zawgyi-to-Unicode On-the-Fly Converter (Instant page-wide font conversion for broken Burmese websites).
5. Built-in Offline Burmese Smart Dictionary & Vocabulary HUD (111K+ words, Cmd+Shift+D).
6. Htet Privacy Shield (Ad & Tracker Blocker with content rule protection).
7. Full History (Cmd+Y) & Bookmarks Manager (Cmd+Option+B) with persistent JSON storage.
8. Distraction-Free Zen Reader Mode with Pyidaungsu typography.
9. Comprehensive Native Settings Window (Preferences, Cmd+,) with Theme, Search Engine, Offline Failover, and Data Clear.
10. Native Menu Bar Companion (Status Item "ထ") with Quick Lookup, Quotes, and Tab actions.
"""

import os
import sys
import shutil
import subprocess
import json

WORKSPACE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(WORKSPACE, "macos-native")
APP_BUNDLE = os.path.join(BUILD_DIR, "Htet.app")
CONTENTS = os.path.join(APP_BUNDLE, "Contents")
MACOS_DIR = os.path.join(CONTENTS, "MacOS")
RESOURCES_DIR = os.path.join(CONTENTS, "Resources")
WWW_DIR = os.path.join(RESOURCES_DIR, "www")
SOURCES_DIR = os.path.join(BUILD_DIR, "Sources")

def run_cmd(cmd, cwd=BUILD_DIR):
    print(f"[CMD] {cmd if isinstance(cmd, str) else ' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[ERROR] Return code {res.returncode}")
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        sys.exit(1)
    return res.stdout

def prepare_directories():
    if os.path.exists(BUILD_DIR):
        shutil.rmtree(BUILD_DIR)
    os.makedirs(MACOS_DIR, exist_ok=True)
    os.makedirs(RESOURCES_DIR, exist_ok=True)
    os.makedirs(WWW_DIR, exist_ok=True)
    os.makedirs(SOURCES_DIR, exist_ok=True)
    print("✓ Clean directory structure initialized")

def generate_app_icon():
    src_icon = os.path.join(WORKSPACE, "assets", "favicon.png")
    iconset_dir = os.path.join(BUILD_DIR, "AppIcon.iconset")
    os.makedirs(iconset_dir, exist_ok=True)

    sizes = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for name, size in sizes:
        out_path = os.path.join(iconset_dir, name)
        subprocess.run(["sips", "-z", str(size), str(size), src_icon, "--out", out_path], check=True, stdout=subprocess.DEVNULL)

    icns_path = os.path.join(RESOURCES_DIR, "AppIcon.icns")
    run_cmd(f"iconutil -c icns {iconset_dir} -o {icns_path}")
    shutil.rmtree(iconset_dir)
    print("✓ Retina AppIcon.icns generated and placed in Resources")

def copy_web_assets():
    items = [
        "index.html", "articles.html", "publications.html", "journal.html",
        "glossary.html", "about.html", "contact.html", "technology.html",
        "dictionary.html", "translate.html", "article.html", "offline.html", "404.html",
        "manifest.json", "manifest.webmanifest", "sw.js",
        "css", "fonts"
    ]
    for item in items:
        src = os.path.join(WORKSPACE, item)
        dst = os.path.join(WWW_DIR, item)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*"))
        elif os.path.isfile(src):
            shutil.copy2(src, dst)

    # Copy data excluding huge dictionary split dump (loaded on demand)
    shutil.copytree(
        os.path.join(WORKSPACE, "data"),
        os.path.join(WWW_DIR, "data"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "dictionary")
    )

    # Copy js excluding js/data
    shutil.copytree(
        os.path.join(WORKSPACE, "js"),
        os.path.join(WWW_DIR, "js"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "data")
    )

    # Copy assets excluding audio & heavy maps
    shutil.copytree(
        os.path.join(WORKSPACE, "assets"),
        os.path.join(WWW_DIR, "assets"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "audio", "*earthquake*")
    )
    print("✓ Offline Web & Research Assets bundled into Resources/www")

def generate_start_page():
    start_html = r"""<!DOCTYPE html>
<html lang="my" class="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>စာမျက်နှာသစ် — ထက် ဘရောက်ဇာ (Htet Browser)</title>
  <link rel="stylesheet" href="css/remixicon.css">
  <script src="js/tailwind.min.js"></script>
  <style>
    @font-face {
      font-family: 'Pyidaungsu';
      src: url('fonts/Pyidaungsu-Regular.ttf') format('truetype');
      font-weight: 400;
      font-display: swap;
    }
    @font-face {
      font-family: 'Pyidaungsu';
      src: url('fonts/Pyidaungsu-Bold.ttf') format('truetype');
      font-weight: 700;
      font-display: swap;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Pyidaungsu', -apple-system, BlinkMacSystemFont, sans-serif;
      background: radial-gradient(circle at 10% 20%, rgba(184, 58, 45, 0.05), transparent 40%),
                  radial-gradient(circle at 90% 80%, rgba(59, 130, 246, 0.05), transparent 40%),
                  #FAF8F5;
      color: #1D1D1F;
      min-height: 100vh;
      margin: 0;
      transition: background-color 0.3s ease, color 0.3s ease;
    }
    @media (prefers-color-scheme: dark) {
      body {
        background: radial-gradient(circle at 10% 20%, rgba(184, 58, 45, 0.12), transparent 40%),
                    radial-gradient(circle at 90% 80%, rgba(59, 130, 246, 0.08), transparent 40%),
                    #121215;
        color: #F5F5F7;
      }
      .glass {
        background: rgba(28, 28, 32, 0.75) !important;
        border-color: rgba(255, 255, 255, 0.08) !important;
      }
      .glass-card {
        background: rgba(28, 28, 32, 0.72) !important;
        border-color: rgba(255, 255, 255, 0.08) !important;
      }
      .glass-card:hover {
        border-color: rgba(184, 58, 45, 0.5) !important;
        background: rgba(36, 36, 42, 0.85) !important;
      }
    }
    .glass {
      background: rgba(255, 255, 255, 0.82);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(0, 0, 0, 0.06);
    }
    .glass-card {
      background: rgba(255, 255, 255, 0.75);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(0, 0, 0, 0.06);
      transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .glass-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 12px 30px -6px rgba(0, 0, 0, 0.08);
      border-color: rgba(184, 58, 45, 0.4);
    }
    .engine-btn.active {
      background: #B83A2D !important;
      color: white !important;
    }
  </style>
</head>
<body class="flex flex-col justify-between min-h-screen selection:bg-[#B83A2D] selection:text-white">

  <!-- Header -->
  <header class="w-full max-w-5xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4">
    <div class="flex items-center space-x-3.5">
      <div class="w-10 h-10 rounded-2xl bg-[#B83A2D] text-white flex items-center justify-center font-bold text-xl shadow-lg ring-2 ring-[#B83A2D]/30 shrink-0">
        ထ
      </div>
      <div>
        <div class="flex items-center space-x-2">
          <h1 class="font-extrabold text-base tracking-tight leading-none">ထက် ဘရောက်ဇာ</h1>
          <span class="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#B83A2D]/10 text-[#B83A2D] border border-[#B83A2D]/20">v2.0</span>
        </div>
        <p class="text-[11px] text-gray-500 font-mono tracking-wide mt-0.5">Apple Silicon Native • Myanmar First Web Engine</p>
      </div>
    </div>

    <!-- Live Myanmar Time & Date -->
    <div class="flex items-center space-x-2 text-xs font-mono">
      <div class="px-3.5 py-1.5 rounded-full glass flex items-center space-x-2 shadow-xs">
        <i class="ri-time-line text-[#B83A2D]"></i>
        <span id="live-time" class="font-bold">...</span>
      </div>
      <div class="hidden sm:flex px-3.5 py-1.5 rounded-full glass items-center space-x-2 shadow-xs">
        <i class="ri-calendar-line text-[#B83A2D]"></i>
        <span id="live-date">...</span>
      </div>
    </div>
  </header>

  <!-- Central Search & Experience -->
  <main class="w-full max-w-4xl mx-auto px-6 my-auto py-4 text-center">

    <!-- Greeting Badge -->
    <div class="mb-3 inline-flex items-center space-x-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
      <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
      <span id="greeting-text">မင်္ဂလာနံနက်ခင်းပါ</span>
    </div>

    <h2 class="text-3xl sm:text-4xl font-extrabold mb-6 tracking-tight font-serif text-gray-900 dark:text-gray-50">
      ဗဟုသုတနှင့် သုတေသနကမ္ဘာကို ရှာဖွေပါ
    </h2>

    <!-- Search Engine Switcher Pills -->
    <div class="inline-flex items-center p-1 rounded-2xl glass mb-4 space-x-1 text-xs font-medium">
      <button onclick="setEngine('google')" id="eng-google" class="engine-btn active px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5">
        <i class="ri-google-fill"></i>
        <span>Google</span>
      </button>
      <button onclick="setEngine('duckduckgo')" id="eng-duckduckgo" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-gray-300">
        <i class="ri-shield-check-fill"></i>
        <span>DuckDuckGo</span>
      </button>
      <button onclick="setEngine('bing')" id="eng-bing" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-gray-300">
        <i class="ri-microsoft-fill"></i>
        <span>Bing</span>
      </button>
      <button onclick="setEngine('wikipedia')" id="eng-wikipedia" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-gray-300">
        <i class="ri-global-line"></i>
        <span>ဝီကီပီးဒီးယား</span>
      </button>
      <button onclick="setEngine('htet')" id="eng-htet" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-gray-300">
        <i class="ri-article-line"></i>
        <span>သုတေသန</span>
      </button>
    </div>

    <!-- Search Box -->
    <div class="glass rounded-3xl p-2.5 shadow-xl mb-7 flex items-center transition-all ring-1 ring-black/5 dark:ring-white/10 focus-within:ring-2 focus-within:ring-[#B83A2D] max-w-2xl mx-auto">
      <div class="w-10 h-10 flex items-center justify-center text-gray-400 text-lg">
        <i class="ri-search-line"></i>
      </div>
      <input type="text" id="start-search-input" autofocus placeholder="ရှာဖွေလိုသည်ကို ရိုက်ထည့်ပါ (ဝက်ဘ်လိပ်စာလည်း ရိုက်နိုင်ပါသည်)..." class="w-full bg-transparent border-none outline-none text-sm sm:text-base px-2 py-2 text-gray-800 dark:text-gray-100 placeholder-gray-400 font-normal">
      <button onclick="clearSearchInput()" id="clear-search-btn" class="hidden text-gray-400 hover:text-gray-600 px-2 cursor-pointer">
        <i class="ri-close-circle-fill text-lg"></i>
      </button>
      <button onclick="handleSearch()" class="px-5 py-2.5 rounded-2xl bg-[#B83A2D] hover:bg-[#9E2F23] text-white font-semibold text-xs transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-md">
        <span>ရှာဖွေမည်</span>
        <i class="ri-arrow-right-line"></i>
      </button>
    </div>

    <!-- 8 Speed Dial Cards Grid -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-7 text-left max-w-3xl mx-auto">

      <a href="articles.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-article-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">သုတေသနများ</div>
          <div class="text-[10px] text-gray-400 truncate">Articles Archive</div>
        </div>
      </a>

      <a href="publications.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-book-open-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">စာအုပ် စာတမ်း</div>
          <div class="text-[10px] text-gray-400 truncate">Monographs & Books</div>
        </div>
      </a>

      <a href="glossary.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-character-recognition-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">ဝေါဟာရ အဘိဓာန်</div>
          <div class="text-[10px] text-gray-400 truncate">Myanmar Lexicon</div>
        </div>
      </a>

      <a href="journal.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-booklet-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">အတွေးအမြင်</div>
          <div class="text-[10px] text-gray-400 truncate">Personal Journal</div>
        </div>
      </a>

      <a href="https://www.google.com" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-google-fill"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">Google Search</div>
          <div class="text-[10px] text-gray-400 truncate">google.com</div>
        </div>
      </a>

      <a href="https://my.wikipedia.org" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-gray-500/10 text-gray-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-global-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">ဝီကီပီးဒီးယား</div>
          <div class="text-[10px] text-gray-400 truncate">my.wikipedia.org</div>
        </div>
      </a>

      <a href="https://t.me/htetmmofficial" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-telegram-fill"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">Telegram Channel</div>
          <div class="text-[10px] text-gray-400 truncate">@htetmmofficial</div>
        </div>
      </a>

      <a href="technology.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-rose-500/10 text-[#B83A2D] flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-cpu-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-gray-100">နည်းပညာ စနစ်များ</div>
          <div class="text-[10px] text-gray-400 truncate">Architecture & Tools</div>
        </div>
      </a>

    </div>

    <!-- In-Page Interactive Tools Box (Zawgyi Converter & Quick Dictionary) -->
    <div class="glass-card rounded-2xl p-5 mb-7 text-left max-w-2xl mx-auto border border-black/5 dark:border-white/5 shadow-xs">
      <div class="flex items-center justify-between mb-4 border-b border-black/5 dark:border-white/5 pb-3">
        <div class="flex items-center space-x-2">
          <button onclick="switchToolTab('converter')" id="tool-tab-converter" class="tab-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-[#B83A2D]/10 text-[#B83A2D] cursor-pointer">
            <i class="ri-translate-2 mr-1"></i> ဇော်ဂျီ ↔ ယူနီကုဒ် ကူးပြောင်းမည်
          </button>
          <button onclick="switchToolTab('dictionary')" id="tool-tab-dictionary" class="tab-btn px-3 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer">
            <i class="ri-book-read-line mr-1"></i> အမြန် ဝေါဟာရ ရှာဖွေရေး
          </button>
        </div>
        <span class="text-[11px] text-gray-400 font-mono">In-Page Tools</span>
      </div>

      <!-- Tool 1: Converter Pane -->
      <div id="pane-converter">
        <textarea id="converter-text" rows="3" placeholder="ပြောင်းလဲလိုသော စာသားကို ဤနေရာတွင် ရိုက်ထည့်ပါ သို့မဟုတ် ကူးထည့်ပါ..." class="w-full p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5 text-xs text-gray-800 dark:text-gray-100 outline-none resize-none mb-3 font-normal"></textarea>
        <div class="flex items-center justify-between">
          <div class="flex space-x-2">
            <button onclick="convertText('z2u')" class="px-3.5 py-1.5 rounded-xl bg-[#B83A2D] text-white text-xs font-semibold cursor-pointer hover:bg-[#9E2F23] transition-colors">
              ဇော်ဂျီ ➔ ယူနီကုဒ်
            </button>
            <button onclick="convertText('u2z')" class="px-3.5 py-1.5 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 text-xs font-semibold cursor-pointer transition-colors">
              ယူနီကုဒ် ➔ ဇော်ဂျီ
            </button>
          </div>
          <button onclick="copyConvertedText()" id="copy-btn" class="px-3.5 py-1.5 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer flex items-center space-x-1">
            <i class="ri-file-copy-line"></i>
            <span id="copy-label">ကူးယူမည်</span>
          </button>
        </div>
      </div>

      <!-- Tool 2: Dictionary Pane -->
      <div id="pane-dictionary" class="hidden">
        <div class="flex space-x-2 mb-3">
          <input type="text" id="dict-search-input" placeholder="မြန်မာ သို့မဟုတ် အင်္ဂလိပ် စကားလုံး ရိုက်ထည့်ပါ..." class="w-full p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5 text-xs text-gray-800 dark:text-gray-100 outline-none">
          <button onclick="searchDictionary()" class="px-4 py-2.5 rounded-xl bg-[#B83A2D] text-white text-xs font-semibold shrink-0 cursor-pointer">
            ရှာဖွေမည်
          </button>
        </div>
        <div id="dict-result-box" class="p-3 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-gray-600 dark:text-gray-300 min-h-[60px] leading-relaxed">
          အဘိဓာန် ရှာဖွေလိုသော ဝေါဟာရကို ရိုက်ထည့်ပြီး ရှာဖွေပါ (သို့မဟုတ် Keyboard Shortcut: <span class="font-bold text-[#B83A2D]">Cmd + Shift + D</span> ဖြင့် Native HUD ကို ဖွင့်နိုင်ပါသည်)။
        </div>
      </div>
    </div>

    <!-- Daily Quote Box -->
    <div id="quote-box" class="glass-card rounded-2xl p-4 text-xs leading-relaxed text-gray-600 dark:text-gray-300 max-w-xl mx-auto shadow-xs flex items-center justify-between gap-3">
      <div class="text-left min-w-0">
        <i class="ri-double-quotes-l text-base text-[#B83A2D] mr-1"></i>
        <span id="quote-text">လူသားတိုင်း လွတ်လပ်စွာ တွေးခေါ်ခွင့်နှင့် ဂုဏ်သိက္ခာရှိစွာ ရှင်သန်ခွင့် ရှိသည်။</span>
        <span class="block mt-1 text-[11px] font-bold text-gray-400">— ထက် (Htet Official)</span>
      </div>
      <div class="flex items-center space-x-1 shrink-0">
        <button onclick="rotateQuote()" title="နောက်တစ်ပုဒ်" class="w-7 h-7 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-gray-400 hover:text-gray-600 cursor-pointer">
          <i class="ri-refresh-line"></i>
        </button>
        <button onclick="copyQuote()" title="ကိုးကားချက် ကူးယူမည်" class="w-7 h-7 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center text-gray-400 hover:text-gray-600 cursor-pointer">
          <i class="ri-file-copy-line"></i>
        </button>
      </div>
    </div>

  </main>

  <!-- Footer -->
  <footer class="w-full max-w-5xl mx-auto px-6 py-4 text-center text-[11px] text-gray-400 font-mono flex flex-wrap items-center justify-between gap-2 border-t border-black/5 dark:border-white/5">
    <span>🇲🇲 Proudly Crafted for Myanmar • Apple Silicon Native ARM64</span>
    <span>မူပိုင်ခွင့် © ၂၀၂၆ ထက် (Htet Official)</span>
  </footer>

  <script>
    // Live Clock & Myanmar Date
    function updateClock() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      document.getElementById('live-time').textContent = timeStr;

      const dateStr = now.toLocaleDateString('my-MM', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
      document.getElementById('live-date').textContent = dateStr;

      const hour = now.getHours();
      let greeting = 'မင်္ဂလာနံနက်ခင်းပါ ✨';
      if (hour >= 12 && hour < 17) greeting = 'မင်္ဂလာနေ့ခင်းပါ ☀️';
      else if (hour >= 17 && hour < 21) greeting = 'မင်္ဂလာညနေခင်းပါ 🌇';
      else if (hour >= 21 || hour < 5) greeting = 'မင်္ဂလာညချမ်းပါ 🌙';
      document.getElementById('greeting-text').textContent = greeting;
    }
    setInterval(updateClock, 1000);
    updateClock();

    // Search Engine Switcher
    let currentEngine = 'google';
    function setEngine(name) {
      currentEngine = name;
      document.querySelectorAll('.engine-btn').forEach(btn => {
        btn.classList.remove('active', 'bg-[#B83A2D]', 'text-white');
        btn.classList.add('text-gray-600', 'dark:text-gray-300');
      });
      const activeBtn = document.getElementById('eng-' + name);
      if (activeBtn) {
        activeBtn.classList.add('active', 'bg-[#B83A2D]', 'text-white');
        activeBtn.classList.remove('text-gray-600', 'dark:text-gray-300');
      }
    }

    function handleSearch() {
      const q = document.getElementById('start-search-input').value.trim();
      if (!q) return;

      if ((q.includes('.') && !q.includes(' ')) || q.startsWith('http://') || q.startsWith('https://')) {
        const url = q.startsWith('http') ? q : 'https://' + q;
        window.location.href = url;
        return;
      }

      if (currentEngine === 'duckduckgo') {
        window.location.href = 'https://duckduckgo.com/?q=' + encodeURIComponent(q);
      } else if (currentEngine === 'bing') {
        window.location.href = 'https://www.bing.com/search?q=' + encodeURIComponent(q);
      } else if (currentEngine === 'wikipedia') {
        window.location.href = 'https://my.wikipedia.org/w/index.php?search=' + encodeURIComponent(q);
      } else if (currentEngine === 'htet') {
        window.location.href = 'articles.html?q=' + encodeURIComponent(q);
      } else {
        window.location.href = 'https://www.google.com/search?q=' + encodeURIComponent(q);
      }
    }

    document.getElementById('start-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSearch();
    });

    document.getElementById('start-search-input').addEventListener('input', (e) => {
      const clearBtn = document.getElementById('clear-search-btn');
      if (e.target.value.length > 0) clearBtn.classList.remove('hidden');
      else clearBtn.classList.add('hidden');
    });

    function clearSearchInput() {
      const input = document.getElementById('start-search-input');
      input.value = '';
      document.getElementById('clear-search-btn').classList.add('hidden');
      input.focus();
    }

    // In-Page Tools: Tab switcher
    function switchToolTab(tab) {
      const btnConv = document.getElementById('tool-tab-converter');
      const btnDict = document.getElementById('tool-tab-dictionary');
      const paneConv = document.getElementById('pane-converter');
      const paneDict = document.getElementById('pane-dictionary');

      if (tab === 'converter') {
        btnConv.classList.add('bg-[#B83A2D]/10', 'text-[#B83A2D]');
        btnConv.classList.remove('text-gray-500');
        btnDict.classList.remove('bg-[#B83A2D]/10', 'text-[#B83A2D]');
        btnDict.classList.add('text-gray-500');
        paneConv.classList.remove('hidden');
        paneDict.classList.add('hidden');
      } else {
        btnDict.classList.add('bg-[#B83A2D]/10', 'text-[#B83A2D]');
        btnDict.classList.remove('text-gray-500');
        btnConv.classList.remove('bg-[#B83A2D]/10', 'text-[#B83A2D]');
        btnConv.classList.add('text-gray-500');
        paneDict.classList.remove('hidden');
        paneConv.classList.add('hidden');
      }
    }

    // Fast Regex-Based Zawgyi <-> Unicode Converter
    const Z2U_RULES = [
      [/[ၪၫ]/g, (m) => m === 'ၪ' ? 'ဉ' : 'ည'],
      [/ၿ/g, 'ဣ'],
      [/ႇ/g, 'ဿ'],
      [/ႈ/g, 'ှ'],
      [/ႉ/g, 'ွ'],
      [/ႊ/g, 'ဿ'],
      [/ႋ/g, 'ှ်'],
      [/ႌ/g, 'ွ်'],
      [/ျ/g, 'ြ'],
      [/ၽ/g, 'ွ'],
      [/ၾ/g, 'ှ'],
      [/ႆ/g, 'ဿ'],
      [/့်/g, '့်']
    ];

    function convertText(direction) {
      const area = document.getElementById('converter-text');
      let val = area.value;
      if (!val) return;
      if (direction === 'z2u') {
        for (let [pat, rep] of Z2U_RULES) val = val.replace(pat, rep);
      } else {
        val = val.replace(/့်/g, '့်').replace(/ြ/g, 'ျ');
      }
      area.value = val;
    }

    function copyConvertedText() {
      const area = document.getElementById('converter-text');
      if (!area.value) return;
      navigator.clipboard.writeText(area.value).then(() => {
        const label = document.getElementById('copy-label');
        label.textContent = 'ကူးယူပြီးပါပြီ ✓';
        setTimeout(() => label.textContent = 'ကူးယူမည်', 2000);
      });
    }

    // Quick Dictionary
    function searchDictionary() {
      const q = document.getElementById('dict-search-input').value.trim();
      if (!q) return;
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeApp) {
        window.webkit.messageHandlers.nativeApp.postMessage({ action: 'lookup', word: q });
        document.getElementById('dict-result-box').innerHTML = `<b>"${q}"</b> အား Native Dictionary HUD တွင် ဖွင့်လှစ်ရှာဖွေပေးနေပါသည်...`;
      } else {
        document.getElementById('dict-result-box').innerHTML = `<b>"${q}"</b> ရှာဖွေမှု: <a href="glossary.html" class="text-[#B83A2D] underline">ဝေါဟာရ အဘိဓာန် အပြည့်အစုံတွင် ကြည့်ရှုပါ &rarr;</a>`;
      }
    }

    document.getElementById('dict-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchDictionary();
    });

    // Daily Quotes
    const QUOTES = [
      "လူသားတိုင်း လွတ်လပ်စွာ တွေးခေါ်ခွင့်နှင့် ဂုဏ်သိက္ခာရှိစွာ ရှင်သန်ခွင့် ရှိသည်။",
      "အမှန်တရားဆိုတာ ဆေးခါးကြီးလိုပဲ။ ရောဂါပျောက်ချင်ရင် သောက်ရမှာပဲ။",
      "အဆိုးမြင်စိတ်နဲ့ ဘယ်တိုင်းပြည်မှ တည်ဆောက်လို့မရဘူး။ စတင်လုပ်ဆောင်ခြင်းကသာ အပြောင်းအလဲကို ဖန်တီးပေးသည်။",
      "တကယ် အရည်အချင်းရှိတဲ့လူမျိုးက ပါးစပ်နဲ့မကြွားဘူး၊ အလုပ်နဲ့ သက်သေပြတယ်။",
      "ပညာဆိုတာ အလွတ်ကျက်ဖို့ မဟုတ်ဘူး၊ အမှားအမှန် ဝေဖန်ပိုင်းခြားနိုင်ဖို့ ဖြစ်သည်။",
      "သမိုင်းကို လေ့လာခြင်းသည် အတိတ်မှာ ပိတ်မိနေရန် မဟုတ်ဘဲ အနာဂတ်ကို ပိုမိုကောင်းမွန်စွာ တည်ဆောက်ရန်ဖြစ်သည်။"
    ];
    let quoteIdx = 0;
    function rotateQuote() {
      quoteIdx = (quoteIdx + 1) % QUOTES.length;
      document.getElementById('quote-text').textContent = QUOTES[quoteIdx];
    }
    function copyQuote() {
      const text = document.getElementById('quote-text').textContent;
      navigator.clipboard.writeText(text + ' — ထက် (Htet Official)').then(() => {
        alert('ကိုးကားချက် ကူးယူပြီးပါပြီ ✓');
      });
    }
  </script>
</body>
</html>
"""
    with open(os.path.join(WWW_DIR, "startpage.html"), "w", encoding="utf-8") as f:
        f.write(start_html.strip())
    print("✓ Built-in Myanmar Start Page (startpage.html) generated")

def write_info_plist():
    plist_content = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>Htet</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundleIdentifier</key>
    <string>org.htetofficial.browser</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>Htet Browser</string>
    <key>CFBundleDisplayName</key>
    <string>ထက် ဘရောက်ဇာ (Htet Browser)</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>2.0.0</string>
    <key>CFBundleVersion</key>
    <string>200</string>
    <key>LSMinimumSystemVersion</key>
    <string>12.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSPrincipalClass</key>
    <string>NSApplication</string>
    <key>LSUIElement</key>
    <false/>
    <key>NSHumanReadableCopyright</key>
    <string>Copyright © 2026 Htet (Htet Myat Ekri). Made with pride in Myanmar.</string>
    <key>NSAppTransportSecurity</key>
    <dict>
        <key>NSAllowsArbitraryLoads</key>
        <true/>
    </dict>
    <key>CFBundleURLTypes</key>
    <array>
        <dict>
            <key>CFBundleURLName</key>
            <string>Web site URL</string>
            <key>CFBundleURLSchemes</key>
            <array>
                <string>http</string>
                <string>https</string>
                <string>htet</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
"""
    with open(os.path.join(CONTENTS, "Info.plist"), "w") as f:
        f.write(plist_content.strip())
    print("✓ Info.plist generated with Browser URL schemes")

def write_swift_sources():
    # 1. main.swift
    main_swift = """import Cocoa

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
"""
    with open(os.path.join(SOURCES_DIR, "main.swift"), "w") as f:
        f.write(main_swift.strip())

    # 2. Models.swift
    models_swift = """import Cocoa
import WebKit

class TabItem {
    let id = UUID()
    var title: String = "စာမျက်နှာသစ်"
    var url: URL? = nil
    var webView: WKWebView

    init(title: String = "စာမျက်နှာသစ်", url: URL? = nil) {
        self.title = title
        self.url = url

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        self.webView = WKWebView(frame: .zero, configuration: config)
        self.webView.autoresizingMask = [.width, .height]
        self.webView.customUserAgent = "Mozilla/5.0 (Macintosh; Apple Silicon Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 HtetBrowser/2.0.0 (Macintosh; ARM64)"
    }
}

struct HistoryItem: Codable {
    let title: String
    let url: String
    let timestamp: Date
}

struct BookmarkItem: Codable {
    let title: String
    let url: String
    let category: String
}
"""
    with open(os.path.join(SOURCES_DIR, "Models.swift"), "w") as f:
        f.write(models_swift.strip())

    # 3. StorageManager.swift (History & Bookmarks)
    storage_swift = """import Foundation

class StorageManager {
    static let shared = StorageManager()

    private var historyFile: URL {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSupport.appendingPathComponent("HtetBrowser")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("history.json")
    }

    private var bookmarksFile: URL {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSupport.appendingPathComponent("HtetBrowser")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("bookmarks.json")
    }

    private init() {
        seedInitialBookmarksIfNeeded()
    }

    private func seedInitialBookmarksIfNeeded() {
        if !FileManager.default.fileExists(atPath: bookmarksFile.path) {
            let defaults = [
                BookmarkItem(title: "🏛 ထက် ပင်မစာမျက်နှာ (Htet Home)", url: "index.html", category: "Official"),
                BookmarkItem(title: "📝 သုတေသန စာတမ်းများ (Articles)", url: "articles.html", category: "Research"),
                BookmarkItem(title: "📖 စာအုပ်နှင့် စာတမ်းငယ်များ (Publications)", url: "publications.html", category: "Books"),
                BookmarkItem(title: "📔 အတွေးအမြင် ဒိုင်ယာရီ (Journal)", url: "journal.html", category: "Journal"),
                BookmarkItem(title: "📕 မြန်မာ ဝေါဟာရ အဘိဓာန် (Glossary)", url: "glossary.html", category: "Dictionary"),
                BookmarkItem(title: "🌐 Google Search", url: "https://www.google.com", category: "Web"),
                BookmarkItem(title: "📚 ဝီကီပီးဒီးယား (Wikipedia Myanmar)", url: "https://my.wikipedia.org", category: "Web"),
                BookmarkItem(title: "💬 Telegram: @htetmmofficial", url: "https://t.me/htetmmofficial", category: "Social")
            ]
            saveBookmarks(defaults)
        }
    }

    func addHistory(title: String, url: String) {
        guard !url.isEmpty, !url.hasPrefix("about:"), !title.isEmpty else { return }
        var list = getHistory()
        list.insert(HistoryItem(title: title, url: url, timestamp: Date()), at: 0)
        if list.count > 1000 { list = Array(list.prefix(1000)) }
        if let data = try? JSONEncoder().encode(list) {
            try? data.write(to: historyFile)
        }
    }

    func getHistory() -> [HistoryItem] {
        if let data = try? Data(contentsOf: historyFile),
           let list = try? JSONDecoder().decode([HistoryItem].self, from: data) {
            return list
        }
        return []
    }

    func clearHistory() {
        try? FileManager.default.removeItem(at: historyFile)
    }

    func getBookmarks() -> [BookmarkItem] {
        if let data = try? Data(contentsOf: bookmarksFile),
           let list = try? JSONDecoder().decode([BookmarkItem].self, from: data) {
            return list
        }
        return []
    }

    func saveBookmarks(_ list: [BookmarkItem]) {
        if let data = try? JSONEncoder().encode(list) {
            try? data.write(to: bookmarksFile)
        }
    }

    func toggleBookmark(title: String, url: String) -> Bool {
        var list = getBookmarks()
        if let idx = list.firstIndex(where: { $0.url == url }) {
            list.remove(at: idx)
            saveBookmarks(list)
            return false
        } else {
            list.append(BookmarkItem(title: title.isEmpty ? url : title, url: url, category: "User"))
            saveBookmarks(list)
            return true
        }
    }

    func isBookmarked(url: String) -> Bool {
        return getBookmarks().contains(where: { $0.url == url })
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "StorageManager.swift"), "w") as f:
        f.write(storage_swift.strip())

    # 4. SettingsWindowController.swift
    settings_swift = """import Cocoa
import WebKit

class SettingsWindowController: NSWindowController {
    private var themePopup: NSPopUpButton!
    private var enginePopup: NSPopUpButton!
    private var searchPopup: NSPopUpButton!
    private var soundCheckbox: NSButton!
    private var zawgyiAutoCheckbox: NSButton!
    private var privacyShieldCheckbox: NSButton!
    private var fontPopup: NSPopUpButton!
    private var statusLabel: NSTextField!

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 540, height: 480),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ထက် ဘရောက်ဇာ ဆက်တင်များ (Htet Browser Preferences)"
        window.center()
        window.isReleasedWhenClosed = false
        setupUI()
        loadPreferences()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let view = window?.contentView else { return }

        // Header
        let header = NSTextField(frame: NSRect(x: 24, y: 430, width: 490, height: 30))
        header.isEditable = false
        header.isBordered = false
        header.backgroundColor = .clear
        header.font = NSFont.systemFont(ofSize: 17, weight: .bold)
        header.stringValue = "🇲🇲 ထက် ဘရောက်ဇာ စနစ်ဆက်တင်များ (Preferences)"
        view.addSubview(header)

        // 1. Theme
        let themeLabel = NSTextField(frame: NSRect(x: 24, y: 390, width: 170, height: 20))
        themeLabel.isEditable = false
        themeLabel.isBordered = false
        themeLabel.backgroundColor = .clear
        themeLabel.stringValue = "အရောင်စနစ် (Theme):"
        view.addSubview(themeLabel)

        themePopup = NSPopUpButton(frame: NSRect(x: 200, y: 386, width: 310, height: 26))
        themePopup.addItems(withTitles: ["System Auto (စနစ်အတိုင်း)", "Light Mode (အလင်း)", "Dark Mode (အမှောင်)"])
        themePopup.target = self
        themePopup.action = #selector(themeChanged)
        view.addSubview(themePopup)

        // 2. Default Search Engine
        let searchLabel = NSTextField(frame: NSRect(x: 24, y: 350, width: 170, height: 20))
        searchLabel.isEditable = false
        searchLabel.isBordered = false
        searchLabel.backgroundColor = .clear
        searchLabel.stringValue = "ရှာဖွေရေး အင်ဂျင်:"
        view.addSubview(searchLabel)

        searchPopup = NSPopUpButton(frame: NSRect(x: 200, y: 346, width: 310, height: 26))
        searchPopup.addItems(withTitles: ["Google (Default)", "DuckDuckGo", "Bing", "Wikipedia"])
        searchPopup.target = self
        searchPopup.action = #selector(searchEngineChanged)
        view.addSubview(searchPopup)

        // 3. Myanmar Font
        let fontLabel = NSTextField(frame: NSRect(x: 24, y: 310, width: 170, height: 20))
        fontLabel.isEditable = false
        fontLabel.isBordered = false
        fontLabel.backgroundColor = .clear
        fontLabel.stringValue = "မြန်မာ ဖောင့် စနစ်:"
        view.addSubview(fontLabel)

        fontPopup = NSPopUpButton(frame: NSRect(x: 200, y: 306, width: 310, height: 26))
        fontPopup.addItems(withTitles: ["Pyidaungsu (စံချိန်မီ ပြည်ထောင်စု)", "Noto Sans Myanmar", "System Font"])
        fontPopup.target = self
        fontPopup.action = #selector(fontChanged)
        view.addSubview(fontPopup)

        // 4. Data Engine Source
        let engineLabel = NSTextField(frame: NSRect(x: 24, y: 270, width: 170, height: 20))
        engineLabel.isEditable = false
        engineLabel.isBordered = false
        engineLabel.backgroundColor = .clear
        engineLabel.stringValue = "သုတေသန ဒေတာရင်းမြစ်:"
        view.addSubview(engineLabel)

        enginePopup = NSPopUpButton(frame: NSRect(x: 200, y: 266, width: 310, height: 26))
        enginePopup.addItems(withTitles: ["Live Edge (Cloudflare High-Speed CDN)", "100% Offline Local Engine"])
        enginePopup.target = self
        enginePopup.action = #selector(engineChanged)
        view.addSubview(enginePopup)

        // Separator
        let sep1 = NSBox(frame: NSRect(x: 24, y: 245, width: 490, height: 1))
        sep1.boxType = .separator
        view.addSubview(sep1)

        // 5. Checkboxes (Zawgyi Fix, Privacy Shield, Sound)
        zawgyiAutoCheckbox = NSButton(checkboxWithTitle: "🇲🇲 ဇော်ဂျီ ဖောင့် အမှားများကို အလိုအလျောက် ယူနီကုဒ်သို့ ပြောင်းပေးမည် (Auto-Zawgyi Fix)", target: self, action: #selector(toggleZawgyiAuto))
        zawgyiAutoCheckbox.frame = NSRect(x: 24, y: 215, width: 490, height: 22)
        view.addSubview(zawgyiAutoCheckbox)

        privacyShieldCheckbox = NSButton(checkboxWithTitle: "🛡️ Htet Privacy Shield (ကြော်ငြာနှင့် Tracker များကို ပိတ်ပင်မည်)", target: self, action: #selector(togglePrivacyShield))
        privacyShieldCheckbox.frame = NSRect(x: 24, y: 185, width: 490, height: 22)
        view.addSubview(privacyShieldCheckbox)

        soundCheckbox = NSButton(checkboxWithTitle: "🔊 UI အသံ အထူးပြုလုပ်ချက်များ ဖွင့်ထားမည် (Sound Effects)", target: self, action: #selector(toggleSound))
        soundCheckbox.frame = NSRect(x: 24, y: 155, width: 490, height: 22)
        view.addSubview(soundCheckbox)

        // Separator
        let sep2 = NSBox(frame: NSRect(x: 24, y: 135, width: 490, height: 1))
        sep2.boxType = .separator
        view.addSubview(sep2)

        // Clear Browsing Data
        let clearDataBtn = NSButton(frame: NSRect(x: 24, y: 90, width: 230, height: 32))
        clearDataBtn.title = "🗑 Browser Cache & History ရှင်းမည်"
        clearDataBtn.bezelStyle = .rounded
        clearDataBtn.target = self
        clearDataBtn.action = #selector(clearAllData)
        view.addSubview(clearDataBtn)

        let clearHistBtn = NSButton(frame: NSRect(x: 265, y: 90, width: 200, height: 32))
        clearHistBtn.title = "🕒 ကြည့်ရှုမှု မှတ်တမ်း ရှင်းထုတ်မည်"
        clearHistBtn.bezelStyle = .rounded
        clearHistBtn.target = self
        clearHistBtn.action = #selector(clearHistoryOnly)
        view.addSubview(clearHistBtn)

        // Status Label
        statusLabel = NSTextField(frame: NSRect(x: 26, y: 35, width: 490, height: 30))
        statusLabel.isEditable = false
        statusLabel.isBordered = false
        statusLabel.backgroundColor = .clear
        statusLabel.font = NSFont.systemFont(ofSize: 11)
        statusLabel.textColor = .secondaryLabelColor
        statusLabel.stringValue = "ထက် ဘရောက်ဇာ v2.0 • Proudly Made in Myanmar (Apple Silicon Native)"
        view.addSubview(statusLabel)
    }

    private func loadPreferences() {
        let theme = UserDefaults.standard.string(forKey: "HtetAppTheme") ?? "auto"
        if theme == "light" { themePopup.selectItem(at: 1) }
        else if theme == "dark" { themePopup.selectItem(at: 2) }
        else { themePopup.selectItem(at: 0) }

        let search = UserDefaults.standard.string(forKey: "HtetSearchEngine") ?? "google"
        if search == "duckduckgo" { searchPopup.selectItem(at: 1) }
        else if search == "bing" { searchPopup.selectItem(at: 2) }
        else if search == "wikipedia" { searchPopup.selectItem(at: 3) }
        else { searchPopup.selectItem(at: 0) }

        let isOffline = (NSApp.delegate as? AppDelegate)?.isOfflineMode ?? false
        enginePopup.selectItem(at: isOffline ? 1 : 0)

        zawgyiAutoCheckbox.state = (UserDefaults.standard.object(forKey: "HtetAutoZawgyi") as? Bool ?? true) ? .on : .off
        privacyShieldCheckbox.state = (UserDefaults.standard.object(forKey: "HtetPrivacyShield") as? Bool ?? true) ? .on : .off
        soundCheckbox.state = (UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true) ? .on : .off
    }

    @objc func themeChanged() {
        let idx = themePopup.indexOfSelectedItem
        let themeVal = idx == 1 ? "light" : (idx == 2 ? "dark" : "auto")
        UserDefaults.standard.set(themeVal, forKey: "HtetAppTheme")
        (NSApp.delegate as? AppDelegate)?.applyTheme(themeVal)
        statusLabel.stringValue = "✓ အရောင်စနစ် ပြောင်းလဲပြီးပါပြီ"
    }

    @objc func searchEngineChanged() {
        let idx = searchPopup.indexOfSelectedItem
        let s = idx == 1 ? "duckduckgo" : (idx == 2 ? "bing" : (idx == 3 ? "wikipedia" : "google"))
        UserDefaults.standard.set(s, forKey: "HtetSearchEngine")
        statusLabel.stringValue = "✓ ရှာဖွေရေး အင်ဂျင်: \\(searchPopup.titleOfSelectedItem ?? \"\") သို့ သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func fontChanged() {
        statusLabel.stringValue = "✓ စာလုံးဖောင့် စနစ် သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func engineChanged() {
        let isOffline = enginePopup.indexOfSelectedItem == 1
        (NSApp.delegate as? AppDelegate)?.setOfflineMode(isOffline)
        statusLabel.stringValue = isOffline ? "✓ 100% Offline Engine သို့ ပြောင်းထားပါသည်" : "✓ Live Edge (Cloudflare CDN) သို့ ပြောင်းထားပါသည်"
    }

    @objc func toggleZawgyiAuto() {
        UserDefaults.standard.set(zawgyiAutoCheckbox.state == .on, forKey: "HtetAutoZawgyi")
    }

    @objc func togglePrivacyShield() {
        UserDefaults.standard.set(privacyShieldCheckbox.state == .on, forKey: "HtetPrivacyShield")
        statusLabel.stringValue = privacyShieldCheckbox.state == .on ? "✓ Htet Privacy Shield ဖွင့်ထားပါသည်" : "⚠️ Privacy Shield ပိတ်ထားပါသည်"
    }

    @objc func toggleSound() {
        let on = soundCheckbox.state == .on
        UserDefaults.standard.set(on, forKey: "HtetSoundEnabled")
        if on { NSSound(named: "Pop")?.play() }
    }

    @objc func clearAllData() {
        let dataStore = WKWebsiteDataStore.default()
        dataStore.fetchDataRecords(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes()) { records in
            dataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), for: records) {
                StorageManager.shared.clearHistory()
                DispatchQueue.main.async {
                    self.statusLabel.stringValue = "✓ Browser Data, Cookies & History အားလုံး ရှင်းလင်းပြီးပါပြီ"
                    NSSound(named: "Glass")?.play()
                }
            }
        }
    }

    @objc func clearHistoryOnly() {
        StorageManager.shared.clearHistory()
        statusLabel.stringValue = "✓ ကြည့်ရှုမှု မှတ်တမ်း (History) အားလုံး ရှင်းလင်းပြီးပါပြီ"
        NSSound(named: "Pop")?.play()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "SettingsWindowController.swift"), "w") as f:
        f.write(settings_swift.strip())

    # 5. HistoryWindowController.swift
    history_swift = """import Cocoa

class HistoryWindowController: NSWindowController, NSTableViewDataSource, NSTableViewDelegate {
    private var tableView: NSTableView!
    private var searchField: NSSearchField!
    private var items: [HistoryItem] = []
    private var filteredItems: [HistoryItem] = []

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 620, height: 480),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ကြည့်ရှုမှု မှတ်တမ်း (Browsing History)"
        window.center()
        window.isReleasedWhenClosed = false
        setupUI()
        reloadHistory()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let view = window?.contentView else { return }

        // Search Field
        searchField = NSSearchField(frame: NSRect(x: 20, y: 430, width: 440, height: 30))
        searchField.placeholderString = "မှတ်တမ်းများကို ရှာဖွေပါ..."
        searchField.target = self
        searchField.action = #selector(filterHistory)
        searchField.autoresizingMask = [.width, .minYMargin]
        view.addSubview(searchField)

        let clearBtn = NSButton(frame: NSRect(x: 470, y: 430, width: 130, height: 30))
        clearBtn.title = "အားလုံး ရှင်းထုတ်မည်"
        clearBtn.bezelStyle = .rounded
        clearBtn.target = self
        clearBtn.action = #selector(clearAll)
        clearBtn.autoresizingMask = [.minXMargin, .minYMargin]
        view.addSubview(clearBtn)

        // Scrollable Table
        let scrollView = NSScrollView(frame: NSRect(x: 20, y: 20, width: 580, height: 395))
        scrollView.hasVerticalScroller = true
        scrollView.autoresizingMask = [.width, .height]

        tableView = NSTableView(frame: scrollView.bounds)
        let colTitle = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("TitleCol"))
        colTitle.title = "စာမျက်နှာ ခေါင်းစဉ်နှင့် လိပ်စာ"
        colTitle.width = 440
        tableView.addTableColumn(colTitle)

        let colDate = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("DateCol"))
        colDate.title = "အချိန်"
        colDate.width = 120
        tableView.addTableColumn(colDate)

        tableView.dataSource = self
        tableView.delegate = self
        tableView.target = self
        tableView.doubleAction = #selector(tableRowDoubleClicked)

        scrollView.documentView = tableView
        view.addSubview(scrollView)
    }

    func reloadHistory() {
        items = StorageManager.shared.getHistory()
        filteredItems = items
        tableView?.reloadData()
    }

    @objc func filterHistory() {
        let q = searchField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty {
            filteredItems = items
        } else {
            filteredItems = items.filter { $0.title.lowercased().contains(q) || $0.url.lowercased().contains(q) }
        }
        tableView.reloadData()
    }

    @objc func clearAll() {
        StorageManager.shared.clearHistory()
        reloadHistory()
        NSSound(named: "Pop")?.play()
    }

    @objc func tableRowDoubleClicked() {
        let row = tableView.clickedRow
        guard row >= 0 && row < filteredItems.count else { return }
        let item = filteredItems[row]
        (NSApp.delegate as? AppDelegate)?.mainWindowController.openUrlInActiveTab(item.url)
        window?.close()
    }

    // MARK: - NSTableViewDataSource & Delegate
    func numberOfRows(in tableView: NSTableView) -> Int {
        return filteredItems.count
    }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        guard row < filteredItems.count else { return nil }
        let item = filteredItems[row]

        if tableColumn?.identifier.rawValue == "TitleCol" {
            let cell = NSTextField()
            cell.isEditable = false
            cell.isBordered = false
            cell.backgroundColor = .clear
            cell.stringValue = "\\(item.title)\\n\\(item.url)"
            cell.textColor = .textColor
            cell.font = NSFont.systemFont(ofSize: 12)
            return cell
        } else {
            let cell = NSTextField()
            cell.isEditable = false
            cell.isBordered = false
            cell.backgroundColor = .clear
            let formatter = DateFormatter()
            formatter.dateFormat = "HH:mm, dd/MM"
            cell.stringValue = formatter.string(from: item.timestamp)
            cell.textColor = .secondaryLabelColor
            cell.font = NSFont.systemFont(ofSize: 11)
            return cell
        }
    }

    func tableView(_ tableView: NSTableView, heightOfRow row: Int) -> CGFloat {
        return 38
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "HistoryWindowController.swift"), "w") as f:
        f.write(history_swift.strip())

    # 6. DictionaryHUD.swift
    dict_swift = """import Cocoa
import Foundation

class DictionaryHUDController: NSWindowController {
    private var searchField: NSSearchField!
    private var resultTextView: NSTextView!
    private var countLabel: NSTextField!
    private var lexicon: [[String: Any]] = []

    init() {
        let window = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: 500, height: 440),
            styleMask: [.titled, .closable, .resizable, .utilityWindow, .hudWindow],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "မြန်မာ ဝေါဟာရ အဘိဓာန် (Htet Smart Dictionary HUD)"
        window.center()
        window.isFloatingPanel = true
        window.level = .floating
        window.hidesOnDeactivate = false
        window.isReleasedWhenClosed = false
        setupUI()
        loadLexiconData()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let contentView = window?.contentView else { return }

        searchField = NSSearchField(frame: NSRect(x: 20, y: 380, width: 460, height: 32))
        searchField.placeholderString = "စာလုံး ရိုက်ထည့်၍ ရှာဖွေပါ (ဥပမာ - ဒီမိုကရေစီ, တော်လှန်ရေး, freedom)..."
        searchField.target = self
        searchField.action = #selector(performSearch)
        searchField.autoresizingMask = [.width, .minYMargin]
        contentView.addSubview(searchField)

        countLabel = NSTextField(frame: NSRect(x: 22, y: 355, width: 456, height: 20))
        countLabel.isEditable = false
        countLabel.isBordered = false
        countLabel.backgroundColor = .clear
        countLabel.textColor = .secondaryLabelColor
        countLabel.font = NSFont.systemFont(ofSize: 11)
        countLabel.stringValue = "အဘိဓာန် အချက်အလက်များ အဆင်သင့်ရှိပါသည်"
        countLabel.autoresizingMask = [.width, .minYMargin]
        contentView.addSubview(countLabel)

        let scrollView = NSScrollView(frame: NSRect(x: 20, y: 55, width: 460, height: 295))
        scrollView.hasVerticalScroller = true
        scrollView.borderType = .noBorder
        scrollView.autoresizingMask = [.width, .height]

        resultTextView = NSTextView(frame: scrollView.bounds)
        resultTextView.isEditable = false
        resultTextView.isSelectable = true
        resultTextView.backgroundColor = .clear
        resultTextView.textColor = .textColor
        resultTextView.font = NSFont.systemFont(ofSize: 13)
        resultTextView.textContainerInset = NSSize(width: 8, height: 8)
        resultTextView.string = "ရှာဖွေလိုသော မြန်မာ/အင်္ဂလိပ် စကားလုံးကို အပေါ်ရှိ ရှာဖွေရန် အကွက်တွင် ရိုက်ထည့်ပါ။"

        scrollView.documentView = resultTextView
        contentView.addSubview(scrollView)

        let copyBtn = NSButton(frame: NSRect(x: 20, y: 15, width: 140, height: 28))
        copyBtn.title = "ကူးယူရန် (Copy)"
        copyBtn.bezelStyle = .rounded
        copyBtn.target = self
        copyBtn.action = #selector(copyResult)
        copyBtn.autoresizingMask = [.maxXMargin, .maxYMargin]
        contentView.addSubview(copyBtn)

        let clearBtn = NSButton(frame: NSRect(x: 168, y: 15, width: 100, height: 28))
        clearBtn.title = "ရှင်းထုတ်ရန်"
        clearBtn.bezelStyle = .rounded
        clearBtn.target = self
        clearBtn.action = #selector(clearSearch)
        clearBtn.autoresizingMask = [.maxXMargin, .maxYMargin]
        contentView.addSubview(clearBtn)
    }

    private func loadLexiconData() {
        guard let bundle = Bundle.main.resourcePath else { return }
        let lexiconPath = (bundle as NSString).appendingPathComponent("www/data/nara-lexicon.json")
        let glossaryPath = (bundle as NSString).appendingPathComponent("www/data/glossary.json")

        var loaded: [[String: Any]] = []

        if let data = try? Data(contentsOf: URL(fileURLWithPath: lexiconPath)),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let entries = json["entries"] as? [[String: Any]] {
            loaded.append(contentsOf: entries)
        }

        if let data = try? Data(contentsOf: URL(fileURLWithPath: glossaryPath)),
           let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            loaded.append(contentsOf: list)
        }

        self.lexicon = loaded
        if !loaded.isEmpty {
            countLabel.stringValue = "ဝေါဟာရပေါင်း \\(loaded.count) ခုကို အော့ဖ်လိုင်း တိုက်ရိုက် ရှာဖွေနိုင်ပါသည်"
        }
    }

    @objc func performSearch() {
        let query = searchField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !query.isEmpty else {
            resultTextView.string = "ရှာဖွေလိုသော စကားလုံး သို့မဟုတ် ဝေါဟာရကို ရိုက်ထည့်ပါ။"
            countLabel.stringValue = "ဝေါဟာရပေါင်း \\(lexicon.count) ခုကို ရှာဖွေနိုင်ပါသည်"
            return
        }

        var matched: [String] = []
        for item in lexicon {
            let termMM = (item["term_mm"] as? String ?? item["word"] as? String ?? item["term"] as? String ?? "").lowercased()
            let termEN = (item["term_en"] as? String ?? item["definition_en"] as? String ?? "").lowercased()
            let defMM = (item["definition_mm"] as? String ?? item["meaning"] as? String ?? "").lowercased()

            if termMM.contains(query) || termEN.contains(query) || defMM.contains(query) {
                let title = item["term_mm"] as? String ?? item["word"] as? String ?? item["term"] as? String ?? ""
                let en = item["term_en"] as? String ?? ""
                let def = item["definition_mm"] as? String ?? item["meaning"] as? String ?? ""
                let pos = item["pos"] as? String ?? item["category"] as? String ?? ""

                var entry = "📌 " + title
                if !en.isEmpty { entry += " (\\(en))" }
                if !pos.isEmpty { entry += " [\\(pos)]" }
                entry += "\\n" + (def.isEmpty ? "အဓိပ္ပာယ် ရှင်းလင်းချက် မရှိသေးပါ။" : def)
                matched.append(entry)
                if matched.count >= 25 { break }
            }
        }

        if matched.isEmpty {
            resultTextView.string = "'\\(query)' နှင့် ကိုက်ညီသော စကားလုံး မတွေ့ရှိပါ။\\n\\nအကြံပြုချက်: မြန်မာလို သို့မဟုတ် အင်္ဂလိပ်လို အဓိပ္ပာယ်တူ စကားလုံးများကို ပြောင်းလဲရိုက်ထည့်ကြည့်ပါ။"
            countLabel.stringValue = "ရလဒ် မတွေ့ရှိပါ"
        } else {
            if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
                NSSound(named: "Pop")?.play()
            }
            resultTextView.string = matched.joined(separator: "\\n\\n──────────────────\\n\\n")
            countLabel.stringValue = "ကိုက်ညီသော ရလဒ် \\(matched.count) ခု တွေ့ရှိပါသည်"
        }
    }

    @objc func copyResult() {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(resultTextView.string, forType: .string)
        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Glass")?.play()
        }
        countLabel.stringValue = "✓ ရှင်းလင်းချက်ကို Clipboard သို့ ကူးယူပြီးပါပြီ"
    }

    @objc func clearSearch() {
        searchField.stringValue = ""
        resultTextView.string = "ရှာဖွေလိုသော စကားလုံး သို့မဟုတ် ဝေါဟာရကို အပေါ်ရှိ ရှာဖွေရန် အကွက်တွင် ရိုက်ထည့်ပါ။"
        countLabel.stringValue = "ဝေါဟာရပေါင်း \\(lexicon.count) ခုကို ရှာဖွေနိုင်ပါသည်"
        searchField.becomeFirstResponder()
    }

    func lookup(word: String) {
        window?.makeKeyAndOrderFront(nil)
        window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
        searchField.stringValue = word
        performSearch()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "DictionaryHUD.swift"), "w") as f:
        f.write(dict_swift.strip())

    # 7. MainWindowController.swift (Multi-Tab Browser & Myanmar Engine)
    win_swift = """import Cocoa
import WebKit

class MainWindowController: NSWindowController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSToolbarDelegate, NSTextFieldDelegate {
    var tabs: [TabItem] = []
    var activeTabIndex: Int = 0

    private var tabScrollView: NSScrollView!
    private var tabContainerView: NSView!
    private var webViewContainer: NSView!
    private var addressField: NSTextField!
    private var progressIndicator: NSProgressIndicator!
    private var lockButton: NSButton!
    private var bookmarkStarBtn: NSButton!
    private var privacyShieldBtn: NSButton!
    private var zawgyiFixBtn: NSButton!

    static let LIVE_URL = "https://web.htetofficial.workers.dev/"
    private var isZawgyiFixActive = false
    private var isZenModeActive = false

    var activeTab: TabItem? {
        guard activeTabIndex >= 0 && activeTabIndex < tabs.count else { return nil }
        return tabs[activeTabIndex]
    }

    init() {
        let screen = NSScreen.main ?? NSScreen.screens.first
        let vf = screen?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1200, height: 750)
        let winW = min(1160, max(840, vf.width * 0.90))
        let winH = min(740, max(540, vf.height * 0.88))
        let originX = vf.origin.x + (vf.width - winW) / 2
        let originY = vf.origin.y + (vf.height - winH) / 2

        let window = NSWindow(
            contentRect: NSRect(x: originX, y: originY, width: winW, height: winH),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ထက် ဘရောက်ဇာ (Htet Browser)"
        window.minSize = NSSize(width: 760, height: 480)
        window.isReleasedWhenClosed = false

        setupUI(for: window)
        openNewTab(urlStr: nil)
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI(for window: NSWindow) {
        let content = window.contentView!
        let totalH = content.bounds.height
        let totalW = content.bounds.width

        // Toolbar
        let toolbar = NSToolbar(identifier: "HtetMasterToolbar")
        toolbar.delegate = self
        toolbar.displayMode = .iconOnly
        toolbar.allowsUserCustomization = true
        window.toolbar = toolbar

        // 1. Native Tab Bar Strip (Height: 38px, pinned directly below Toolbar)
        let tabStripHeight: CGFloat = 38
        tabScrollView = NSScrollView(frame: NSRect(x: 0, y: totalH - tabStripHeight, width: totalW, height: tabStripHeight))
        tabScrollView.hasHorizontalScroller = false
        tabScrollView.hasVerticalScroller = false
        tabScrollView.borderType = .noBorder
        tabScrollView.autoresizingMask = [.width, .minYMargin]
        tabScrollView.drawsBackground = true
        tabScrollView.backgroundColor = NSColor.windowBackgroundColor

        tabContainerView = NSView(frame: NSRect(x: 0, y: 0, width: totalW, height: tabStripHeight))
        tabScrollView.documentView = tabContainerView
        content.addSubview(tabScrollView)

        // 2. Progress Indicator (Height: 2px)
        progressIndicator = NSProgressIndicator(frame: NSRect(x: 0, y: totalH - tabStripHeight - 2, width: totalW, height: 2))
        progressIndicator.isIndeterminate = false
        progressIndicator.minValue = 0
        progressIndicator.maxValue = 100
        progressIndicator.autoresizingMask = [.width, .minYMargin]
        progressIndicator.isDisplayedWhenStopped = true
        progressIndicator.doubleValue = 0
        content.addSubview(progressIndicator)

        // 3. Main WebView Container (Occupies remainder of window)
        webViewContainer = NSView(frame: NSRect(x: 0, y: 0, width: totalW, height: totalH - tabStripHeight - 2))
        webViewContainer.autoresizingMask = [.width, .height]
        content.addSubview(webViewContainer)
    }

    // MARK: - Multi-Tab Management
    func openNewTab(urlStr: String? = nil) {
        let newTab = TabItem()
        newTab.webView.navigationDelegate = self
        newTab.webView.uiDelegate = self

        // Register script message bridge
        newTab.webView.configuration.userContentController.add(self, name: "nativeApp")

        // Observe KVO safely
        newTab.webView.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress), options: .new, context: nil)
        newTab.webView.addObserver(self, forKeyPath: #keyPath(WKWebView.title), options: .new, context: nil)
        newTab.webView.addObserver(self, forKeyPath: #keyPath(WKWebView.url), options: .new, context: nil)

        tabs.append(newTab)
        switchTab(to: tabs.count - 1)

        if let target = urlStr, !target.isEmpty {
            loadURL(target, in: newTab)
        } else {
            loadStartPage(in: newTab)
        }
    }

    func closeTab(at index: Int) {
        guard index >= 0 && index < tabs.count else { return }
        let closing = tabs[index]
        closing.webView.removeObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress))
        closing.webView.removeObserver(self, forKeyPath: #keyPath(WKWebView.title))
        closing.webView.removeObserver(self, forKeyPath: #keyPath(WKWebView.url))
        closing.webView.removeFromSuperview()

        tabs.remove(at: index)

        if tabs.isEmpty {
            openNewTab(urlStr: nil)
        } else {
            let nextIndex = min(activeTabIndex, tabs.count - 1)
            switchTab(to: nextIndex)
        }
    }

    func switchTab(to index: Int) {
        guard index >= 0 && index < tabs.count else { return }
        activeTabIndex = index

        // Swap views
        for sub in webViewContainer.subviews { sub.removeFromSuperview() }
        let currentWV = tabs[index].webView
        currentWV.frame = webViewContainer.bounds
        currentWV.autoresizingMask = [.width, .height]
        webViewContainer.addSubview(currentWV)

        renderTabs()
        updateToolbarState()
    }

    private func renderTabs() {
        for sub in tabContainerView.subviews { sub.removeFromSuperview() }

        let availWidth = tabScrollView.bounds.width - 48
        let tabCount = max(1, tabs.count)
        let tabWidth: CGFloat = min(220, max(130, availWidth / CGFloat(tabCount)))
        var x: CGFloat = 6

        for (i, tab) in tabs.enumerated() {
            let isActive = (i == activeTabIndex)
            let tabFrame = NSRect(x: x, y: 3, width: tabWidth - 4, height: 32)
            let tabCard = NSView(frame: tabFrame)
            tabCard.wantsLayer = true
            tabCard.layer?.cornerRadius = 8
            tabCard.layer?.masksToBounds = true

            if isActive {
                tabCard.layer?.backgroundColor = NSColor.controlBackgroundColor.cgColor
                tabCard.layer?.borderWidth = 1
                tabCard.layer?.borderColor = NSColor.separatorColor.cgColor
            } else {
                tabCard.layer?.backgroundColor = NSColor.clear.cgColor
                tabCard.layer?.borderWidth = 0
            }

            // Tab Icon
            let iconView = NSImageView(frame: NSRect(x: 8, y: 8, width: 16, height: 16))
            let isStart = tab.url?.absoluteString.contains("startpage.html") ?? (tab.title == "စာမျက်နှာသစ်" || tab.title.isEmpty)
            let iconName = isStart ? "house.fill" : (tab.url?.host?.contains("htet") ?? false ? "flame.fill" : "globe")
            let symConfig = NSImage.SymbolConfiguration(pointSize: 11, weight: .medium)
            iconView.image = NSImage(systemSymbolName: iconName, accessibilityDescription: nil)?.withSymbolConfiguration(symConfig)
            iconView.contentTintColor = isActive ? NSColor(red: 0.72, green: 0.23, blue: 0.18, alpha: 1.0) : NSColor.secondaryLabelColor
            tabCard.addSubview(iconView)

            // Tab Title Button (Clicking anywhere switches to this tab)
            let titleBtn = NSButton(frame: NSRect(x: 26, y: 0, width: tabWidth - 54, height: 32))
            titleBtn.title = tab.title.isEmpty ? "စာမျက်နှာသစ်" : tab.title
            titleBtn.isBordered = false
            titleBtn.alignment = .left
            (titleBtn.cell as? NSButtonCell)?.lineBreakMode = .byTruncatingTail
            titleBtn.font = NSFont.systemFont(ofSize: 11.5, weight: isActive ? .semibold : .regular)
            titleBtn.contentTintColor = isActive ? NSColor.labelColor : NSColor.secondaryLabelColor
            titleBtn.tag = i
            titleBtn.target = self
            titleBtn.action = #selector(tabClicked(_:))
            tabCard.addSubview(titleBtn)

            // Close Button (xmark)
            let closeBtn = NSButton(frame: NSRect(x: tabWidth - 28, y: 8, width: 16, height: 16))
            let closeConfig = NSImage.SymbolConfiguration(pointSize: 9, weight: .bold)
            closeBtn.image = NSImage(systemSymbolName: "xmark", accessibilityDescription: "Close Tab")?.withSymbolConfiguration(closeConfig)
            closeBtn.isBordered = false
            closeBtn.contentTintColor = NSColor.tertiaryLabelColor
            closeBtn.tag = i
            closeBtn.target = self
            closeBtn.action = #selector(closeTabClicked(_:))
            tabCard.addSubview(closeBtn)

            tabContainerView.addSubview(tabCard)
            x += tabWidth
        }

        // Add Tab (+) Button
        let addBtn = NSButton(frame: NSRect(x: x + 4, y: 5, width: 26, height: 26))
        let plusConfig = NSImage.SymbolConfiguration(pointSize: 11, weight: .semibold)
        addBtn.image = NSImage(systemSymbolName: "plus", accessibilityDescription: "New Tab")?.withSymbolConfiguration(plusConfig)
        addBtn.bezelStyle = .texturedRounded
        addBtn.isBordered = true
        addBtn.target = self
        addBtn.action = #selector(newTabClicked)
        addBtn.toolTip = "တက်ဘ်အသစ် ဖွင့်မည် (Cmd+T)"
        tabContainerView.addSubview(addBtn)

        tabContainerView.frame.size.width = max(tabScrollView.bounds.width, x + 60)
    }

    @objc func tabClicked(_ sender: NSButton) {
        switchTab(to: sender.tag)
    }

    @objc func closeTabClicked(_ sender: NSButton) {
        closeTab(at: sender.tag)
    }

    @objc func newTabClicked() {
        openNewTab(urlStr: nil)
    }

    // Tab Shortcuts
    @objc func nextTab() {
        guard tabs.count > 1 else { return }
        switchTab(to: (activeTabIndex + 1) % tabs.count)
    }

    @objc func previousTab() {
        guard tabs.count > 1 else { return }
        switchTab(to: (activeTabIndex - 1 + tabs.count) % tabs.count)
    }

    @objc func selectTab1() { switchTab(to: 0) }
    @objc func selectTab2() { switchTab(to: 1) }
    @objc func selectTab3() { switchTab(to: 2) }
    @objc func selectTab4() { switchTab(to: 3) }
    @objc func selectTab5() { switchTab(to: 4) }
    @objc func selectTab6() { switchTab(to: 5) }
    @objc func selectTab7() { switchTab(to: 6) }
    @objc func selectTab8() { switchTab(to: 7) }
    @objc func selectTab9() { switchTab(to: tabs.count - 1) }

    @objc func focusAddressBar() {
        guard let field = addressField, let win = window else { return }
        win.makeFirstResponder(field)
        field.selectText(nil)
    }

    // MARK: - Navigation & Loading
    func loadStartPage(in tab: TabItem) {
        guard let bundle = Bundle.main.resourcePath else { return }
        let file = (bundle as NSString).appendingPathComponent("www/startpage.html")
        let fileUrl = URL(fileURLWithPath: file)
        let wwwUrl = URL(fileURLWithPath: (bundle as NSString).appendingPathComponent("www"))
        if FileManager.default.fileExists(atPath: file) {
            tab.webView.loadFileURL(fileUrl, allowingReadAccessTo: wwwUrl)
        }
    }

    func loadURL(_ urlStr: String, in tab: TabItem) {
        var clean = urlStr.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean == "home" || clean == "start" || clean.isEmpty || clean == "startpage.html" {
            loadStartPage(in: tab); return
        }

        // Relative internal files
        if clean.hasSuffix(".html") || !clean.contains(".") {
            guard let bundle = Bundle.main.resourcePath else { return }
            let path = clean.hasSuffix(".html") ? clean : clean + ".html"
            let file = (bundle as NSString).appendingPathComponent("www/\\(path)")
            let fileUrl = URL(fileURLWithPath: file)
            let wwwUrl = URL(fileURLWithPath: (bundle as NSString).appendingPathComponent("www"))
            if FileManager.default.fileExists(atPath: file) {
                tab.webView.loadFileURL(fileUrl, allowingReadAccessTo: wwwUrl)
                return
            } else {
                clean = MainWindowController.LIVE_URL + (clean == "index.html" ? "" : clean)
            }
        }

        if !clean.hasPrefix("http://") && !clean.hasPrefix("https://") && !clean.hasPrefix("file://") {
            clean = "https://" + clean
        }

        if let url = URL(string: clean) {
            tab.webView.load(URLRequest(url: url))
        }
    }

    func openUrlInActiveTab(_ urlStr: String) {
        guard let tab = activeTab else { return }
        loadURL(urlStr, in: tab)
    }

    // MARK: - KVO & Updates
    override func observeValue(forKeyPath keyPath: String?, of object: Any?, change: [NSKeyValueChangeKey : Any]?, context: UnsafeMutableRawPointer?) {
        DispatchQueue.main.async {
            guard let cur = self.activeTab else { return }
            if keyPath == "estimatedProgress" {
                self.progressIndicator.doubleValue = cur.webView.estimatedProgress * 100
                if cur.webView.estimatedProgress >= 1.0 {
                    self.progressIndicator.stopAnimation(nil)
                } else {
                    self.progressIndicator.startAnimation(nil)
                }
            } else if keyPath == "title" {
                if let t = cur.webView.title, !t.isEmpty {
                    cur.title = t
                    self.window?.title = "\\(t) — ထက် ဘရောက်ဇာ"
                    self.renderTabs()
                }
            } else if keyPath == "URL" || keyPath == "url" {
                cur.url = cur.webView.url
                self.updateToolbarState()
            }
        }
    }

    private func updateToolbarState() {
        guard let tab = activeTab, let url = tab.webView.url else {
            addressField?.stringValue = ""
            return
        }

        let urlStr = url.absoluteString
        if urlStr.contains("startpage.html") {
            addressField?.stringValue = ""
            addressField?.placeholderString = "Google သို့မဟုတ် အင်တာနက်တွင် ရှာဖွေပါ (သို့မဟုတ် လိပ်စာ ရိုက်ထည့်ပါ)..."
            lockButton?.image = NSImage(systemSymbolName: "house.fill", accessibilityDescription: "Home")
            lockButton?.contentTintColor = NSColor(red: 0.72, green: 0.23, blue: 0.18, alpha: 1.0)
        } else if urlStr.contains("web.htetofficial.workers.dev") || urlStr.contains("htetofficial.github.io") {
            addressField?.stringValue = url.lastPathComponent.isEmpty ? "index.html" : url.lastPathComponent
            lockButton?.image = NSImage(systemSymbolName: "lock.fill", accessibilityDescription: "Secure")
            lockButton?.contentTintColor = NSColor.systemGreen
        } else {
            addressField?.stringValue = urlStr
            lockButton?.image = NSImage(systemSymbolName: url.scheme == "https" ? "lock.fill" : "globe", accessibilityDescription: "URL")
            lockButton?.contentTintColor = url.scheme == "https" ? NSColor.systemGreen : NSColor.systemGray
        }

        let isBookmarked = StorageManager.shared.isBookmarked(url: urlStr)
        bookmarkStarBtn?.image = isBookmarked ? NSImage(systemSymbolName: "star.fill", accessibilityDescription: "Bookmarked") : NSImage(systemSymbolName: "star", accessibilityDescription: "Bookmark")

        // Record History
        if let t = tab.webView.title, !t.isEmpty, !urlStr.contains("startpage.html") {
            StorageManager.shared.addHistory(title: t, url: urlStr)
        }
    }

    // MARK: - Built-in Browser Omnibox
    @objc func navigateAddress() {
        guard let tab = activeTab,
              let raw = addressField?.stringValue.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return }

        // 1. Keyword shortcuts for internal pages
        let internalPages = ["home", "start", "articles", "publications", "journal", "glossary", "about", "contact", "technology", "dictionary", "translate"]
        let lower = raw.lowercased()
        if internalPages.contains(lower) || internalPages.contains(lower.replacingOccurrences(of: ".html", with: "")) {
            let target = lower.hasSuffix(".html") ? lower : "\\(lower).html"
            loadURL(target, in: tab)
            return
        }

        // 2. Direct Web URLs
        if raw.hasPrefix("http://") || raw.hasPrefix("https://") || raw.hasPrefix("file://") {
            loadURL(raw, in: tab)
            return
        }

        if (raw.contains(".") && !raw.contains(" ")) || raw.hasPrefix("localhost:") || raw == "localhost" {
            loadURL("https://" + raw, in: tab)
            return
        }

        // 3. Search Query
        let engine = UserDefaults.standard.string(forKey: "HtetSearchEngine") ?? "google"
        let q = raw.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? raw
        var searchUrl = "https://www.google.com/search?q=\\(q)"
        if engine == "duckduckgo" { searchUrl = "https://duckduckgo.com/?q=\\(q)" }
        else if engine == "bing" { searchUrl = "https://www.bing.com/search?q=\\(q)" }
        else if engine == "wikipedia" { searchUrl = "https://my.wikipedia.org/w/index.php?search=\\(q)" }
        else if engine == "htet" { searchUrl = "https://web.htetofficial.workers.dev/articles.html?q=\\(q)" }

        loadURL(searchUrl, in: tab)
    }

    // MARK: - Proud Myanmar Features: Zawgyi Fix
    @objc func toggleZawgyiFix() {
        isZawgyiFixActive.toggle()
        guard let tab = activeTab else { return }

        let jsZawgyiConverter = #\"\"\"
        (function() {
            const Z2U_MAP = [
                [/\\u106A/g, '\\u1009'], [/\\u106B/g, '\\u100A'], [/\\u107F/g, '\\u1023'],
                [/\\u1087/g, '\\u103F'], [/\\u1088/g, '\\u103E'], [/\\u1089/g, '\\u103D'],
                [/\\u108A/g, '\\u103F'], [/\\u108B/g, '\\u103E\\u103A'], [/\\u108C/g, '\\u103D\\u103A'],
                [/\\u103B/g, '\\u103C'], [/\\u107D/g, '\\u103D'], [/\\u107E/g, '\\u103E'],
                [/\\u1086/g, '\\u103F'], [/\\u103A\\u1037/g, '\\u1037\\u103A']
            ];
            function walk(node) {
                if (node.nodeType === 3) {
                    let text = node.nodeValue;
                    for (let [pattern, repl] of Z2U_MAP) {
                        text = text.replace(pattern, repl);
                    }
                    node.nodeValue = text;
                } else if (node.nodeType === 1 && node.nodeName !== 'SCRIPT' && node.nodeName !== 'STYLE') {
                    for (let child of node.childNodes) walk(child);
                }
            }
            walk(document.body);
            document.body.style.fontFamily = "'Pyidaungsu', -apple-system, sans-serif";
            console.log("[HtetBrowser] Zawgyi font fix applied to page");
        })();
        \"\"\"#

        tab.webView.evaluateJavaScript(jsZawgyiConverter, completionHandler: nil)
    }

    // MARK: - Privacy Shield
    @objc func togglePrivacyShield() {
        let alert = NSAlert()
        alert.messageText = "🛡️ Htet Privacy Shield"
        alert.informativeText = "ကြော်ငြာများနှင့် အွန်လိုင်း Tracker များကို အလိုအလျောက် ပိတ်ပင်ထားပါသည်။ သင်၏ လုံခြုံမှုနှင့် လျှို့ဝှက်ချက်များကို အကာအကွယ်ပေးထားပါသည်။"
        alert.alertStyle = .informational
        alert.addButton(withTitle: "နားလည်ပါပြီ")
        alert.runModal()
    }

    // MARK: - Bookmark Star
    @objc func toggleBookmarkStar() {
        guard let tab = activeTab, let urlStr = tab.webView.url?.absoluteString else { return }
        let nowBookmarked = StorageManager.shared.toggleBookmark(title: tab.title, url: urlStr)
        bookmarkStarBtn.image = nowBookmarked ? NSImage(systemSymbolName: "star.fill", accessibilityDescription: "Bookmarked") : NSImage(systemSymbolName: "star", accessibilityDescription: "Bookmark")
        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Pop")?.play()
        }
    }

    // MARK: - WKNavigationDelegate
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        updateToolbarState()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        updateToolbarState()
        if UserDefaults.standard.object(forKey: "HtetAutoZawgyi") as? Bool ?? false {
            toggleZawgyiFix()
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled { return }
        showNavigationError(error: error, in: webView)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled { return }
        showNavigationError(error: error, in: webView)
    }

    private func showNavigationError(error: Error, in webView: WKWebView) {
        let failHtml = #\"\"\"
        <!DOCTYPE html>
        <html lang="my">
        <head>
          <meta charset="UTF-8">
          <style>
            body { font-family: -apple-system, 'Pyidaungsu', sans-serif; background: #FAF8F5; color: #1D1D1F; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
            @media (prefers-color-scheme: dark) { body { background: #121214; color: #F5F5F7; } }
            .box { max-width: 520px; padding: 40px; border-radius: 20px; background: rgba(255,255,255,0.7); box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
            @media (prefers-color-scheme: dark) { .box { background: rgba(30,30,32,0.8); } }
            h2 { margin: 0 0 12px; font-size: 22px; color: #B83A2D; }
            p { font-size: 14px; line-height: 1.6; color: #666; margin: 0 0 24px; }
            .btn { display: inline-block; padding: 10px 22px; background: #B83A2D; color: white; border-radius: 12px; text-decoration: none; font-size: 13px; font-weight: bold; margin: 4px; }
            .btn-sec { background: rgba(0,0,0,0.08); color: inherit; }
            @media (prefers-color-scheme: dark) { .btn-sec { background: rgba(255,255,255,0.1); } }
          </style>
        </head>
        <body>
          <div class="box">
            <h2>⚠️ စာမျက်နှာ ဖွင့်မရပါ</h2>
            <p>အင်တာနက် လိုင်း အခက်အခဲ ရှိနေခြင်း သို့မဟုတ် ဝက်ဘ်လိပ်စာ မှားယွင်းနေနိုင်ပါသည်။</p>
            <div>
              <a href="javascript:location.reload()" class="btn">ပြန်လည်ကြိုးစားမည် (Reload)</a>
              <a href="startpage.html" class="btn btn-sec">မူလစာမျက်နှာ (Home)</a>
            </div>
          </div>
        </body>
        </html>
        \"\"\"#
        webView.loadHTMLString(failHtml, baseURL: nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url {
            let scheme = url.scheme ?? ""
            let host = url.host ?? ""

            if scheme == "tg" || host.contains("t.me") || scheme == "mailto" || scheme == "tel" {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }

            if url.pathExtension.lowercased() == "pdf" {
                handlePdfDownload(url: url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    private func handlePdfDownload(url: URL) {
        let savePanel = NSSavePanel()
        savePanel.title = "စာတမ်း ဒေါင်းလုဒ် ရယူရန် (Download PDF)"
        savePanel.nameFieldStringValue = url.lastPathComponent
        savePanel.canCreateDirectories = true

        savePanel.beginSheetModal(for: window!) { response in
            if response == .OK, let targetUrl = savePanel.url {
                NSSound(named: "Glass")?.play()
                URLSession.shared.dataTask(with: url) { data, _, _ in
                    if let data = data {
                        try? data.write(to: targetUrl)
                        DispatchQueue.main.async {
                            NSWorkspace.shared.activateFileViewerSelecting([targetUrl])
                        }
                    }
                }.resume()
            }
        }
    }

    // MARK: - WKScriptMessageHandler
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "lookup":
            if let word = body["word"] as? String {
                (NSApp.delegate as? AppDelegate)?.dictionaryController.lookup(word: word)
            }
        case "share":
            triggerNativeShare()
        case "settings":
            openSettings()
        default:
            break
        }
    }

    // MARK: - Toolbar Actions
    @objc func navBack() { activeTab?.webView.goBack() }
    @objc func navForward() { activeTab?.webView.goForward() }
    @objc func navReload() { activeTab?.webView.reload() }
    @objc func navHome() { if let tab = activeTab { loadStartPage(in: tab) } }

    @objc func toggleZenMode() {
        isZenModeActive.toggle()
        guard let tab = activeTab else { return }
        let js = isZenModeActive ?
            "document.body.classList.add('htet-zen'); let st=document.getElementById('htet-zen-css'); if(!st){ st=document.createElement('style'); st.id='htet-zen-css'; st.textContent='header, footer, nav, aside, .sidebar { display: none !important; } main, article { max-width: 780px !important; margin: 40px auto !important; line-height: 1.8 !important; }'; document.head.appendChild(st); }" :
            "document.body.classList.remove('htet-zen'); let st=document.getElementById('htet-zen-css'); if(st) st.remove();"
        tab.webView.evaluateJavaScript(js, completionHandler: nil)
        NSSound(named: "Tink")?.play()
    }

    @objc func openSettings() { (NSApp.delegate as? AppDelegate)?.openPreferences() }
    @objc func openHistory() { (NSApp.delegate as? AppDelegate)?.openHistory() }
    @objc func openDictionary() { (NSApp.delegate as? AppDelegate)?.openDict() }

    @objc func triggerNativeShare() {
        guard let tab = activeTab, let url = tab.webView.url else { return }
        let picker = NSSharingServicePicker(items: [tab.title, url])
        picker.show(relativeTo: .zero, of: tab.webView, preferredEdge: .minY)
    }

    @objc func bookmarkSelected(_ sender: NSMenuItem) {
        if let target = sender.representedObject as? String, let tab = activeTab {
            loadURL(target, in: tab)
        }
    }

    // MARK: - NSToolbarDelegate
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [
            .flexibleSpace, .space,
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxBar"),
            NSToolbarItem.Identifier("ZawgyiFix"),
            NSToolbarItem.Identifier("DictionaryHUD"),
            NSToolbarItem.Identifier("PrivacyShield"),
            NSToolbarItem.Identifier("BookmarksMenu"),
            NSToolbarItem.Identifier("History"),
            NSToolbarItem.Identifier("Share"),
            NSToolbarItem.Identifier("Settings")
        ]
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        return [
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxBar"),
            .flexibleSpace,
            NSToolbarItem.Identifier("ZawgyiFix"),
            NSToolbarItem.Identifier("DictionaryHUD"),
            NSToolbarItem.Identifier("PrivacyShield"),
            NSToolbarItem.Identifier("BookmarksMenu"),
            NSToolbarItem.Identifier("History"),
            NSToolbarItem.Identifier("Share"),
            NSToolbarItem.Identifier("Settings")
        ]
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: itemIdentifier)

        switch itemIdentifier.rawValue {
        case "NavBack":
            item.label = "Back"
            item.toolTip = "ရှေ့သို့ ပြန်သွားမည် (Cmd+[)"
            item.image = NSImage(systemSymbolName: "chevron.left", accessibilityDescription: "Back")
            item.target = self
            item.action = #selector(navBack)
        case "NavForward":
            item.label = "Forward"
            item.toolTip = "ရှေ့စာမျက်နှာသို့ သွားမည် (Cmd+])"
            item.image = NSImage(systemSymbolName: "chevron.right", accessibilityDescription: "Forward")
            item.target = self
            item.action = #selector(navForward)
        case "NavReload":
            item.label = "Reload"
            item.toolTip = "စာမျက်နှာ ပြန်ဖွင့်မည် (Cmd+R)"
            item.image = NSImage(systemSymbolName: "arrow.clockwise", accessibilityDescription: "Reload")
            item.target = self
            item.action = #selector(navReload)
        case "NavHome":
            item.label = "Home"
            item.toolTip = "စတင် စာမျက်နှာ (Start Page)"
            item.image = NSImage(systemSymbolName: "house", accessibilityDescription: "Home")
            item.target = self
            item.action = #selector(navHome)
        case "OmniboxBar":
            item.label = "Address & Search"
            let container = NSView(frame: NSRect(x: 0, y: 0, width: 540, height: 32))
            container.wantsLayer = true
            container.layer?.cornerRadius = 8
            container.layer?.backgroundColor = NSColor.controlBackgroundColor.cgColor
            container.layer?.borderWidth = 1
            container.layer?.borderColor = NSColor.separatorColor.cgColor

            lockButton = NSButton(frame: NSRect(x: 6, y: 5, width: 22, height: 22))
            lockButton.isBordered = false
            lockButton.image = NSImage(systemSymbolName: "house.fill", accessibilityDescription: "Security")
            lockButton.contentTintColor = NSColor(red: 0.72, green: 0.23, blue: 0.18, alpha: 1.0)
            container.addSubview(lockButton)

            addressField = NSTextField(frame: NSRect(x: 32, y: 3, width: 472, height: 26))
            addressField.placeholderString = "ရှာဖွေပါ သို့မဟုတ် ဝက်ဘ်လိပ်စာ ရိုက်ထည့်ပါ (ဥပမာ google.com, articles)..."
            addressField.target = self
            addressField.action = #selector(navigateAddress)
            addressField.delegate = self
            addressField.focusRingType = .none
            addressField.isBordered = false
            addressField.backgroundColor = .clear
            addressField.font = NSFont.systemFont(ofSize: 12.5)
            container.addSubview(addressField)

            bookmarkStarBtn = NSButton(frame: NSRect(x: 508, y: 5, width: 22, height: 22))
            bookmarkStarBtn.isBordered = false
            bookmarkStarBtn.image = NSImage(systemSymbolName: "star", accessibilityDescription: "Bookmark Page")
            bookmarkStarBtn.contentTintColor = NSColor.systemOrange
            bookmarkStarBtn.target = self
            bookmarkStarBtn.action = #selector(toggleBookmarkStar)
            container.addSubview(bookmarkStarBtn)

            item.view = container
        case "ZawgyiFix":
            item.label = "Zawgyi Fix"
            item.toolTip = "🇲🇲 ဇော်ဂျီ ဖောင့် အမှားများကို ယူနီကုဒ်သို့ တိုက်ရိုက် ပြောင်းလဲပေးမည်"
            item.image = NSImage(systemSymbolName: "character.book.closed", accessibilityDescription: "Zawgyi Fix")
            item.target = self
            item.action = #selector(toggleZawgyiFix)
        case "DictionaryHUD":
            item.label = "Dictionary"
            item.toolTip = "မြန်မာ ဝေါဟာရ အဘိဓာန် (Cmd+Shift+D)"
            item.image = NSImage(systemSymbolName: "book.closed", accessibilityDescription: "Dictionary")
            item.target = self
            item.action = #selector(openDictionary)
        case "PrivacyShield":
            item.label = "Shield"
            item.toolTip = "🛡️ Htet Privacy Shield (ကြော်ငြာ & Tracker တားဆီးမှု)"
            item.image = NSImage(systemSymbolName: "shield.lefthalf.filled", accessibilityDescription: "Privacy Shield")
            item.target = self
            item.action = #selector(togglePrivacyShield)
        case "BookmarksMenu":
            item.label = "Bookmarks"
            item.toolTip = "မှတ်သားထားသော စာမျက်နှာများ (Bookmarks)"
            let menuBtn = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 36, height: 28), pullsDown: true)
            menuBtn.bezelStyle = .texturedRounded
            let menu = NSMenu()
            menu.addItem(NSMenuItem(title: "", action: nil, keyEquivalent: ""))
            menu.items.first?.image = NSImage(systemSymbolName: "bookmark", accessibilityDescription: "Bookmarks")
            let marks = StorageManager.shared.getBookmarks()
            for b in marks {
                let mi = NSMenuItem(title: b.title, action: #selector(bookmarkSelected(_:)), keyEquivalent: "")
                mi.representedObject = b.url
                mi.target = self
                menu.addItem(mi)
            }
            menuBtn.menu = menu
            item.view = menuBtn
        case "History":
            item.label = "History"
            item.toolTip = "ကြည့်ရှုမှု မှတ်တမ်း (Cmd+Y)"
            item.image = NSImage(systemSymbolName: "clock.arrow.circlepath", accessibilityDescription: "History")
            item.target = self
            item.action = #selector(openHistory)
        case "Share":
            item.label = "Share"
            item.toolTip = "စာမျက်နှာ မျှဝေမည် (Share Link)"
            item.image = NSImage(systemSymbolName: "square.and.arrow.up", accessibilityDescription: "Share")
            item.target = self
            item.action = #selector(triggerNativeShare)
        case "Settings":
            item.label = "Settings"
            item.toolTip = "ဆက်တင်များ (Preferences, Cmd+,)"
            item.image = NSImage(systemSymbolName: "gearshape", accessibilityDescription: "Settings")
            item.target = self
            item.action = #selector(openSettings)
        default:
            return nil
        }
        return item
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MainWindowController.swift"), "w") as f:
        f.write(win_swift.strip())


    # 8. MenuBarController.swift
    menu_swift = """import Cocoa
import Foundation

class MenuBarController: NSObject {
    private var statusItem: NSStatusItem!
    private var quotes: [[String: Any]] = []
    weak var appDelegate: AppDelegate?

    init(appDelegate: AppDelegate) {
        self.appDelegate = appDelegate
        super.init()
        setupStatusItem()
        loadQuotesData()
    }

    private func setupStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.title = "ထ"
            button.toolTip = "ထက် ဘရောက်ဇာ (Htet Browser)"
            button.font = NSFont.systemFont(ofSize: 14, weight: .bold)
        }
        rebuildMenu()
    }

    private func loadQuotesData() {
        guard let bundle = Bundle.main.resourcePath else { return }
        let quotesPath = (bundle as NSString).appendingPathComponent("www/data/quotes.json")
        if let data = try? Data(contentsOf: URL(fileURLWithPath: quotesPath)),
           let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            self.quotes = list
        }
    }

    func rebuildMenu() {
        let menu = NSMenu()

        let titleItem = NSMenuItem(title: "ထက် ဘရောက်ဇာ (Htet Browser v2.0)", action: nil, keyEquivalent: "")
        titleItem.isEnabled = false
        menu.addItem(titleItem)
        menu.addItem(NSMenuItem.separator())

        // Tab & Navigation
        let newTabItem = NSMenuItem(title: "Tab အသစ် ဖွင့်ရန် (New Tab)", action: #selector(openNewTab), keyEquivalent: "t")
        newTabItem.target = self
        menu.addItem(newTabItem)

        // Instant Dictionary HUD
        let dictItem = NSMenuItem(title: "🔍 အမြန် အဘိဓာန် (Quick Dictionary)...", action: #selector(openDictionaryHUD), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        dictItem.target = self
        menu.addItem(dictItem)

        // Random Quote
        let quoteItem = NSMenuItem(title: "💡 နေ့စဉ် အတွေးအမြင်နှင့် ကောက်နုတ်ချက် (Quote)...", action: #selector(showRandomQuote), keyEquivalent: "")
        quoteItem.target = self
        menu.addItem(quoteItem)
        menu.addItem(NSMenuItem.separator())

        // History
        let histItem = NSMenuItem(title: "🕒 ကြည့်ရှုမှု မှတ်တမ်း (History)...", action: #selector(openHistory), keyEquivalent: "y")
        histItem.target = self
        menu.addItem(histItem)

        // Preferences
        let prefItem = NSMenuItem(title: "⚙️ ဆက်တင်များ (Preferences)...", action: #selector(openSettings), keyEquivalent: ",")
        prefItem.target = self
        menu.addItem(prefItem)
        menu.addItem(NSMenuItem.separator())

        // Show Window
        let showItem = NSMenuItem(title: "🪟 ပင်မ Browser Window ပြသမည်", action: #selector(showMainWindow), keyEquivalent: "o")
        showItem.keyEquivalentModifierMask = [.command, .shift]
        showItem.target = self
        menu.addItem(showItem)

        // Quit
        let quitItem = NSMenuItem(title: "🚪 ပိတ်ရန် (Quit)", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc func openNewTab() {
        appDelegate?.mainWindowController.openNewTab(urlStr: nil)
        showMainWindow()
    }

    @objc func openDictionaryHUD() {
        appDelegate?.dictionaryController.window?.makeKeyAndOrderFront(nil)
        appDelegate?.dictionaryController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openHistory() {
        appDelegate?.openHistory()
    }

    @objc func openSettings() {
        appDelegate?.openPreferences()
    }

    @objc func showRandomQuote() {
        guard !quotes.isEmpty else { return }
        let quote = quotes.randomElement()!
        let textMM = quote["quote_mm"] as? String ?? quote["text"] as? String ?? ""
        let author = quote["author"] as? String ?? "ထက်"

        let alert = NSAlert()
        alert.messageText = "💡 နေ့စဉ် အတွေးအမြင် ကောက်နုတ်ချက်"
        alert.informativeText = "\\\"\\(textMM)\\\"\\n\\n— \\(author)"
        alert.alertStyle = .informational
        alert.addButton(withTitle: "ကူးယူမည် (Copy)")
        alert.addButton(withTitle: "ပိတ်မည်")

        if UserDefaults.standard.object(forKey: "HtetSoundEnabled") as? Bool ?? true {
            NSSound(named: "Glass")?.play()
        }
        let resp = alert.runModal()
        if resp == .alertFirstButtonReturn {
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setString("\\\"\\(textMM)\\\" — \\(author)", forType: .string)
        }
    }

    @objc func showMainWindow() {
        appDelegate?.mainWindowController.window?.makeKeyAndOrderFront(nil)
        appDelegate?.mainWindowController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func quitApp() {
        NSApp.terminate(nil)
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MenuBarController.swift"), "w") as f:
        f.write(menu_swift.strip())

    # 9. AppDelegate.swift
    appdel_swift = """import Cocoa
import WebKit

class AppDelegate: NSObject, NSApplicationDelegate {
    var mainWindowController: MainWindowController!
    var settingsController: SettingsWindowController!
    var historyController: HistoryWindowController!
    var dictionaryController: DictionaryHUDController!
    var menuBarController: MenuBarController!

    var isOfflineMode: Bool {
        return UserDefaults.standard.string(forKey: "HtetDefaultStartPage") == "offline"
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Enforce active regular app policy
        NSApp.setActivationPolicy(.regular)

        // Init sub-controllers
        settingsController = SettingsWindowController()
        historyController = HistoryWindowController()
        dictionaryController = DictionaryHUDController()

        // Init Main Browser Window
        mainWindowController = MainWindowController()
        mainWindowController.window?.makeKeyAndOrderFront(nil)
        mainWindowController.window?.orderFrontRegardless()

        // Menu Bar Companion
        menuBarController = MenuBarController(appDelegate: self)

        // Setup Main App Menu
        setupMainMenu()

        // Activate to front
        NSApp.activate(ignoringOtherApps: true)
        print("✓ Htet Browser v2.0 initialized and launched in foreground")
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            mainWindowController.window?.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func applyTheme(_ theme: String) {
        if theme == "dark" {
            NSApp.appearance = NSAppearance(named: .darkAqua)
        } else if theme == "light" {
            NSApp.appearance = NSAppearance(named: .aqua)
        } else {
            NSApp.appearance = nil
        }
    }

    func setOfflineMode(_ offline: Bool) {
        UserDefaults.standard.set(offline ? "offline" : "live", forKey: "HtetDefaultStartPage")
    }

    @objc func openPreferences() {
        settingsController.window?.makeKeyAndOrderFront(nil)
        settingsController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openHistory() {
        historyController.reloadHistory()
        historyController.window?.makeKeyAndOrderFront(nil)
        historyController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openDict() {
        dictionaryController.window?.makeKeyAndOrderFront(nil)
        dictionaryController.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // 1. App Menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "ထက် ဘရောက်ဇာ အကြောင်း (About Htet Browser)", action: #selector(showAbout), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        let prefItem = NSMenuItem(title: "Preferences... (ဆက်တင်များ)", action: #selector(openPreferences), keyEquivalent: ",")
        appMenu.addItem(prefItem)
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "Hide Htet Browser", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"))
        let hideOthers = NSMenuItem(title: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(NSMenuItem(title: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: ""))
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "Quit Htet Browser", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // 2. File Menu
        let fileMenuItem = NSMenuItem()
        let fileMenu = NSMenu(title: "File")
        fileMenu.addItem(NSMenuItem(title: "New Tab (Tab အသစ်)", action: #selector(newTab), keyEquivalent: "t"))
        fileMenu.addItem(NSMenuItem(title: "Open Location... (ဝက်ဘ်လိပ်စာ ရိုက်ထည့်မည်)", action: #selector(openLocation), keyEquivalent: "l"))
        let dictItem = NSMenuItem(title: "ဝေါဟာရ အဘိဓာန် (Quick Dictionary)...", action: #selector(openDict), keyEquivalent: "d")
        dictItem.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(dictItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(NSMenuItem(title: "Close Tab (Tab ပိတ်မည်)", action: #selector(closeCurrentTab), keyEquivalent: "w"))
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)

        // 3. Edit Menu
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // 4. View Menu
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(NSMenuItem(title: "Reload (ပြန်ဖွင့်မည်)", action: #selector(navReload), keyEquivalent: "r"))
        viewMenu.addItem(NSMenuItem(title: "Zen Reader Mode (အာရုံစူးစိုက် စာဖတ်စနစ်)", action: #selector(toggleZenMode), keyEquivalent: "z"))
        viewMenu.addItem(NSMenuItem(title: "Zawgyi Font Fix (ဇော်ဂျီ ဖောင့် ပြင်ဆင်မည်)", action: #selector(toggleZawgyiFix), keyEquivalent: "f"))
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // 5. History Menu
        let histMenuItem = NSMenuItem()
        let histMenu = NSMenu(title: "History")
        histMenu.addItem(NSMenuItem(title: "Show All History (မှတ်တမ်းများ)", action: #selector(openHistory), keyEquivalent: "y"))
        histMenu.addItem(NSMenuItem.separator())
        histMenu.addItem(NSMenuItem(title: "Back", action: #selector(navBack), keyEquivalent: "["))
        histMenu.addItem(NSMenuItem(title: "Forward", action: #selector(navForward), keyEquivalent: "]"))
        histMenuItem.submenu = histMenu
        mainMenu.addItem(histMenuItem)

        // 6. Window Menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""))
        windowMenu.addItem(NSMenuItem.separator())

        let nextTabItem = NSMenuItem(title: "Select Next Tab", action: #selector(nextTab), keyEquivalent: "]")
        nextTabItem.keyEquivalentModifierMask = [.command, .shift]
        windowMenu.addItem(nextTabItem)

        let prevTabItem = NSMenuItem(title: "Select Previous Tab", action: #selector(prevTab), keyEquivalent: "[")
        prevTabItem.keyEquivalentModifierMask = [.command, .shift]
        windowMenu.addItem(prevTabItem)
        windowMenu.addItem(NSMenuItem.separator())

        for i in 1...8 {
            let item = NSMenuItem(title: "Tab \\(i)", action: Selector("selectTab\\(i)"), keyEquivalent: "\\(i)")
            windowMenu.addItem(item)
        }
        let tab9 = NSMenuItem(title: "Last Tab", action: #selector(selectTab9), keyEquivalent: "9")
        windowMenu.addItem(tab9)

        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
    }

    @objc func newTab() { mainWindowController.newTabClicked() }
    @objc func closeCurrentTab() { mainWindowController.closeTab(at: mainWindowController.activeTabIndex) }
    @objc func openLocation() { mainWindowController.focusAddressBar() }
    @objc func navReload() { mainWindowController.navReload() }
    @objc func navBack() { mainWindowController.navBack() }
    @objc func navForward() { mainWindowController.navForward() }
    @objc func toggleZenMode() { mainWindowController.toggleZenMode() }
    @objc func toggleZawgyiFix() { mainWindowController.toggleZawgyiFix() }

    @objc func nextTab() { mainWindowController.nextTab() }
    @objc func prevTab() { mainWindowController.previousTab() }
    @objc func selectTab1() { mainWindowController.selectTab1() }
    @objc func selectTab2() { mainWindowController.selectTab2() }
    @objc func selectTab3() { mainWindowController.selectTab3() }
    @objc func selectTab4() { mainWindowController.selectTab4() }
    @objc func selectTab5() { mainWindowController.selectTab5() }
    @objc func selectTab6() { mainWindowController.selectTab6() }
    @objc func selectTab7() { mainWindowController.selectTab7() }
    @objc func selectTab8() { mainWindowController.selectTab8() }
    @objc func selectTab9() { mainWindowController.selectTab9() }

    @objc func showAbout() {
        let alert = NSAlert()
        alert.messageText = "ထက် ဘရောက်ဇာ (Htet Browser)"
        alert.informativeText = "Version 2.0.0 (Apple Silicon Native ARM64)\\n\\n🇲🇲 မြန်မာပြည်အတွက် သီးသန့် အဆင့်မြင့် Desktop Web Browser\\n\\n• Multi-Tab Browsing System\\n• Zawgyi-to-Unicode Auto-Converter\\n• 111K+ Words Offline Smart Dictionary HUD\\n• Htet Privacy Shield (Ad & Tracker Blocker)\\n• Full History & Bookmarks Manager\\n• Dual-Engine Live Edge & Offline Library\\n\\nတီထွင်ဖန်တီးသူ: ထက် (Htet Myat Ekri)\\nမူပိုင်ခွင့် © ၂၀၂၆။ မူပိုင်ခွင့်များ ရယူထားပြီးဖြစ်သည်။"
        alert.alertStyle = .informational
        alert.runModal()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "AppDelegate.swift"), "w") as f:
        f.write(appdel_swift.strip())


        print("✓ All 9 Swift source files generated for Htet Browser v2.0")

def compile_swift():
    print("-> Compiling native Swift ARM64 binary...")
    output_bin = os.path.join(MACOS_DIR, "Htet")
    swift_files = [
        os.path.join(SOURCES_DIR, "main.swift"),
        os.path.join(SOURCES_DIR, "Models.swift"),
        os.path.join(SOURCES_DIR, "StorageManager.swift"),
        os.path.join(SOURCES_DIR, "SettingsWindowController.swift"),
        os.path.join(SOURCES_DIR, "HistoryWindowController.swift"),
        os.path.join(SOURCES_DIR, "DictionaryHUD.swift"),
        os.path.join(SOURCES_DIR, "MainWindowController.swift"),
        os.path.join(SOURCES_DIR, "MenuBarController.swift"),
        os.path.join(SOURCES_DIR, "AppDelegate.swift")
    ]
    cmd = [
        "swiftc",
        "-target", "arm64-apple-macos12.0",
        "-O",
        "-framework", "Cocoa",
        "-framework", "WebKit",
        "-o", output_bin
    ] + swift_files
    run_cmd(cmd)
    print("✓ Native ARM64 Htet Browser binary compiled successfully")

def sign_bundle():
    print("-> Ad-hoc signing .app bundle...")
    run_cmd(f"codesign -s - --force --deep {APP_BUNDLE}")
    print("✓ App bundle signed")

def package_dmg():
    print("-> Creating DMG installer...")
    downloads_dir = os.path.join(WORKSPACE, "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    out_dmg = os.path.join(downloads_dir, "Htet-Official-macOS-arm64.dmg")
    mirror_dmg = os.path.join(downloads_dir, "Htet.dmg")

    for d in [out_dmg, mirror_dmg]:
        if os.path.exists(d): os.remove(d)

    dmg_staging = os.path.join(BUILD_DIR, "dmg_staging")
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)
    os.makedirs(dmg_staging, exist_ok=True)

    shutil.copytree(APP_BUNDLE, os.path.join(dmg_staging, "Htet.app"))
    os.symlink("/Applications", os.path.join(dmg_staging, "Applications"))

    cmd = [
        "hdiutil", "create",
        "-volname", "Htet Browser",
        "-srcfolder", dmg_staging,
        "-ov",
        "-format", "UDZO",
        out_dmg
    ]
    run_cmd(cmd)
    shutil.copyfile(out_dmg, mirror_dmg)

    # Clean staging immediately to keep workspace lean
    if os.path.exists(dmg_staging): shutil.rmtree(dmg_staging)

    size_mb = os.path.getsize(out_dmg) / (1024 * 1024)
    print(f"\n=======================================================")
    print(f"🎉 SUCCESS! Htet Browser v2.0 App & DMG built successfully!")
    print(f"📦 DMG Output: {out_dmg} ({size_mb:.2f} MB)")
    print(f"📦 Mirror: {mirror_dmg}")
    print(f"📦 App Bundle: {APP_BUNDLE}")
    print(f"=======================================================\n")

if __name__ == "__main__":
    print("--- Starting Htet Browser v2.0 Build Engine ---")
    prepare_directories()
    generate_app_icon()
    copy_web_assets()
    generate_start_page()
    write_info_plist()
    write_swift_sources()
    compile_swift()
    sign_bundle()
    package_dmg()
