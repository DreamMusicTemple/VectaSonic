# Vektur Sonic: release checklist

Update in place instead of re-auditing. Statuses: PASS · FAIL · BLOCKED · NOT TESTED · REQUIRES PHYSICAL DEVICE.

## State (2026-12-12)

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
| 9 | Apple portal IDs + App Groups | BLOCKED | needs your account (`docs/APPLE-SETUP.md`) |
| 10 | App Store Connect record | BLOCKED | needs your account |
| 11 | API key secrets | BLOCKED | needs your account |
| 12 | Support URL page | PASS | https://dreammusictemple.github.io/vektur-sonic.html (support, FAQ, privacy) |
| 13 | Xcode compile / archive / upload | NOT TESTED | never compiled; first run of the TestFlight workflow will show errors |
| 14 | AUv3 in AUM / GarageBand, 30-min soak, Vortex link | REQUIRES PHYSICAL DEVICE | HANDOVER section 5 |
| 15 | Screenshots (iPad 13", iPhone 6.9") | NOT TESTED | from real builds only |
