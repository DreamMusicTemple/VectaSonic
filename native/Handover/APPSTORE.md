# Vektur Sonic: App Store listing (draft)

Edit freely. App Store Connect shows the current limits as you type.

**Name (30 characters):** Vektur Sonic

**Subtitle (30):** Oscilloscope music synth

**Category:** Music (secondary: Entertainment)

**Promotional text (170):**
Draw with sound. Vektur Sonic turns shapes, 3D objects, text and code into stereo audio that paints itself on an X/Y oscilloscope. Standalone, AUv3 and AUv3 effect.

**Description:**

Vektur Sonic is an oscilloscope music synthesiser. The left channel draws X and the right channel draws Y, so
what you hear is what you see.

Four layers, each with its own scope. Stack them, solo them, or watch the summed signal exactly as a
hardware oscilloscope would show it.

OBJECTS
262 built-in objects in procedural and mesh form: platonic solids, sacred geometry, symbols and the zodiac,
figures and creatures, impossible figures, vehicles, fractals, chess pieces, crop circles and more. Type a
sentence and it becomes a drawable object. Import SVG, OBJ and G-code.

LIVE CODE
Write shapes and effects in a small C-like language with on-screen sliders. 150 ready-made scripts in 24 groups:
function plots, infinite zooms and waves, hidden objects, a fly-around camera, skyscraper planets, a dancing
stick man, particles, mandalas, sidechain and more. Stack up to eight scripts on a layer.

EFFECTS AND MODULATION
Eight effect slots per layer and 27 effects, including endless zooms, a fly-through that sends any object or mesh tumbling toward you, a chessboard Grid position and layer masks: any shape on any layer cuts any of the others to its outline. Effects can loop endlessly or a set number of times. Envelopes, four LFOs with tempo sync,
keyframes on a long-press, a full MIDI map with MIDI learn.

TIMELINE
Up to 128 bars. Keyframe any parameter, sequence notes per layer, loop any section, and pin scripts to exact
bars. The timeline follows your host's tempo and transport.

DRAW ANOTHER APP'S SOUND
Vektur Sonic FX takes audio in and draws it: put it after a synth in AUM or another host. With Vecta Vortex it
links automatically, side by side or in a host.

LOOK
Four colour schemes, an analog CRT control with beam dimming, bloom and retrace, and full screen on plain black.

PRESETS
A factory bank of 101 presets plus your own, shared as files. Chain presets and scripts for a set number of bars, or switch them with MIDI program change. Find any preset or script by typing.

DRUMS
Pitched kicks, snares, claps, toms and hats built from shapes: a pitch envelope on every layer gives each hit its thump, and MIDI pitch bend works with a range of up to two octaves.

AUDIO TRACK
Add a song or loop to the timeline. It plays in time with your tempo and loop area, and can draw on any layer.

AUDIO UNIT
Runs standalone, as an AUv3 instrument and as an AUv3 music effect, with 466 automatable parameters.

Some presets flash quickly. If you are sensitive to flashing lights, lower Brightness or choose calmer presets.

By Dream Music Temple.

**Keywords (100 characters, comma separated):**
oscilloscope,synth,vector,AUv3,audio unit,XY,lissajous,visual,laser,live code,cymatics,scope,music

_The listing names no other company's product except Vecta Vortex (yours). Blender is not mentioned, because
its exporter has not been tested in Blender yet._

**Support URL:** needs a web page (App Store Connect rejects a mailto). Suggested: https://dreammusictemple.github.io/vektur-sonic.html, like vektur-drum.html. Support email: dmtcymatics@humanoid.net
**Marketing URL:** https://dreammusictemple.github.io/ (optional)
**Privacy Policy URL:** https://dreammusictemple.github.io/privacy.html (already names Vektur Sonic)

**Age rating (new questionnaire):** answer None / No to every content and feature question: no violence, no
sexual content, no profanity, no gambling, no unrestricted web access, no user-to-user messaging, no ads,
no health or medical claims. Expected result: 4+.

**App Privacy answers:** Data Not Collected. No accounts, no analytics, no advertising, and no network requests
of its own. The microphone is used only to draw incoming sound live; nothing is recorded or sent.

**Export compliance:** uses no non-exempt encryption (already declared in the Info.plist).

**Review notes (paste into App Store Connect):**
Vektur Sonic is a music synthesiser that works by itself and also contains two Audio Unit (AUv3) components: an
instrument (Vektur Sonic) and a music effect (Vektur Sonic FX) that draws the audio sent into it.
To try the app: open it and the sound starts; choose Presets to hear the factory sounds; press Play to run the timeline.
To try the instrument: in GarageBand create a new song, choose an Audio Unit instrument track (External > Audio Unit
Extensions) and pick Vektur Sonic. To try the effect: in AUM, add any instrument and then Vektur Sonic FX as an effect.
The microphone is requested only if you set a layer's source to Audio input; it draws the sound live and never records it.
Background audio is used because the app is an instrument that keeps playing, and to receive audio from our other app,
Vecta Vortex, on the same device.
Scripts are short programs the user types or loads from the built-in library to draw shapes; they run in the app's own
interpreter and nothing is downloaded.
No sign-in is needed. Presets are stored on the device only.
