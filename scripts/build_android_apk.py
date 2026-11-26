#!/usr/bin/env python3
"""
Htet Official — Native Android APK Build System
Uses Android SDK 35 Build Tools directly with OpenJDK 17 to compile and sign
a production-grade, offline-capable Native Android WebView APK in seconds.
"""

import os
import sys
import shutil
import subprocess

WORKSPACE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(WORKSPACE, "android-native")
JAVA_HOME = "/opt/homebrew/opt/openjdk@17"
BUILD_TOOLS = os.path.expanduser("~/Library/Android/sdk/build-tools/35.0.0")
ANDROID_JAR = os.path.expanduser("~/Library/Android/sdk/platforms/android-35/android.jar")

ENV = os.environ.copy()
ENV["JAVA_HOME"] = JAVA_HOME
ENV["PATH"] = f"{JAVA_HOME}/bin:{BUILD_TOOLS}:{ENV.get('PATH', '')}"

def run_cmd(cmd, cwd=BUILD_DIR):
    print(f"[CMD] {cmd if isinstance(cmd, str) else ' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=cwd, env=ENV, shell=isinstance(cmd, str), capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[ERROR] Return code {res.returncode}")
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        sys.exit(1)
    return res.stdout

def prepare_directories():
    if os.path.exists(BUILD_DIR):
        shutil.rmtree(BUILD_DIR)
    os.makedirs(os.path.join(BUILD_DIR, "res", "values"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "res", "layout"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "res", "drawable"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "src", "org", "htetofficial", "app"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "bin"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "gen"), exist_ok=True)
    os.makedirs(os.path.join(BUILD_DIR, "assets", "www"), exist_ok=True)

def generate_icons():
    src_icon = os.path.join(WORKSPACE, "assets", "favicon.png")
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192
    }
    for folder, size in densities.items():
        out_dir = os.path.join(BUILD_DIR, "res", folder)
        os.makedirs(out_dir, exist_ok=True)
        out_file = os.path.join(out_dir, "ic_launcher.png")
        round_file = os.path.join(out_dir, "ic_launcher_round.png")
        subprocess.run(["sips", "-z", str(size), str(size), src_icon, "--out", out_file], check=True, stdout=subprocess.DEVNULL)
        shutil.copyfile(out_file, round_file)
    print("✓ App icons generated across all mipmap densities")

def copy_web_assets():
    dest_www = os.path.join(BUILD_DIR, "assets", "www")
    # Include all web pages, css, fonts, data, and configs
    items = [
        "index.html", "articles.html", "publications.html", "journal.html",
        "glossary.html", "about.html", "contact.html", "technology.html",
        "dictionary.html", "translate.html", "article.html", "offline.html", "404.html",
        "manifest.json", "manifest.webmanifest", "sw.js",
        "css", "fonts", "data"
    ]
    for item in items:
        src = os.path.join(WORKSPACE, item)
        dst = os.path.join(dest_www, item)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*"))
        elif os.path.isfile(src):
            shutil.copy2(src, dst)

    # Copy js excluding js/data (duplicate backup of data/)
    shutil.copytree(
        os.path.join(WORKSPACE, "js"),
        os.path.join(dest_www, "js"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "data")
    )

    # Copy assets excluding assets/audio (audio is streamed on demand / synthesized)
    shutil.copytree(
        os.path.join(WORKSPACE, "assets"),
        os.path.join(dest_www, "assets"),
        ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__", ".git*", "audio")
    )
    print("✓ Web assets bundled into assets/www (optimized without redundant audio dumps)")

def write_manifest():
    manifest_content = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="org.htetofficial.app"
    android:versionCode="1"
    android:versionName="1.0.0">

    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />

    <application
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="true"
        android:supportsRtl="false"
        android:largeHeap="true">

        <activity
            android:name="org.htetofficial.app.MainActivity"
            android:label="@string/app_name"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout|uiMode"
            android:windowSoftInputMode="adjustResize"
            android:exported="true">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Deep linking -->
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="web.htetofficial.workers.dev" />
                <data android:scheme="https" android:host="htetofficial.github.io" />
            </intent-filter>
        </activity>
    </application>
</manifest>
"""
    with open(os.path.join(BUILD_DIR, "AndroidManifest.xml"), "w") as f:
        f.write(manifest_content.strip())
    print("✓ AndroidManifest.xml created")

def write_resources():
    strings = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">ထက်</string>
    <string name="exit_prompt">ထွက်ရန် နောက်တစ်ကြိမ် ထပ်နှိပ်ပါ</string>
    <string name="download_started">ဖိုင် ဒေါင်းလုဒ်စတင်နေပါပြီ...</string>
</resources>
"""
    with open(os.path.join(BUILD_DIR, "res", "values", "strings.xml"), "w") as f:
        f.write(strings.strip())

    colors = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#B83A2D</color>
    <color name="colorPrimaryDark">#9E2F23</color>
    <color name="colorAccent">#B83A2D</color>
    <color name="windowBackground">#FAF8F5</color>
