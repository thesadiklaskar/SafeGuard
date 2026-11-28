#!/usr/bin/env sh
# One process owns the complete smoke test. Keep compound shell statements here,
# not inline in the YAML action input, which may split script lines across shells.
set -eu

API_LEVEL="${1:-unknown}"
PACKAGE_NAME="com.safeguarddns"
ACTIVITY_NAME="com.safeguarddns/.MainActivity"
APK_PATH="artifacts/app-x86_64-release.apk"

echo "Running SafeGuard launch smoke test for Android API ${API_LEVEL}."

if [ ! -f "$APK_PATH" ]; then
  echo "Expected test APK was not found: $APK_PATH" >&2
  exit 1
fi

adb wait-for-device
adb logcat -c
adb install -r "$APK_PATH"
adb shell am force-stop "$PACKAGE_NAME" || true
adb shell am start -W -n "$ACTIVITY_NAME"
sleep 10

if ! adb shell pidof "$PACKAGE_NAME" >/dev/null 2>&1; then
  echo "SafeGuard process exited after launch on API ${API_LEVEL}." >&2
  adb logcat -d -s AndroidRuntime:E
  exit 1
fi

if adb logcat -d -s AndroidRuntime:E | grep -q "FATAL EXCEPTION"; then
  echo "Fatal Android exception detected on API ${API_LEVEL}." >&2
  adb logcat -d -s AndroidRuntime:E
  exit 1
fi

echo "Android API ${API_LEVEL} launch smoke test passed."
