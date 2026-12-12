// ---- Vecta Link (web): stream Vecta Vortex's left and right output to an open Vektur Sonic tab or window ----
// Paste this into Vecta Vortex's index.html just after the "Send to Vektur Sonic" block (after the line
//   wireScopeButton(document.getElementById('scopeTabBtn'));
// so that `ctx` and `masterLimiter` are in scope. Nothing else in Vortex needs to change.
//
// How it works: both apps are served from https://dreammusictemple.github.io, so they share a BroadcastChannel.
// Vektur Sonic says "here" once a second while its Global > Input is Auto or Always on. While Vortex hears that,
// it streams its master output in blocks of 512 frames: left = X, right = Y. With no Vektur Sonic open, it sends nothing.
(function () {
  let chan = null, seen = 0, tap = null, tapCtx = null, busy = false;
  try {
    chan = new BroadcastChannel('vecta-link');
    chan.onmessage = (e) => { if (e.data && e.data.t === 'here') seen = performance.now(); };
    chan.postMessage({ t: 'hello', app: 'Vecta Vortex', v: 1 });
  } catch (e) { return; }
  const CODE = "class VLTap extends AudioWorkletProcessor{constructor(){super();this.L=new Float32Array(512);this.R=new Float32Array(512);this.n=0;}" +
    "process(i,o){const c=i[0];if(c&&c[0]){const a=c[0],b=c[1]||c[0];for(let k=0;k<a.length;k++){this.L[this.n]=a[k];this.R[this.n]=b[k];if(++this.n===512){" +
    "this.port.postMessage({l:this.L,r:this.R},[this.L.buffer,this.R.buffer]);this.L=new Float32Array(512);this.R=new Float32Array(512);this.n=0;}}}" +
    "if(o[0])for(const ch of o[0])ch.fill(0);return true;}}registerProcessor('vecta-link-tap',VLTap);";
  async function ensureTap() {
    if (busy || typeof ctx === 'undefined' || !ctx || typeof masterLimiter === 'undefined' || !masterLimiter || tapCtx === ctx) return;
    busy = true;
    try {
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([CODE], { type: 'application/javascript' })));
      tap = new AudioWorkletNode(ctx, 'vecta-link-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
      const mute = ctx.createGain(); mute.gain.value = 0; tap.connect(mute); mute.connect(ctx.destination);   // keeps the tap running; adds no sound
      masterLimiter.connect(tap);
      tap.port.onmessage = (e) => { if (performance.now() - seen < 3000) chan.postMessage({ t: 'pcm', sr: ctx.sampleRate, l: e.data.l, r: e.data.r }); };
      tapCtx = ctx;
    } catch (e) { /* audio not ready yet: try again next second */ }
    busy = false;
  }
  setInterval(() => { if (performance.now() - seen < 3000) ensureTap(); }, 1000);
  // so Vortex's scope can show that Vektur Sonic is listening, if wanted: window.__vectaLink().listening
  window.__vectaLink = () => ({ listening: performance.now() - seen < 3000, streaming: !!tap && tapCtx === ctx });
})();