</resources>
"""
    with open(os.path.join(BUILD_DIR, "res", "values", "colors.xml"), "w") as f:
        f.write(colors.strip())

    styles = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.DeviceDefault.Light.NoActionBar">
        <item name="android:windowBackground">@color/windowBackground</item>
        <item name="android:statusBarColor">@color/windowBackground</item>
        <item name="android:windowLightStatusBar">true</item>
    </style>
</resources>
"""
    with open(os.path.join(BUILD_DIR, "res", "values", "styles.xml"), "w") as f:
        f.write(styles.strip())

    layout = """<?xml version="1.0" encoding="utf-8"?>
<RelativeLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@color/windowBackground">

    <WebView
        android:id="@+id/webview"
        android:layout_width="match_parent"
        android:layout_height="match_parent" />

    <ProgressBar
        android:id="@+id/progressBar"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="4dp"
        android:layout_alignParentTop="true"
        android:max="100"
        android:visibility="gone" />

</RelativeLayout>
"""
    with open(os.path.join(BUILD_DIR, "res", "layout", "activity_main.xml"), "w") as f:
        f.write(layout.strip())
    print("✓ XML resources created")

def write_java_source():
    java_code = """package org.htetofficial.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.InputStream;

public class MainActivity extends Activity {
    private WebView webView;
    private ProgressBar progressBar;
    private long lastBackPressedTime = 0;
    private ValueCallback<Uri[]> uploadMessage;
    private final static int FILECHOOSER_RESULTCODE = 1;

    private static final String ONLINE_URL = "https://web.htetofficial.workers.dev/";
    private static final String LOCAL_URL = "file:///android_asset/www/index.html";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        progressBar = findViewById(R.id.progressBar);

        setupWebView();

        // Determine online vs offline asset routing
        if (isNetworkAvailable()) {
            webView.loadUrl(ONLINE_URL);
        } else {
            webView.loadUrl(LOCAL_URL);
        }
    }

    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Append custom user agent
        String defaultUa = settings.getUserAgentString();
        settings.setUserAgentString(defaultUa + " HtetNativeApp/1.0.0 (Android; Mobile)");

        CookieManager.getInstance().setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress < 100) {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                } else {
                    progressBar.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (uploadMessage != null) {
                    uploadMessage.onReceiveValue(null);
                }
                uploadMessage = filePathCallback;

                Intent intent = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    intent = fileChooserParams.createIntent();
                } else {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.setType("*/*");
                }
                try {
                    startActivityForResult(intent, FILECHOOSER_RESULTCODE);
                    return true;
                } catch (Exception e) {
                    uploadMessage = null;
                    return false;
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    return handleUrl(request.getUrl().toString());
                }
                return false;
            }

            private boolean handleUrl(String url) {
                if (url == null) return false;

                // Handle Telegram, Intent, Mailto, Telephone
                if (url.startsWith("tg:") || url.contains("t.me/") || url.startsWith("intent:") ||
                    url.startsWith("mailto:") || url.startsWith("tel:") || url.startsWith("whatsapp:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(intent);
                        return true;
                    } catch (Exception e) {
                        return false;
                    }
                }

                // If loading an external domain, open in system browser
                Uri uri = Uri.parse(url);
                String host = uri.getHost();
                if (host != null && !host.contains("htetofficial") && !host.contains("localhost") && !url.startsWith("file://")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                        startActivity(intent);
                        return true;
                    } catch (Exception e) {
                        return false;
                    }
                }

                return false;
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                // If live workers fails, automatically fall back to bundled offline assets
                if (failingUrl != null && failingUrl.startsWith("http")) {
                    view.loadUrl(LOCAL_URL);
                }
            }
        });

        // Setup File Downloader for PDF monographs and markdown articles
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    request.setMimeType(mimeType);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    request.addRequestHeader("cookie", cookies);
                    request.addRequestHeader("User-Agent", userAgent);
                    request.setDescription("Downloading file from Htet Official...");
                    String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    request.setTitle(filename);
                    request.allowScanningByMediaScanner();
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);

                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    dm.enqueue(request);
                    Toast.makeText(MainActivity.this, getString(R.string.download_started) + " " + filename, Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    // Fallback to external browser intent
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                }
            }
        });
    }

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        NetworkInfo activeNetwork = cm.getActiveNetworkInfo();
        return activeNetwork != null && activeNetwork.isConnectedOrConnecting();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }

        long currentTime = System.currentTimeMillis();
        if (currentTime - lastBackPressedTime < 2000) {
            super.onBackPressed();
        } else {
            lastBackPressedTime = currentTime;
            Toast.makeText(this, getString(R.string.exit_prompt), Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILECHOOSER_RESULTCODE) {
            if (uploadMessage == null) return;
            uploadMessage.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            uploadMessage = null;
        } else {
            super.onActivityResult(requestCode, resultCode, data);
        }
    }
}
"""
    java_file = os.path.join(BUILD_DIR, "src", "org", "htetofficial", "app", "MainActivity.java")
    with open(java_file, "w") as f:
        f.write(java_code.strip())
    print("✓ MainActivity.java created")

