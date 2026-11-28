# SafeGuard DNS: architecture and limitations

## DNS path

The app creates an Android VpnService interface with 10.0.0.2/32 as its local address, advertises 10.0.0.1 as the VPN DNS server, and installs only the host route 10.0.0.1/32. The TUN reader accepts IPv4 UDP and TCP packets to destination port 53, then forwards the DNS payload over protected sockets to Control D Family (76.76.2.4, fallback 76.76.10.4). The protected upstream sockets are excluded from the VPN to avoid a routing loop.

The implementation keeps the TUN reader small, uses a bounded two-worker queue for upstream requests, and stores blocked events in a local SQLite database with a 90-day retention policy. It does not send analytics to a server.

## Platform constraints

Android VPN routes are selected by destination IP prefix, not transport port. This build routes only the VPN-provided DNS gateway IP, rather than all destinations. That allows Android's resolver traffic directed at the VPN DNS endpoint to reach the TUN without deliberately tunnelling normal web destinations.

It does not capture arbitrary port-53 packets aimed at other resolver IPs. Apps that hard-code their own DNS server, use DNS-over-HTTPS (DoH), DNS-over-TLS (DoT), DNS-over-QUIC (DoQ), or an in-app resolver may bypass this filter. Android Private DNS settings and OEM resolver behavior can also affect coverage. IPv6 DNS is not routed by this initial version.

"Block connections without VPN" is not compatible with the intended partial-route design: Android lockdown can block traffic that is intentionally outside this DNS-only tunnel. The app therefore explains this and does not tell users to turn lockdown on. Always-on VPN may be enabled from Android VPN settings, subject to device/OEM behavior.

A separate VPN app cannot normally be active at the same time because Android permits one active VPN service per user/profile.

## Blocking analytics

An event is saved when a DNS response is NXDOMAIN or contains an A record of 0.0.0.0. Category assignment is a small domain-label heuristic (adult, gambling, or restricted/ads). The Control D resolver does not expose its internal reason/category in the DNS response, so the category is approximate. SafeSearch or YouTube Restricted Mode may be applied as resolver-side policy without producing a blocked DNS response; those events cannot be measured by this mechanism.

## Performance and verification

Only the local resolver endpoint is routed through the TUN. A DNS request still incurs resolver latency and the service has a foreground notification while active. Battery/RAM/latency usage cannot honestly be guaranteed to be zero and has not been benchmarked on physical devices.

The verification action performs a live DNS probe for pornhub.com and expects a blocked-style response. It confirms the resolver's observed response at the time of the check; it is not a comprehensive bypass or category test.

## Build

Use Node 20, JDK 17, Android SDK platform/build-tools 35, and Gradle 8.10.2.

Run npm install, npm run typecheck, then run gradle :app:assembleDebug from the android directory. The APK is written to android/app/build/outputs/apk/debug/app-debug.apk.
