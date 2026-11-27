#!/usr/bin/env python3
"""
Htet Browser - Native macOS ARM64 Chromium Engine Build & Packaging Script
Embeds genuine Apple Silicon Chromium (Blink + V8 + WebAuthn / Passkeys) directly
into Htet.app and creates the production DMG installer.
"""

import os
import sys
import shutil
import subprocess
import plistlib
import urllib.request

WORKSPACE = "/Users/htet/Downloads/ထက်၂"
BUILD_DIR = os.path.join(WORKSPACE, "macos-native")
APP_BUNDLE = os.path.join(BUILD_DIR, "Htet.app")
CONTENTS = os.path.join(APP_BUNDLE, "Contents")
MACOS_DIR = os.path.join(CONTENTS, "MacOS")
RESOURCES_DIR = os.path.join(CONTENTS, "Resources")
APP_RESOURCES = os.path.join(RESOURCES_DIR, "app")
SRC_CHROMIUM = os.path.join(WORKSPACE, "src-chromium")
ELECTRON_ZIP = "/tmp/electron_test.zip"
ELECTRON_URL = "https://github.com/electron/electron/releases/download/v33.2.1/electron-v33.2.1-darwin-arm64.zip"

def run_cmd(cmd, cwd=WORKSPACE):
    print(f"[CMD] {cmd if isinstance(cmd, str) else ' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[ERROR] Return code {res.returncode}")
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        sys.exit(1)
    return res.stdout

def ensure_chromium_runtime():
    if not os.path.exists(ELECTRON_ZIP) or os.path.getsize(ELECTRON_ZIP) < 50 * 1024 * 1024:
        print("-> Downloading Chromium ARM64 runtime (Electron v33)...")
        urllib.request.urlretrieve(ELECTRON_URL, ELECTRON_ZIP)
        print("✓ Runtime archive downloaded")
    else:
        size_mb = os.path.getsize(ELECTRON_ZIP) / (1024 * 1024)
        print(f"✓ Using cached Chromium ARM64 archive ({size_mb:.1f} MB)")

def prepare_directories():
    print("-> Preparing build workspace...")
    if os.path.exists(BUILD_DIR):
        shutil.rmtree(BUILD_DIR)
    os.makedirs(BUILD_DIR, exist_ok=True)
    print("✓ macos-native prepared")

def generate_app_icon():
    print("-> Generating high-resolution Retina AppIcon.icns...")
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

    icns_path = os.path.join(BUILD_DIR, "AppIcon.icns")
    run_cmd(f"iconutil -c icns {iconset_dir} -o {icns_path}")
    print("✓ AppIcon.icns generated successfully")

def extract_and_brand_chromium():
    print("-> Extracting genuine Chromium engine bundle...")
    staging = os.path.join(BUILD_DIR, "staging")
    if os.path.exists(staging):
        shutil.rmtree(staging)
    os.makedirs(staging, exist_ok=True)

    # Use native unzip to preserve Mach-O symlinks in frameworks
    run_cmd(f"unzip -q {ELECTRON_ZIP} -d {staging}")

    # Move Electron.app to Htet.app
    extracted_app = os.path.join(staging, "Electron.app")
    if not os.path.exists(extracted_app):
        print("[ERROR] Electron.app not found in zip")
        sys.exit(1)

    shutil.move(extracted_app, APP_BUNDLE)
    shutil.rmtree(staging)

    # Rename executable
    electron_bin = os.path.join(MACOS_DIR, "Electron")
    htet_bin = os.path.join(MACOS_DIR, "Htet")
    if os.path.exists(electron_bin):
        os.rename(electron_bin, htet_bin)
    print("✓ Native binary rebranded to Contents/MacOS/Htet")

    # Update Info.plist
    plist_path = os.path.join(CONTENTS, "Info.plist")
    with open(plist_path, "rb") as f:
        plist = plistlib.load(f)

    plist["CFBundleDisplayName"] = "Htet Browser"
    plist["CFBundleName"] = "Htet Browser"
    plist["CFBundleIdentifier"] = "org.htetofficial.browser"
    plist["CFBundleExecutable"] = "Htet"
    plist["CFBundleIconFile"] = "AppIcon.icns"
    plist["CFBundleVersion"] = "3.0.0"
    plist["CFBundleShortVersionString"] = "3.0.0"
    plist["NSBluetoothAlwaysUsageDescription"] = "Htet Browser uses Bluetooth to support FIDO2 and Apple Passkey security keys."
    plist["NSCameraUsageDescription"] = "Htet Browser requires camera access for WebRTC and camera permissions."
    plist["NSMicrophoneUsageDescription"] = "Htet Browser requires microphone access for audio and voice communication."
    plist["NSLocationWhenInUseUsageDescription"] = "Htet Browser uses location when requested by websites."

    with open(plist_path, "wb") as f:
        plistlib.dump(plist, f)
    print("✓ Info.plist configured with identity & security permissions")

    # Place AppIcon.icns
    generated_icns = os.path.join(BUILD_DIR, "AppIcon.icns")
    if os.path.exists(generated_icns):
        shutil.copy2(generated_icns, os.path.join(RESOURCES_DIR, "AppIcon.icns"))

    # Embed src-chromium into Resources/app
    print("-> Embedding Chromium browser application (UI, tabs, quotes, dictionary)...")
    if os.path.exists(APP_RESOURCES):
        shutil.rmtree(APP_RESOURCES)
    shutil.copytree(SRC_CHROMIUM, APP_RESOURCES, ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__"))
    print("✓ Chromium browser application embedded into Contents/Resources/app")

def sign_bundle():
    print("-> Codesigning Htet.app bundle...")
    run_cmd(f"codesign -s - --force --deep {APP_BUNDLE}")
    print("✓ Bundle signed successfully")

def package_dmg():
    print("-> Creating DMG installer...")
    downloads_dir = os.path.join(WORKSPACE, "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    out_dmg = os.path.join(downloads_dir, "Htet-Official-macOS-arm64.dmg")
    mirror_dmg = os.path.join(downloads_dir, "Htet.dmg")

    for d in [out_dmg, mirror_dmg]:
        if os.path.exists(d):
            os.remove(d)

    dmg_staging = os.path.join(BUILD_DIR, "dmg_staging")
    if os.path.exists(dmg_staging):
        shutil.rmtree(dmg_staging)
    os.makedirs(dmg_staging, exist_ok=True)

    shutil.copytree(APP_BUNDLE, os.path.join(dmg_staging, "Htet.app"), symlinks=True)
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

    # Clean staging immediately
    if os.path.exists(dmg_staging):
        shutil.rmtree(dmg_staging)

    size_mb = os.path.getsize(out_dmg) / (1024 * 1024)
    print(f"\n=======================================================")
    print(f"🎉 SUCCESS! Htet Browser v3.0 (Chromium Edition) built!")
    print(f"📦 DMG Output: {out_dmg} ({size_mb:.2f} MB)")
    print(f"📦 Mirror: {mirror_dmg}")
    print(f"📦 App Bundle: {APP_BUNDLE}")
    print(f"=======================================================\n")

if __name__ == "__main__":
    print("=== Starting Htet Browser v3.0 Native Chromium Build Engine ===")
    ensure_chromium_runtime()
    prepare_directories()
    generate_app_icon()
    extract_and_brand_chromium()
    sign_bundle()
    package_dmg()
