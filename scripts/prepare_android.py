#!/usr/bin/env python3
"""Prepare a Capacitor-generated Android project before `./gradlew bundleRelease`.

Usage: python3 scripts/prepare_android.py <app_dir> <version_code>

- Sets versionName (from <app_dir>/package.json) and versionCode in android/app/build.gradle
- If <app_dir>/admob.json exists (or env ADMOB_APP_ID is set), injects the AdMob application ID
  into android/app/src/main/AndroidManifest.xml as
  <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="…"/>
  (Google Mobile Ads SDK crashes on start when this is missing.
   Expected format: ca-app-pub-<16 digits>~<10 digits>)
- If env KEYSTORE_BASE64 / KEYSTORE_PASSWORD / KEY_ALIAS / KEY_PASSWORD are set,
  writes the upload keystore + android/keystore.properties and patches build.gradle
  so the release build is signed automatically.
- With no keystore secrets, the release bundle stays unsigned (Play Console will reject it;
  use it only to verify the build). scripts/build_aab.sh renames it to *-unsigned.aab.
"""
import base64
import json
import os
import pathlib
import re
import sys


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: prepare_android.py <app_dir> <version_code>", file=sys.stderr)
        return 2
    app = pathlib.Path(sys.argv[1]).resolve()
    version_code = int(sys.argv[2])

    pkg = app / "package.json"
    version_name = json.loads(pkg.read_text(encoding="utf-8")).get("version", "1.0.0")

    gradle = app / "android" / "app" / "build.gradle"
    if not gradle.exists():
        print(f"missing {gradle}", file=sys.stderr)
        return 1
    s = gradle.read_text(encoding="utf-8")

    s, n_code = re.subn(r"(versionCode\s+)\d+", lambda m: f"{m.group(1)}{version_code}", s, count=1)
    s, n_name = re.subn(
        r'(versionName\s+)(["\'])[^"\']*\2',
        lambda m: f'{m.group(1)}{m.group(2)}{version_name}{m.group(2)}',
        s,
        count=1,
    )
    print(f"[prepare] {app.name}: versionName={version_name} (patched={n_name}), versionCode={version_code} (patched={n_code})")
    if not (n_code and n_name):
        print("WARNING: versionCode/versionName not found in build.gradle", file=sys.stderr)

    # ---- AdMob APPLICATION_ID meta-data ------------------------------------------------
    admob_app_id = os.environ.get("ADMOB_APP_ID", "").strip()
    admob_cfg = app / "admob.json"
    if not admob_app_id and admob_cfg.exists():
        try:
            admob_app_id = str(json.loads(admob_cfg.read_text(encoding="utf-8")).get("appId", "")).strip()
        except Exception as exc:  # noqa: BLE001
            print(f"WARNING: cannot read {admob_cfg}: {exc}", file=sys.stderr)

    manifest = app / "android" / "app" / "src" / "main" / "AndroidManifest.xml"
    if admob_app_id:
        if not re.match(r"^ca-app-pub-\d{16}~\d{10}$", admob_app_id):
            print(f"ERROR: invalid AdMob App ID {admob_app_id!r} (expected ca-app-pub-<16 digits>~<10 digits>)", file=sys.stderr)
            return 1
        if not manifest.exists():
            print(f"missing {manifest}", file=sys.stderr)
            return 1
        m = manifest.read_text(encoding="utf-8")
        # Drop a tag injected by an earlier run (or a hand-added one) and re-insert with the current value.
        m = re.sub(
            r'\s*<meta-data\b[^>]*android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*/>',
            "",
            m,
        )
        app_tag = re.search(r"<application\b[^>]*>", m)
        if not app_tag:
            print("WARNING: <application> tag not found in AndroidManifest.xml; AdMob App ID not injected", file=sys.stderr)
        else:
            meta = (
                "\n        <!-- AdMob application ID (injected by scripts/prepare_android.py) -->\n"
                "        <meta-data\n"
                "            android:name=\"com.google.android.gms.ads.APPLICATION_ID\"\n"
                f"            android:value=\"{admob_app_id}\" />"
            )
            m = m[: app_tag.end()] + meta + m[app_tag.end():]
            manifest.write_text(m, encoding="utf-8")
            print(f"[prepare] {app.name}: AdMob APPLICATION_ID meta-data injected ({admob_app_id})")
    else:
        print(f"[prepare] {app.name}: no admob.json / ADMOB_APP_ID -> AdMob meta-data skipped")

    ks_b64 = os.environ.get("KEYSTORE_BASE64", "").strip()
    if ks_b64:
        ks_pass = os.environ.get("KEYSTORE_PASSWORD", "")
        key_alias = os.environ.get("KEY_ALIAS", "")
        key_pass = os.environ.get("KEY_PASSWORD", "")
        if not (ks_pass and key_alias and key_pass):
            print("KEYSTORE_BASE64 is set but KEYSTORE_PASSWORD / KEY_ALIAS / KEY_PASSWORD is missing", file=sys.stderr)
            return 1

        # storeFile is resolved relative to the app module dir by build.gradle `file(...)`
        ks_path = app / "android" / "app" / "upload-keystore.jks"
        ks_path.write_bytes(base64.b64decode(ks_b64))
        (app / "android" / "keystore.properties").write_text(
            "storeFile=upload-keystore.jks\n"
            f"storePassword={ks_pass}\n"
            f"keyAlias={key_alias}\n"
            f"keyPassword={key_pass}\n",
            encoding="utf-8",
        )

        # 1) load keystore.properties (inserted right after the plugin declaration so a
        #    `plugins { }` block stays the first statement of the Gradle script)
        loader = (
            "\ndef keystoreProperties = new Properties()\n"
            "def keystorePropertiesFile = rootProject.file(\"keystore.properties\")\n"
            "if (keystorePropertiesFile.exists()) {\n"
            "    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))\n"
            "}\n"
        )
        plugin_re = re.compile(r"^(\s*)(plugins\s*\{[^}]*\}|apply\s+plugin\s*:.*)$", re.M)
        m = plugin_re.search(s)
        if m:
            s = s[: m.end()] + "\n" + loader + s[m.end():]
        else:
            s = loader + "\n" + s

        # 2) signingConfigs.release inside the android { } block
        signing_block = (
            "\n    signingConfigs {\n"
            "        release {\n"
            "            storeFile file(keystoreProperties['storeFile'])\n"
            "            storePassword keystoreProperties['storePassword']\n"
            "            keyAlias keystoreProperties['keyAlias']\n"
            "            keyPassword keystoreProperties['keyPassword']\n"
            "        }\n"
            "    }\n"
        )
        s, n_android = re.subn(r"(?m)^(\s*android\s*\{)\s*$", lambda mm: mm.group(1) + signing_block, s, count=1)
        if not n_android:
            print("WARNING: `android {` block not found; signingConfigs not injected", file=sys.stderr)

        # 3) buildTypes.release -> signingConfig signingConfigs.release
        s, n_rel = re.subn(
            r"(buildTypes\s*\{[\s\S]*?release\s*\{)",
            lambda mm: mm.group(1) + "\n            signingConfig signingConfigs.release",
            s,
            count=1,
        )
        if not n_rel:
            print("WARNING: buildTypes.release block not found; signingConfig not wired", file=sys.stderr)

        print(f"[prepare] {app.name}: signing enabled (upload-keystore.jks, android {n_android}, release {n_rel})")
    else:
        print(f"[prepare] {app.name}: no KEYSTORE_BASE64 secret -> release bundle will be UNSIGNED")
        print("SIGNED=false")

    gradle.write_text(s, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
