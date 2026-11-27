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
      background: radial-gradient(circle at 10% 15%, rgba(255, 182, 193, 0.28), transparent 45%),
                  radial-gradient(circle at 90% 85%, rgba(230, 215, 255, 0.3), transparent 45%),
                  radial-gradient(circle at 50% 50%, rgba(255, 240, 245, 0.7), transparent 60%),
                  #FFF8FA;
      color: #2D2226;
      min-height: 100vh;
      margin: 0;
      transition: background 0.3s ease, color 0.3s ease;
    }
    @media (prefers-color-scheme: dark) {
      body {
        background: radial-gradient(circle at 10% 15%, rgba(226, 109, 130, 0.22), transparent 45%),
                    radial-gradient(circle at 90% 85%, rgba(142, 68, 173, 0.18), transparent 45%),
                    #161217;
        color: #F8F1F5;
      }
      .glass {
        background: rgba(32, 24, 30, 0.78) !important;
        border-color: rgba(255, 182, 193, 0.12) !important;
      }
      .glass-card {
        background: rgba(30, 23, 28, 0.75) !important;
        border-color: rgba(255, 182, 193, 0.12) !important;
      }
      .glass-card:hover {
        border-color: rgba(226, 109, 130, 0.5) !important;
        background: rgba(42, 30, 38, 0.88) !important;
      }
    }
    .glass {
      background: rgba(255, 255, 255, 0.85);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border: 1px solid rgba(226, 109, 130, 0.15);
    }
    .glass-card {
      background: rgba(255, 255, 255, 0.78);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(226, 109, 130, 0.12);
      transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .glass-card:hover {
      transform: translateY(-3px) scale(1.01);
      box-shadow: 0 14px 30px -8px rgba(226, 109, 130, 0.2);
      border-color: rgba(226, 109, 130, 0.45);
    }
    .engine-btn.active {
      background: linear-gradient(135deg, #E26D82 0%, #D45D79 100%) !important;
      color: white !important;
      box-shadow: 0 4px 12px rgba(226, 109, 130, 0.35);
    }
    @keyframes gentleFloat {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-4px) rotate(3deg); }
    }
    .float-icon { animation: gentleFloat 4s ease-in-out infinite; }
  </style>
