# SafeGuard

**Free, one-tap family-friendly DNS filtering for Android 11+.**

SafeGuard is a simple plug-and-play app for people who want an extra layer of protection from adult and other family-inappropriate websites. Install it, allow Android's VPN permission, and tap **Activate Protection**. No SafeGuard account or subscription is required.

## What it does

- **Family DNS filtering:** Uses Control D's free Family Friendly resolver to filter domains covered by that profile.
- **One-tap connection:** Start or stop protection from a simple status screen.
- **Quick verification:** Test whether the Family DNS resolver is responding with its expected adult-site block.
- **Private analytics:** View blocked DNS events for the last hour, 24 hours, 7 days, or 30 days. The app stores these events locally on the device.
- **Fallback DNS:** Uses `76.76.2.4` as primary and `76.76.10.4` as fallback.
- **Lightweight DNS-only VPN:** Routes DNS requests to the resolver, not normal web traffic.

## Get started

1. Install SafeGuard on Android 11 or newer.
2. Open it and tap **Get Started**.
3. Tap **Activate Protection** and approve Android's VPN permission.

For automatic reconnection after a restart, Android's **Always-on VPN** option can be enabled in system VPN settings. Do not enable **Block connections without VPN**: SafeGuard intentionally uses a DNS-only route, not a full-device VPN tunnel.

## Why SafeGuard?

- **Free to use:** Built on Control D's free public Family Friendly DNS endpoint; no SafeGuard subscription or sign-up.
- **Easy:** No family account linking or complicated dashboard—just install, approve, and connect.
- **Focused:** Designed for DNS-level family filtering rather than managing every part of a child's device.
- **Private by design:** SafeGuard's blocked-event analytics stay in the local app database; the app does not upload that analytics database to its own server.

## Simple comparison

| Product | Main purpose | Best fit |
|---|---|---|
| **SafeGuard** | Free, one-tap DNS filtering on Android | People who only need a simple family-friendly DNS filter |
| **Google Family Link** | Family account and device supervision, including app approvals, screen-time limits, and location features | Parents who need broader Google-account and device management |
| **Qustodio** | Full parental-control suite with web/app controls, activity reports, schedules, and location features | Families who need detailed monitoring and controls across devices |

SafeGuard is simpler and free for its focused DNS-filtering use case. Family Link and Qustodio provide more complete parental-control features; SafeGuard does **not** replace their app limits, screen-time schedules, location tracking, or multi-device family dashboards.

## Speed and filtering

SafeGuard keeps ordinary web traffic outside its VPN tunnel and routes only DNS traffic through the local filter. Control D says its free public resolvers use a global anycast network designed to reduce latency and improve reliability. Actual DNS response time still depends on the device, network, and resolver location. This project has not published device-to-device benchmarks, so it does not claim to be faster than every paid parental-control app.

Filtering depends on the Control D Family resolver and cannot guarantee that every unwanted domain will be blocked. Apps using their own DNS, Android Private DNS, encrypted DNS (DoH/DoT/DoQ), or IPv6 DNS may bypass this initial DNS-only implementation. Analytics category labels are estimates based on domain names, not official categories supplied by Control D.

## Release

Current app version: **0.0.2** (Android version code **2**).

The release build enables code and resource shrinking and produces separate APKs for `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`. CI test APKs use a temporary debug signing key and are not production-signed for public distribution.

## Learn more

- [Control D free DNS resolvers](https://docs.controld.com/docs/free-dns)
- [Google Family Link features](https://families.google.com/familylink/)
- [Qustodio features](https://www.qustodio.com/en/features/)
