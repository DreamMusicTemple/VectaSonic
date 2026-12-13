# Vektur Sonic: handover checklist

Everything needed to take this project into your Apple Developer account, build it, test it and submit it.
Work down the list in order. Items marked **you** need your account or your decision; the rest is already
in the project.

Apple changes its screens and rules from time to time. Where a step below does not match what you see,
trust Apple's current wording and tell me what it says.

## 1. Account (you)

- [ ] Enrol in the Apple Developer Program. Decide first whether the seller name should be your own name
      (individual) or "Dream Music Temple" (organisation, which needs a registered business and a D-U-N-S number
      and takes longer to approve). The seller name is hard to change later.
- [ ] Sign in to Xcode with that Apple ID: Xcode > Settings > Accounts.

## 2. Identifiers (already set in the project; Xcode registers them when you pick your team)

| What | Identifier |
|---|---|
| App | `com.dreammusictemple.vektursonic` |
| Audio Unit extension | `com.dreammusictemple.vektursonic.auv3` |
| Shared framework | `com.dreammusictemple.vektursonic.kit` |
| App group (shared presets and MIDI map) | `group.com.dreammusictemple.vektursonicV3` |
| App group shared with Vecta Vortex (standalone link) | `group.com.dreammusictemple.linkV3` |

- [ ] If any of these is already taken, tell me and I will change it everywhere at once.

## 3. Codes that can never change after release (set)

- [x] **Manufacturer code** `DMTp`, the one already used by Vektur Drum and Vektur VJ.
- [x] **Plug-in codes** `Vsnc` (Vektur Sonic, instrument) and `Vsfx` (Vektur Sonic FX, music effect).

Both appear in `project.yml` and in `Kit/VSAudioUnit.mm` and must match. Hosts store them in every saved
project, so changing them after release breaks users' projects.

## 4. First build

- [ ] Install **Xcode 26 or later** (required for every App Store upload since 28 April 2026), then Homebrew, then `brew install xcodegen`.
- [ ] `cd native && ./sync_web.sh && xcodegen`
- [ ] Open `VectaSonic.xcodeproj`. For each of the three targets: Signing & Capabilities > Team > your team.
- [ ] Check that the app and the extension both list the App Groups capability with
      `group.com.dreammusictemple.vektursonicV3` ticked, and that the app also has `group.com.dreammusictemple.linkV3`.
      If Xcode shows a "Fix" or "Register" button, press it. Vecta Vortex's app must join `group.com.dreammusictemple.linkV3` too, under the same team.
- [ ] Build and run on your iPad. Send me any errors exactly as Xcode shows them.

## 5. Test on the iPad

- [ ] Standalone app: sound, scope, presets, timeline, piano roll, script library.
- [ ] In AUM and in GarageBand: Vektur Sonic appears under instruments; MIDI notes play it; host tempo is followed;
      pressing play in the host runs the timeline; closing the plug-in window does not stop the timeline;
      saving and reopening the host project restores the sound.
- [ ] Two copies of the plug-in in one host project, each with its own sound.
- [ ] In AUM: Vecta Vortex in a channel, then **Vektur Sonic FX** as an effect after it. Global > Input from Vecta Vortex on Auto: layer 1 draws Vortex (left = X, right = Y) while it plays, and goes back to its own object when Vortex stops.
- [ ] Both apps standalone, side by side: once Vortex writes the link (`vortex-link/VectaLink.h`), the Input status in Vektur Sonic says Vecta Vortex is linked and layer 1 draws it.
- [ ] Set a layer to Audio input in the standalone app: the microphone permission question appears only then (never at launch), and the layer draws the microphone.
- [ ] Resize the app in Split View, Slide Over and Stage Manager, and rotate the iPad in all four directions: nothing is cut off (iPadOS 26 no longer allows opting out of resizing).
- [ ] On an iPhone as well as the iPad: the panels stack under the scope and nothing is cut off by the notch or home bar.
- [ ] Each layer's On switch, the Stretch effect and Gradient hue behave as they do in the web version.
- [ ] Leave it playing for 30 minutes and watch for dropouts or the host reporting that the plug-in crashed.
- [ ] A user preset saved in the app appears in the plug-in, and the other way round.

## 6. Before TestFlight (you, with my help)

- [x] App icon set from the supplied artwork (`App/Assets.xcassets/AppIcon.appiconset/icon-1024.png`, 1024 x 1024,
      no transparency) if you want a different design.
