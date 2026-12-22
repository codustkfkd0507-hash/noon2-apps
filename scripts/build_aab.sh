#!/usr/bin/env bash
# Build one Capacitor app into an Android App Bundle (.aab).
# Usage: RUN_NUMBER=<ci run number> bash scripts/build_aab.sh <noon2cafe|noon2bounce>
set -euo pipefail

APP="${1:?usage: build_aab.sh <app dir>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Play Console versionCode base per app (monotonically increasing with CI run number)
case "$APP" in
  noon2cafe)   BASE_VERSION_CODE=1 ;;
  noon2bounce) BASE_VERSION_CODE=2 ;;
  *)           BASE_VERSION_CODE=1 ;;
esac
RUN_NUMBER="${RUN_NUMBER:-1}"
VERSION_CODE=$(( BASE_VERSION_CODE + RUN_NUMBER - 1 ))

echo "=== [$APP] npm install ==="
(cd "$APP" && npm install --no-audit --no-fund)

echo "=== [$APP] cap add android ==="
(cd "$APP" && npx cap add android)

echo "=== [$APP] cap sync android ==="
(cd "$APP" && npx cap sync android)

# Install the exact Android SDK platform the generated project asks for (best effort;
# GitHub-hosted runners may not ship the newest API level yet)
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

echo "=== [$APP] prepare android project (version $VERSION_CODE) ==="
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
fi
ls -lh "$OUT_DIR"
