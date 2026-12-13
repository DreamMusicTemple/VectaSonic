# Linking Vecta Vortex to Vektur Sonic

Vektur Sonic draws Vecta Vortex's sound on its oscilloscope: **left channel → X (across), right channel → Y (up)**.
In Vektur Sonic the setting is Global > Input from Vecta Vortex (Off / Auto / Always on, and which layer draws it).
Auto is the default: the layer draws Vortex whenever Vortex is sending, and goes back to its own object when it stops.

There are three ways the audio gets across. Vektur Sonic already handles all three; Vortex needs nothing for the first,
and a small addition for the other two.

## 1. In a host (AUM, GarageBand, Loopy Pro...) — works now
Put Vecta Vortex in a channel and **Vektur Sonic FX** after it as an effect. (Plain "Vektur Sonic" is the instrument
version and has no audio input.) In Vortex, open the Scope and tap **SEND TO VEKTUR SONIC**, so the left and right
channels stay strictly separate. Vortex already warns when the signal is mono.

## 2. Both web apps open in one browser — add `vortex-link-web.js` to Vortex
Both apps live on `https://dreammusictemple.github.io`, so they can talk through a `BroadcastChannel` named
`vecta-link`. Vektur Sonic says `{t:'here'}` once a second; while Vortex hears it, it streams its master output as
`{t:'pcm', sr, l: Float32Array, r: Float32Array}` in 512-frame blocks. Vektur Sonic resamples if the rates differ.

Paste the contents of `vortex-link-web.js` into Vortex's `index.html` right after
`wireScopeButton(document.getElementById('scopeTabBtn'));` (it needs `ctx` and `masterLimiter` in scope).
Nothing else in Vortex changes, and it sends nothing when no Vektur Sonic page is open.

On iPad, Safari pauses background tabs, so put the two pages side by side (Split View or Stage Manager).

## 3. Both native apps standalone — use `VectaLink.h` in Vortex's native app
iOS has no system-wide way to route one app's audio into another, so the two apps share a small ring buffer in an
App Group both belong to: **`group.com.dreammusictemple.linkV3`** (both apps must be under the same developer team
and list that group in their entitlements). Vektur Sonic reads it already. In Vortex (C or C++, works in a JUCE app):

```cpp
#include "VectaLink.h"
VectaLinkWriter link;

// once, after the audio device starts (not on the audio thread):
//   NSURL *dir = [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:@"group.com.dreammusictemple.linkV3"];
//   create the folder <dir>/VectaLink, then:
vectalink_writer_open(&link, "<dir>/VectaLink/link.ring", sampleRate);

// in the audio callback, after the master output is rendered (no allocation, no locks):
vectalink_write(&link, leftOut, rightOut, numFrames);

// when the app shuts down:
vectalink_writer_close(&link);
```

Vektur Sonic shows "Vecta Vortex is linked" in Global > Input while the link is alive (written within the last
second). The header uses only `open`, `ftruncate`, `mmap`, `lseek` and `clock_gettime(CLOCK_REALTIME)` — none of
them are on Apple's required-reason API list, so neither app needs a new privacy-manifest entry.

Both apps need `UIBackgroundModes: audio` if one of them should keep sounding while it is not in front.

Tested: the ring was written and read by two separate processes (48,128 frames sent, all but the 256 written before
the reader opened arrived, error 5e-5). It has not yet run on an iPad.
