#!/usr/bin/env python3
"""
Build Htet Studio Full Native macOS App (.app & .dmg)
Compiles macos-studio/HtetStudioApp.swift via Apple Swift compiler (arm64),
bundles self-contained local-bridge + core offline archive resources,
reuses macos-native/AppIcon.icns, signs ad-hoc, verifies smoke-launch,
and packages downloads/Htet-Studio-macOS-arm64.dmg.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_SWIFT = ROOT / "macos-studio" / "HtetStudioApp.swift"
ICON_ICNS = ROOT / "macos-native" / "AppIcon.icns"
BUILD_DIR = ROOT / "macos-studio" / "build"
APP_BUNDLE = BUILD_DIR / "Htet Studio.app"
DMG_STAGING = BUILD_DIR / "dmg_staging"
OUT_DMG = ROOT / "downloads" / "Htet-Studio-macOS-arm64.dmg"


def run(cmd):
    print("+", " ".join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], check=True)


def bundle_resources(resources_dir: Path):
    # 1. Bundle Local AI & Female Voice Companion Bridge
    bridge_src = ROOT / "local-bridge"
    if bridge_src.exists():
        bridge_dst = resources_dir / "local-bridge"
        shutil.copytree(
            bridge_src,
            bridge_dst,
            ignore=shutil.ignore_patterns("__pycache__", ".DS_Store", "*.pyc"),
        )

    # 2. Bundle Core Offline Archive & Assets (kept <50MB compressed for GitHub)
    offline_dst = resources_dir / "offline-site"
    offline_dst.mkdir(parents=True, exist_ok=True)
    for html_name in ["index.html", "articles.html", "article.html", "about.html", "privacy.html"]:
        src = ROOT / html_name
        if src.exists():
            shutil.copy2(src, offline_dst / html_name)

    if (ROOT / "css").exists():
        shutil.copytree(ROOT / "css", offline_dst / "css", ignore=shutil.ignore_patterns(".DS_Store"))

    assets_dst = offline_dst / "assets"
    assets_dst.mkdir(parents=True, exist_ok=True)
    for asset_name in ["favicon.png", "favicon.svg", "seal-stamp.svg"]:
        src = ROOT / "assets" / asset_name
        if src.exists():
            shutil.copy2(src, assets_dst / asset_name)

    data_dst = offline_dst / "data"
    data_dst.mkdir(parents=True, exist_ok=True)
    for data_name in ["articles.json", "posts.json", "publications.json", "glossary.json", "quotes.json", "dictionary.json"]:
        src = ROOT / "data" / data_name
        if src.exists():
            shutil.copy2(src, data_dst / data_name)

    js_src = ROOT / "js"
    js_dst = offline_dst / "js"
    if js_src.exists():
        # Copy js scripts excluding redundant 69MB js/data audio/dictionary dumps
        shutil.copytree(js_src, js_dst, ignore=shutil.ignore_patterns("data", ".DS_Store"))


def main():
    if not SRC_SWIFT.exists():
        print(f"Missing Swift source: {SRC_SWIFT}", file=sys.stderr)
        sys.exit(1)

    if APP_BUNDLE.exists():
        shutil.rmtree(APP_BUNDLE)
    if DMG_STAGING.exists():
        shutil.rmtree(DMG_STAGING)

    contents = APP_BUNDLE / "Contents"
    macos_dir = contents / "MacOS"
    resources_dir = contents / "Resources"
    macos_dir.mkdir(parents=True, exist_ok=True)
    resources_dir.mkdir(parents=True, exist_ok=True)

    exe_path = macos_dir / "Htet Studio"

    run([
        "swiftc",
        "-O",
        "-target", "arm64-apple-macosx13.0",
        str(SRC_SWIFT),
        "-framework", "Cocoa",
        "-framework", "WebKit",
        "-framework", "UserNotifications",
        "-framework", "LocalAuthentication",
        "-framework", "UniformTypeIdentifiers",
        "-framework", "Security",
        "-framework", "CryptoKit",
        "-o", str(exe_path),
    ])

    if ICON_ICNS.exists():
        shutil.copy2(ICON_ICNS, resources_dir / "AppIcon.icns")

    bundle_resources(resources_dir)

    info_plist = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>Htet Studio</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>org.htetofficial.studio</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Htet Studio</string>
  <key>CFBundleDisplayName</key>
  <string>Htet Studio</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>2.1.0</string>
  <key>CFBundleVersion</key>
  <string>210</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSBiometricUsageDescription</key>
  <string>Use Touch ID to verify your identity for Htet Studio Passkey sign-in and screen lock.</string>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>Manuscript Document</string>
      <key>CFBundleTypeRole</key>
      <string>Editor</string>
      <key>LSHandlerRank</key>
      <string>Alternate</string>
      <key>LSItemContentTypes</key>
      <array>
        <string>org.openxmlformats.wordprocessingml.document</string>
        <string>net.daringfireball.markdown</string>
        <string>public.plain-text</string>
        <string>public.html</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
"""
    (contents / "Info.plist").write_text(info_plist, encoding="utf-8")

    run(["codesign", "-s", "-", "--force", "--deep", str(APP_BUNDLE)])
    run(["codesign", "--verify", "--deep", "--strict", "--verbose=2", str(APP_BUNDLE)])
    run([str(exe_path), "--smoke-check"])

    DMG_STAGING.mkdir(parents=True, exist_ok=True)
    shutil.copytree(APP_BUNDLE, DMG_STAGING / "Htet Studio.app", symlinks=True)
    os.symlink("/Applications", DMG_STAGING / "Applications")

    OUT_DMG.parent.mkdir(parents=True, exist_ok=True)
    if OUT_DMG.exists():
        OUT_DMG.unlink()

    run([
        "hdiutil", "create",
        "-volname", "Htet Studio",
        "-srcfolder", str(DMG_STAGING),
        "-ov",
        "-format", "UDZO",
        str(OUT_DMG),
    ])
    run(["hdiutil", "verify", str(OUT_DMG)])

    shutil.rmtree(DMG_STAGING)
    dmg_size = OUT_DMG.stat().st_size
    app_mb = sum(f.stat().st_size for f in APP_BUNDLE.rglob('*') if f.is_file()) / (1024 * 1024)
    print(f"SUCCESS: Built {APP_BUNDLE} ({app_mb:.1f} MB) and {OUT_DMG} ({dmg_size:,} bytes)")


if __name__ == "__main__":
    main()
