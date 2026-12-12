# Vektur Sonic native (stage 1)

The iPad app and its AUv3 extension. Stage 1 keeps the existing interface (inside a web view) and replaces
the sound engine with a native C++ one. The web version in the folder above is untouched and still runs on
GitHub Pages.

**Status: the C++ engine is tested. Everything Apple-specific in this folder has never been compiled.**
It was written without access to a Mac, so expect build errors on the first try; send them back and they
will be fixed.

## What is here

| Folder | What it is | Tested? |
|---|---|---|
| `Engine/` | The sound engine and the script interpreter in C++ (`VSEngine.hpp`, `VSScript.hpp`) | Yes, see below |
| `Engine/test/` | A test that runs the C++ engine and the web engine side by side | - |
| `Kit/` | Framework shared by the app and the extension: the Audio Unit (`VSAudioUnit.mm`), the interface host (`VSViewController.swift`), the web page and the parameter list | Not compiled |
| `App/` | The standalone app | Not compiled |
| `Extension/` | The AUv3 extension | Not compiled |
| `Handover/` | Checklist, App Store listing text, privacy policy text | - |
| `project.yml` | The project description for XcodeGen | Not run |

## Engine test

    cd Engine/test
    g++ -std=c++17 -O2 -o vs_test vs_test.cpp      (or clang++)
    node compare.js

It feeds both engines the same messages: every library script that does not use random numbers, every effect
with and without Auto speed, envelopes and notes, the script stack, pins, sidechain, the LFO shapes that are
not random, the mouse pad, and the timeline (lanes, notes, pins, loop, tempo lane, host transport). The last
run compared 5.23 million stereo samples across 196 cases and found
them identical, with no memory allocated while rendering. Jitter, Sample & Hold, Noise and scripts that call
`rand()` are left out because they are random by design.

## First build on the Mac

1. Install Xcode from the App Store and open it once.
2. Install Homebrew (https://brew.sh), then `brew install xcodegen`.
3. In Terminal: `cd native && ./sync_web.sh && xcodegen`
4. Open `VectaSonic.xcodeproj`. For each of the three targets, open Signing & Capabilities and choose your team.
5. Choose the Vektur Sonic scheme and your iPad, then Run.
6. Once the app has run once, Vektur Sonic appears as an instrument in AUM, GarageBand and other hosts.

Run `./sync_web.sh` again whenever the web version changes, then build again.

## What stage 1 does

- The standalone app is the full synth: same interface, native engine.
- The extension is an instrument (`aumu`), stereo out, 402 automatable parameters at fixed addresses.
- MIDI notes play the keyboard; MIDI controllers reach the MIDI map.
- The timeline (automation lanes, notes, script pins, loop) plays inside the engine, in slices of at most 64 samples, and follows host tempo and transport. It keeps playing with the plug-in window closed.
- User presets and the MIDI map are shared between the app and the extension through an app group.
- The host saves and restores the whole state with its project.

## Script budget

Heavy scripts (such as Ridgelines) are redrawn less often so they cannot starve the audio. The allowance is
`budget` on the engine: 600,000 units a second in the browser, 8,000,000 in the native app (set in
`Kit/VSAudioUnit.mm`), because native code runs scripts much faster. Lower it if a device struggles.

## Known limits of stage 1

- No audio input yet.
- No hardware MIDI in the standalone app yet (hosts pass MIDI to the extension).
- The fonts come from the web, so offline the interface falls back to system fonts.
- iPad and iPhone (the project targets both; neither has been run on a device yet). The Mac build is a later step.
- Blender animations play from the interface, so they pause when the plug-in window is closed.
- While you edit (load a shape, type code) the audio thread may output one silent buffer. This keeps the
  audio thread from ever waiting, and will be replaced by a lock-free hand-over.

## Handing over to your Apple account

`Handover/HANDOVER.md` is the checklist. `Handover/APPSTORE.md` is the listing text and review notes.
`Handover/PRIVACY.md` is the privacy policy text.

## Before release

- Manufacturer `DMTp` is the code already used by Vektur Drum and Vektur VJ; subtypes `Vsnc` (instrument) and
  `Vsfx` (effect). They appear in `project.yml` and in `Kit/VSAudioUnit.mm` and must match. Never change them
  after release: hosts store them in every saved project.
- Bundle identifiers: `com.dreammusictemple.vektursonic` (app), `.au` (extension), `.kit` (framework).