- [ ] Fill in the About page: website, contact address, a few lines about the studio.
- [ ] Decide the version number (`MARKETING_VERSION` in `project.yml`, now 0.12.0; 1.0.0 for release).
- [ ] A support web page and a privacy policy web page (text for the policy is in `PRIVACY.md`).

## 7. TestFlight (you)

- [ ] In App Store Connect, create the app record with the bundle identifier above.
- [ ] In Xcode: choose "Any iOS Device", then Product > Archive, then Distribute App > App Store Connect.
- [ ] Answer the export-compliance question: the app uses no encryption of its own (the project already
      declares this).
- [ ] Add yourself and any testers in TestFlight. Outside testers need a short beta review first.

## 8. App Store submission (you; text is drafted in `APPSTORE.md`)

- [ ] Screenshots for the iPad sizes App Store Connect asks for.
- [ ] Description, keywords, category (Music), age rating, price.
- [ ] Privacy answers: "Data Not Collected".
- [ ] Review notes (drafted) explaining that the app contains an Audio Unit extension and how to try it.

## What is already done

- Privacy manifests for the app, the extension and the framework.
- App group entitlements for both targets.
- Background audio, so the standalone app keeps playing behind other apps.
- Music category, no-encryption declaration, app icon, accent colour.
- The standalone app is the full synth, which App Review expects of an app that carries an extension.

## Still open after this stage

- Nothing Apple-specific has been compiled yet. Expect fixes on the first build.
- Hardware MIDI in the standalone app, the Mac build. (Fonts are now bundled in the native app: no network use, text objects work offline.)
- The Blender add-on (`blender/vectasonic_export.py`) has never been run in Blender. Try it there before mentioning Blender in the listing.
- Blender animations play from the interface, so they pause while the plug-in window is closed.
- The interface is still the web interface inside the app; the SwiftUI interface comes screen by screen.

## Added in 0.9

- The script interpreter (web and C++) now reads the OsciStudio style of script: `SLIDER`, `SLIDER_INT`, `TOGGLE`, `PHASOR`, `update()`, `input(t)`, `beatgrid`, vec3 methods, `PhaseCut` and the extra maths. It is an independent implementation written from the language description; no OsciStudio code, headers or examples are in this project. Keep it that way: do not paste their headers or examples in, and contact the author before using any of them.
- `native/Engine/test/compare.js` now covers this dialect: 215 segments, 0 differences between the web and C++ engines, 0 allocations while rendering.
- Script sliders report a `kind` (0 continuous, 1 whole numbers, 2 on/off) from `VSAudioUnit.mm` to the interface.
- No parameter addresses changed, so `params.json` is unchanged (402 parameters).

## Added in 0.10

- **Camera:** global parameters 10 to 20 (Camera on, Camera on layer 1 to 4, height, distance, bank, axis Y, axis X, speed). The interface sends `{t:'cam', src}` with the Fly around script; the engine keeps one compiled copy per layer and runs it last in each chosen layer's chain. `params.json` now has 413 parameters.
- **Added shapes:** `{t:'xshape', l, k, n, buf}` stores up to four extra point tables per layer (`Engine::setShape`), read by the script functions `shape(k, t)`, `shapegap(k, t)`, `shapes()`; `layerpos()` returns the layer's translation. `VSAudioUnit.mm` handles and remembers both messages (`cam`, `xs<l>_<k>`) and replays them after a sample-rate change.
- Web and C++ engines still match: `compare.js` now 230 segments, 0 differences, 0 allocations while rendering.
- New objects (57), scripts (Fly around, Skyscraper sphere, Impossible spin, Dancing stick man) and presets (Camera flights, Illusions and dance) need no native changes.

## Added in 0.11

- **Zoom effect (type 23)** in both engines (`setup` case 23 and the per-point transform). Every FX type parameter in `params.json` now runs 0 to 23; nothing else in the parameter list changed (still 413).
- Long-press keyframe window with a quick LFO choice, Find fields, new scripts (Pyramid flight, Highway race; sync switches on Force field and Hide behind) and 12 new presets are all in the web interface, which the app bundles, so they need no native code.
- `compare.js`: 235 segments, 0 differences between the web and C++ engines, 0 allocations while rendering.

## Added in 0.12

