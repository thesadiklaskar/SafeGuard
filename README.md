# SafeGuard DNS

Android 11+ DNS filtering app built with React Native and a Kotlin `VpnService`.

## Current app version

The initial test release is **0.0.1** (Android `versionCode = 1`). Each subsequent successful build must increment both values together: 0.0.2 / versionCode 2, then 0.0.3 / versionCode 3, and so on.

## Android release builds

The release build enables R8 code shrinking and Android resource shrinking. All four configured ABIs remain supported, while sideloadable APKs are emitted separately for:

- `arm64-v8a`
- `armeabi-v7a`
- `x86`
- `x86_64`

Install the APK matching the device CPU architecture. CI signs these split APKs with an ephemeral debug key solely to make them installable for testing. They are **not production-signed** and must not be used for public distribution or app updates.

The CI workflow also builds an Android App Bundle (`.aab`) for Google Play, which can deliver device-specific native libraries without publishing a single universal APK. Configure a private upload/release keystore before uploading a production AAB to Google Play.

The app launcher uses the SafeGuard DNS shield artwork as an adaptive Android icon.

## Build locally

From the repository root:

```bash
npm install
npm run typecheck
npm run lint
cd android
gradle :app:lintRelease
gradle :app:assembleRelease -PsignReleaseApksForTesting=true
gradle :app:bundleRelease
```

Release outputs:

- `android/app/build/outputs/apk/release/`
- `android/app/build/outputs/bundle/release/app-release.aab`

## DNS filtering scope

The current implementation is a DNS-only local VPN tunnel. It does not claim to intercept every encrypted DNS method or every app-specific resolver. Validate the VPN and filtering behavior on target devices before relying on it as a complete device-wide content filter.
