# Vektur Sonic

Oscilloscope music synth by Dream Music Temple. Left channel draws X, right channel draws Y.

This package is the working app as a single web page, plus the notes for turning it into an AUv3.

## Run it

- **Any computer:** open `index.html` in Chrome, Edge or Safari.
- **iPad:** host the folder (GitHub Pages works: push `index.html` to a repository and enable Pages), open the address in Safari, then Share > Add to Home Screen for a full-screen app.
- Press **Start**. Browsers only allow sound after a tap.

## What is in the app

- Four layers, each with its own scope. Views: Quad, Stack (overlaid), Solo, Master (the summed signal a hardware scope would show).
- 205 built-in objects: 135 procedural, 70 mesh. Every 3D object comes in both forms and is labelled in the library.
  - **Procedural:** curves computed by code. **Mesh:** vertices and faces, traced along the mesh edges like an imported OBJ.
  - Groups: Basics, Solids, Audio gear, Figures and creatures, Robots, Everyday objects, Vehicles and sci-fi, Trees, Fractals, Chess, Knots and science, Crop circles, Glyphs.
- **Text objects:** type a sentence, pick a font, add 3D depth. Three single-stroke Vector fonts are built in; Orbitron, Audiowide, Michroma, Syncopate and Oxanium are traced from web fonts and need a connection.
- **Audio input per layer:** left input drives X, right input drives Y, with gain and swap.
- Import SVG, OBJ and G-code. Live code in a C-like language with on-the-fly sliders.
- **Script library:** 107 ready-made scripts in fifteen groups (the newest are wave fields, and figures and journeys): fades and strobes, motion, text and cinematic, mirrors and mandalas, cymatics, particles, physics and linkage, sidechain, crop circles, masks and interference, springs and spheres, infinite. In Mirrors and mandalas and Crop circles, main controls have their own speed and amount (percentage) sliders. Each opens in the code window for editing.
- **Eight effect slots per layer**, 22 effects: Duplicate, Wavefolder, Spin, Wobble, Bit crush, Trace, Kaleidoscope, Twist, Bend, Ripple, Pulse, Orbit, Jitter, Smooth, Dash, Fisheye, Jump, Ball, Grid, Flower, Shear, Stretch. Every slot has an Auto speed slider (off by default) that sweeps the effect's main settings from zero to their set values and back.
- **Jump effect:** the object leaps between two places on X, Y or Z, with tempo-synced visible and hidden times from 1/32 of a bar to 32 bars.
- **Envelope per layer:** Attack, Decay, Sustain, Release, triggered by piano-roll notes or the keyboard.
- **Script stack:** up to eight more scripts on top of a layer's script, run in Parallel (together) or in Sequence (taking turns, tempo-synced). Each stacked script has its own sliders.
- **Sidechain:** six sidechain scripts let any layer react to any other layer's envelope; `level(n)` is available in your own scripts.
- **Four LFOs** in the Mod tab: Sine, Triangle, Square, Sample & Hold, Noise, Ramp Up, Ramp Down, Exponential Up, Exponential Down; Polar or Bipolar; free rate in Hz or tempo-synced (32 bars to 1/64, dotted and triplet); up to eight destinations each, the same parameters as the timeline lanes. Saved per preset.
- **Layer On switches:** each layer can be switched fully off; any combination can be on. Init starts with layer 1 only.
- **Gradient hue** (Global tab): shades every trace from left to right, per scope or as one shared gradient, with spread and drift.
- **0.13:** Name Vektur Sonic; layer masks (effect 26, `mask()` scripts and Global > Masks routing, where any layer can cut any set of layers); audio track that follows the timeline loop and tempo; Grid position, Spin zoom and Fly-through effects (copies of any object tumble toward you, forming at the back and dissolving at the front); Z options for Wobble, Bend, Orbit, Shear; loop counts per effect slot; program chain with MIDI program change; sharing as files; 466 parameters; drums: a pitch envelope per layer, MIDI pitch bend with a set range, nine drum shapes and twelve drum presets; double tap deletes a piano-roll note.
- **0.12:** Input from Vecta Vortex (Global > Input, params 21–22): Vektur Sonic FX (`aumf`) AUv3 component with an input bus, standalone App Group link (`native/Kit/VectaLink.h`), web BroadcastChannel link (`vortex-link/`); four colour schemes; 12 scripts and 13 presets (function plots, infinite zooms and waves, hidden objects); App Review pass (no UIRequiresFullScreen, launch screen colour, microphone purpose string, no third-party names in labels).
- **0.11:** Zoom effect (23); long-press keyframe window with LFO quick choice; Pyramid flight and Highway race scripts; beat sync on Force field and Hide behind; Find in presets and script library.
- **Camera (0.10):** Global > Camera flies round chosen layers with the Fly around script (height, distance, bank, axis Y, axis X, speed in turns per bar). Parameters 10–20.
- **Added shapes (0.10):** up to four objects per layer for scripts to read with `shape(1..4, t)`, `shapegap`, `shapes()`; `layerpos()` gives the layer's translation. Used by Skyscraper sphere and Impossible spin.
- **OsciStudio-style scripts:** a script with `vec3 gen(float t)` and no `point`/`warp` is read in the OsciStudio style by Vektur Sonic's own interpreter (web and C++ alike): `SLIDER(name, min..max)`, `SLIDER_INT`, `TOGGLE`, `SLIDER_EXT(name, "id")`, chained `.setRange/.setDefaultValue`, `PHASOR(name)` oscillators, `setup()`/`update()`, `input(t)`, `beatgrid`, `map`/`scale_*`, `blend`, `tri(t, skew)`, `circle`, `polygon`/`triangle`/`square`/`rectangle`, `cut_equal`/`cut_weights` with `PhaseCut`, vec3 constructors, `{x, y, z}`, `v[i]` and vec3 methods, C-style casts, and the extra maths and constants. Not available: `ADSR`, `MIDINOTE`, `SHAPECALL`, `WAVEFILE`, `INPUTCALL`, the text/path/geometry classes, user structs and arrays. No OsciStudio code, headers or examples are included; the behaviour is implemented independently from the published language description, so small differences are possible.
- **Blender:** `blender/vectasonic_export.py` is an add-on that exports the edges of the selected objects, frame by frame, to a file Vektur Sonic imports and plays as an animated object.
- **iPhone:** the layout stacks on narrow screens.
- **Double-tap to zero:** double-tap any slider or coordinate box to zero it; double-tap again to restore its starting value.
- **Tempo lane:** automate the tempo in the timeline; playback follows it.
- **MIDI map:** MIDI learn, a manual CC-to-parameter mapper and a starter map in the Mod tab; destinations are listed in the user guide.
- **Init preset:** resets every setting, clears caches and imported shapes, and restarts the engine.
- **Timeline:** 16, 32, 64, 96 or 128 bars, zoomable and scrollable, one colour block per layer, lanes coloured by effect. Draw mode paints automation; Edit mode works with keyframes (ease, linear, hold). Opens full screen.
- **Piano roll per layer:** draw, move, resize and erase notes on a 1/4, 1/8 or 1/16 grid. A layer with notes sounds only during them and follows their pitch. One note at a time per layer.
- **Script pins:** pin scripts to the grid, per layer, in the timeline or piano roll. From each pin onward the layer runs that script. Drag to move, double-tap to swap, add and delete freely. Every pin has its own sliders for its script.
- **Section looper:** drag across the bar numbers to loop any section from one bar up. The loop is shown in every automation lane and in the piano roll.
- **Presets:** the DMT CYMATICS factory bank (Init plus 101 presets: journeys, wave fields, signal glyphs, cymatics, cinematic intros, electronic music, science and motion) and your own bank. A preset stores every parameter, script, text, imported shape and all timeline animation. Share as files; import single presets or whole banks.
- Long-press or right-click any control: add a timeline lane, MIDI learn, type a value, reset.
- Analog CRT slider (retrace lines appear above 60%), full-screen scope with one opacity slider for all panels, on-screen keys, user guide and About page in the Global tab.

