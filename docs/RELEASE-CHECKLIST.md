# Vektur Sonic — release checklist

Persistent; update in place instead of re-auditing. Statuses: PASS · FAIL · BLOCKED · NOT TESTED · REQUIRES PHYSICAL DEVICE.

## Phase 1 audit (2026-12-08)

- **Web**: single-file app `index.html` (v0.13, ~600 KB). Engine runs in an AudioWorklet with ScriptProcessor fallback. Uses Web MIDI input, `getUserMedia` audio input, localStorage (state), IndexedDB `vektur-sonic` (files), Web Share (preset export), Google Fonts (network). No analytics, tracking or other network calls. Exposes `window.VectaSonic` host API and notes an AUv3 port path (`Engine.process()` = render block, `Engine.handle()` = parameter/event inbox).
- **Native**: **does not exist yet** — no Swift sources, no Xcode project, no tests, no CI in this repo. The web app is a single minified-style file (no source split / build tooling).
- **Reference**: Vektur Drum uses the target architecture (web source split + `build_web.py`, C++ DSP shared with Swift `AUAudioUnit`, generated parameter specs, JS↔C++ parity tests). Same route recommended here.

## Status

| # | Item | Status | Notes |
|---|---|---|---|
| 1 | Identifiers, App Group, AU codes | PASS | `native/Config/`, `docs/APPLE-SETUP.md` |
| 2 | Entitlements (app + AU) | PASS | App Group only |
| 3 | Info.plist keys (mic, bg audio, encryption) | PASS | |
| 4 | Privacy manifest | PASS | Re-check if SDKs added |
| 5 | App icon 1024 | PASS | Opaque RGB, from supplied artwork |
| 6 | Apple portal IDs + App Group created | BLOCKED | Needs account holder (see setup doc) |
| 7 | App Store Connect app record | BLOCKED | Needs account holder |
| 8 | ASC API key → GitHub secrets | BLOCKED | Needs account holder |
| 9 | Support URL page (`vektur-sonic.html`) | NOT TESTED | Not yet on website |
| 10 | Google Fonts bundled for native | NOT TESTED | Avoid network fetch in app |
| 11 | Web source split + build script | NOT TESTED | |
| 12 | Native DSP port (C++) + parity tests | NOT TESTED | |
| 13 | Native UI (SwiftUI) parity | NOT TESTED | |
| 14 | Xcode project + AUv3 target | NOT TESTED | |
| 15 | Archive / export / validate | NOT TESTED | Needs macOS + Xcode |
| 16 | TestFlight upload | NOT TESTED | |
| 17 | Physical device testing | REQUIRES PHYSICAL DEVICE | |
| 18 | Screenshots / promo assets | NOT TESTED | From real builds only |
