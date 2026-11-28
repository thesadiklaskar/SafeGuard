# SafeGuard DNS

Android 11+ DNS filtering app built with React Native and a Kotlin `VpnService`.

## Android release builds

The release build enables R8 code shrinking and Android resource shrinking. All four configured ABIs remain supported, while sideloadable APKs are emitted separately for:

- `arm64-v8a`
- `armeabi-v7a`
- `x86`
- `x86_64`

Install the APK matching the device CPU architecture. The CI workflow also builds an Android App Bundle (`.aab`) for Google Play, which can deliver device-specific native libraries without publishing a single universal APK.

The app launcher uses the SafeGuard DNS shield artwork as an adaptive Android icon.

## Build locally

From the repository root:

```bash
npm install
npm run typecheck
cd android
gradle :app:assembleRelease
gradle :app:bundleRelease
```

Release outputs:

- `android/app/build/outputs/apk/release/`
- `android/app/build/outputs/bundle/release/app-release.aab`

## DNS filtering scope

The current implementation is a DNS-only local VPN tunnel. It does not claim to intercept every encrypted DNS method or every app-specific resolver. Validate the VPN and filtering behavior on target devices before relying on it as a complete device-wide content filter.
