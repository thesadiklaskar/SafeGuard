# SafeGuard

**Free, one-tap family-friendly DNS filtering for Android 11+.**

SafeGuard adds a simple DNS-level safety layer to your phone. Install it, tap **Get Started**, approve Android's VPN permission once, then tap **Activate Protection**. No manual DNS setup or subscription is needed.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="https://ik.imagekit.io/xvqovhmcyr/SafeGuard/WhatsApp%20Image%202026-11-28%20at%2011.47.54%20AM.jpeg" alt="SafeGuard app screenshot 1" width="100%"></td>
    <td width="50%"><img src="https://ik.imagekit.io/xvqovhmcyr/SafeGuard/WhatsApp%20Image%202026-11-28%20at%2011.47.54%20AM%20%281%29.jpeg" alt="SafeGuard app screenshot 2" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><img src="https://ik.imagekit.io/xvqovhmcyr/SafeGuard/WhatsApp%20Image%202026-11-28%20at%2011.47.55%20AM.jpeg" alt="SafeGuard app screenshot 3" width="100%"></td>
    <td width="50%"><img src="https://ik.imagekit.io/xvqovhmcyr/SafeGuard/WhatsApp%20Image%202026-11-28%20at%2011.47.55%20AM%20%281%29.jpeg" alt="SafeGuard app screenshot 4" width="100%"></td>
  </tr>
</table>

## How to use

1. Install SafeGuard and open it.
2. Tap **Get Started**.
3. Tap **Activate Protection** and approve Android's VPN prompt.
4. Done. Tap **Deactivate Protection** whenever you want to disconnect.

The app automatically uses Control D's Family Friendly DNS endpoints. You do not need to type DNS addresses or change your phone's network settings. **Always-on VPN** is optional for automatic reconnection after a restart. Do not enable Android's **Block connections without VPN** setting.

## How it works

SafeGuard creates a small, local Android VPN tunnel for DNS requests only. It sends supported system DNS lookups to Control D's free Family Friendly resolver:

- Primary: `76.76.2.4`
- Fallback: `76.76.10.4`

Normal web traffic stays outside the tunnel. Control D's public resolvers use a global anycast network designed to reduce latency and improve reliability. Real response times depend on your device, internet connection, and resolver location; this app has not been independently benchmarked against paid services.

## What it blocks and allows

**Blocks:** Adult and other family-inappropriate domains covered by the Family Friendly resolver's current filter lists. Some gambling or other restricted domains may also be blocked when included in those lists.

**Allows:** Normal websites, study portals, learning platforms, and other domains that are not on the resolver's blocklists. Regular browsing traffic is not routed through the VPN.

**Not included:** App blocking, screen-time limits, location tracking, custom website rules, or a manual allowlist. Apps using their own/custom DNS, encrypted DNS (DoH/DoT/DoQ), or IPv6 DNS may bypass this initial DNS-only filter. No DNS filter can guarantee that every unwanted site is blocked.

## Useful for students and personal use

- Free protection without a paid parental-control plan.
- Quick to turn on before study time and turn off when needed.
- Helps reduce exposure to adult and other unwanted websites without managing every app on the phone.
- Lightweight by design because only DNS requests use the local tunnel.
- Blocked-event summaries stay in the app's on-device database. Analytics categories are best-effort estimates based on domain names.

## SafeGuard vs. full parental-control apps

| | SafeGuard | Google Family Link / Qustodio |
|---|---|---|
| Main focus | Simple DNS filtering | Broader family and device supervision |
| Setup | Install, approve once, tap to connect | Family setup and supervision controls |
| Cost | Free to use | Features and plans vary |
| Extra controls | DNS filtering and local blocked-event summaries | Options can include app controls, screen-time limits, reports, and location features |

SafeGuard is a better fit when you only need a free, simple DNS filter for your own Android phone. Family Link and Qustodio are more suitable when you need full parental supervision, app restrictions, schedules, or location tools. SafeGuard is not a replacement for those features.

## Current version

**0.0.2** · Android 11+
