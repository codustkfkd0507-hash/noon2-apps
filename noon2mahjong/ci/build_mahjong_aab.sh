#!/usr/bin/env bash
# Build noon2mahjong (눈투나잇 마작) into a signed Android App Bundle (.aab) on CI.
# Called by .github/workflows/build-mahjong-aab.yml.
# Secrets used: KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD
# Optional env: VERSION_CODE_IN (override; otherwise noon2mahjong/version_code.txt)
set -euo pipefail

APP=noon2mahjong
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "=== [$APP] npm install ==="
(cd "$APP" && npm install --no-audit --no-fund)

echo "=== [$APP] cap add android ==="
(cd "$APP" && npx cap add android)

echo "=== [$APP] cap sync android ==="
(cd "$APP" && npx cap sync android)

# Install the exact Android SDK platform the generated project asks for
SDK_API="$(sed -n 's/.*compileSdkVersion *= *\([0-9][0-9]*\).*/\1/p' "$APP/android/variables.gradle" 2>/dev/null | head -1)"
SDKROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
SDKMANAGER="$(command -v sdkmanager || true)"
if [ -z "$SDKMANAGER" ] && [ -n "$SDKROOT" ]; then
  SDKMANAGER="$(ls -d "$SDKROOT"/cmdline-tools/*/bin/sdkmanager 2>/dev/null | tail -1 || true)"
fi
if [ -n "$SDK_API" ] && [ -n "$SDKMANAGER" ] && [ -x "$SDKMANAGER" ]; then
  echo "=== [$APP] Android SDK platform $SDK_API ($SDKMANAGER) ==="
  yes | "$SDKMANAGER" --licenses >/dev/null 2>&1 || true
  "$SDKMANAGER" "platforms;android-$SDK_API" >/dev/null 2>&1 || echo "sdkmanager platform install skipped/failed (AGP may auto-download)"
  "$SDKMANAGER" "build-tools;$SDK_API.0.0" >/dev/null 2>&1 || true
fi

# versionCode: explicit override > noon2mahjong/version_code.txt (bump by hand before each upload)
VERSION_CODE="${VERSION_CODE_IN:-}"
if [ -z "$VERSION_CODE" ]; then VERSION_CODE="$(tr -d '[:space:]' < "$APP/version_code.txt")"; fi
echo "=== [$APP] versionCode=$VERSION_CODE ==="

echo "=== [$APP] prepare android project ==="
python3 scripts/prepare_android.py "$APP" "$VERSION_CODE"

echo "=== [$APP] gradle bundleRelease ==="
(cd "$APP/android" && ./gradlew bundleRelease --no-daemon --stacktrace)

OUT_DIR="$APP/android/app/build/outputs/bundle/release"
AAB="$OUT_DIR/app-release.aab"
if [ ! -f "$AAB" ]; then
  echo "ERROR: $AAB was not produced" >&2
  ls -la "$OUT_DIR" || true
  exit 1
fi
if [ -z "${KEYSTORE_BASE64:-}" ]; then
  mv "$AAB" "$OUT_DIR/app-release-unsigned.aab"
  echo "NOTE: no keystore secret -> saved as app-release-unsigned.aab"
else
  echo "Signed release bundle ready: $AAB"
  echo "=== [$APP] signature check ==="
  keytool -printcert -jarfile "$AAB" 2>&1 | head -30 || true
  jarsigner -verify -verbose -certs "$AAB" 2>&1 | tail -8 || true
fi
ls -lh "$OUT_DIR"