</head>
<body class="flex flex-col justify-between min-h-screen selection:bg-[#E26D82] selection:text-white">

  <!-- Header -->
  <header class="w-full max-w-5xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4">
    <div class="flex items-center space-x-3.5">
      <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF9AA2] via-[#E26D82] to-[#B83A2D] text-white flex items-center justify-center font-bold text-2xl shadow-lg ring-2 ring-pink-300/40 shrink-0 float-icon">
        ထ
      </div>
      <div>
        <div class="flex items-center space-x-2">
          <h1 class="font-extrabold text-base tracking-tight leading-none text-gray-900 dark:text-pink-50">ထက် ဘရောက်ဇာ</h1>
          <span class="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-pink-500/10 text-[#E26D82] border border-pink-400/25">🌸 v2.2 Luxury</span>
        </div>
        <p class="text-[11px] text-pink-700/70 dark:text-pink-300/60 font-mono tracking-wide mt-0.5">Graceful & Intelligent • Myanmar First Engine</p>
      </div>
    </div>

    <!-- Live Myanmar Time & Date -->
    <div class="flex items-center space-x-2 text-xs font-mono">
      <div class="px-4 py-1.5 rounded-full glass flex items-center space-x-2 shadow-xs border-pink-200/50">
        <i class="ri-heart-3-line text-[#E26D82]"></i>
        <span id="live-time" class="font-bold text-[#D45D79] dark:text-pink-300">...</span>
      </div>
      <div class="hidden sm:flex px-4 py-1.5 rounded-full glass items-center space-x-2 shadow-xs border-pink-200/50">
        <i class="ri-calendar-event-line text-[#E26D82]"></i>
        <span id="live-date">...</span>
      </div>
    </div>
  </header>

  <!-- Central Search & Experience -->
  <main class="w-full max-w-4xl mx-auto px-6 my-auto py-4 text-center">

    <!-- Greeting Badge with Blossom -->
    <div class="mb-3 inline-flex items-center space-x-2 px-4 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-pink-500/15 via-rose-500/10 to-purple-500/15 text-[#D45D79] dark:text-pink-300 border border-pink-300/30 shadow-xs">
      <span class="text-sm">🌸</span>
      <span id="greeting-text">မင်္ဂလာနံနက်ခင်းပါ ချစ်သောမိတ်ဆွေ</span>
      <span class="text-sm">✨</span>
    </div>

    <h2 class="text-3xl sm:text-4xl font-extrabold mb-6 tracking-tight font-serif text-gray-900 dark:text-pink-50">
      ဗဟုသုတနှင့် သုတေသနကမ္ဘာကို နူးညံ့စွာ စူးစမ်းပါ
    </h2>

    <!-- Search Engine Switcher Pills -->
    <div class="inline-flex items-center p-1.5 rounded-2xl glass mb-4 space-x-1.5 text-xs font-medium border-pink-200/40">
      <button onclick="setEngine('google')" id="eng-google" class="engine-btn active px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5">
        <i class="ri-google-fill"></i>
        <span>Google</span>
      </button>
      <button onclick="setEngine('duckduckgo')" id="eng-duckduckgo" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-pink-200">
        <i class="ri-shield-heart-line"></i>
        <span>DuckDuckGo</span>
      </button>
      <button onclick="setEngine('bing')" id="eng-bing" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-pink-200">
        <i class="ri-sparkling-fill"></i>
        <span>Bing</span>
      </button>
      <button onclick="setEngine('wikipedia')" id="eng-wikipedia" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-pink-200">
        <i class="ri-book-read-line"></i>
        <span>ဝီကီပီးဒီးယား</span>
      </button>
      <button onclick="setEngine('htet')" id="eng-htet" class="engine-btn px-3.5 py-1.5 rounded-xl cursor-pointer transition-all flex items-center space-x-1.5 text-gray-600 dark:text-pink-200">
        <i class="ri-bookmark-3-line"></i>
        <span>သုတေသန</span>
      </button>
    </div>

    <!-- Search Box -->
    <div class="glass rounded-3xl p-2.5 shadow-xl mb-7 flex items-center transition-all ring-2 ring-pink-300/30 focus-within:ring-pink-400 focus-within:shadow-pink-300/20 max-w-2xl mx-auto">
      <div class="w-10 h-10 flex items-center justify-center text-[#E26D82] text-xl">
        <i class="ri-search-2-line"></i>
      </div>
      <input type="text" id="start-search-input" autofocus placeholder="ရှာဖွေလိုသည်ကို ရိုက်ထည့်ပါ (ဝက်ဘ်လိပ်စာလည်း ရိုက်နိုင်ပါသည်)..." class="w-full bg-transparent border-none outline-none text-sm sm:text-base px-2 py-2 text-gray-800 dark:text-pink-50 placeholder-pink-300 dark:placeholder-pink-400/50 font-normal">
      <button onclick="clearSearchInput()" id="clear-search-btn" class="hidden text-pink-400 hover:text-pink-600 px-2 cursor-pointer">
        <i class="ri-close-circle-fill text-lg"></i>
      </button>
      <button onclick="handleSearch()" class="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#E26D82] to-[#B83A2D] hover:opacity-90 text-white font-semibold text-xs transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-md">
        <span>ရှာဖွေမည်</span>
        <i class="ri-sparkling-2-line"></i>
      </button>
    </div>

    <!-- 8 Speed Dial Cards Grid (Feminine Pastel Theme) -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-7 text-left max-w-3xl mx-auto">

      <a href="articles.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-pink-500/10 text-[#E26D82] flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-article-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">သုတေသနများ</div>
          <div class="text-[10px] text-pink-400 truncate">Articles Archive</div>
        </div>
      </a>

      <a href="publications.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-book-open-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">စာအုပ် စာတမ်း</div>
          <div class="text-[10px] text-pink-400 truncate">Monographs & Books</div>
        </div>
      </a>

      <a href="glossary.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-character-recognition-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">ဝေါဟာရ အဘိဓာန်</div>
          <div class="text-[10px] text-pink-400 truncate">Myanmar Lexicon</div>
        </div>
      </a>

      <a href="journal.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-booklet-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">အတွေးအမြင်</div>
          <div class="text-[10px] text-pink-400 truncate">Personal Journal</div>
        </div>
      </a>

      <a href="https://www.google.com" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-google-fill"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">Google Search</div>
          <div class="text-[10px] text-pink-400 truncate">google.com</div>
        </div>
      </a>

      <a href="https://my.wikipedia.org" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-global-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">ဝီကီပီးဒီးယား</div>
          <div class="text-[10px] text-pink-400 truncate">my.wikipedia.org</div>
        </div>
      </a>

      <a href="https://t.me/htetmmofficial" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-telegram-fill"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">Telegram Channel</div>
          <div class="text-[10px] text-pink-400 truncate">@htetmmofficial</div>
        </div>
      </a>

      <a href="technology.html" class="glass-card p-3.5 rounded-2xl flex items-center space-x-3 group cursor-pointer">
        <div class="w-10 h-10 rounded-xl bg-pink-500/10 text-[#D45D79] flex items-center justify-center text-xl shrink-0 group-hover:scale-110 transition-transform">
          <i class="ri-cpu-line"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate text-gray-900 dark:text-pink-100">နည်းပညာ စနစ်များ</div>
          <div class="text-[10px] text-pink-400 truncate">Architecture & Tools</div>
        </div>
      </a>

    </div>

    <!-- In-Page Interactive Tools Box (Feminine Pastel Glassmorphic) -->
    <div class="glass-card rounded-3xl p-5 mb-7 text-left max-w-2xl mx-auto border-pink-200/40 shadow-sm">
      <div class="flex items-center justify-between mb-4 border-b border-pink-200/30 pb-3">
        <div class="flex items-center space-x-2">
          <button onclick="switchToolTab('converter')" id="tool-tab-converter" class="tab-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-pink-500/15 text-[#D45D79] dark:text-pink-300 cursor-pointer">
            🌸 ဇော်ဂျီ ↔ ယူနီကုဒ် ကူးပြောင်းမည်
          </button>
          <button onclick="switchToolTab('dictionary')" id="tool-tab-dictionary" class="tab-btn px-3.5 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:text-pink-600 dark:hover:text-pink-200 cursor-pointer">
            ✨ အမြန် ဝေါဟာရ ရှာဖွေရေး
          </button>
        </div>
        <span class="text-[11px] text-pink-400 font-mono">In-Page Tools</span>
      </div>

      <!-- Tool 1: Converter Pane -->
      <div id="pane-converter">
        <textarea id="converter-text" rows="3" placeholder="ပြောင်းလဲလိုသော စာသားကို ဤနေရာတွင် ရိုက်ထည့်ပါ သို့မဟုတ် ကူးထည့်ပါ..." class="w-full p-3 rounded-2xl bg-pink-50/50 dark:bg-pink-900/10 border border-pink-200/40 dark:border-pink-800/20 text-xs text-gray-800 dark:text-pink-50 outline-none resize-none mb-3 font-normal"></textarea>
        <div class="flex items-center justify-between">
          <div class="flex space-x-2">
            <button onclick="convertText('z2u')" class="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E26D82] to-[#B83A2D] text-white text-xs font-semibold cursor-pointer hover:opacity-90 transition-all shadow-xs">
              ဇော်ဂျီ ➔ ယူနီကုဒ်
            </button>
            <button onclick="convertText('u2z')" class="px-4 py-2 rounded-xl bg-pink-100/60 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 hover:bg-pink-200/60 text-xs font-semibold cursor-pointer transition-colors">
              ယူနီကုဒ် ➔ ဇော်ဂျီ
            </button>
          </div>
          <button onclick="copyConvertedText()" id="copy-btn" class="px-3.5 py-2 rounded-xl text-xs font-medium text-pink-600 dark:text-pink-300 hover:bg-pink-50 dark:hover:bg-pink-900/20 cursor-pointer flex items-center space-x-1">
            <i class="ri-file-copy-line"></i>
            <span id="copy-label">ကူးယူမည်</span>
          </button>
        </div>
      </div>

      <!-- Tool 2: Dictionary Pane -->
      <div id="pane-dictionary" class="hidden">
        <div class="flex space-x-2 mb-3">
          <input type="text" id="dict-search-input" placeholder="မြန်မာ သို့မဟုတ် အင်္ဂလိပ် စကားလုံး ရိုက်ထည့်ပါ..." class="w-full p-2.5 rounded-xl bg-pink-50/50 dark:bg-pink-900/10 border border-pink-200/40 text-xs text-gray-800 dark:text-pink-50 outline-none">
          <button onclick="searchDictionary()" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E26D82] to-[#B83A2D] text-white text-xs font-semibold shrink-0 cursor-pointer shadow-xs">
            ရှာဖွေမည်
          </button>
        </div>
        <div id="dict-result-box" class="p-3.5 rounded-2xl bg-pink-50/50 dark:bg-pink-900/10 text-xs text-pink-700 dark:text-pink-300 min-h-[60px] leading-relaxed border border-pink-200/20">
          အဘိဓာန် ရှာဖွေလိုသော ဝေါဟာရကို ရိုက်ထည့်ပြီး ရှာဖွေပါ (သို့မဟုတ် Keyboard Shortcut: <span class="font-bold text-[#E26D82]">Cmd + Shift + D</span> ဖြင့် Native HUD ကို ဖွင့်နိုင်ပါသည်)။
        </div>
      </div>
    </div>

    <!-- Daily Quote Box (Inspirational & Heartwarming) -->
    <div id="quote-box" class="glass-card rounded-2xl p-4 text-xs leading-relaxed text-gray-700 dark:text-pink-200 max-w-xl mx-auto shadow-xs flex items-center justify-between gap-3 border-pink-200/40">
      <div class="text-left min-w-0">
        <i class="ri-double-quotes-l text-lg text-[#E26D82] mr-1"></i>
        <span id="quote-text">ကိုယ့်ကိုယ်ကိုယ် ချစ်မြတ်နိုးခြင်းသည် ဘဝ၏ အကြီးမားဆုံး အလှတရား ဖြစ်သည်။ 🌸</span>
        <span class="block mt-1 text-[11px] font-bold text-pink-400">— ထက် (Htet Official)</span>
      </div>
      <div class="flex items-center space-x-1 shrink-0">
        <button onclick="rotateQuote()" title="နောက်တစ်ပုဒ်" class="w-7 h-7 rounded-lg hover:bg-pink-100/50 dark:hover:bg-pink-900/30 flex items-center justify-center text-pink-400 hover:text-pink-600 cursor-pointer">
          <i class="ri-refresh-line"></i>
        </button>
        <button onclick="copyQuote()" title="ကိုးကားချက် ကူးယူမည်" class="w-7 h-7 rounded-lg hover:bg-pink-100/50 dark:hover:bg-pink-900/30 flex items-center justify-center text-pink-400 hover:text-pink-600 cursor-pointer">
          <i class="ri-file-copy-line"></i>
        </button>
      </div>
    </div>

  </main>

  <!-- Footer -->
  <footer class="w-full max-w-5xl mx-auto px-6 py-4 text-center text-[11px] text-pink-400/80 font-mono flex flex-wrap items-center justify-between gap-2 border-t border-pink-200/30">
    <span>🌸 Crafted with Grace & Intellect • Htet Browser v2.2</span>
    <span>မူပိုင်ခွင့် © ၂၀၂၆ ထက် (Htet Official)</span>
  </footer>

  <script>
    function updateClock() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      document.getElementById('live-time').textContent = timeStr;

      const dateStr = now.toLocaleDateString('my-MM', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
      document.getElementById('live-date').textContent = dateStr;

      const hour = now.getHours();
      let greeting = 'မင်္ဂလာနံနက်ခင်းပါ နှင်းဆီနုနုလေးလို လန်းဆန်းပါစေ 🌸✨';
      if (hour >= 12 && hour < 17) greeting = 'မင်္ဂလာနေ့ခင်းပါ စိတ်ချမ်းသာ ကိုယ်ကျန်းမာရှိပါစေ ☀️🌸';
      else if (hour >= 17 && hour < 21) greeting = 'မင်္ဂလာညနေခင်းပါ သာယာအေးချမ်းသော ညနေခင်းဖြစ်ပါစေ 🌇💖';
      else if (hour >= 21 || hour < 5) greeting = 'မင်္ဂလာညချမ်းပါ ကောင်းမွန်စွာ အနားယူနိုင်ပါစေ 🌙✨';
      document.getElementById('greeting-text').textContent = greeting;
    }
    setInterval(updateClock, 1000);
    updateClock();

    let currentEngine = 'google';
    function setEngine(name) {
      currentEngine = name;
      document.querySelectorAll('.engine-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.classList.add('text-gray-600', 'dark:text-pink-200');
      });
      const activeBtn = document.getElementById('eng-' + name);
      if (activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.classList.remove('text-gray-600', 'dark:text-pink-200');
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

    function switchToolTab(tab) {
      const btnConv = document.getElementById('tool-tab-converter');
      const btnDict = document.getElementById('tool-tab-dictionary');
      const paneConv = document.getElementById('pane-converter');
      const paneDict = document.getElementById('pane-dictionary');

      if (tab === 'converter') {
        btnConv.classList.add('bg-pink-500/15', 'text-[#D45D79]');
        btnConv.classList.remove('text-gray-500');
        btnDict.classList.remove('bg-pink-500/15', 'text-[#D45D79]');
        btnDict.classList.add('text-gray-500');
        paneConv.classList.remove('hidden');
        paneDict.classList.add('hidden');
      } else {
        btnDict.classList.add('bg-pink-500/15', 'text-[#D45D79]');
        btnDict.classList.remove('text-gray-500');
        btnConv.classList.remove('bg-pink-500/15', 'text-[#D45D79]');
        btnConv.classList.add('text-gray-500');
        paneDict.classList.remove('hidden');
        paneConv.classList.add('hidden');
      }
    }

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
        label.textContent = 'ကူးယူပြီးပါပြီ 🌸 ✓';
        setTimeout(() => label.textContent = 'ကူးယူမည်', 2000);
      });
    }

    function searchDictionary() {
      const q = document.getElementById('dict-search-input').value.trim();
      if (!q) return;
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeApp) {
        window.webkit.messageHandlers.nativeApp.postMessage({ action: 'lookup', word: q });
        document.getElementById('dict-result-box').innerHTML = `🌸 <b>"${q}"</b> အား Native Dictionary HUD တွင် ရှာဖွေပေးနေပါသည်...`;
      } else {
        document.getElementById('dict-result-box').innerHTML = `<b>"${q}"</b> ရှာဖွေမှု: <a href="glossary.html" class="text-[#E26D82] underline">ဝေါဟာရ အဘိဓာန် အပြည့်အစုံတွင် ကြည့်ရှုပါ &rarr;</a>`;
      }
    }

    document.getElementById('dict-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchDictionary();
    });

    const QUOTES = [
      "ကိုယ့်ကိုယ်ကိုယ် ချစ်မြတ်နိုးခြင်းသည် ဘဝ၏ အကြီးမားဆုံး အလှတရား ဖြစ်သည်။ 🌸",
      "မိမိကိုယ်ကို ယုံကြည်မှုရှိသော အမျိုးသမီးတစ်ယောက်သည် မည်သည့်အခက်အခဲကိုမဆို ကျော်လွှားနိုင်သည်။ ✨",
      "အသိပညာသည် လူတစ်ဦးအတွက် အဖိုးမဖြတ်နိုင်သော အလှဆင်လက်ဝတ်ရတနာ ဖြစ်သည်။ 💖",
      "လူသားတိုင်း လွတ်လပ်စွာ တွေးခေါ်ခွင့်နှင့် ဂုဏ်သိက္ခာရှိစွာ ရှင်သန်ခွင့် ရှိသည်။ 🌷",
      "အမှန်တရားဆိုတာ ဆေးခါးကြီးလိုပဲ။ ရောဂါပျောက်ချင်ရင် သောက်ရမှာပဲ။ 🌿",
      "အဆိုးမြင်စိတ်နဲ့ ဘယ်တိုင်းပြည်မှ တည်ဆောက်လို့မရဘူး။ စတင်လုပ်ဆောင်ခြင်းကသာ အပြောင်းအလဲကို ဖန်တီးပေးသည်။ 💫",
      "တကယ် အရည်အချင်းရှိတဲ့လူမျိုးက ပါးစပ်နဲ့မကြွားဘူး၊ အလုပ်နဲ့ သက်သေပြတယ်။ 🌺"
    ];
    let quoteIdx = 0;
    function rotateQuote() {
      quoteIdx = (quoteIdx + 1) % QUOTES.length;
      document.getElementById('quote-text').textContent = QUOTES[quoteIdx];
    }
    function copyQuote() {
      const text = document.getElementById('quote-text').textContent;
      navigator.clipboard.writeText(text + ' — ထက် (Htet Official)').then(() => {
        alert('ကိုးကားချက် ကူးယူပြီးပါပြီ 🌸 ✓');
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
        // Enable Passkeys, WebAuthn & Apple/Google Single Sign-On
        config.preferences.setValue(true, forKey: "webAuthenticationEnabled")
        config.preferences.setValue(true, forKey: "isWebAuthenticationEnabled")
        config.preferences.isFraudulentWebsiteWarningEnabled = true

        self.webView = WKWebView(frame: .zero, configuration: config)
        self.webView.autoresizingMask = [.width, .height]
        // Modern Mac Safari standard UA for seamless Google/Apple Passkeys & Login
        self.webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15 HtetBrowser/2.3"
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

struct SavedCredential: Codable {
    let id: String
    let domain: String
    let username: String
    let password: String
    let dateAdded: Date
}

struct SitePermission: Codable {
    let domain: String
    var camera: String
    var microphone: String
    var location: String
}
"""
    with open(os.path.join(SOURCES_DIR, "Models.swift"), "w") as f:
        f.write(models_swift.strip())

    # 3. StorageManager.swift (History & Bookmarks)
    storage_swift = """import Foundation

class StorageManager {
    static let shared = StorageManager()

    private var appSupportDir: URL {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSupport.appendingPathComponent("HtetBrowser")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private var historyFile: URL { appSupportDir.appendingPathComponent("history.json") }
    private var bookmarksFile: URL { appSupportDir.appendingPathComponent("bookmarks.json") }
    private var passwordsFile: URL { appSupportDir.appendingPathComponent("passwords.json") }
    private var permissionsFile: URL { appSupportDir.appendingPathComponent("permissions.json") }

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

    // MARK: - History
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

    // MARK: - Bookmarks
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

    // MARK: - Password Manager Vault
    func saveCredential(domain: String, username: String, password: String) {
        var list = getAllCredentials()
        list.removeAll(where: { $0.domain.lowercased() == domain.lowercased() && $0.username == username })
        let newCred = SavedCredential(id: UUID().uuidString, domain: domain, username: username, password: password, dateAdded: Date())
        list.insert(newCred, at: 0)
        if let data = try? JSONEncoder().encode(list) {
            try? data.write(to: passwordsFile)
        }
    }

    func getAllCredentials() -> [SavedCredential] {
        if let data = try? Data(contentsOf: passwordsFile),
           let list = try? JSONDecoder().decode([SavedCredential].self, from: data) {
            return list
        }
        return []
    }

    func getCredentials(for domain: String) -> [SavedCredential] {
        let clean = domain.lowercased()
        return getAllCredentials().filter {
            let d = $0.domain.lowercased()
            return d == clean || clean.hasSuffix("." + d) || d.hasSuffix("." + clean)
        }
    }

    func deleteCredential(id: String) {
        var list = getAllCredentials()
        list.removeAll(where: { $0.id == id })
        if let data = try? JSONEncoder().encode(list) {
            try? data.write(to: passwordsFile)
        }
    }

    func clearAllCredentials() {
        try? FileManager.default.removeItem(at: passwordsFile)
    }

    // MARK: - Site Permissions
    func getAllSitePermissions() -> [SitePermission] {
        if let data = try? Data(contentsOf: permissionsFile),
           let list = try? JSONDecoder().decode([SitePermission].self, from: data) {
            return list
        }
        return []
    }

    func getSitePermission(domain: String) -> SitePermission {
        let clean = domain.lowercased()
        let all = getAllSitePermissions()
        if let found = all.first(where: { $0.domain.lowercased() == clean }) {
            return found
        }
        let defaultCam = UserDefaults.standard.string(forKey: "HtetPermCamera") ?? "prompt"
        let defaultMic = UserDefaults.standard.string(forKey: "HtetPermMicrophone") ?? "prompt"
        let defaultLoc = UserDefaults.standard.string(forKey: "HtetPermLocation") ?? "prompt"
        return SitePermission(domain: clean, camera: defaultCam, microphone: defaultMic, location: defaultLoc)
    }

    func saveSitePermission(_ perm: SitePermission) {
        var all = getAllSitePermissions()
        all.removeAll(where: { $0.domain.lowercased() == perm.domain.lowercased() })
        all.append(perm)
        if let data = try? JSONEncoder().encode(all) {
            try? data.write(to: permissionsFile)
        }
    }

    func clearAllSitePermissions() {
        try? FileManager.default.removeItem(at: permissionsFile)
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "StorageManager.swift"), "w") as f:
        f.write(storage_swift.strip())

    # 4. SettingsWindowController.swift
    settings_swift = """import Cocoa
import WebKit

class SettingsWindowController: NSWindowController {
    private var segmentedControl: NSSegmentedControl!
    private var tabView: NSTabView!
    private var statusLabel: NSTextField!

    // Tab 0: Appearance
    private var themePopup: NSPopUpButton!
    private var vibrancyCheckbox: NSButton!
    private var fontPopup: NSPopUpButton!
    private var zawgyiAutoCheckbox: NSButton!
    private var soundCheckbox: NSButton!

    // Tab 1: Tabs & Layout
    private var tabLayoutPopup: NSPopUpButton!
    private var tabOverviewCheckbox: NSButton!
    private var tabSleepCheckbox: NSButton!
    private var tabCloseWarnCheckbox: NSButton!
    private var tabHoverPreviewCheckbox: NSButton!

    // Tab 2: Passwords & Passkeys
    private var offerSavePwdCheckbox: NSButton!
    private var autofillPwdCheckbox: NSButton!
    private var passkeyWebAuthnCheckbox: NSButton!
    private var oauthPopupsCheckbox: NSButton!
    private var vaultScrollView: NSScrollView!
    private var vaultStackView: NSStackView!

    // Tab 3: Permissions
    private var permCameraPopup: NSPopUpButton!
    private var permMicPopup: NSPopUpButton!
    private var permLocationPopup: NSPopUpButton!
    private var permNotifsPopup: NSPopUpButton!
    private var permPopupsPopup: NSPopUpButton!

    // Tab 4: Privacy & Shields
    private var privacyShieldCheckbox: NSButton!
    private var dntCheckbox: NSButton!
    private var fingerprintCheckbox: NSButton!
    private var clearOnExitCheckbox: NSButton!

    // Tab 5: System & Search
    private var searchEnginePopup: NSPopUpButton!
    private var userAgentPopup: NSPopUpButton!
    private var hardwareAccelCheckbox: NSButton!
    private var devToolsCheckbox: NSButton!
    private var dataEnginePopup: NSPopUpButton!

    init() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 700, height: 600),
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.title = "ထက် ဘရောက်ဇာ ဆက်တင်များ (Htet Browser Preferences)"
        window.center()
        window.isReleasedWhenClosed = false
        window.orderOut(nil)
        setupUI()
        loadPreferences()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let view = window?.contentView else { return }

        // Top Header
        let headerLabel = NSTextField(frame: NSRect(x: 24, y: 554, width: 652, height: 26))
        headerLabel.isEditable = false
        headerLabel.isBordered = false
        headerLabel.backgroundColor = .clear
        headerLabel.font = NSFont.systemFont(ofSize: 17, weight: .bold)
        headerLabel.stringValue = "🌸 ထက် ဘရောက်ဇာ စနစ်ဆက်တင်များ (Preferences Suite)"
        view.addSubview(headerLabel)

        // Segmented Control Tabs
        let segmentLabels = ["🌸 အသွင်အပြင်", "📑 တက်ဘ်များ", "🔐 စကားဝှက် & Passkey", "🛡️ ခွင့်ပြုချက်များ", "🛡️ လုံခြုံရေး", "⚙️ စနစ်"]
        segmentedControl = NSSegmentedControl(labels: segmentLabels, trackingMode: .selectOne, target: self, action: #selector(tabSegmentChanged))
        segmentedControl.frame = NSRect(x: 24, y: 512, width: 652, height: 30)
        segmentedControl.selectedSegment = 0
        view.addSubview(segmentedControl)

        // Tab View
        tabView = NSTabView(frame: NSRect(x: 20, y: 46, width: 660, height: 456))
        tabView.tabViewType = .noTabsNoBorder

        // Build 6 Panes
        let panes = [buildAppearancePane(), buildTabsPane(), buildPasswordsPane(), buildPermissionsPane(), buildPrivacyPane(), buildSystemPane()]
        for (i, p) in panes.enumerated() {
            let item = NSTabViewItem(identifier: "\\(i)")
            item.view = p
            tabView.addTabViewItem(item)
        }

        view.addSubview(tabView)

        // Status Label at Bottom
        statusLabel = NSTextField(frame: NSRect(x: 24, y: 14, width: 652, height: 22))
        statusLabel.isEditable = false
        statusLabel.isBordered = false
        statusLabel.backgroundColor = .clear
        statusLabel.font = NSFont.systemFont(ofSize: 11, weight: .regular)
        statusLabel.textColor = .secondaryLabelColor
        statusLabel.stringValue = "ထက် ဘရောက်ဇာ v2.3 Luxury Edition • Proudly Made in Myanmar (Apple Silicon Native)"
        view.addSubview(statusLabel)
    }

    @objc func tabSegmentChanged() {
        tabView.selectTabViewItem(at: segmentedControl.selectedSegment)
        if segmentedControl.selectedSegment == 2 {
            reloadVaultList()
        }
    }

    // MARK: - Pane 0: Appearance
    private func buildAppearancePane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "🌸 အသွင်အပြင်နှင့် အရောင်ဒီဇိုင်းများ (Themes & Visuals)"
        pane.addSubview(title)

        // Theme
        let themeLbl = makeLabel(text: "အသွင်အပြင် ရွေးချယ်မှု:", y: 376)
        pane.addSubview(themeLbl)
        themePopup = NSPopUpButton(frame: NSRect(x: 230, y: 372, width: 380, height: 26))
        themePopup.addItems(withTitles: [
            "Sakura Pink 🌸 (ချယ်ရီပန်းရောင် နူးညံ့လှပသော ဒီဇိုင်း)",
            "Lavender Mist 🪻 (လာဗင်ဒါခရမ်းနုရောင် အေးချမ်းသော ဒီဇိုင်း)",
            "Rose Gold ✨ (နှင်းဆီရွှေရောင် ကျက်သရေရှိသော ဒီဇိုင်း)",
            "Clean Light ☀️ (ကြည်လင်သော နေ့ခင်းအလင်းရောင်)",
            "Midnight Dark 🌙 (ညဉ့်နက် အမှောင်ရောင် စနစ်)",
            "System Auto (macOS စနစ်အတိုင်း အလိုအလျောက်)"
        ])
        themePopup.target = self; themePopup.action = #selector(themeChanged)
        pane.addSubview(themePopup)

        // Myanmar Font
        let fontLbl = makeLabel(text: "မြန်မာ စာလုံးဖောင့် စနစ်:", y: 334)
        pane.addSubview(fontLbl)
        fontPopup = NSPopUpButton(frame: NSRect(x: 230, y: 330, width: 380, height: 26))
        fontPopup.addItems(withTitles: [
            "Pyidaungsu (စံချိန်မီ ပြည်ထောင်စု ယူနီကုဒ်)",
            "Noto Sans Myanmar (Google စံချိန်မီ)",
            "Masterpiece Yunghkio (ရုံးသုံး ဖောင့်)",
            "macOS System Default Font"
        ])
        fontPopup.target = self; fontPopup.action = #selector(fontChanged)
        pane.addSubview(fontPopup)

        // Vibrancy Checkbox
        vibrancyCheckbox = NSButton(checkboxWithTitle: "✨ Acrylic Glassmorphism (မှန်ကြည်နောက်ခံ အလှပြုလုပ်ချက် ဖွင့်မည်)", target: self, action: #selector(toggleVibrancy))
        vibrancyCheckbox.frame = NSRect(x: 20, y: 286, width: 600, height: 22)
        pane.addSubview(vibrancyCheckbox)

        // Zawgyi Fix Checkbox
        zawgyiAutoCheckbox = NSButton(checkboxWithTitle: "🇲🇲 ဇော်ဂျီ ဖောင့် အမှားများကို အလိုအလျောက် ယူနီကုဒ်သို့ ပြောင်းပေးမည် (Auto-Zawgyi Fix)", target: self, action: #selector(toggleZawgyiAuto))
        zawgyiAutoCheckbox.frame = NSRect(x: 20, y: 254, width: 600, height: 22)
        pane.addSubview(zawgyiAutoCheckbox)

        // Sound Checkbox
        soundCheckbox = NSButton(checkboxWithTitle: "🔊 နူးညံ့သော UI အသံ အထူးပြုလုပ်ချက်များ ဖွင့်ထားမည် (Gentle Sound Effects)", target: self, action: #selector(toggleSound))
        soundCheckbox.frame = NSRect(x: 20, y: 222, width: 600, height: 22)
        pane.addSubview(soundCheckbox)

        let desc = NSTextField(frame: NSRect(x: 20, y: 150, width: 600, height: 50))
        desc.isEditable = false; desc.isBordered = false; desc.backgroundColor = .clear
        desc.font = NSFont.systemFont(ofSize: 12)
        desc.textColor = .secondaryLabelColor
        desc.stringValue = "ထက် ဘရောက်ဇာသည် မြန်မာစာ ယူနီကုဒ် စာလုံးပေါင်းများကို စံချိန်မီ ပြသပေးနိုင်ပြီး ဇော်ဂျီဖြင့် ရေးသားထားသော ဝက်ဘ်ဆိုက်များကိုပါ အလိုအလျောက် မှန်ကန်စွာ ပြုပြင်ပြသပေးနိုင်ပါသည်။"
        pane.addSubview(desc)

        return pane
    }

    // MARK: - Pane 1: Tabs & Layout
    private func buildTabsPane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "📑 တက်ဘ်များနှင့် အသွင်အပြင် ဘားများ (Tabs & Sidebar)"
        pane.addSubview(title)

        let layoutLbl = makeLabel(text: "တက်ဘ် ပြသမှု ပုံစံ (Tab Layout):", y: 376)
        pane.addSubview(layoutLbl)
        tabLayoutPopup = NSPopUpButton(frame: NSRect(x: 230, y: 372, width: 380, height: 26))
        tabLayoutPopup.addItems(withTitles: [
            "Vertical Sidebar (Arc / Edge စတိုင် ဘယ်ဘက်ဒေါင်လိုက် တက်ဘ်)",
            "Horizontal Compact (အလျားလိုက် ၃၀px ကျစ်လျစ်သော တက်ဘ်ဘား)"
        ])
        tabLayoutPopup.target = self; tabLayoutPopup.action = #selector(tabLayoutChanged)
        pane.addSubview(tabLayoutPopup)

        tabOverviewCheckbox = NSButton(checkboxWithTitle: "📑 တက်ဘ်အားလုံးကို ဇယားကွက် HUD ဖြင့် ရှာဖွေကြည့်ရှုခွင့် ဖွင့်မည် (Cmd+Shift+A)", target: self, action: #selector(toggleTabOverview))
        tabOverviewCheckbox.frame = NSRect(x: 20, y: 326, width: 600, height: 22)
        pane.addSubview(tabOverviewCheckbox)

        tabSleepCheckbox = NSButton(checkboxWithTitle: "💤 ၁၅ မိနစ် အသုံးမပြုသော Background တက်ဘ်များ၏ RAM ကို အိပ်စက်ခိုင်းမည် (Memory Saver)", target: self, action: #selector(toggleTabSleep))
        tabSleepCheckbox.frame = NSRect(x: 20, y: 294, width: 600, height: 22)
        pane.addSubview(tabSleepCheckbox)

        tabCloseWarnCheckbox = NSButton(checkboxWithTitle: "⚠️ တက်ဘ်များစွာ တစ်ပြိုင်နက် ပိတ်ပါက အတည်ပြုချက် မေးမြန်းမည် (Confirm on multi-tab close)", target: self, action: #selector(toggleTabCloseWarn))
        tabCloseWarnCheckbox.frame = NSRect(x: 20, y: 262, width: 600, height: 22)
        pane.addSubview(tabCloseWarnCheckbox)

        tabHoverPreviewCheckbox = NSButton(checkboxWithTitle: "🔍 တက်ဘ်ပေါ် mouse တင်ပါက စာမျက်နှာ ခေါင်းစဉ် အစမ်းပြသမည် (Tab hover preview)", target: self, action: #selector(toggleTabHoverPreview))
        tabHoverPreviewCheckbox.frame = NSRect(x: 20, y: 230, width: 600, height: 22)
        pane.addSubview(tabHoverPreviewCheckbox)

        let shortcutTip = NSTextField(frame: NSRect(x: 20, y: 160, width: 600, height: 50))
        shortcutTip.isEditable = false; shortcutTip.isBordered = false; shortcutTip.backgroundColor = .clear
        shortcutTip.font = NSFont.systemFont(ofSize: 12)
        shortcutTip.textColor = .secondaryLabelColor
        shortcutTip.stringValue = [
            "💡 အသုံးဝင်သော လက်တိုခလုတ်များ:",
            "• Cmd+Shift+V: ဒေါင်လိုက် / အလျားလိုက် တက်ဘ်စနစ် အမြန်ပြောင်းလဲခြင်း",
            "• Cmd+Shift+A: တက်ဘ်အားလုံးကို ဇယားကွက်ဖြင့် ရှာဖွေရွေးချယ်ခြင်း",
            "• Cmd+1..9: တက်ဘ်များသို့ ချက်ချင်း ကူးပြောင်းခြင်း"
        ].joined(separator: "\\n")
        pane.addSubview(shortcutTip)

        return pane
    }

    // MARK: - Pane 2: Passwords & Passkeys
    private func buildPasswordsPane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "🔐 စကားဝှက်များနှင့် Passkey လုံခြုံရေး (Passwords & Passkeys)"
        pane.addSubview(title)

        offerSavePwdCheckbox = NSButton(checkboxWithTitle: "🔐 ဝက်ဘ်ဆိုက်များတွင် စကားဝှက် ရိုက်ထည့်ပါက သိမ်းဆည်းရန် မေးမြန်းမည် (Offer to save passwords)", target: self, action: #selector(toggleOfferSavePwd))
        offerSavePwdCheckbox.frame = NSRect(x: 20, y: 384, width: 600, height: 22)
        pane.addSubview(offerSavePwdCheckbox)

        autofillPwdCheckbox = NSButton(checkboxWithTitle: "✨ သိမ်းဆည်းထားသော အကောင့်နှင့် စကားဝှက်များကို အလိုအလျောက် ဖြည့်စွက်ပေးမည် (Auto-fill credentials)", target: self, action: #selector(toggleAutofillPwd))
        autofillPwdCheckbox.frame = NSRect(x: 20, y: 356, width: 600, height: 22)
        pane.addSubview(autofillPwdCheckbox)

        passkeyWebAuthnCheckbox = NSButton(checkboxWithTitle: "🔑 Apple Passkey & Google Passkey (Touch ID / FIDO2) စနစ် အပြည့်အဝ အသုံးပြုမည်", target: self, action: #selector(togglePasskeys))
        passkeyWebAuthnCheckbox.frame = NSRect(x: 20, y: 328, width: 600, height: 22)
        pane.addSubview(passkeyWebAuthnCheckbox)

        oauthPopupsCheckbox = NSButton(checkboxWithTitle: "🌐 Google & Apple Sign-In Popups ပြတင်းပေါက်များကို အလိုအလျောက် ခွင့်ပြုမည်", target: self, action: #selector(toggleOAuthPopups))
        oauthPopupsCheckbox.frame = NSRect(x: 20, y: 300, width: 600, height: 22)
        pane.addSubview(oauthPopupsCheckbox)

        // Vault Subtitle & Clear All Button
        let vaultTitle = NSTextField(frame: NSRect(x: 20, y: 266, width: 400, height: 20))
        vaultTitle.isEditable = false; vaultTitle.isBordered = false; vaultTitle.backgroundColor = .clear
        vaultTitle.font = NSFont.systemFont(ofSize: 13, weight: .bold)
        vaultTitle.stringValue = "📁 သိမ်းဆည်းထားသော စကားဝှက်များ (Saved Passwords Vault)"
        pane.addSubview(vaultTitle)

        let clearVaultBtn = NSButton(frame: NSRect(x: 480, y: 262, width: 150, height: 26))
        clearVaultBtn.title = "🗑 စကားဝှက်အားလုံးဖျက်"
        clearVaultBtn.bezelStyle = .rounded
        clearVaultBtn.target = self; clearVaultBtn.action = #selector(clearAllPasswords)
        pane.addSubview(clearVaultBtn)

        // Vault Scroll View
        vaultScrollView = NSScrollView(frame: NSRect(x: 20, y: 16, width: 620, height: 240))
        vaultScrollView.hasVerticalScroller = true
        vaultScrollView.borderType = .bezelBorder

        vaultStackView = NSStackView(frame: NSRect(x: 0, y: 0, width: 600, height: 240))
        vaultStackView.orientation = .vertical
        vaultStackView.alignment = .leading
        vaultStackView.spacing = 8
        vaultStackView.edgeInsets = NSEdgeInsets(top: 8, left: 10, bottom: 8, right: 10)

        vaultScrollView.documentView = vaultStackView
        pane.addSubview(vaultScrollView)

        return pane
    }

    private func reloadVaultList() {
        guard let stack = vaultStackView else { return }
        stack.subviews.forEach { $0.removeFromSuperview() }

        let creds = StorageManager.shared.getAllCredentials()
        if creds.isEmpty {
            let emptyLabel = NSTextField(labelWithString: "သိမ်းဆည်းထားသော စကားဝှက် မရှိသေးပါ။ ဝက်ဘ်ဆိုက်များသို့ Login ဝင်သည့်အခါ သိမ်းဆည်းနိုင်ပါသည်။")
            emptyLabel.textColor = .secondaryLabelColor
            emptyLabel.font = NSFont.systemFont(ofSize: 12)
            stack.addArrangedSubview(emptyLabel)
            return
        }

        for cred in creds {
            let row = NSView(frame: NSRect(x: 0, y: 0, width: 590, height: 32))

            let siteIcon = NSTextField(labelWithString: "🌐")
            siteIcon.frame = NSRect(x: 0, y: 6, width: 22, height: 20)
            row.addSubview(siteIcon)

            let domainLbl = NSTextField(labelWithString: cred.domain)
            domainLbl.frame = NSRect(x: 26, y: 6, width: 160, height: 20)
            domainLbl.font = NSFont.systemFont(ofSize: 12, weight: .bold)
            row.addSubview(domainLbl)

            let userLbl = NSTextField(labelWithString: cred.username.isEmpty ? "(အမည်မရှိ)" : cred.username)
            userLbl.frame = NSRect(x: 194, y: 6, width: 170, height: 20)
            userLbl.font = NSFont.systemFont(ofSize: 12)
            userLbl.textColor = .secondaryLabelColor
            row.addSubview(userLbl)

            let pwdField = NSSecureTextField(frame: NSRect(x: 370, y: 5, width: 120, height: 22))
            pwdField.stringValue = cred.password
            pwdField.isEditable = false
            pwdField.isBordered = false
            pwdField.backgroundColor = .clear
            row.addSubview(pwdField)

            let delBtn = NSButton(frame: NSRect(x: 500, y: 3, width: 70, height: 24))
            delBtn.title = "ဖျက်မည် 🗑"
            delBtn.bezelStyle = .rounded
            delBtn.identifier = NSUserInterfaceItemIdentifier(cred.id)
            delBtn.target = self; delBtn.action = #selector(deleteSinglePassword(_:))
            row.addSubview(delBtn)

            stack.addArrangedSubview(row)
        }
    }

    @objc func deleteSinglePassword(_ sender: NSButton) {
        guard let id = sender.identifier?.rawValue else { return }
        StorageManager.shared.deleteCredential(id: id)
        reloadVaultList()
        statusLabel.stringValue = "✓ ရွေးချယ်ထားသော စကားဝှက်ကို ဖျက်ပြီးပါပြီ"
    }

    @objc func clearAllPasswords() {
        let alert = NSAlert()
        alert.messageText = "စကားဝှက် အားလုံး ဖျက်မည်လား?"
        alert.informativeText = "သိမ်းဆည်းထားသော အကောင့်နှင့် စကားဝှက်များ အားလုံးကို ဖျက်ပစ်ပါမည်။"
        alert.addButton(withTitle: "ဖျက်မည် (Delete)")
        alert.addButton(withTitle: "မဖျက်ပါ (Cancel)")
        if alert.runModal() == .alertFirstButtonReturn {
            StorageManager.shared.clearAllCredentials()
            reloadVaultList()
            statusLabel.stringValue = "✓ သိမ်းဆည်းထားသော စကားဝှက် အားလုံးကို ရှင်းလင်းပြီးပါပြီ"
        }
    }

    // MARK: - Pane 3: Permissions
    private func buildPermissionsPane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "🛡️ ဝက်ဘ်ဆိုက် ခွင့်ပြုချက်များ စီမံခန့်ခွဲမှု (Site Permissions)"
        pane.addSubview(title)

        // Camera
        let camLbl = makeLabel(text: "📷 ကင်မရာ အသုံးပြုခွင့် (Camera Access):", y: 370)
        pane.addSubview(camLbl)
        permCameraPopup = makePermissionPopup(y: 366, action: #selector(permCameraChanged))
        pane.addSubview(permCameraPopup)

        // Microphone
        let micLbl = makeLabel(text: "🎙️ မိုက်ခရိုဖုန်း အသုံးပြုခွင့် (Microphone):", y: 326)
        pane.addSubview(micLbl)
        permMicPopup = makePermissionPopup(y: 322, action: #selector(permMicChanged))
        pane.addSubview(permMicPopup)

        // Location
        let locLbl = makeLabel(text: "📍 တည်နေရာ အသုံးပြုခွင့် (Location / GPS):", y: 282)
        pane.addSubview(locLbl)
        permLocationPopup = makePermissionPopup(y: 278, action: #selector(permLocationChanged))
        pane.addSubview(permLocationPopup)

        // Notifications
        let notifLbl = makeLabel(text: "🔔 ဝက်ဘ်ဆိုက် အသိပေးချက်များ (Notifications):", y: 238)
        pane.addSubview(notifLbl)
        permNotifsPopup = NSPopUpButton(frame: NSRect(x: 260, y: 234, width: 350, height: 26))
        permNotifsPopup.addItems(withTitles: ["အမြဲ မေးမြန်းမည် (Always Ask)", "အမြဲ ခွင့်ပြုမည် (Always Allow)", "အမြဲ ပိတ်ပင်မည် (Block All)"])
        permNotifsPopup.target = self; permNotifsPopup.action = #selector(permNotifsChanged)
        pane.addSubview(permNotifsPopup)

        // Popups
        let popLbl = makeLabel(text: "🪟 ပေါ့ပ်အပ် ပြတင်းပေါက်များ (Pop-up Windows):", y: 194)
        pane.addSubview(popLbl)
        permPopupsPopup = NSPopUpButton(frame: NSRect(x: 260, y: 190, width: 350, height: 26))
        permPopupsPopup.addItems(withTitles: [
            "Google/Apple Sign-In သာ ခွင့်ပြုမည် (Allow Sign-In Only)",
            "ပေါ့ပ်အပ် အားလုံး ခွင့်ပြုမည် (Allow All)",
            "ပေါ့ပ်အပ် အားလုံး ပိတ်ပင်မည် (Block All)"
        ])
        permPopupsPopup.target = self; permPopupsPopup.action = #selector(permPopupsChanged)
        pane.addSubview(permPopupsPopup)

        // Reset Permissions Button
        let resetPermsBtn = NSButton(frame: NSRect(x: 20, y: 130, width: 280, height: 32))
        resetPermsBtn.title = "🔄 ဝက်ဘ်ဆိုက် ခွင့်ပြုချက်များ မူလအတိုင်း ပြန်သတ်မှတ်မည်"
        resetPermsBtn.bezelStyle = .rounded
        resetPermsBtn.target = self; resetPermsBtn.action = #selector(resetAllPermissions)
        pane.addSubview(resetPermsBtn)

        let desc = NSTextField(frame: NSRect(x: 20, y: 60, width: 600, height: 50))
        desc.isEditable = false; desc.isBordered = false; desc.backgroundColor = .clear
        desc.font = NSFont.systemFont(ofSize: 12)
        desc.textColor = .secondaryLabelColor
        desc.stringValue = "ဝက်ဘ်ဆိုက်များက ကင်မရာ၊ မိုက်ခရိုဖုန်းနှင့် တည်နေရာ အသုံးပြုလိုပါက စနစ်က သင့်ထံ အတည်ပြုချက် ဦးစွာ တောင်းခံမည် ဖြစ်ပြီး လုံခြုံစွာ ထိန်းချုပ်နိုင်ပါသည်။"
        pane.addSubview(desc)

        return pane
    }

    private func makePermissionPopup(y: CGFloat, action: Selector) -> NSPopUpButton {
        let popup = NSPopUpButton(frame: NSRect(x: 260, y: y, width: 350, height: 26))
        popup.addItems(withTitles: ["အမြဲ မေးမြန်းမည် (Always Ask)", "အမြဲ ခွင့်ပြုမည် (Always Allow)", "အမြဲ ပိတ်ပင်မည် (Block All)"])
        popup.target = self; popup.action = action
        return popup
    }

    // MARK: - Pane 4: Privacy & Shields
    private func buildPrivacyPane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "🛡️ လုံခြုံရေး ဒိုင်းကာနှင့် ကိုယ်ရေးကာကွယ်မှု (Privacy & Shields)"
        pane.addSubview(title)

        privacyShieldCheckbox = NSButton(checkboxWithTitle: "🛡️ Htet Privacy Shield (ကြော်ငြာများနှင့် အွန်လိုင်း Tracker များကို အလိုအလျောက် ပိတ်ပင်မည်)", target: self, action: #selector(togglePrivacyShield))
        privacyShieldCheckbox.frame = NSRect(x: 20, y: 376, width: 600, height: 22)
        pane.addSubview(privacyShieldCheckbox)

        dntCheckbox = NSButton(checkboxWithTitle: "🚫 Do Not Track (ဝက်ဘ်ဆိုက်များ ခြေရာခံခြင်း မပြုရန် DNT တောင်းဆိုချက် ပေးပို့မည်)", target: self, action: #selector(toggleDNT))
        dntCheckbox.frame = NSRect(x: 20, y: 344, width: 600, height: 22)
        pane.addSubview(dntCheckbox)

        fingerprintCheckbox = NSButton(checkboxWithTitle: "🎭 Fingerprint Protection (Canvas & Audio စက်ပစ္စည်း ခြေရာခံမှုများမှ ကာကွယ်မည်)", target: self, action: #selector(toggleFingerprint))
        fingerprintCheckbox.frame = NSRect(x: 20, y: 312, width: 600, height: 22)
        pane.addSubview(fingerprintCheckbox)

        clearOnExitCheckbox = NSButton(checkboxWithTitle: "🧹 ဘရောက်ဇာ ပိတ်သည့်အခါ Cookies နှင့် Cache များကို အလိုအလျောက် ရှင်းထုတ်မည်", target: self, action: #selector(toggleClearOnExit))
        clearOnExitCheckbox.frame = NSRect(x: 20, y: 280, width: 600, height: 22)
        pane.addSubview(clearOnExitCheckbox)

        // Clear buttons
        let clearDataBtn = NSButton(frame: NSRect(x: 20, y: 220, width: 280, height: 32))
        clearDataBtn.title = "🗑 Browser Cache & Cookies အားလုံး ရှင်းမည်"
        clearDataBtn.bezelStyle = .rounded
        clearDataBtn.target = self; clearDataBtn.action = #selector(clearAllData)
        pane.addSubview(clearDataBtn)

        let clearHistBtn = NSButton(frame: NSRect(x: 310, y: 220, width: 280, height: 32))
        clearHistBtn.title = "🕒 ကြည့်ရှုမှု မှတ်တမ်း (History) အားလုံး ရှင်းမည်"
        clearHistBtn.bezelStyle = .rounded
        clearHistBtn.target = self; clearHistBtn.action = #selector(clearHistoryOnly)
        pane.addSubview(clearHistBtn)

        return pane
    }

    // MARK: - Pane 5: System & Search
    private func buildSystemPane() -> NSView {
        let pane = NSView(frame: NSRect(x: 0, y: 0, width: 660, height: 456))

        let title = NSTextField(frame: NSRect(x: 20, y: 416, width: 620, height: 24))
        title.isEditable = false; title.isBordered = false; title.backgroundColor = .clear
        title.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        title.stringValue = "⚙️ ရှာဖွေရေးနှင့် အဆင့်မြင့် စနစ်ဆက်တင်များ (System & Search)"
        pane.addSubview(title)

        // Search Engine
        let searchLbl = makeLabel(text: "ရှာဖွေရေး အင်ဂျင် (Search Engine):", y: 376)
        pane.addSubview(searchLbl)
        searchEnginePopup = NSPopUpButton(frame: NSRect(x: 240, y: 372, width: 370, height: 26))
        searchEnginePopup.addItems(withTitles: ["Google (Default)", "DuckDuckGo", "Bing", "Wikipedia", "Htet Search (ထက် ရှာဖွေရေး)"])
        searchEnginePopup.target = self; searchEnginePopup.action = #selector(searchEngineChanged)
        pane.addSubview(searchEnginePopup)

        // User Agent
        let uaLbl = makeLabel(text: "ဝက်ဘ်ဆိုက် ချိတ်ဆက်မှု ပုံစံ (User-Agent):", y: 334)
        pane.addSubview(uaLbl)
        userAgentPopup = NSPopUpButton(frame: NSRect(x: 240, y: 330, width: 370, height: 26))
        userAgentPopup.addItems(withTitles: [
            "Mac Safari 17 (Recommended for Passkeys & Google)",
            "Google Chrome Compatible",
            "Custom Htet Luxury Engine"
        ])
        userAgentPopup.target = self; userAgentPopup.action = #selector(userAgentChanged)
        pane.addSubview(userAgentPopup)

        // Data Engine Source
        let engineLbl = makeLabel(text: "သုတေသန ဒေတာရင်းမြစ်:", y: 292)
        pane.addSubview(engineLbl)
        dataEnginePopup = NSPopUpButton(frame: NSRect(x: 240, y: 288, width: 370, height: 26))
        dataEnginePopup.addItems(withTitles: ["Live Edge (Cloudflare High-Speed CDN)", "100% Offline Local Engine"])
        dataEnginePopup.target = self; dataEnginePopup.action = #selector(engineChanged)
        pane.addSubview(dataEnginePopup)

        // Hardware Accel
        hardwareAccelCheckbox = NSButton(checkboxWithTitle: "⚡ Metal & WebGL Hardware Acceleration အသုံးပြုမည် (အလွန်မြန်ဆန်ချောမွေ့မှု)", target: self, action: #selector(toggleHardwareAccel))
        hardwareAccelCheckbox.frame = NSRect(x: 20, y: 244, width: 600, height: 22)
        pane.addSubview(hardwareAccelCheckbox)

        // Developer Tools
        devToolsCheckbox = NSButton(checkboxWithTitle: "🛠️ Web Inspector (Inspect Element) စစ်ဆေးရေးကိရိယာ ဖွင့်ထားမည် (Opt+Cmd+I)", target: self, action: #selector(toggleDevTools))
        devToolsCheckbox.frame = NSRect(x: 20, y: 212, width: 600, height: 22)
        pane.addSubview(devToolsCheckbox)

        // Factory Reset
        let resetBtn = NSButton(frame: NSRect(x: 20, y: 140, width: 300, height: 32))
        resetBtn.title = "⚠️ ဆက်တင်များ အားလုံးကို မူလအတိုင်း ပြန်သတ်မှတ်မည်"
        resetBtn.bezelStyle = .rounded
        resetBtn.target = self; resetBtn.action = #selector(factoryReset)
        pane.addSubview(resetBtn)

        return pane
    }

    private func makeLabel(text: String, y: CGFloat) -> NSTextField {
        let lbl = NSTextField(frame: NSRect(x: 20, y: y, width: 230, height: 20))
        lbl.isEditable = false; lbl.isBordered = false; lbl.backgroundColor = .clear
        lbl.font = NSFont.systemFont(ofSize: 13)
        lbl.stringValue = text
        return lbl
    }

    // MARK: - Preferences Storage
    private func loadPreferences() {
        let def = UserDefaults.standard

        // Appearance
        let theme = def.string(forKey: "HtetAppTheme") ?? "sakura"
        if theme == "lavender" { themePopup.selectItem(at: 1) }
        else if theme == "rosegold" { themePopup.selectItem(at: 2) }
        else if theme == "light" { themePopup.selectItem(at: 3) }
        else if theme == "dark" { themePopup.selectItem(at: 4) }
        else if theme == "auto" { themePopup.selectItem(at: 5) }
        else { themePopup.selectItem(at: 0) }

        fontPopup.selectItem(at: def.integer(forKey: "HtetFontIndex"))
        vibrancyCheckbox.state = (def.object(forKey: "HtetVibrancy") as? Bool ?? true) ? .on : .off
        zawgyiAutoCheckbox.state = (def.object(forKey: "HtetAutoZawgyi") as? Bool ?? true) ? .on : .off
        soundCheckbox.state = (def.object(forKey: "HtetSoundEnabled") as? Bool ?? true) ? .on : .off

        // Tabs
        let layout = def.string(forKey: "HtetTabLayout") ?? "vertical"
        tabLayoutPopup.selectItem(at: layout == "horizontal" ? 1 : 0)
        tabOverviewCheckbox.state = (def.object(forKey: "HtetTabOverview") as? Bool ?? true) ? .on : .off
        tabSleepCheckbox.state = (def.object(forKey: "HtetTabSleep") as? Bool ?? true) ? .on : .off
        tabCloseWarnCheckbox.state = (def.object(forKey: "HtetTabCloseWarn") as? Bool ?? true) ? .on : .off
        tabHoverPreviewCheckbox.state = (def.object(forKey: "HtetTabHoverPreview") as? Bool ?? true) ? .on : .off

        // Passwords & Passkeys
        offerSavePwdCheckbox.state = (def.object(forKey: "HtetOfferSavePasswords") as? Bool ?? true) ? .on : .off
        autofillPwdCheckbox.state = (def.object(forKey: "HtetAutoFillPasswords") as? Bool ?? true) ? .on : .off
        passkeyWebAuthnCheckbox.state = (def.object(forKey: "HtetPasskeysEnabled") as? Bool ?? true) ? .on : .off
        oauthPopupsCheckbox.state = (def.object(forKey: "HtetOAuthPopupsEnabled") as? Bool ?? true) ? .on : .off

        // Permissions
        selectPopup(permCameraPopup, val: def.string(forKey: "HtetPermCamera") ?? "prompt")
        selectPopup(permMicPopup, val: def.string(forKey: "HtetPermMicrophone") ?? "prompt")
        selectPopup(permLocationPopup, val: def.string(forKey: "HtetPermLocation") ?? "prompt")
        selectPopup(permNotifsPopup, val: def.string(forKey: "HtetPermNotifs") ?? "prompt")
        let pop = def.string(forKey: "HtetPermPopups") ?? "allow_signin"
        permPopupsPopup.selectItem(at: pop == "allow_all" ? 1 : (pop == "block_all" ? 2 : 0))

        // Privacy
        privacyShieldCheckbox.state = (def.object(forKey: "HtetPrivacyShield") as? Bool ?? true) ? .on : .off
        dntCheckbox.state = (def.object(forKey: "HtetDoNotTrack") as? Bool ?? true) ? .on : .off
        fingerprintCheckbox.state = (def.object(forKey: "HtetFingerprintProtection") as? Bool ?? true) ? .on : .off
        clearOnExitCheckbox.state = (def.object(forKey: "HtetClearOnExit") as? Bool ?? false) ? .on : .off

        // System
        let search = def.string(forKey: "HtetSearchEngine") ?? "google"
        if search == "duckduckgo" { searchEnginePopup.selectItem(at: 1) }
        else if search == "bing" { searchEnginePopup.selectItem(at: 2) }
        else if search == "wikipedia" { searchEnginePopup.selectItem(at: 3) }
        else if search == "htet" { searchEnginePopup.selectItem(at: 4) }
        else { searchEnginePopup.selectItem(at: 0) }

        userAgentPopup.selectItem(at: def.integer(forKey: "HtetUAIndex"))
        let isOffline = (NSApp.delegate as? AppDelegate)?.isOfflineMode ?? false
        dataEnginePopup.selectItem(at: isOffline ? 1 : 0)

        hardwareAccelCheckbox.state = (def.object(forKey: "HtetHardwareAccel") as? Bool ?? true) ? .on : .off
        devToolsCheckbox.state = (def.object(forKey: "HtetDevTools") as? Bool ?? true) ? .on : .off
    }

    private func selectPopup(_ popup: NSPopUpButton, val: String) {
        if val == "allow" { popup.selectItem(at: 1) }
        else if val == "deny" { popup.selectItem(at: 2) }
        else { popup.selectItem(at: 0) }
    }

    // MARK: - Actions
    @objc func themeChanged() {
        let idx = themePopup.indexOfSelectedItem
        let map = ["sakura", "lavender", "rosegold", "light", "dark", "auto"]
        let val = (idx >= 0 && idx < map.count) ? map[idx] : "sakura"
        UserDefaults.standard.set(val, forKey: "HtetAppTheme")
        (NSApp.delegate as? AppDelegate)?.applyTheme(val)
        statusLabel.stringValue = "✓ အရောင်ဒီဇိုင်း: \\(themePopup.titleOfSelectedItem ?? \"\") သို့ ပြောင်းလဲပြီးပါပြီ"
    }

    @objc func fontChanged() {
        UserDefaults.standard.set(fontPopup.indexOfSelectedItem, forKey: "HtetFontIndex")
        statusLabel.stringValue = "✓ မြန်မာဖောင့်စနစ် သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func toggleVibrancy() {
        UserDefaults.standard.set(vibrancyCheckbox.state == .on, forKey: "HtetVibrancy")
    }

    @objc func toggleZawgyiAuto() {
        UserDefaults.standard.set(zawgyiAutoCheckbox.state == .on, forKey: "HtetAutoZawgyi")
    }

    @objc func toggleSound() {
        let on = soundCheckbox.state == .on
        UserDefaults.standard.set(on, forKey: "HtetSoundEnabled")
        if on { NSSound(named: "Pop")?.play() }
    }

    @objc func tabLayoutChanged() {
        let val = tabLayoutPopup.indexOfSelectedItem == 1 ? "horizontal" : "vertical"
        UserDefaults.standard.set(val, forKey: "HtetTabLayout")
        (NSApp.delegate as? AppDelegate)?.mainWindowController?.setTabLayout(isVertical: val == "vertical")
        statusLabel.stringValue = "✓ တက်ဘ်ပြသမှု: \\(tabLayoutPopup.titleOfSelectedItem ?? \"\") သို့ ပြောင်းလဲပြီးပါပြီ"
    }

    @objc func toggleTabOverview() { UserDefaults.standard.set(tabOverviewCheckbox.state == .on, forKey: "HtetTabOverview") }
    @objc func toggleTabSleep() { UserDefaults.standard.set(tabSleepCheckbox.state == .on, forKey: "HtetTabSleep") }
    @objc func toggleTabCloseWarn() { UserDefaults.standard.set(tabCloseWarnCheckbox.state == .on, forKey: "HtetTabCloseWarn") }
    @objc func toggleTabHoverPreview() { UserDefaults.standard.set(tabHoverPreviewCheckbox.state == .on, forKey: "HtetTabHoverPreview") }

    @objc func toggleOfferSavePwd() { UserDefaults.standard.set(offerSavePwdCheckbox.state == .on, forKey: "HtetOfferSavePasswords") }
    @objc func toggleAutofillPwd() { UserDefaults.standard.set(autofillPwdCheckbox.state == .on, forKey: "HtetAutoFillPasswords") }
    @objc func togglePasskeys() { UserDefaults.standard.set(passkeyWebAuthnCheckbox.state == .on, forKey: "HtetPasskeysEnabled") }
    @objc func toggleOAuthPopups() { UserDefaults.standard.set(oauthPopupsCheckbox.state == .on, forKey: "HtetOAuthPopupsEnabled") }

    @objc func permCameraChanged() { savePerm(permCameraPopup, key: "HtetPermCamera") }
    @objc func permMicChanged() { savePerm(permMicPopup, key: "HtetPermMicrophone") }
    @objc func permLocationChanged() { savePerm(permLocationPopup, key: "HtetPermLocation") }
    @objc func permNotifsChanged() { savePerm(permNotifsPopup, key: "HtetPermNotifs") }
    @objc func permPopupsChanged() {
        let idx = permPopupsPopup.indexOfSelectedItem
        let val = idx == 1 ? "allow_all" : (idx == 2 ? "block_all" : "allow_signin")
        UserDefaults.standard.set(val, forKey: "HtetPermPopups")
    }

    private func savePerm(_ popup: NSPopUpButton, key: String) {
        let idx = popup.indexOfSelectedItem
        let val = idx == 1 ? "allow" : (idx == 2 ? "deny" : "prompt")
        UserDefaults.standard.set(val, forKey: key)
        statusLabel.stringValue = "✓ ဝက်ဘ်ဆိုက် ခွင့်ပြုချက် သိမ်းဆည်းပြီးပါပြီ"
    }

    @objc func resetAllPermissions() {
        StorageManager.shared.clearAllSitePermissions()
        statusLabel.stringValue = "✓ ဝက်ဘ်ဆိုက် ခွင့်ပြုချက် မှတ်တမ်းအားလုံး ပြန်သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func togglePrivacyShield() {
        UserDefaults.standard.set(privacyShieldCheckbox.state == .on, forKey: "HtetPrivacyShield")
        statusLabel.stringValue = privacyShieldCheckbox.state == .on ? "✓ Htet Privacy Shield ဖွင့်ထားပါသည်" : "⚠️ Privacy Shield ပိတ်ထားပါသည်"
    }

    @objc func toggleDNT() { UserDefaults.standard.set(dntCheckbox.state == .on, forKey: "HtetDoNotTrack") }
    @objc func toggleFingerprint() { UserDefaults.standard.set(fingerprintCheckbox.state == .on, forKey: "HtetFingerprintProtection") }
    @objc func toggleClearOnExit() { UserDefaults.standard.set(clearOnExitCheckbox.state == .on, forKey: "HtetClearOnExit") }

    @objc func searchEngineChanged() {
        let idx = searchEnginePopup.indexOfSelectedItem
        let map = ["google", "duckduckgo", "bing", "wikipedia", "htet"]
        let s = (idx >= 0 && idx < map.count) ? map[idx] : "google"
        UserDefaults.standard.set(s, forKey: "HtetSearchEngine")
        statusLabel.stringValue = "✓ ရှာဖွေရေး အင်ဂျင်: \\(searchEnginePopup.titleOfSelectedItem ?? \"\") သို့ သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func userAgentChanged() {
        UserDefaults.standard.set(userAgentPopup.indexOfSelectedItem, forKey: "HtetUAIndex")
        statusLabel.stringValue = "✓ User-Agent ပုံစံ သတ်မှတ်ပြီးပါပြီ"
    }

    @objc func engineChanged() {
        let isOffline = dataEnginePopup.indexOfSelectedItem == 1
        (NSApp.delegate as? AppDelegate)?.setOfflineMode(isOffline)
        statusLabel.stringValue = isOffline ? "✓ 100% Offline Engine သို့ ပြောင်းထားပါသည်" : "✓ Live Edge (Cloudflare CDN) သို့ ပြောင်းထားပါသည်"
    }

    @objc func toggleHardwareAccel() { UserDefaults.standard.set(hardwareAccelCheckbox.state == .on, forKey: "HtetHardwareAccel") }
    @objc func toggleDevTools() { UserDefaults.standard.set(devToolsCheckbox.state == .on, forKey: "HtetDevTools") }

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

    @objc func factoryReset() {
        let alert = NSAlert()
        alert.messageText = "ဆက်တင်များ အားလုံး ပြန်သတ်မှတ်မည်လား?"
        alert.informativeText = "ထက် ဘရောက်ဇာ၏ စနစ်ဆက်တင်များ အားလုံးကို မူလစက်ရုံထုတ် အတိုင်း ပြန်လည်ထားရှိပါမည်။"
        alert.addButton(withTitle: "သတ်မှတ်မည် (Reset)")
        alert.addButton(withTitle: "မလုပ်ပါ (Cancel)")
        if alert.runModal() == .alertFirstButtonReturn {
            if let bundleID = Bundle.main.bundleIdentifier {
                UserDefaults.standard.removePersistentDomain(forName: bundleID)
            }
            loadPreferences()
            statusLabel.stringValue = "✓ ဆက်တင်များ အားလုံး မူလအတိုင်း ပြန်လည်သတ်မှတ်ပြီးပါပြီ"
        }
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
        (NSApp.delegate as? AppDelegate)?.mainWindowController?.openUrlInActiveTab(item.url)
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

    # 7.1 TabOverviewController.swift (All Open Tabs Grid Overview)
    tab_overview_code = """import Cocoa

class TabOverviewController: NSWindowController, NSSearchFieldDelegate {
    weak var mainWindowController: MainWindowController?
    private var searchField: NSSearchField!
    private var cardsScrollView: NSScrollView!
    private var cardsContainer: NSView!
    private var countLabel: NSTextField!
    private var allTabs: [TabItem] = []
    private var filteredTabs: [(index: Int, tab: TabItem)] = []

    init(mainWindowController: MainWindowController) {
        self.mainWindowController = mainWindowController
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 720, height: 520),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        super.init(window: win)
        win.title = "🌸 တက်ဘ်များ အားလုံး စုစည်းမှု (All Open Tabs Overview)"
        win.minSize = NSSize(width: 580, height: 420)
        win.center()
        win.isReleasedWhenClosed = false
        setupUI()
        reloadTabs()
    }

    required init?(coder: NSCoder) { fatalError() }

    private func setupUI() {
        guard let view = window?.contentView else { return }
        view.wantsLayer = true
        let totalW = view.bounds.width
        let totalH = view.bounds.height

        // Header Title
        let header = NSTextField(frame: NSRect(x: 24, y: totalH - 45, width: 340, height: 26))
        header.isEditable = false
        header.isBordered = false
        header.backgroundColor = .clear
        header.font = NSFont.systemFont(ofSize: 15, weight: .bold)
        header.stringValue = "🌸 ဖွင့်ထားသော တက်ဘ်များ စုစည်းမှု"
        header.autoresizingMask = [.maxXMargin, .minYMargin]
        view.addSubview(header)

        // Search Field
        searchField = NSSearchField(frame: NSRect(x: totalW - 280, y: totalH - 45, width: 256, height: 26))
        searchField.placeholderString = "တက်ဘ်များ ရှာဖွေပါ (Search Tabs)..."
        searchField.delegate = self
        searchField.target = self
        searchField.action = #selector(filterChanged)
        searchField.autoresizingMask = [.minXMargin, .minYMargin]
        view.addSubview(searchField)

        // Cards Scroll View
        cardsScrollView = NSScrollView(frame: NSRect(x: 20, y: 56, width: totalW - 40, height: totalH - 110))
        cardsScrollView.hasVerticalScroller = true
        cardsScrollView.hasHorizontalScroller = false
        cardsScrollView.autoresizingMask = [.width, .height]
        cardsScrollView.borderType = .noBorder

        cardsContainer = NSView(frame: NSRect(x: 0, y: 0, width: totalW - 40, height: 400))
        cardsScrollView.documentView = cardsContainer
        view.addSubview(cardsScrollView)

        // Footer Bar
        countLabel = NSTextField(frame: NSRect(x: 24, y: 16, width: 260, height: 22))
        countLabel.isEditable = false
        countLabel.isBordered = false
        countLabel.backgroundColor = .clear
        countLabel.textColor = .secondaryLabelColor
        countLabel.font = NSFont.systemFont(ofSize: 12)
        countLabel.autoresizingMask = [.maxXMargin, .maxYMargin]
        view.addSubview(countLabel)

        let addTabBtn = NSButton(frame: NSRect(x: totalW - 260, y: 12, width: 140, height: 32))
        addTabBtn.title = "🌸 Tab အသစ်ဖွင့်မည်"
        addTabBtn.bezelStyle = .rounded
        addTabBtn.target = self
        addTabBtn.action = #selector(newTabClicked)
        addTabBtn.autoresizingMask = [.minXMargin, .maxYMargin]
        view.addSubview(addTabBtn)

        let doneBtn = NSButton(frame: NSRect(x: totalW - 110, y: 12, width: 90, height: 32))
        doneBtn.title = "ပြီးပါပြီ"
        doneBtn.bezelStyle = .rounded
        doneBtn.keyEquivalent = "\\r"
        doneBtn.target = self
        doneBtn.action = #selector(closeWindow)
        doneBtn.autoresizingMask = [.minXMargin, .maxYMargin]
        view.addSubview(doneBtn)
    }

    func reloadTabs() {
        guard let main = mainWindowController else { return }
        allTabs = main.tabs
        let query = searchField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        filteredTabs.removeAll()
        for (idx, tab) in allTabs.enumerated() {
            if query.isEmpty || tab.title.lowercased().contains(query) || (tab.url?.absoluteString.lowercased().contains(query) ?? false) {
                filteredTabs.append((index: idx, tab: tab))
            }
        }

        renderCards()
    }

    private func renderCards() {
        for sub in cardsContainer.subviews { sub.removeFromSuperview() }

        countLabel.stringValue = "စုစုပေါင်း တက်ဘ် \\(allTabs.count) ခု ဖွင့်ထားပါသည်"

        let containerW = cardsScrollView.bounds.width - 16
        let cols = max(1, Int(containerW / 310))
        let cardW = (containerW - CGFloat(cols - 1) * 12) / CGFloat(cols)
        let cardH: CGFloat = 82
        let rows = Int(ceil(Double(filteredTabs.count) / Double(cols)))
        let totalContentH = max(cardsScrollView.bounds.height, CGFloat(rows) * (cardH + 12) + 16)

        cardsContainer.frame = NSRect(x: 0, y: 0, width: containerW, height: totalContentH)

        for (itemIdx, item) in filteredTabs.enumerated() {
            let col = itemIdx % cols
            let row = itemIdx / cols
            let x = CGFloat(col) * (cardW + 12)
            let y = totalContentH - CGFloat(row + 1) * (cardH + 12)

            let isActive = (item.index == mainWindowController?.activeTabIndex)
            let card = NSView(frame: NSRect(x: x, y: y, width: cardW, height: cardH))
            card.wantsLayer = true
            card.layer?.cornerRadius = 12
            card.layer?.masksToBounds = true
            card.layer?.borderWidth = isActive ? 1.5 : 1.0
            card.layer?.borderColor = isActive ? NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0).cgColor : NSColor.separatorColor.cgColor
            card.layer?.backgroundColor = isActive ? NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.12).cgColor : NSColor.controlBackgroundColor.cgColor

            // Badge / Index
            let badge = NSTextField(frame: NSRect(x: 10, y: cardH - 26, width: 80, height: 16))
            badge.isEditable = false
            badge.isBordered = false
            badge.backgroundColor = .clear
            badge.font = NSFont.systemFont(ofSize: 10, weight: .bold)
            badge.textColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0)
            badge.stringValue = isActive ? "🌸 လက်ရှိ Tab \\(item.index + 1)" : "Tab \\(item.index + 1)"
            card.addSubview(badge)

            // Close button (x)
            let closeBtn = NSButton(frame: NSRect(x: cardW - 28, y: cardH - 28, width: 20, height: 20))
            closeBtn.image = NSImage(systemSymbolName: "xmark.circle.fill", accessibilityDescription: "Close")
            closeBtn.isBordered = false
            closeBtn.contentTintColor = NSColor.tertiaryLabelColor
            closeBtn.tag = item.index
            closeBtn.target = self
            closeBtn.action = #selector(closeCardClicked(_:))
            card.addSubview(closeBtn)

            // Title
            let titleLabel = NSTextField(frame: NSRect(x: 10, y: cardH - 52, width: cardW - 40, height: 22))
            titleLabel.isEditable = false
            titleLabel.isBordered = false
            titleLabel.backgroundColor = .clear
            titleLabel.font = NSFont.systemFont(ofSize: 12.5, weight: .semibold)
            titleLabel.lineBreakMode = .byTruncatingTail
            titleLabel.stringValue = item.tab.title.isEmpty ? "စာမျက်နှာသစ်" : item.tab.title
            card.addSubview(titleLabel)

            // URL
            let urlLabel = NSTextField(frame: NSRect(x: 10, y: 8, width: cardW - 100, height: 16))
            urlLabel.isEditable = false
            urlLabel.isBordered = false
            urlLabel.backgroundColor = .clear
            urlLabel.font = NSFont.systemFont(ofSize: 10.5)
            urlLabel.textColor = .secondaryLabelColor
            urlLabel.lineBreakMode = .byTruncatingTail
            urlLabel.stringValue = item.tab.url?.host ?? (item.tab.url?.absoluteString ?? "Local Page")
            card.addSubview(urlLabel)

            // Switch to tab button
            let jumpBtn = NSButton(frame: NSRect(x: cardW - 85, y: 8, width: 75, height: 22))
            jumpBtn.title = "သွားမည် ➔"
            jumpBtn.bezelStyle = .inline
            jumpBtn.font = NSFont.systemFont(ofSize: 10.5, weight: .medium)
            jumpBtn.tag = item.index
            jumpBtn.target = self
            jumpBtn.action = #selector(cardClicked(_:))
            card.addSubview(jumpBtn)

            cardsContainer.addSubview(card)
        }
    }

    @objc func filterChanged() {
        reloadTabs()
    }

    @objc func cardClicked(_ sender: NSButton) {
        mainWindowController?.switchTab(to: sender.tag)
        window?.close()
    }

    @objc func closeCardClicked(_ sender: NSButton) {
        mainWindowController?.closeTab(at: sender.tag)
        reloadTabs()
    }

    @objc func newTabClicked() {
        mainWindowController?.openNewTab(urlStr: nil)
        reloadTabs()
    }

    @objc func closeWindow() {
        window?.close()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "TabOverviewController.swift"), "w") as f:
        f.write(tab_overview_code.strip())


    # 7. MainWindowController.swift (Vertical Tabs, Compact Mode & Overview)
    win_swift = """import Cocoa
import WebKit

class MainWindowController: NSWindowController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSToolbarDelegate, NSTextFieldDelegate {
    var tabs: [TabItem] = []
    var activeTabIndex: Int = 0

    // Tab Layout States
    var isVerticalTabs: Bool = false
    private let tabStripHeight: CGFloat = 30
    private let verticalSidebarWidth: CGFloat = 210

    // Horizontal Tab Bar Views
    private var horizontalTabScrollView: NSScrollView!
    private var horizontalTabContainerView: NSView!

    // Vertical Tab Sidebar Views
    private var verticalSidebarView: NSView!
    private var verticalTabScrollView: NSScrollView!
    private var verticalTabContainerView: NSView!
    private var verticalHeaderView: NSView!
    private var verticalCountLabel: NSTextField!

    // Common Web View Container & Controls
    private var webViewContainer: NSView!
    private var addressField: NSTextField!
    private var progressIndicator: NSProgressIndicator!
    private var lockButton: NSButton!
    private var bookmarkStarBtn: NSButton!
    private var privacyShieldBtn: NSButton!
    private var zawgyiFixBtn: NSButton!
    private var tabOverviewController: TabOverviewController?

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
        let winW = min(1180, max(840, vf.width * 0.90))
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
        window.center()
        window.makeKeyAndOrderFront(nil)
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

        // 1. Horizontal Tab Bar Strip (Compact 30px)
        horizontalTabScrollView = NSScrollView(frame: NSRect(x: 0, y: totalH - tabStripHeight, width: totalW, height: tabStripHeight))
        horizontalTabScrollView.hasHorizontalScroller = false
        horizontalTabScrollView.hasVerticalScroller = false
        horizontalTabScrollView.borderType = .noBorder
        horizontalTabScrollView.autoresizingMask = [.width, .minYMargin]
        horizontalTabScrollView.drawsBackground = true
        horizontalTabScrollView.backgroundColor = NSColor.windowBackgroundColor

        horizontalTabContainerView = NSView(frame: NSRect(x: 0, y: 0, width: totalW, height: tabStripHeight))
        horizontalTabScrollView.documentView = horizontalTabContainerView
        content.addSubview(horizontalTabScrollView)

        // 2. Progress Indicator (Height: 2px)
        progressIndicator = NSProgressIndicator(frame: NSRect(x: 0, y: totalH - tabStripHeight - 2, width: totalW, height: 2))
        progressIndicator.isIndeterminate = false
        progressIndicator.minValue = 0
        progressIndicator.maxValue = 100
        progressIndicator.autoresizingMask = [.width, .minYMargin]
        progressIndicator.isDisplayedWhenStopped = true
        progressIndicator.doubleValue = 0
        content.addSubview(progressIndicator)

        // 3. Vertical Tab Sidebar (Width: 210px)
        verticalSidebarView = NSView(frame: NSRect(x: 0, y: 0, width: verticalSidebarWidth, height: totalH))
        verticalSidebarView.wantsLayer = true
        verticalSidebarView.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        verticalSidebarView.autoresizingMask = [.height, .maxXMargin]

        // Vertical Header (Height: 40px)
        verticalHeaderView = NSView(frame: NSRect(x: 0, y: totalH - 40, width: verticalSidebarWidth, height: 40))
        verticalHeaderView.autoresizingMask = [.width, .minYMargin]

        let vTitle = NSTextField(frame: NSRect(x: 12, y: 10, width: 110, height: 22))
        vTitle.isEditable = false; vTitle.isBordered = false; vTitle.backgroundColor = .clear
        vTitle.font = NSFont.systemFont(ofSize: 12.5, weight: .bold)
        vTitle.textColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0)
        vTitle.stringValue = "🌸 တက်ဘ်များ"
        verticalHeaderView.addSubview(vTitle)

        verticalCountLabel = NSTextField(frame: NSRect(x: 120, y: 12, width: 40, height: 18))
        verticalCountLabel.isEditable = false; verticalCountLabel.isBordered = false; verticalCountLabel.backgroundColor = .clear
        verticalCountLabel.font = NSFont.systemFont(ofSize: 10, weight: .bold)
        verticalCountLabel.textColor = .secondaryLabelColor
        verticalCountLabel.stringValue = "0"
        verticalHeaderView.addSubview(verticalCountLabel)

        let vAddBtn = NSButton(frame: NSRect(x: verticalSidebarWidth - 36, y: 8, width: 26, height: 26))
        vAddBtn.image = NSImage(systemSymbolName: "plus", accessibilityDescription: "New Tab")
        vAddBtn.bezelStyle = .texturedRounded
        vAddBtn.target = self
        vAddBtn.action = #selector(newTabClicked)
        verticalHeaderView.addSubview(vAddBtn)

        verticalSidebarView.addSubview(verticalHeaderView)

        // Vertical Scroll View
        verticalTabScrollView = NSScrollView(frame: NSRect(x: 0, y: 44, width: verticalSidebarWidth, height: totalH - 84))
        verticalTabScrollView.hasVerticalScroller = true
        verticalTabScrollView.hasHorizontalScroller = false
        verticalTabScrollView.borderType = .noBorder
        verticalTabScrollView.autoresizingMask = [.width, .height]

        verticalTabContainerView = NSView(frame: NSRect(x: 0, y: 0, width: verticalSidebarWidth, height: 300))
        verticalTabScrollView.documentView = verticalTabContainerView
        verticalSidebarView.addSubview(verticalTabScrollView)

        // Vertical Footer
        let vFooter = NSView(frame: NSRect(x: 0, y: 0, width: verticalSidebarWidth, height: 44))
        vFooter.autoresizingMask = [.width, .maxYMargin]
        let vOverviewBtn = NSButton(frame: NSRect(x: 10, y: 7, width: verticalSidebarWidth - 20, height: 28))
        vOverviewBtn.title = "🌸 တက်ဘ် အားလုံး ကြည့်မည်"
        vOverviewBtn.bezelStyle = .inline
        vOverviewBtn.font = NSFont.systemFont(ofSize: 11, weight: .medium)
        vOverviewBtn.target = self
        vOverviewBtn.action = #selector(showTabOverview)
        vFooter.addSubview(vOverviewBtn)
        verticalSidebarView.addSubview(vFooter)

        content.addSubview(verticalSidebarView)

        // 4. Main WebView Container
        webViewContainer = NSView(frame: NSRect(x: 0, y: 0, width: totalW, height: totalH - tabStripHeight - 2))
        webViewContainer.autoresizingMask = [.width, .height]
        content.addSubview(webViewContainer)

        // Load Saved Tab Layout (Default: Vertical)
        let savedLayout = UserDefaults.standard.string(forKey: "HtetTabLayout") ?? "vertical"
        setTabLayout(isVertical: savedLayout == "vertical")
    }

    func setTabLayout(isVertical: Bool) {
        isVerticalTabs = isVertical
        guard let win = window, let content = win.contentView else { return }
        let totalW = content.bounds.width
        let totalH = content.bounds.height

        if isVerticalTabs {
            horizontalTabScrollView.isHidden = true
            progressIndicator.isHidden = true
            verticalSidebarView.isHidden = false

            verticalSidebarView.frame = NSRect(x: 0, y: 0, width: verticalSidebarWidth, height: totalH)
            webViewContainer.frame = NSRect(x: verticalSidebarWidth, y: 0, width: totalW - verticalSidebarWidth, height: totalH)
        } else {
            verticalSidebarView.isHidden = true
            horizontalTabScrollView.isHidden = false
            progressIndicator.isHidden = false

            horizontalTabScrollView.frame = NSRect(x: 0, y: totalH - tabStripHeight, width: totalW, height: tabStripHeight)
            progressIndicator.frame = NSRect(x: 0, y: totalH - tabStripHeight - 2, width: totalW, height: 2)
            webViewContainer.frame = NSRect(x: 0, y: 0, width: totalW, height: totalH - tabStripHeight - 2)
        }

        if let curWV = activeTab?.webView {
            curWV.frame = webViewContainer.bounds
        }
        renderTabs()
    }

    @objc func toggleTabLayout() {
        let nextVal = !isVerticalTabs
        UserDefaults.standard.set(nextVal ? "vertical" : "horizontal", forKey: "HtetTabLayout")
        setTabLayout(isVertical: nextVal)
    }

    @objc func showTabOverview() {
        if tabOverviewController == nil {
            tabOverviewController = TabOverviewController(mainWindowController: self)
        }
        tabOverviewController?.reloadTabs()
        tabOverviewController?.showWindow(nil)
        tabOverviewController?.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: - Multi-Tab Management
    func openNewTab(urlStr: String? = nil) {
        let newTab = TabItem()
        newTab.webView.navigationDelegate = self
        newTab.webView.uiDelegate = self

        newTab.webView.configuration.userContentController.add(self, name: "nativeApp")
        newTab.webView.configuration.userContentController.add(self, name: "htetPasswordCapture")

        let pwdScript = #\"\"\"
        (function() {
            if (window.__htetPwdInjected) return;
            window.__htetPwdInjected = true;
            document.addEventListener('submit', function(e) {
                try {
                    var form = e.target;
                    if (!form) return;
                    var pwd = form.querySelector('input[type="password"]');
                    if (!pwd || !pwd.value) return;
                    var user = form.querySelector('input[autocomplete="username"], input[type="email"], input[type="text"], input[name*="user"], input[name*="email"], input[id*="user"], input[id*="email"]');
                    var uVal = user ? user.value : "";
                    var pVal = pwd.value;
                    var dVal = window.location.hostname;
                    if (pVal && dVal) {
                        window.webkit.messageHandlers.htetPasswordCapture.postMessage({
                            domain: dVal,
                            username: uVal,
                            password: pVal
                        });
                    }
                } catch(err) {}
            }, true);
        })();
        \"\"\"#
        let uScript = WKUserScript(source: pwdScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        newTab.webView.configuration.userContentController.addUserScript(uScript)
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

        for sub in webViewContainer.subviews { sub.removeFromSuperview() }
        let currentWV = tabs[index].webView
        currentWV.frame = webViewContainer.bounds
        currentWV.autoresizingMask = [.width, .height]
        webViewContainer.addSubview(currentWV)

        renderTabs()
        updateToolbarState()
    }

    private func renderTabs() {
        verticalCountLabel?.stringValue = "\\(tabs.count)"

        if isVerticalTabs {
            renderVerticalTabs()
        } else {
            renderHorizontalTabs()
        }
    }

    private func renderHorizontalTabs() {
        for sub in horizontalTabContainerView.subviews { sub.removeFromSuperview() }

        let availWidth = horizontalTabScrollView.bounds.width - 48
        let tabCount = max(1, tabs.count)
        let tabWidth: CGFloat = min(200, max(120, availWidth / CGFloat(tabCount)))
        var x: CGFloat = 6

        for (i, tab) in tabs.enumerated() {
            let isActive = (i == activeTabIndex)
            let tabFrame = NSRect(x: x, y: 2, width: tabWidth - 4, height: 26)
            let tabCard = NSView(frame: tabFrame)
            tabCard.wantsLayer = true
            tabCard.layer?.cornerRadius = 7
            tabCard.layer?.masksToBounds = true

            if isActive {
                tabCard.layer?.backgroundColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.15).cgColor
                tabCard.layer?.borderWidth = 1
                tabCard.layer?.borderColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.5).cgColor
            } else {
                tabCard.layer?.backgroundColor = NSColor.clear.cgColor
                tabCard.layer?.borderWidth = 0
            }

            // Tab Icon
            let iconView = NSImageView(frame: NSRect(x: 6, y: 5, width: 15, height: 15))
            let isStart = tab.url?.absoluteString.contains("startpage.html") ?? (tab.title == "စာမျက်နှာသစ်" || tab.title.isEmpty)
            let iconName = isStart ? "house.fill" : (tab.url?.host?.contains("htet") ?? false ? "heart.fill" : "globe")
            let symConfig = NSImage.SymbolConfiguration(pointSize: 10, weight: .medium)
            iconView.image = NSImage(systemSymbolName: iconName, accessibilityDescription: nil)?.withSymbolConfiguration(symConfig)
            iconView.contentTintColor = isActive ? NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0) : NSColor.secondaryLabelColor
            tabCard.addSubview(iconView)

            // Title Button
            let titleBtn = NSButton(frame: NSRect(x: 23, y: 0, width: tabWidth - 48, height: 26))
            titleBtn.title = tab.title.isEmpty ? "စာမျက်နှာသစ်" : tab.title
            titleBtn.isBordered = false
            titleBtn.alignment = .left
            (titleBtn.cell as? NSButtonCell)?.lineBreakMode = .byTruncatingTail
            titleBtn.font = NSFont.systemFont(ofSize: 11, weight: isActive ? .bold : .regular)
            titleBtn.contentTintColor = isActive ? NSColor.labelColor : NSColor.secondaryLabelColor
            titleBtn.tag = i
            titleBtn.target = self
            titleBtn.action = #selector(tabClicked(_:))
            tabCard.addSubview(titleBtn)

            // Close Button
            let closeBtn = NSButton(frame: NSRect(x: tabWidth - 24, y: 5, width: 16, height: 16))
            let closeConfig = NSImage.SymbolConfiguration(pointSize: 8.5, weight: .bold)
            closeBtn.image = NSImage(systemSymbolName: "xmark", accessibilityDescription: "Close Tab")?.withSymbolConfiguration(closeConfig)
            closeBtn.isBordered = false
            closeBtn.contentTintColor = NSColor.tertiaryLabelColor
            closeBtn.tag = i
            closeBtn.target = self
            closeBtn.action = #selector(closeTabClicked(_:))
            tabCard.addSubview(closeBtn)

            horizontalTabContainerView.addSubview(tabCard)
            x += tabWidth
        }

        let addBtn = NSButton(frame: NSRect(x: x + 4, y: 3, width: 24, height: 24))
        let plusConfig = NSImage.SymbolConfiguration(pointSize: 10, weight: .semibold)
        addBtn.image = NSImage(systemSymbolName: "plus", accessibilityDescription: "New Tab")?.withSymbolConfiguration(plusConfig)
        addBtn.bezelStyle = .texturedRounded
        addBtn.isBordered = true
        addBtn.target = self
        addBtn.action = #selector(newTabClicked)
        addBtn.toolTip = "တက်ဘ်အသစ် ဖွင့်မည် (Cmd+T)"
        horizontalTabContainerView.addSubview(addBtn)

        horizontalTabContainerView.frame.size.width = max(horizontalTabScrollView.bounds.width, x + 50)
    }

    private func renderVerticalTabs() {
        for sub in verticalTabContainerView.subviews { sub.removeFromSuperview() }

        let cardW = verticalSidebarWidth - 16
        let cardH: CGFloat = 36
        var y: CGFloat = CGFloat(tabs.count) * (cardH + 4)

        verticalTabContainerView.frame = NSRect(x: 0, y: 0, width: verticalSidebarWidth, height: max(verticalTabScrollView.bounds.height, y + 10))

        for (i, tab) in tabs.enumerated() {
            let isActive = (i == activeTabIndex)
            y -= (cardH + 4)

            let tabCard = NSView(frame: NSRect(x: 8, y: y, width: cardW, height: cardH))
            tabCard.wantsLayer = true
            tabCard.layer?.cornerRadius = 9
            tabCard.layer?.masksToBounds = true

            if isActive {
                tabCard.layer?.backgroundColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.18).cgColor
                tabCard.layer?.borderWidth = 1.2
                tabCard.layer?.borderColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.6).cgColor
            } else {
                tabCard.layer?.backgroundColor = NSColor.clear.cgColor
                tabCard.layer?.borderWidth = 0
            }

            // Tab Icon
            let iconView = NSImageView(frame: NSRect(x: 8, y: 10, width: 16, height: 16))
            let isStart = tab.url?.absoluteString.contains("startpage.html") ?? (tab.title == "စာမျက်နှာသစ်" || tab.title.isEmpty)
            let iconName = isStart ? "house.fill" : (tab.url?.host?.contains("htet") ?? false ? "heart.fill" : "globe")
            let symConfig = NSImage.SymbolConfiguration(pointSize: 11, weight: .medium)
            iconView.image = NSImage(systemSymbolName: iconName, accessibilityDescription: nil)?.withSymbolConfiguration(symConfig)
            iconView.contentTintColor = isActive ? NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0) : NSColor.secondaryLabelColor
            tabCard.addSubview(iconView)

            // Title Button
            let titleBtn = NSButton(frame: NSRect(x: 28, y: 0, width: cardW - 56, height: cardH))
            titleBtn.title = tab.title.isEmpty ? "စာမျက်နှာသစ်" : tab.title
            titleBtn.isBordered = false
            titleBtn.alignment = .left
            (titleBtn.cell as? NSButtonCell)?.lineBreakMode = .byTruncatingTail
            titleBtn.font = NSFont.systemFont(ofSize: 11.5, weight: isActive ? .bold : .regular)
            titleBtn.contentTintColor = isActive ? NSColor.labelColor : NSColor.secondaryLabelColor
            titleBtn.tag = i
            titleBtn.target = self
            titleBtn.action = #selector(tabClicked(_:))
            tabCard.addSubview(titleBtn)

            // Close Button
            let closeBtn = NSButton(frame: NSRect(x: cardW - 26, y: 9, width: 18, height: 18))
            let closeConfig = NSImage.SymbolConfiguration(pointSize: 9, weight: .bold)
            closeBtn.image = NSImage(systemSymbolName: "xmark", accessibilityDescription: "Close Tab")?.withSymbolConfiguration(closeConfig)
            closeBtn.isBordered = false
            closeBtn.contentTintColor = NSColor.tertiaryLabelColor
            closeBtn.tag = i
            closeBtn.target = self
            closeBtn.action = #selector(closeTabClicked(_:))
            tabCard.addSubview(closeBtn)

            verticalTabContainerView.addSubview(tabCard)
        }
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
            addressField?.placeholderString = "ရှာဖွေပါ သို့မဟုတ် ဝက်ဘ်လိပ်စာ ရိုက်ထည့်ပါ..."
            lockButton?.image = NSImage(systemSymbolName: "heart.fill", accessibilityDescription: "Home")
            lockButton?.contentTintColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0)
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

        if let t = tab.webView.title, !t.isEmpty, !urlStr.contains("startpage.html") {
            StorageManager.shared.addHistory(title: t, url: urlStr)
        }
    }

    // MARK: - Built-in Browser Omnibox
    @objc func navigateAddress() {
        guard let tab = activeTab,
              let raw = addressField?.stringValue.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else { return }

        let internalPages = ["home", "start", "articles", "publications", "journal", "glossary", "about", "contact", "technology", "dictionary", "translate"]
        let lower = raw.lowercased()
        if internalPages.contains(lower) || internalPages.contains(lower.replacingOccurrences(of: ".html", with: "")) {
            let target = lower.hasSuffix(".html") ? lower : "\\(lower).html"
            loadURL(target, in: tab)
            return
        }

        if raw.hasPrefix("http://") || raw.hasPrefix("https://") || raw.hasPrefix("file://") {
            loadURL(raw, in: tab)
            return
        }

        if (raw.contains(".") && !raw.contains(" ")) || raw.hasPrefix("localhost:") || raw == "localhost" {
            loadURL("https://" + raw, in: tab)
            return
        }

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
        performAutofillIfAvailable(in: webView)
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
            body { font-family: -apple-system, 'Pyidaungsu', sans-serif; background: #FFF8FA; color: #2D2226; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
            @media (prefers-color-scheme: dark) { body { background: #161217; color: #F8F1F5; } }
            .box { max-width: 520px; padding: 40px; border-radius: 24px; background: rgba(255,255,255,0.85); box-shadow: 0 14px 34px rgba(226,109,130,0.12); border: 1px solid rgba(226,109,130,0.2); }
            @media (prefers-color-scheme: dark) { .box { background: rgba(32,24,30,0.85); border-color: rgba(255,182,193,0.15); } }
            h2 { margin: 0 0 12px; font-size: 22px; color: #E26D82; }
            p { font-size: 14px; line-height: 1.6; color: #666; margin: 0 0 24px; }
            .btn { display: inline-block; padding: 10px 22px; background: linear-gradient(135deg, #E26D82 0%, #D45D79 100%); color: white; border-radius: 14px; text-decoration: none; font-size: 13px; font-weight: bold; margin: 4px; }
            .btn-sec { background: rgba(0,0,0,0.06); color: inherit; }
            @media (prefers-color-scheme: dark) { .btn-sec { background: rgba(255,255,255,0.1); } }
          </style>
        </head>
        <body>
          <div class="box">
            <h2>🌸 စာမျက်နှာ ဖွင့်မရပါ</h2>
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
        if message.name == "htetPasswordCapture", let dict = message.body as? [String: String] {
            let domain = dict["domain"] ?? ""
            let username = dict["username"] ?? ""
            let password = dict["password"] ?? ""
            self.promptSavePassword(domain: domain, username: username, password: password)
            return
        }

        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "lookup":
            if let word = body["word"] as? String {
                (NSApp.delegate as? AppDelegate)?.lookupDictionary(word: word)
            }
        case "share":
            triggerNativeShare()
        case "settings":
            openSettings()
        default:
            break
        }
    }

    // MARK: - Password Auto-Save Prompt & Autofill
    func promptSavePassword(domain: String, username: String, password: String) {
        guard UserDefaults.standard.bool(forKey: "HtetOfferSavePasswords") != false else { return }
        guard !domain.isEmpty, !password.isEmpty else { return }

        let existing = StorageManager.shared.getCredentials(for: domain)
        if existing.contains(where: { $0.username == username && $0.password == password }) {
            return
        }

        DispatchQueue.main.async {
            let alert = NSAlert()
            alert.messageText = "🔐 စကားဝှက် သိမ်းဆည်းထားမည်လား? (Save Password?)"
            alert.informativeText = [
                "ဝက်ဘ်ဆိုက်: \\(domain)",
                "အသုံးပြုသူ: \\(username.isEmpty ? \"(စကားဝှက်သီးသန့်)\" : username)",
                "",
                "ဤစကားဝှက်ကို ထက် ဘရောက်ဇာ၏ လုံခြုံသော Password Vault တွင် သိမ်းဆည်းလိုပါသလား?"
            ].joined(separator: "\\n")
            alert.addButton(withTitle: "သိမ်းဆည်းမည် (Save)")
            alert.addButton(withTitle: "မသိမ်းပါ (Never)")
            alert.addButton(withTitle: "နောက်မှ (Not Now)")
            alert.alertStyle = .informational

            let resp = alert.runModal()
            if resp == .alertFirstButtonReturn {
                StorageManager.shared.saveCredential(domain: domain, username: username, password: password)
                NSSound(named: "Pop")?.play()
            }
        }
    }

    func performAutofillIfAvailable(in webView: WKWebView) {
        guard UserDefaults.standard.bool(forKey: "HtetAutoFillPasswords") != false,
              let host = webView.url?.host else { return }

        let creds = StorageManager.shared.getCredentials(for: host)
        guard let first = creds.first else { return }

        let safeUser = first.username.replacingOccurrences(of: "\\\\", with: "\\\\\\\\").replacingOccurrences(of: "\\"", with: "\\\\\\\"")
        let safePwd = first.password.replacingOccurrences(of: "\\\\", with: "\\\\\\\\").replacingOccurrences(of: "\\"", with: "\\\\\\\"")

        let js = "(function() { var pwd = document.querySelector('input[type=\\\"password\\\"]'); var user = document.querySelector('input[autocomplete=\\\"username\\\"], input[type=\\\"email\\\"], input[type=\\\"text\\\"], input[name*=\\\"user\\\"], input[name*=\\\"email\\\"]'); if (pwd && !pwd.value) { pwd.value = '\\(safePwd)'; pwd.dispatchEvent(new Event('input', {bubbles: true})); } if (user && !user.value) { user.value = '\\(safeUser)'; user.dispatchEvent(new Event('input', {bubbles: true})); } })();"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    // MARK: - WKUIDelegate Permissions & OAuth Popups
    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let domain = origin.host
        let perm = StorageManager.shared.getSitePermission(domain: domain)
        let isCam = (type == .camera || type == .cameraAndMicrophone)
        let isMic = (type == .microphone || type == .cameraAndMicrophone)

        if isCam && perm.camera == "deny" { decisionHandler(.deny); return }
        if isMic && perm.microphone == "deny" { decisionHandler(.deny); return }
        if (!isCam || perm.camera == "allow") && (!isMic || perm.microphone == "allow") {
            decisionHandler(.grant)
            return
        }

        let typeName = (type == .cameraAndMicrophone) ? "ကင်မရာနှင့် မိုက်ခရိုဖုန်း" : (type == .camera ? "ကင်မရာ" : "မိုက်ခရိုဖုန်း")
        let alert = NSAlert()
        alert.messageText = "📷 ဝက်ဘ်ဆိုက် ခွင့်ပြုချက် တောင်းခံမှု (Permissions)"
        alert.informativeText = "\\"\\(domain)\\" မှ သင်၏ \\(typeName) ကို အသုံးပြုခွင့် တောင်းခံနေပါသည်။ ခွင့်ပြုမည်လား?"
        alert.addButton(withTitle: "ခွင့်ပြုမည် (Allow)")
        alert.addButton(withTitle: "ပိတ်ပင်မည် (Block)")
        alert.alertStyle = .informational

        if alert.runModal() == .alertFirstButtonReturn {
            var updated = perm
            if isCam { updated.camera = "allow" }
            if isMic { updated.microphone = "allow" }
            StorageManager.shared.saveSitePermission(updated)
            decisionHandler(.grant)
        } else {
            var updated = perm
            if isCam { updated.camera = "deny" }
            if isMic { updated.microphone = "deny" }
            StorageManager.shared.saveSitePermission(updated)
            decisionHandler(.deny)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let popupPref = UserDefaults.standard.string(forKey: "HtetPermPopups") ?? "allow_signin"
        if popupPref == "block_all" { return nil }

        if let url = navigationAction.request.url {
            openNewTab(urlStr: url.absoluteString)
        }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = webView.url?.host ?? "ဝက်ဘ်ဆိုက် အသိပေးချက်"
        alert.informativeText = message
        alert.addButton(withTitle: "ကောင်းပြီ (OK)")
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = webView.url?.host ?? "ဝက်ဘ်ဆိုက် အတည်ပြုချက်"
        alert.informativeText = message
        alert.addButton(withTitle: "အတည်ပြုသည် (OK)")
        alert.addButton(withTitle: "မလုပ်ဆောင်ပါ (Cancel)")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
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
            NSToolbarItem.Identifier("ToggleTabs"),
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxBar"),
            NSToolbarItem.Identifier("TabOverview"),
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
            NSToolbarItem.Identifier("ToggleTabs"),
            NSToolbarItem.Identifier("NavBack"),
            NSToolbarItem.Identifier("NavForward"),
            NSToolbarItem.Identifier("NavReload"),
            NSToolbarItem.Identifier("NavHome"),
            NSToolbarItem.Identifier("OmniboxBar"),
            .flexibleSpace,
            NSToolbarItem.Identifier("TabOverview"),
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
        case "ToggleTabs":
            item.label = "Tabs"
            item.toolTip = "ဒေါင်လိုက် / အလျားလိုက် တက်ဘ်စနစ် ပြောင်းမည် (Cmd+Shift+V)"
            item.image = NSImage(systemSymbolName: "sidebar.left", accessibilityDescription: "Tabs")
            item.target = self
            item.action = #selector(toggleTabLayout)
        case "TabOverview":
            item.label = "Overview"
            item.toolTip = "တက်ဘ်များ အားလုံး စုစည်းကြည့်ရှုမည် (Cmd+Shift+A)"
            item.image = NSImage(systemSymbolName: "square.grid.2x2", accessibilityDescription: "Overview")
            item.target = self
            item.action = #selector(showTabOverview)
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
            let container = NSView(frame: NSRect(x: 0, y: 0, width: 520, height: 32))
            container.wantsLayer = true
            container.layer?.cornerRadius = 9
            container.layer?.backgroundColor = NSColor.controlBackgroundColor.cgColor
            container.layer?.borderWidth = 1
            container.layer?.borderColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 0.35).cgColor

            lockButton = NSButton(frame: NSRect(x: 6, y: 5, width: 22, height: 22))
            lockButton.isBordered = false
            lockButton.image = NSImage(systemSymbolName: "heart.fill", accessibilityDescription: "Security")
            lockButton.contentTintColor = NSColor(red: 0.88, green: 0.42, blue: 0.51, alpha: 1.0)
            container.addSubview(lockButton)

            addressField = NSTextField(frame: NSRect(x: 32, y: 3, width: 452, height: 26))
            addressField.placeholderString = "ရှာဖွေပါ သို့မဟုတ် ဝက်ဘ်လိပ်စာ ရိုက်ထည့်ပါ (Cmd+L)..."
            addressField.target = self
            addressField.action = #selector(navigateAddress)
            addressField.delegate = self
            addressField.focusRingType = .none
            addressField.isBordered = false
            addressField.backgroundColor = .clear
            addressField.font = NSFont.systemFont(ofSize: 12.5)
            container.addSubview(addressField)

            bookmarkStarBtn = NSButton(frame: NSRect(x: 488, y: 5, width: 22, height: 22))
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
        if appDelegate?.mainWindowController == nil {
            appDelegate?.mainWindowController = MainWindowController()
        }
        appDelegate?.mainWindowController?.showWindow(nil)
        appDelegate?.mainWindowController?.openNewTab(urlStr: nil)
        showMainWindow()
    }

    @objc func openDictionaryHUD() {
        appDelegate?.openDict()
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
        if appDelegate?.mainWindowController == nil {
            appDelegate?.mainWindowController = MainWindowController()
        }
        appDelegate?.mainWindowController?.showWindow(nil)
        appDelegate?.mainWindowController?.window?.makeKeyAndOrderFront(nil)
        appDelegate?.mainWindowController?.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func quitApp() {
        NSApp.terminate(nil)
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "MenuBarController.swift"), "w") as f:
        f.write(menu_swift.strip())

    appdel_swift = """import Cocoa