## Live code

A layer has one script. It can do either or both of these:

```
vec2 point(float t) { ... }          // draw a shape: t runs 0 .. TAU, return vec2 or vec3
vec3 warp(vec3 p, float u) { ... }   // change the layer's own object: p is one of its points, u runs 0 .. 1 along it
void setup() { ... }                 // optional, runs once
void frame() { ... }                 // optional, runs before each redraw (use dt for physics)
slider petals(1, 8, 3);              // name(min, max, start); SLIDER_EXT(name) also works
```

A script may set: `pen = 0` (lift the beam for this point), `fade` (layer level 0-1), `dotted = 1` (draw points as dots), `copies = n` (draw the shape n times in one pass; `copy` says which).

It may read: `time`, `dt`, `bpm`, `beat`, `layer` (0-3), `copy`, `mouseX`, `mouseY`, `globals().mouseX`, `PI`, `TAU`, and `level(n)` (envelope level of layer n, 1-4).

Types and flow: `float int bool vec2 vec3`, `if / else / for / while / return`, your own functions. Vectors add, subtract and scale.

Functions: `sin cos tan asin acos atan atan2 abs floor ceil round sqrt pow exp log min max sign fmod mod fract clamp mix step smoothstep ease tri length normalize dot rot rotx roty hash noise rand`.

