# Vektur Sonic: release checklist

Update in place instead of re-auditing. Statuses: PASS · FAIL · BLOCKED · NOT TESTED · REQUIRES PHYSICAL DEVICE.

## State (2026-12-18)

Branch `audit/scope-pipeline`: scope pipeline and About (docs/AUDIT-2026-12.md, second audit). Browser and C++ tests pass;
**not yet built by Xcode** because GitHub stopped starting macOS jobs (billing). Next: clear the billing notice, run Native
checks (runner `xcode-27`, iPhone and iPad), then merge and run TestFlight.

| # | Item | Status | Evidence / notes |
|---|---|---|---|
| S1 | Scope ring (no tearing, no waiting, stale skipped) | PASS | `rt_test` under ThreadSanitizer |
| S2 | Engine sound unchanged | PASS | `compare.js` 0 differ |
| S3 | Interface: masks, every block drawn, Low Power/heat, automatic quality, About, policy | PASS | ui18 32/32 (headless Chromium) |
| S4 | Xcode 27 build | BLOCKED | runner not started: GitHub billing |
| S5 | XCTests on iPhone and iPad simulators | BLOCKED | same |
| S6 | App on simulator with -VSMeasure | BLOCKED | same |
| S7 | Frame rate, latency, CPU, heat on a real iPhone and iPad | REQUIRES PHYSICAL DEVICE | |

## State (2026-12-16)

Latest TestFlight upload: **1.0 (23)**, after the performance and stability audit (docs/AUDIT-2026-12.md). Build 21 appears in App Store Connect as 1.0 (1): XcodeGen had fixed the version numbers, now taken from the project settings.

First TestFlight upload: build 21 (shown as 1.0 (1)). Apple warns that from April 2027 uploads need the iOS 27 SDK (Xcode 27).

## Earlier state (2026-12-12)

- Web app v0.13: sources in `src/`, built by `build.py` into `index.html` (build output matches the committed file).
- Native: XcodeGen project in `native/`. App + AUv3 extension (instrument `Vsnc` and music effect `Vsfx`) + framework. Shared C++ engine (`native/Engine`), web interface in a WKWebView (`native/Kit/Web`); a SwiftUI interface is a later stage.
- IDs aligned with the family: `com.dreammusictemple.vektursonic…`, manufacturer `DMTp` (were placeholders `vectasonic` / `DrMT`).

| # | Item | Status | Evidence / notes |
|---|---|---|---|
| 1 | Web engine tests | PASS | `node test/engine.test.js`: all passed, 150 library scripts compile |
| 2 | Web interface tests (16 suites) | PASS | `test/ui*.test.js`, headless Chromium, no errors |
| 3 | Web ↔ C++ engine parity | PASS | `compare.js`: 322 segments, 8.84M samples, 0 differ (max 1.8e-7), 0 allocations while rendering |
| 4 | Identifiers / App Groups / AU codes | PASS | `native/project.yml`, `VSAudioUnit.mm`, entitlements |
| 5 | App icon | PASS | 1024×1024 RGB, no alpha |
| 6 | Privacy manifests (app, extension, framework) | PASS | UserDefaults CA92.1 / 1C8F.1 only |
| 7 | No network use in native app | PASS | fonts bundled; headless check: 10/10 fonts local, 0 requests |
| 8 | About page placeholders | PASS | website, contact, privacy filled |
| 9 | Apple portal IDs + App Groups | PASS | both App IDs registered with App Groups (checked by the workflow) |
| 10 | App Store Connect record | PASS | found by the workflow |
| 11 | API key secrets | PASS | Team Key GitHub CI accepted |
| 12 | Support URL page | PASS | https://dreammusictemple.github.io/vektur-sonic.html (support, FAQ, privacy) |
| 13 | Xcode compile / archive / upload | PASS | run 49718775945 (16 Dec): Xcode 26.6, iOS 26.5 SDK, build 21 uploaded; signed with the cloud-managed distribution certificate |
| 14 | AUv3 in AUM / GarageBand, 30-min soak, Vortex link | REQUIRES PHYSICAL DEVICE | HANDOVER section 5 |
| 15 | Screenshots (iPad 13", iPhone 6.9") | NOT TESTED | from real builds only |