import WebKit

class AppDelegate: NSObject, NSApplicationDelegate {
    var mainWindowController: MainWindowController?
    var settingsController: SettingsWindowController?
    var historyController: HistoryWindowController?
    var dictionaryController: DictionaryHUDController?
    var menuBarController: MenuBarController?

    var isOfflineMode: Bool {
        return UserDefaults.standard.string(forKey: "HtetDefaultStartPage") == "offline"
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)

        let mc = MainWindowController()
        mainWindowController = mc
        mc.showWindow(nil)
        mc.window?.makeKeyAndOrderFront(nil)
        mc.window?.orderFrontRegardless()

        menuBarController = MenuBarController(appDelegate: self)
        setupMainMenu()

        let savedTheme = UserDefaults.standard.string(forKey: "HtetAppTheme") ?? "sakura"
        applyTheme(savedTheme)

        NSApp.activate(ignoringOtherApps: true)
        print("✓ Htet Browser v2.3 Luxury Edition initialized")
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if mainWindowController == nil {
            mainWindowController = MainWindowController()
        }
        mainWindowController?.showWindow(nil)
        mainWindowController?.window?.makeKeyAndOrderFront(nil)
        mainWindowController?.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
        return true
    }

    func applyTheme(_ theme: String) {
        if theme == "dark" || theme == "velvet" {
            NSApp.appearance = NSAppearance(named: .darkAqua)
        } else if theme == "light" || theme == "sakura" || theme == "lavender" {
            NSApp.appearance = NSAppearance(named: .aqua)
        } else {
            NSApp.appearance = nil
        }
    }

    func setOfflineMode(_ offline: Bool) {
        UserDefaults.standard.set(offline ? "offline" : "live", forKey: "HtetDefaultStartPage")
    }

    @objc func openPreferences() {
        if settingsController == nil {
            settingsController = SettingsWindowController()
        }
        settingsController?.showWindow(nil)
        settingsController?.window?.makeKeyAndOrderFront(nil)
        settingsController?.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openHistory() {
        if historyController == nil {
            historyController = HistoryWindowController()
        }
        historyController?.reloadHistory()
        historyController?.showWindow(nil)
        historyController?.window?.makeKeyAndOrderFront(nil)
        historyController?.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openDict() {
        if dictionaryController == nil {
            dictionaryController = DictionaryHUDController()
        }
        dictionaryController?.showWindow(nil)
        dictionaryController?.window?.makeKeyAndOrderFront(nil)
        dictionaryController?.window?.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps: true)
    }

    func lookupDictionary(word: String) {
        if dictionaryController == nil {
            dictionaryController = DictionaryHUDController()
        }
        dictionaryController?.showWindow(nil)
        dictionaryController?.lookup(word: word)
        dictionaryController?.window?.makeKeyAndOrderFront(nil)
        dictionaryController?.window?.orderFrontRegardless()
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
        fileMenu.addItem(NSMenuItem(title: "Open Location... (ဝက်ဘ်လိပ်စာ ရိုက်ထည့်မည်)", action: #selector(focusAddress), keyEquivalent: "l"))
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
        let toggleLayoutItem = NSMenuItem(title: "Toggle Vertical Tabs (ဒေါင်လိုက်/အလျားလိုက် တက်ဘ် စနစ်)", action: #selector(toggleTabLayout), keyEquivalent: "V")
        toggleLayoutItem.keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(toggleLayoutItem)
        viewMenu.addItem(NSMenuItem(title: "Zen Reader Mode (အာရုံစူးစိုက် စာဖတ်စနစ်)", action: #selector(toggleZenMode), keyEquivalent: "e"))
        viewMenu.addItem(NSMenuItem(title: "Zawgyi Font Fix (ဇော်ဂျီ ဖောင့် ပြင်ဆင်မည်)", action: #selector(toggleZawgyiFix), keyEquivalent: "j"))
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
        let overviewItem = NSMenuItem(title: "All Tabs Overview (တက်ဘ်များ စုစည်းမှု HUD)...", action: #selector(showTabOverview), keyEquivalent: "A")
        overviewItem.keyEquivalentModifierMask = [.command, .shift]
        windowMenu.addItem(overviewItem)
        windowMenu.addItem(NSMenuItem.separator())
        windowMenu.addItem(NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""))
        windowMenu.addItem(NSMenuItem.separator())
        let nextTabItem = NSMenuItem(title: "Select Next Tab", action: #selector(nextTab), keyEquivalent: "}")
        windowMenu.addItem(nextTabItem)
        let prevTabItem = NSMenuItem(title: "Select Previous Tab", action: #selector(prevTab), keyEquivalent: "{")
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

    @objc func newTab() { mainWindowController?.newTabClicked() }
    @objc func closeCurrentTab() {
        if let mc = mainWindowController {
            mc.closeTab(at: mc.activeTabIndex)
        }
    }
    @objc func focusAddress() { mainWindowController?.focusAddressBar() }
    @objc func navReload() { mainWindowController?.navReload() }
    @objc func navBack() { mainWindowController?.navBack() }
    @objc func navForward() { mainWindowController?.navForward() }
    @objc func toggleZenMode() { mainWindowController?.toggleZenMode() }
    @objc func toggleZawgyiFix() { mainWindowController?.toggleZawgyiFix() }
    @objc func toggleTabLayout() { mainWindowController?.toggleTabLayout() }
    @objc func showTabOverview() { mainWindowController?.showTabOverview() }

    @objc func nextTab() { mainWindowController?.nextTab() }
    @objc func prevTab() { mainWindowController?.previousTab() }
    @objc func selectTab1() { mainWindowController?.selectTab1() }
    @objc func selectTab2() { mainWindowController?.selectTab2() }
    @objc func selectTab3() { mainWindowController?.selectTab3() }
    @objc func selectTab4() { mainWindowController?.selectTab4() }
    @objc func selectTab5() { mainWindowController?.selectTab5() }
    @objc func selectTab6() { mainWindowController?.selectTab6() }
    @objc func selectTab7() { mainWindowController?.selectTab7() }
    @objc func selectTab8() { mainWindowController?.selectTab8() }
    @objc func selectTab9() { mainWindowController?.selectTab9() }

    @objc func showAbout() {
        let alert = NSAlert()
        alert.messageText = "ထက် ဘရောက်ဇာ (Htet Browser)"
        alert.informativeText = [
            "Version 2.3.0 (Apple Silicon Native ARM64 Luxury Edition)",
            "",
            "🇲🇲 မြန်မာပြည်အတွက် သီးသန့် အဆင့်မြင့် Desktop Web Browser",
            "",
            "🌸 Feminine Soft Aesthetic (Sakura Pink & Lavender Mist)",
            "📱 Vertical Sidebar Tabs + Compact Mode (Cmd+Shift+V)",
            "📑 All Tabs Overview Grid (Cmd+Shift+A)",
            "🔑 Apple & Google Passkey Support (Touch ID / WebAuthn)",
            "🔐 Password Manager Vault & Auto-fill Support",
            "🛡️ Camera, Microphone & Location Permissions Management",
            "🛡️ Htet Privacy Shield (Ad & Tracker Blocker)",
            "⚙️ 6-Category Comprehensive Preferences Suite",
            "",
            "တီထွင်ဖန်တီးသူ: ထက် (Htet Myat Ekri)",
            "မူပိုင်ခွင့် © ၂၀၂၆။ မူပိုင်ခွင့်များ ရယူထားပြီးဖြစ်သည်။"
        ].joined(separator: "\\n")
        alert.alertStyle = .informational
        alert.runModal()
    }
}
"""
    with open(os.path.join(SOURCES_DIR, "AppDelegate.swift"), "w") as f:
        f.write(appdel_swift.strip())

    print("✓ All 10 Swift source files generated for Htet Browser v2.2")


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
        os.path.join(SOURCES_DIR, "TabOverviewController.swift"),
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
