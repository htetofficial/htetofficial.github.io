#!/usr/bin/env python3
"""
Build True Native Multi-File SwiftUI macOS App (.app & .dmg)
Compiles all Swift modules under macos-studio/Sources/, bundles native assets,
nara_synth.py, and Built-in Nara Mini v1 (Shoon) voice model inside Contents/Resources/.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES_DIR = ROOT / "macos-studio" / "Sources"
RESOURCES_SRC = ROOT / "macos-studio" / "Resources"
ICON_ICNS = ROOT / "macos-native" / "AppIcon.icns"
SEAL_SVG = ROOT / "assets" / "seal-stamp.svg"
SHOON_LOCAL_MODEL = Path.home() / "HtetStudioLocal" / "ai" / "tts" / "nara-mini-v1"

BUILD_DIR = ROOT / "macos-studio" / "build"
APP_BUNDLE = BUILD_DIR / "Htet Studio.app"
DMG_STAGING = BUILD_DIR / "dmg_staging"
WEB_DMG = ROOT / "downloads" / "Htet-Studio-macOS-arm64.dmg"
FULL_LOCAL_DMG = BUILD_DIR / "Htet-Studio-BuiltIn-Shoon-macOS-arm64.dmg"


def run(cmd):
    print("+", " ".join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], check=True)


def create_dmg(src_app: Path, out_dmg: Path):
    if DMG_STAGING.exists():
        shutil.rmtree(DMG_STAGING)
    DMG_STAGING.mkdir(parents=True, exist_ok=True)
    shutil.copytree(src_app, DMG_STAGING / "Htet Studio.app", symlinks=True)
    os.symlink("/Applications", DMG_STAGING / "Applications")
    out_dmg.parent.mkdir(parents=True, exist_ok=True)
    if out_dmg.exists():
        out_dmg.unlink()
    run([
        "hdiutil", "create",
        "-volname", "Htet Studio",
        "-srcfolder", str(DMG_STAGING),
        "-ov",
        "-format", "UDZO",
        str(out_dmg),
    ])
    run(["hdiutil", "verify", str(out_dmg)])
    shutil.rmtree(DMG_STAGING)


def main():
    swift_files = sorted(str(p) for p in SOURCES_DIR.rglob("*.swift"))
    if not swift_files:
        print(f"No .swift files found under {SOURCES_DIR}", file=sys.stderr)
        sys.exit(1)

    if APP_BUNDLE.exists():
        shutil.rmtree(APP_BUNDLE)

    contents = APP_BUNDLE / "Contents"
    macos_dir = contents / "MacOS"
    resources_dir = contents / "Resources"
    macos_dir.mkdir(parents=True, exist_ok=True)
    resources_dir.mkdir(parents=True, exist_ok=True)

    exe_path = macos_dir / "Htet Studio"

    run([
        "swiftc",
        "-O",
        "-parse-as-library",
        "-target", "arm64-apple-macosx14.0",
        *swift_files,
        "-framework", "Cocoa",
        "-framework", "SwiftUI",
        "-framework", "AVFoundation",
        "-framework", "PDFKit",
        "-framework", "LocalAuthentication",
        "-framework", "Security",
        "-framework", "CryptoKit",
        "-framework", "UniformTypeIdentifiers",
        "-o", str(exe_path),
    ])

    if ICON_ICNS.exists():
        shutil.copy2(ICON_ICNS, resources_dir / "AppIcon.icns")
    if SEAL_SVG.exists():
        shutil.copy2(SEAL_SVG, resources_dir / "seal-stamp.svg")
    synth_src = RESOURCES_SRC / "nara_synth.py"
    if synth_src.exists():
        shutil.copy2(synth_src, resources_dir / "nara_synth.py")

    # Copy frontend for Nara Mini v1 into Web/Light bundle first
    nara_res = resources_dir / "nara-mini-v1"
    if SHOON_LOCAL_MODEL.exists():
        nara_res.mkdir(parents=True, exist_ok=True)
        for cfg in ["config.json", "inference_config.json", "LICENSE", "NOTICE"]:
            p = SHOON_LOCAL_MODEL / cfg
            if p.exists():
                shutil.copy2(p, nara_res / cfg)
        if (SHOON_LOCAL_MODEL / "frontend").exists():
            shutil.copytree(
                SHOON_LOCAL_MODEL / "frontend",
                nara_res / "frontend",
                ignore=shutil.ignore_patterns("__pycache__", ".DS_Store", "*.pyc"),
            )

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
  <string>3.3.0</string>
  <key>CFBundleVersion</key>
  <string>330</string>
  <key>LSMinimumSystemVersion</key>
  <string>14.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSBiometricUsageDescription</key>
  <string>Use Touch ID to unlock Htet Studio and verify Keychain Passkeys.</string>
</dict>
</plist>
"""
    (contents / "Info.plist").write_text(info_plist, encoding="utf-8")

    # 1. Build GitHub-distributable Native DMG (< 100 MB GitHub file cap)
    run(["codesign", "-s", "-", "--force", "--deep", str(APP_BUNDLE)])
    run(["codesign", "--verify", "--deep", "--strict", str(APP_BUNDLE)])
    run([str(exe_path), "--smoke-check"])
    create_dmg(APP_BUNDLE, WEB_DMG)

    # 2. Bundle full 181 MB Nara Mini v1 Shoon voice model directly inside Htet Studio.app!
    shoon_dir = SHOON_LOCAL_MODEL / "onnx" / "shoon"
    if shoon_dir.exists():
        onnx_dst = nara_res / "onnx" / "shoon"
        onnx_dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(shoon_dir, onnx_dst, ignore=shutil.ignore_patterns(".DS_Store"))
        run(["codesign", "-s", "-", "--force", "--deep", str(APP_BUNDLE)])
        run(["codesign", "--verify", "--deep", "--strict", str(APP_BUNDLE)])
        run([str(exe_path), "--smoke-check"])
        create_dmg(APP_BUNDLE, FULL_LOCAL_DMG)

    app_mb = sum(f.stat().st_size for f in APP_BUNDLE.rglob("*") if f.is_file()) / (1024 * 1024)
    print(f"SUCCESS: Native Multi-File Htet Studio.app ({app_mb:.1f} MB)")
    print(f"WEB DMG (<100MB GitHub limit): {WEB_DMG} ({WEB_DMG.stat().st_size:,} bytes)")
    if FULL_LOCAL_DMG.exists():
        print(f"FULL BUILT-IN SHOON DMG: {FULL_LOCAL_DMG} ({FULL_LOCAL_DMG.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