def generate_keystore():
    keystore = os.path.join(BUILD_DIR, "debug.keystore")
    if os.path.exists(keystore):
        return
    keytool = os.path.join(JAVA_HOME, "bin", "keytool")
    cmd = [
        keytool, "-genkeypair", "-v",
        "-keystore", keystore,
        "-alias", "androiddebugkey",
        "-storepass", "android",
        "-keypass", "android",
        "-keyalg", "RSA",
        "-keysize", "2048",
        "-validity", "10000",
        "-dname", "CN=Htet Official,OU=Mobile,O=Htet,L=Yangon,ST=Yangon,C=MM"
    ]
    run_cmd(cmd)
    print("✓ Debug keystore generated")

def compile_and_package():
    aapt2 = os.path.join(BUILD_TOOLS, "aapt2")
    javac = os.path.join(JAVA_HOME, "bin", "javac")
    d8 = os.path.join(BUILD_TOOLS, "d8")
    zipalign = os.path.join(BUILD_TOOLS, "zipalign")
    apksigner = os.path.join(BUILD_TOOLS, "apksigner")

    # 1. Compile resources
    print("-> Compiling resources with aapt2...")
    run_cmd(f"{aapt2} compile --dir res -o compiled_res.zip")

    # 2. Link resources and produce base.apk
    print("-> Linking resources with aapt2...")
    run_cmd(f"{aapt2} link -o base.apk -I {ANDROID_JAR} --manifest AndroidManifest.xml compiled_res.zip --java gen -A assets")

    # 3. Compile Java sources
    print("-> Compiling Java sources with javac...")
    java_files = [
        os.path.join(BUILD_DIR, "src", "org", "htetofficial", "app", "MainActivity.java"),
        os.path.join(BUILD_DIR, "gen", "org", "htetofficial", "app", "R.java")
    ]
    javac_cmd = [
        javac, "-source", "1.8", "-target", "1.8",
        "-bootclasspath", ANDROID_JAR,
        "-cp", f"{ANDROID_JAR}:{os.path.join(BUILD_DIR, 'gen')}",
        "-d", os.path.join(BUILD_DIR, "bin")
    ] + java_files
    run_cmd(javac_cmd)

    # 4. Dex with D8
    print("-> Dexing bytecodes with D8...")
    bin_dir = os.path.join(BUILD_DIR, "bin")
    class_files = [os.path.join(bin_dir, "org", "htetofficial", "app", f) for f in os.listdir(os.path.join(bin_dir, "org", "htetofficial", "app")) if f.endswith(".class")]
    d8_cmd = [d8] + class_files + ["--output", bin_dir, "--lib", ANDROID_JAR, "--min-api", "26"]
    run_cmd(d8_cmd)

    # 5. Add classes.dex to base.apk
    print("-> Packaging classes.dex into APK...")
    run_cmd("zip -u ../base.apk classes.dex", cwd=bin_dir)

    # 6. Zipalign APK (4-byte alignment)
    print("-> Aligning APK with zipalign...")
    run_cmd(f"{zipalign} -f -p 4 base.apk htet-aligned.apk")

    # 7. Sign APK
    print("-> Signing APK with apksigner...")
    keystore = os.path.join(BUILD_DIR, "debug.keystore")
    run_cmd(f"{apksigner} sign --ks {keystore} --ks-pass pass:android --key-pass pass:android --out htet-official.apk htet-aligned.apk")

    # 8. Verify APK
    print("-> Verifying APK signature...")
    run_cmd(f"{apksigner} verify -v htet-official.apk")

    # Copy to downloads folder in workspace
    downloads_dir = os.path.join(WORKSPACE, "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    out_apk = os.path.join(downloads_dir, "htet-official.apk")
    out_apk_short = os.path.join(downloads_dir, "htet.apk")
    shutil.copyfile(os.path.join(BUILD_DIR, "htet-official.apk"), out_apk)
    shutil.copyfile(os.path.join(BUILD_DIR, "htet-official.apk"), out_apk_short)

    size_mb = os.path.getsize(out_apk) / (1024 * 1024)
    print(f"\n=======================================================")
    print(f"🎉 SUCCESS! Android APK built and verified successfully!")
    print(f"📦 Output: {out_apk} ({size_mb:.2f} MB)")
    print(f"📦 Mirror: {out_apk_short}")
    print(f"=======================================================\n")

if __name__ == "__main__":
    print("--- Starting Htet Official Android APK Build ---")
    prepare_directories()
    generate_icons()
    write_manifest()
    write_resources()
    write_java_source()
    copy_web_assets()
    generate_keystore()
    compile_and_package()