Up to 16 sliders per script. Endless loops are stopped automatically. Recursion is not supported. Scripts redraw about 47 times a second, less often for very detailed objects.

## Not in this web build

- Laser output (Helios, network DACs) and a separate Z / intensity audio output. Both need the native build.
- Hardware MIDI on iPad Safari, which has no Web MIDI. It works in Chrome on Mac.
- Audio input needs the page served from a web address (https) and microphone permission. It is blocked inside the published preview page.
- Effect order: each effect has a fixed place in the signal path, so slot order does not change the result. Loading one effect twice uses the later slot (Spin adds up).
- The timeline (lanes, notes, script pins) plays inside the sound engine, one audio block at a time: about 3 ms in the browser, about 1 ms in the native build.
- Blender add-on.
- The About page has placeholders for the website, contact and studio text.

## Tested

- `node test/engine.test.js`: interpreter, shape tables, importers and an offline audio render.
- `node test/ui.test.js` and `node test/ui2.test.js`: load the app in headless Chromium and exercise views, library, scripts, menus, presets, text, effects, drawing on the full-screen timeline and audio input (with a fake device).
- Not yet tested on a physical iPad or in Safari.

## Turning this into an AUv3

The web app cannot itself be an Audio Unit: an AUv3 is a native app extension built in Xcode. The app is laid out so the port is a translation, not a redesign.

| Web app | AUv3 |
|---|---|
| `VSEngineFactory` in `src/engine.js`: `process()` and `handle()` | The C++ kernel called from `internalRenderBlock`. `process()` already avoids allocation except for the scope copy and script vectors; give those fixed buffers. |
| `PARAMS` in `src/ui1.js`: fixed integer addresses | `AUParameterTree`. Addresses and ids are stable and never depend on what is loaded. |
| Eight effect slots with three generic parameters each; 16 script sliders per layer | Same fixed slots, so the host automation list never changes at run time. |
| `VectaSonic.getState()` / `setState()` JSON | `fullState` / `fullStateForDocument`. |
| Audio input per layer | Declare an input bus (`aumf` music effect, or instrument with sidechain) and pass it to `process()`. |
| `note` messages, `tempo.bpm` | `AURenderEvent` MIDI events; `musicalContextBlock` and `transportStateBlock` for host tempo and transport. |
| Timeline in the engine (`timeline()` in `src/engine.js`) | Already ported: `native/Engine/VSEngine.hpp`. |
| Script interpreter (closures, no `eval`) | Port the same tokenizer and parser to C++ as an interpreter. Extensions cannot JIT, and App Store rule 2.5.2 forbids downloading native code; interpreted user scripts are allowed. |
| Canvas scope | Metal view in the `AUViewController`, fed by a lock-free ring buffer from the kernel. |
| `window.VectaSonic.setParameter` and the `vectasonic` message handler | Bridge points if the UI is first hosted in a `WKWebView` inside the extension. |

Apple requirements to meet in the native target:

- No allocation, locks, Objective-C or Swift calls, or file access on the render thread.
- Extension memory is limited; preallocate tables (4 layers x 4096 points) at `allocateRenderResources`.
- Declare the component as an instrument (`aumu`) with a stereo output bus; add a second output bus for Z / intensity.
- Parameter tree fixed before `allocateRenderResources`; publish value strings through `implementorStringFromValueCallback`.
- App group container for presets shared between the app and the extension; user presets through `supportsUserPresets`.
- Laser output belongs in the containing app, not the extension: extensions cannot open network or USB devices reliably.

## Parameter addresses

- `0` master volume, `1` BPM, `2` analog CRT, `3` persistence, `4` glow, `5` thickness, `6` keyboard gate, `7` gradient hue mode, `8` gradient spread, `9` gradient drift.
- Layer `n` (1-4) starts at `n * 100`:
  `+0` level, `+1` frequency, `+2` phase, `+3` points, `+4..6` translate XYZ, `+7..9` rotate XYZ, `+10..12` scale XYZ,
  `+13` hue, `+14` brightness, `+15` blanking, `+16` mute, `+17` solo, `+18` keytrack, `+19` input gain,
  `+20 + 5s` effect slot `s` (0-7): type, on, P1, P2, P3,
  `+60..75` script sliders 1-16 (normalised 0-1), `+76` swap inputs,
  `+77..80` attack, decay, sustain, release, `+81..88` effect slot auto speed, `+89..96` effect slot fourth parameter, `+97` layer on.

## Files

- `index.html`: the whole app in one file.
- `src/`: the same code in parts (`engine.js`, `shapes.js`, `ui1.js`, `ui2.js`, `style.css`); `build.py` joins them.
- `test/`: the engine test and the UI tests.