- **Input from Vecta Vortex** (Global > Input: Off / Auto / Always on, and the layer that draws it). Parameters 21 and 22; `params.json` now has 415 parameters.
  - Engine (web and C++): Auto switches the chosen layer to draw the input (left = X, right = Y) while a signal arrives, holds 0.6 s, then lets go. `compare.js`: 240 segments, 0 differences.
  - **Vektur Sonic FX**: a second Audio Unit component in the same extension, type `aumf`, subtype `Vsfx`, with a stereo input bus pulled in the render block. Hosts list it under effects; it goes after Vecta Vortex in the chain.
  - **Standalone link**: `Kit/VectaLink.h` (shared ring buffer in the App Group `group.com.dreammusictemple.linkV3`). `VSAudioUnit` polls it every 5 ms off the audio thread and hands the audio to the render thread through a lock-free ring. Vecta Vortex's native app needs the writer side (same header, three calls; see `vortex-link/README.md`). Tested here between two processes on Linux, not yet on a device.
  - **Microphone** in the standalone app: opened only when a layer is set to Audio input, after asking permission (`NSMicrophoneUsageDescription` is in the app's Info.plist).
  - Web: the two pages talk through a BroadcastChannel when both are open from dreammusictemple.github.io. Vortex needs the snippet in `vortex-link/vortex-link-web.js`.
- **Colour schemes**: Phosphor, Amber, Ice, Synthwave (Global > Colours). Interface only.
- 12 new scripts (Function plots, Infinite zooms and waves, Hidden objects) and 13 new presets.

## Added in 0.13

- **Name**: the app is now shown as **Vektur Sonic** (AU names "Dream Music Temple: Vektur Sonic" and "… FX"). Bundle ids and app group now follow the family (`com.dreammusictemple.vektursonic…`, as `vekturvj`, `vekturdrum`). Internal code names, the file format `vectasonic-preset` and storage keys are unchanged so existing presets still load. Version 0.13.0 (13).
- **Parameters**: `params.json` now has 452. New globals: 23 track volume, 24 track use (play along / draw on layer / both), 25 track layer, 26 track offset in beats, 27 track on, and 30–61 per-slot loop counts (`30 + layer*8 + slot`, 0..6 = endless, 1, 2, 4, 8, 16, 32).
- **New effects** (engine types 24–26, both engines): Grid position (an invisible 8×8 board; typed squares such as `A4 E7 H1`, random, or knight moves; step length 1/32 bar to 32 bars; jump or glide; message `grid {l, s, sq}`), Spin zoom (endless zoom with rotation), Mask. Wobble, Bend, Orbit and Shear gained a Z option. Loops: many effects stop after 1–32 cycles; counts restart when playback starts.
- **Layer masks**: a source layer's outline (256 points, even-odd 128×128 map rebuilt every 1024 samples) hides what lies outside (or inside) on its target: the layer below, a chosen layer, or all others. Hidden points either blank or slide onto the edge (use "Onto the edge" for hardware scopes, which cannot blank). Available as effect 26 and as script builtin `mask(target, keepOutside, ontoEdge, show)` (C++ builtin 78) with five library scripts. The target can be switched at any time.
- **Audio track**: one audio file per project, played from timeline beat position, so it follows the loop area, tempo and offset. Messages `trackBegin`, `trackPart` (left then right chunk), `trackClear`. In the Audio Unit the samples live in the kernel (`trackL/trackR`, capped at 8 minutes) and are re-pointed after an engine rebuild. Not stored in presets; the interface keeps the last file on the device.
- **Program chain** (Global tab): steps of presets, your presets or scripts, each for 1–32 bars, optionally looping and starting with Play. MIDI program change selects a step (or a factory preset when the chain is empty). The kernel forwards program changes to the interface as `{t:'pc'}`.
- **Standalone MIDI**: CoreMIDI input in `VectaSonicApp.swift` (all sources, reconnects when devices change).
- **Share as files**: preset and bank sharing hand a `.vectasonic.json` file to the share sheet (`VSViewController.shareFile`).
- **Mask routing** (Global > Masks, params 62–65, `params.json` now 456): "Layer k masked by" 0 = not masked, 1–4 = that layer (a layer cannot mask itself). A routed source records its outline even without a Mask effect or `mask()` script, with defaults keep inside, hidden, mask shown (internal target code 6 = no targets of its own); if it has a Mask effect, that effect's settings apply. Routing wins over an effect's own target for the same layer.
- **Mask scripts for any set of layers, in any shape**: `mask()` also takes target 8 + bits (1 layer 1, 2 layer 2, 4 layer 3, 8 layer 4), in both engines. New library scripts Porthole, Lens over the city and Moon window (switches `cut_layer1`..`cut_layer4`) drive the presets of the same names. They and Circle, Iris and Spotlight mask have `form` (0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, 7 the first shape added with Add Shapes) and `angle` sliders, appended after the existing sliders so saved slider values keep their positions. Fixed in the same pass: the new 8 + bits branch needed braces after the "every other layer" loop (dangling else) in both engines.
- **Fly-through** (effect 27, both engines; FX type max now 27 in `params.json`): Speed p1 (bipolar, copies per beat), Copies p2 (2–12), Tumble p3 (bipolar, ±2 turns per flight about Y then half that about X, in object space before the layer matrix), Fade at front p4. Copy depth d = (cyc % n + phase) / n; projected scale 0.04·65^d; points dissolve by `ihash(floor(u·4096) + copy·7919)` against the back (first 12%) and front ramps. Library group "Fly-through": Fly-through (warp, any object), Coil spiral, Coil fly-through, Forming spirals. Presets: Coil fly-through, Spring stream, Forming spirals, Mesh fly-through, Knights in flight.
- **Drums, pitch envelope and pitch bend**: layer params 98 Pitch drop (−48..48 semitones, 0 off) and 99 Pitch time (0.001–2 s). On every note start (keyboard `noteOn`, `layerNote`, timeline notes) `pe = P[b+98]`; per sample the phase step is `inc·exp(pe·ln2/12)` and `pe *= exp(−4/(sr·time))`, cut to 0 below 0.001. Globals 28 Pitch bend (−1..1) and 29 Bend range (0–24, default 2) add `P[28]·P[29]` semitones to keyboard-following layers. MIDI 0xE0 sets global 28 in the web interface and in the kernel (`midi()` → `hostParam(28, …)`). `params.json` now 466. Library group "Drum shapes" (Kick bloom, Kick seed, Sub orbit, Thump flower, Snare burst, Noise cloud, Rim tick, Clap shards, Tom drum); 12 presets in the Drums group. Piano roll: a double tap (within 0.4 s) on a note deletes it.
- `compare.js`: 322 segments, 0 differences, 0 allocations while rendering. New UI test `test/ui16.test.js`.

## App Review readiness (checked October 2026)

Already done in the project:
- Built for the **iOS 26 SDK with Xcode 26** (required since 28 April 2026). Deployment target iOS 16 (Apple's floor is iOS 13).
- **Launch screen**: `UILaunchScreen` with a black background colour (a launch-screen key becomes mandatory for uploads built with the iOS 27 SDK, TN3208).
- **No `UIRequiresFullScreen`**: deprecated in iPadOS 26 (TN3192). The app supports all four iPad orientations and resizable windows.
- **Privacy manifests** in the app, the extension and the framework. Only UserDefaults is a required-reason API (reasons CA92.1 and 1C8F.1). The link code avoids file-timestamp and boot-time APIs on purpose, so nothing new needs declaring.
- **Microphone**: purpose string present; permission is asked at the moment of use, never at launch (guideline 5.1.1).
- **Encryption**: `ITSAppUsesNonExemptEncryption = NO`.
- **Background audio** (`UIBackgroundModes: audio`): justified because the app is a playing instrument and also streams to and from Vecta Vortex. Be ready to explain this in review notes.
- **Live code** (guideline 2.5.2): scripts are typed or loaded by the user and run in Vektur Sonic's own interpreter; nothing is downloaded. Comparable script-based music apps are on the App Store. Mention it in the review notes.
- **Third-party names** (guideline 5.2.1): the interface no longer uses "OsciStudio" as a label; one plain compatibility sentence remains in the user guide. Remove it too if Review objects.
- **No placeholder text** in the interface. The About page still needs your website and contact (see section 6).

Still for you in App Store Connect:
- [ ] **Age rating**: answer the new questionnaire (Apple's updated system, in place since January 2026). For Vektur Sonic: no violence, no mature themes, no user-to-user communication, no web browsing, no ads. Note the flashing-light presets in the description.
- [ ] **App Privacy**: Data Not Collected.
- [ ] **EU trader status** (Digital Services Act) if you sell in the EU.
- [ ] Screenshots: iPad 13-inch and iPhone 6.9-inch at least.
- [ ] Support URL and privacy policy URL (text in `PRIVACY.md`).

