// VectaSonic DSP core (C++ port of the Engine class in src/engine.js).
// process() is the render block: it does not allocate, lock or call out, apart from the two host callbacks.
// Every other method changes state and must not run at the same time as process(); the audio unit guards them.
#pragma once
#include "VSScript.hpp"
#include <algorithm>
#include <cstdint>

namespace vs {

static const int NL = 4, VB = 1024, MAXN = 4096, NP = 600;
static const double TAU = 2 * M_PI;

struct Host {
    virtual ~Host() {}
    virtual void viz(const float* buf14xVB, double beat, bool playing) = 0;   // called from the render thread: copy and return
    virtual void scriptError(int layer, const char* message) = 0; // called from the render thread: copy and return
};

struct LfoDest { int a = 0; double amt = 0, min = 0, max = 1, pow = 0; bool log = false, disc = false; };
// modulation source: 0-7 LFOs, 8-13 envelopes, 14-15 breakpoint envelopes, 16-24 MIDI sources (see the web engine)
static const int NMOD = 25;
struct Lfo {
    int id = 0, kind = 0, on = 0, shape = 0, bi = 1, inv = 0, sync = 0, reset = 0;
    double hz = 1, beats = 4, phase0 = 0, fine = 0, kt = 0, gain = 1, rgain = 0;
    int env = 0; double dly = 0, att = 0.01, dec = 0.3, sus = 1, rel = 0.3; int curve = 0; double hp = 0, lp = 0, len = 4; int loop = 1, np = 0; double px[16] = { 0 }, py[16] = { 0 };
    int src = 0, ccn = 1; double smooth = 0, amp = 1, dc = 0;
    double ph = 0, cyc = -1, sc = -1e300, a = 0, b = 0, out = 0; long long lt = 0; double rb = 0, nk = 0, e = 0; int est = 4; double et = 0, pos = 0, y = 0, f1 = 0, f2 = 0;
    LfoDest dests[8]; int nd = 0;
};
struct ScriptResult { bool ok = false; bool gen = false; std::string err; std::vector<Slider> sliders; };
struct StackItem { std::string src; std::vector<std::pair<std::string, double>> vals; };
struct StackError { int i; std::string err; };
struct Lane { int a = 0, i = 0; std::vector<double> keys; };              // keys: t, v, curve (0 ease, 1 linear, 2 hold), ...
struct Pin { double t = 0, e = -1; std::unique_ptr<Script> c; std::vector<std::pair<std::string, double>> vals; };
struct PinSource { double t = 0, e = -1; std::string src; std::vector<std::pair<std::string, double>> vals; };
struct Song { int bars = 16; bool loopOn = false; double loopA = 0, loopB = 4; std::vector<Lane> lanes; std::vector<double> notes[NL]; };

struct Layer {
    std::vector<float> tab, base; int bn = 0, n = 0; double ph = 0; long long cyc = 0; double spin[3] = { 0, 0, 0 }; float m[9] = { 0 };
    Script* cs = nullptr; std::unique_ptr<Script> own, preview; int pcur = -1; bool pforce = false, nseq = false; int nkey = -1; double rg = 0; int dots = 0; double fade = 1, fadeT = 1; bool pin = false; std::vector<std::pair<std::string, double>> pv; const std::vector<std::pair<std::string, double>>* pinVals = nullptr; bool errSent = false, input = false;
    double note = 60; int held = 0; bool seq = false; double pe = 0, kp = 1; double genv = 0; int gt = 1, st = 0; double ka = 1, kd = 1, kr = 1, sus = 1;
    std::vector<std::unique_ptr<Script>> xs; int xn = 0, xmode = 0; double xbeats = 4; float fph[8] = { 0 }; int hide = 0; double jg = 1;
    double inc = 0, lvl = 0; int act = 1; double phs = 0, tx = 0, ty = 0, tz = 0; int dupN = 1; double dupOff = 0, dupSpr = 1; int fold = 0; double drive = 1, thr = 1, fmix = 1;
    double wob = 0, wobRate = 0, wobWaves = 1; int crush = 0; double trLen = 1, tr = 0; int kal = 0, kalM = 0; double tw = 0; int twAx = 1; double bend = 0, rip = 0, ripW = 0, ripPh = 0;
    double pulse = 1, jit = 0, sm = 1, sx = 0, sy = 0, ax = 0, ay = 0, zl = 0, zh = 0, osz[8] = { 0 }; int dash = 0; double duty = 1, dashPh = 0, fish = 0, gin = 1; int swap = 0;
    int onn = 1; double strA = 0, strE = 0, strS = 1; int strAx = 1;
    double ball = 0, ballR = 1; int grid = 0; double gridS = 1, flo = 0, floN = 5, floPh = 0, shx = 0, shy = 0;
    int zN = 0; double zSn = 0, zW = 1, zph = 0;   // Zoom effect
    int z2N = 0, z2Ax = 1; double z2T = 0, zph2 = 0;  // Spin zoom
    int flyN = 0; double flyS = 0, flyF = 0, flyPh = 0;  // Fly-through
    int gpOn = 0; double gx = 0, gy = 0, gs = 1;       // Grid position
    double wobZ = 0, wobT = -1, shz = 0; int bendAx = 0;
    int dupLay = 0; double dCx[16] = { 0 }, dCy[16] = { 0 }, dS[16] = { 0 };          // Duplicate: each copy's centre and scale
    double exE = 0, exD = 0, exTb = 0; int exPat = 0, exN = 8;                          // Explode
    int cin = 0; double cinA = 0, cinPh = 0, cinAm = 0, cinClk = 0; long long cinK = 0;  // Cinematic
    double pol = 0, polTw = 0, polRot = 0; int polM = 0;                                // Polar warp
    // masks: this layer's outline (256 points, recorded as it is drawn) and its inside, as a 128 x 128 map
    float mk[512] = { 0 }; uint8_t mkGrid[16384] = { 0 }; double mkAge = 1e9; int mkOn = 0, mkT = -1, mkInv = 0, mkEdge = 0, mkShow = 1;
    int fxMask = -1, fxMkI = 0, fxMkE = 0, fxMkS = 1, smkT = -1, smkI = 0, smkE = 0, smkS = 1;
    // per effect slot: loop counting, and the Grid position squares and knight's path
    int lsig[8] = { -1, -1, -1, -1, -1, -1, -1, -1 }; double lc[8] = { 0 }, sc[8] = { 0 }, sbt[8] = { 0 }; bool ldone[8] = { false };
    std::vector<int> gsq[8]; double gkK[8] = { 0 }; int gkSq[8] = { 0 }, gkPv[8] = { 0 }, gkS0[8] = { -1, -1, -1, -1, -1, -1, -1, -1 };
    std::vector<float> at[4]; int an[4] = { 0, 0, 0, 0 }; bool camWas = false;   // shapes added to the layer, read by shape(k, t)
    Layer() : tab(MAXN * 4, 0.f), base(MAXN * 4, 0.f) {}
};

class Engine {
public:
    double sr;
    float P[NP], T[NP], Q[NP];
    double osc[10] = { 0 }; int osKc = 1;
    static void osCoef(double* c, double f) {   // oversampling filter: two Butterworth low-pass sections at cutoff f
        static const double QS[2] = { 0.5411961001461969, 1.3065629648763766 }; const double w = TAU * f, cw = std::cos(w), sw = std::sin(w);
        for (int q = 0; q < 2; q++) { const double al = sw / (2 * QS[q]), a0 = 1 + al; const int k = q * 5; c[k] = (1 - cw) / 2 / a0; c[k + 1] = (1 - cw) / a0; c[k + 2] = (1 - cw) / 2 / a0; c[k + 3] = -2 * cw / a0; c[k + 4] = (1 - al) / a0; }
    }
    Lfo lfo[NMOD]; long long ntrig = 0; double press = 0, cc[128] = { 0 };
    Layer L[NL];
    float vizBuf[VB * 14]; int vi = 0;
    double time = 0, beat = 0, note = 60; int held = 0; double mx = 0, my = 0;
    // arpeggiator: keys in the order pressed, keys physically down (for Latch), start step, last step played; fixed storage
    double keys[32] = { 0 }, phys[32] = { 0 }, tkeys[32] = { 0 }, tks[32] = { 0 }; int nkeys = 0, nphys = 0, ntk = 0; long long arpK0 = 0; long long arpStep = -1000000000; int arpGate = 0; bool arpFresh = true;
    // stage 3: glided keyboard note, velocity, output feedback / smoothing state
    double dnote = 60, dgn = 60; bool dglj = true;   // the key itself, for layers that skip the arpeggiator
    double gn = 60; bool glj = true; double vel = 1; int ecv = 0; double fbx = 0, fby = 0, fh1 = 0, fh2 = 0, so1 = 0, so2 = 0;
    double arpE[128] = { 0 }, arpS[256] = { 0 };
    float lv[NL] = { 0, 0, 0, 0 };
    double extHold = 0; bool extOn = false;
    float mbuf[4096] = { 0 }; int mbw = 0; double mdif = 0, msum = 0, mono = 0;   // mono input turned into a figure
    double rlp1 = 0, rlp2 = 0, renv[4] = { 0, 0, 0, 0 }, rlev[4] = { 0, 0, 0, 0 }, rsm[4] = { 0, 0, 0, 0 };   // Audio react: crossovers and band envelopes
    bool loopReset = false;
    int tm[NL] = { -1, -1, -1, -1 }; double mkX[256] = { 0 };   // which layer masks each layer
    // the audio track: the samples belong to the caller (VSAudioUnit keeps them), the engine only reads them
    const float* trL = nullptr; const float* trR = nullptr; long long trN = 0; double trSr = 48000, trRp = 0, trExp = -1e9, trFade = 1;
    void setTrack(const float* l, const float* r, long long n, double rate) { trL = l; trR = r; trN = (l && r) ? n : 0; trSr = rate > 0 ? rate : 48000; }                  // effect loops count again from the start of playback   // Global > Input: auto-detect state for the external (Vecta Vortex) signal
    float o[3] = { 0, 0, 0 };
    Host* host = nullptr;
    double budget = 600000;      // script work allowed per second (loop steps plus function calls); the app raises this
    Song song; std::vector<Pin> pins[NL];
    bool playing = false, wasPlaying = false, hostSync = false; double pos = 0, tbeat = 0;

    explicit Engine(double sampleRate) : sr(sampleRate) { std::fill(P, P + NP, 0.f); std::fill(T, T + NP, 0.f); std::fill(Q, Q + NP, 0.f); std::fill(vizBuf, vizBuf + VB * 14, 0.f); for (int i = 0; i < NMOD; i++) { lfo[i].id = i; lfo[i].kind = i < 8 ? 0 : i < 14 ? 1 : i < 16 ? 2 : 3; } }

    // ---- the inbox (mirrors handle(m) in the web engine) ----
    void setParam(int a, double v, bool immediate) { if (a < 0 || a >= NP) return; T[a] = (float)v; if (immediate) { Q[a] = (float)v; P[a] = (float)v; } }
    void setAll(const float* buf, int n) { n = std::min(n, NP); std::copy(buf, buf + n, T); std::copy(buf, buf + n, P); std::copy(buf, buf + n, Q); }
    // settings only: the running state (phase, envelope level...) carries on
    void setLfo(int i, const Lfo& m) {
        if (i < 0 || i >= NMOD) return; Lfo& o = lfo[i];
        o.on = m.on; o.shape = m.shape; o.bi = m.bi; o.inv = m.inv; o.sync = m.sync; o.reset = m.reset; o.hz = m.hz ? m.hz : 1; o.beats = std::max(0.01, m.beats ? m.beats : 4.0);
        o.phase0 = m.phase0; o.fine = m.fine; o.kt = m.kt; o.gain = m.gain; o.rgain = m.rgain; o.env = m.env; o.dly = std::max(0.0, m.dly); o.att = m.att; o.dec = m.dec; o.sus = m.sus; o.rel = m.rel; o.curve = m.curve;
        o.hp = std::max(0.0, m.hp); o.lp = std::max(0.0, m.lp); o.len = std::max(0.01, m.len); o.loop = m.loop; o.np = std::max(0, std::min(16, m.np)); for (int k = 0; k < o.np; k++) { o.px[k] = m.px[k]; o.py[k] = m.py[k]; }
        o.src = m.src; o.ccn = std::max(0, std::min(127, m.ccn)); o.smooth = std::max(0.0, m.smooth); o.amp = m.amp; o.dc = m.dc;
        o.nd = std::min(8, m.nd); for (int k = 0; k < o.nd; k++) o.dests[k] = m.dests[k];
    }
    void setCC(int n, double v) { if (n >= 0 && n < 128) cc[n] = v; }
    void setPressure(double v) { press = v; }
    void setTable(int l, const float* buf, int n) { Layer& y = L[l]; n = std::max(0, std::min(n, MAXN)); y.input = false; std::copy(buf, buf + n * 4, y.base.begin()); y.bn = n; std::copy(buf, buf + n * 4, y.tab.begin()); y.n = n; y.rg = 0; }
    // a shape added to a layer (k 0..3); n = 0 removes it. Called off the render thread, under the kernel lock.
    void setShape(int l, int k, const float* buf, int n) {
        if (l < 0 || l >= NL || k < 0 || k > 3) return; Layer& y = L[l]; n = std::max(0, std::min(n, MAXN));
        if (!n) y.an[k] = 0; else { if (y.at[k].size() < (size_t)MAXN * 4) y.at[k].assign((size_t)MAXN * 4, 0.f); std::copy(buf, buf + n * 4, y.at[k].begin()); y.an[k] = n; }
        y.rg = 0;
    }
    // ---- compiling apart from installing ----
    // A host compiles scripts (slow) without holding the lock the audio thread uses, then installs them (fast) under it.
    // Scripts an install replaces are moved into a Trash, which the caller frees after releasing its lock.
    using Trash = std::vector<std::unique_ptr<Script>>;
    struct Compiled { std::unique_ptr<Script> c; std::string err; };
    static Compiled compile(const std::string& src) { Compiled k; try { k.c.reset(new Script(src)); } catch (const std::exception& e) { k.err = e.what(); } return k; }
    struct CompiledCam { std::unique_ptr<Script> c[NL]; std::string err; };
    static CompiledCam compileCam(const std::string& src) {
        CompiledCam k; if (src.empty()) return k;
        try { for (int i = 0; i < NL; i++) { k.c[i].reset(new Script(src)); k.c[i]->camp = true; } }
        catch (const std::exception& e) { for (int i = 0; i < NL; i++) k.c[i].reset(); k.err = e.what(); }
        return k;
    }
    struct CompiledStack { std::vector<std::unique_ptr<Script>> xs; std::vector<StackError> errs; int n = 0; };
    static CompiledStack compileStack(const std::vector<StackItem>& items) {
        CompiledStack k;
        for (size_t i = 0; i < items.size() && i < 8; i++) {
            try { std::unique_ptr<Script> c(new Script(items[i].src)); c->own = items[i].vals; k.xs.push_back(std::move(c)); k.n++; }
            catch (const std::exception& e) { k.xs.emplace_back(); k.errs.push_back({ (int)i, e.what() }); }
        }
        return k;
    }
    static std::vector<Pin> compilePins(const std::vector<PinSource>& list) {
        std::vector<Pin> out;
        for (size_t i = 0; i < list.size() && i < 64; i++) {
            const PinSource& q = list[i]; if (!(q.t >= 0)) continue;
            Pin p; p.t = q.t; p.e = q.e > q.t ? q.e : -1;
            if (!q.src.empty()) { try { p.c.reset(new Script(q.src)); p.vals = q.vals; } catch (const std::exception&) { continue; } }
            out.push_back(std::move(p));
        }
        return out;
    }

    // the camera script; an empty source removes it. Returns an error message, or "" when it compiled.
    std::string installCam(CompiledCam&& k, Trash& trash) {
        for (int i = 0; i < NL; i++) { trash.push_back(std::move(cam[i])); cam[i] = std::move(k.c[i]); if (cam[i]) cam[i]->env.lv = lv; }
        return k.err;
    }
    std::string setCam(const std::string& src) { Trash t; return installCam(compileCam(src), t); }
    bool camOn(int l) const { return cam[l] && !L[l].input && P[10] >= 0.5f && P[11 + l] >= 0.5f; }
    // fill the inside of a mask outline: even-odd rule, one row of the 128 x 128 map at a time
    void maskBuild(Layer& y) {
        double* xs = mkX; std::memset(y.mkGrid, 0, sizeof y.mkGrid);
        for (int r = 0; r < 128; r++) {
            const double yc = -1 + (r + 0.5) / 64; int c = 0;
            for (int j = 0; j < 256; j++) {
                const int k = j < 255 ? j + 1 : 0; const double y0 = y.mk[j * 2 + 1], y1 = y.mk[k * 2 + 1];
                if ((y0 <= yc && y1 > yc) || (y1 <= yc && y0 > yc)) { const double x0 = y.mk[j * 2], x1 = y.mk[k * 2]; xs[c++] = x0 + (yc - y0) / (y1 - y0) * (x1 - x0); }
            }
            for (int a = 1; a < c; a++) { const double v = xs[a]; int b2 = a - 1; while (b2 >= 0 && xs[b2] > v) { xs[b2 + 1] = xs[b2]; b2--; } xs[b2 + 1] = v; }
            for (int a = 0; a + 1 < c; a += 2) {
                int c0 = (int)std::ceil((xs[a] + 1) * 64 - 0.5), c1 = (int)std::floor((xs[a + 1] + 1) * 64 - 0.5);
                if (c0 < 0) c0 = 0; if (c1 > 127) c1 = 127;
                for (int q = c0; q <= c1; q++) y.mkGrid[r * 128 + q] = 1;
            }
        }
    }
    // Grid position: the squares typed for one effect slot (0 = a1 ... 63 = h8). Off the render thread, under the lock.
    void setGrid(int l, int s, const std::vector<int>& squares) {
        if (l < 0 || l >= NL || s < 0 || s > 7) return; Layer& y = L[l];
        y.gsq[s].clear(); for (size_t i = 0; i < squares.size() && i < 64; i++) y.gsq[s].push_back(std::max(0, std::min(63, squares[i])));
        y.gkS0[s] = -1;
    }
    static double ihash(double nd) {
        uint32_t h = (uint32_t)(int32_t)(long long)nd;
        h = (h ^ (h >> 16)) * 0x45d9f3bu; h = (h ^ (h >> 16)) * 0x45d9f3bu; h = h ^ (h >> 16);
        return h / 4294967296.0;
    }
    void setInput(int l) { Layer& y = L[l]; y.cs = nullptr; y.own.reset(); y.preview.reset(); y.input = true; y.dots = 0; y.fadeT = 1; }
    void noScript(int l) { Layer& y = L[l]; const bool pinned = playing && y.pcur >= 0; if (!pinned) { y.pin = false; if (y.cs) { y.cs = nullptr; y.rg = 0; if (!y.xn) restore(y); } y.preview.reset(); } y.own.reset(); }
    ScriptResult installScript(int l, Compiled&& k, bool pin, const std::vector<std::pair<std::string, double>>& vals, Trash& trash) {
        ScriptResult r; Layer& y = L[l];
        if (!k.c) { r.err = k.err; return r; }
        std::unique_ptr<Script> c = std::move(k.c); c->env.lv = lv;
        r.ok = true; r.gen = c->hasPoint; r.sliders = c->sliders;
        if (pin) { trash.push_back(std::move(y.preview)); y.preview = std::move(c); y.cs = y.preview.get(); y.pin = true; y.pv = vals; y.pinVals = nullptr; }
        else {
            const bool pinned = playing && y.pcur >= 0;
            trash.push_back(std::move(y.own)); y.own = std::move(c);
            if (!pinned) { y.cs = y.own.get(); y.pin = false; y.pinVals = nullptr; trash.push_back(std::move(y.preview)); }
        }
        y.errSent = false; y.input = false; y.rg = 0;
        return r;
    }
    ScriptResult setScript(int l, const std::string& src, bool pin, const std::vector<std::pair<std::string, double>>& vals) { Trash t; return installScript(l, compile(src), pin, vals, t); }
    void setPinVals(int l, const std::vector<std::pair<std::string, double>>& vals) { L[l].pv = vals; }
    std::vector<StackError> installStack(int l, CompiledStack&& k, bool sequence, double beats, Trash& trash) {
        Layer& y = L[l];
        for (auto& c : k.xs) if (c) c->env.lv = lv;
        for (auto& c : y.xs) trash.push_back(std::move(c));
        y.xs = std::move(k.xs); y.xn = k.n; y.xmode = sequence ? 1 : 0; y.xbeats = std::max(0.125, beats ? beats : 4.0); y.rg = 0; y.errSent = false;
        if (!k.n && !y.cs) restore(y);
        return std::move(k.errs);
    }
    std::vector<StackError> setStack(int l, const std::vector<StackItem>& items, bool sequence, double beats) { Trash t; return installStack(l, compileStack(items), sequence, beats, t); }
    void stackVals(int l, int i, const std::vector<std::pair<std::string, double>>& vals) { Layer& y = L[l]; if (i >= 0 && i < (int)y.xs.size() && y.xs[i]) y.xs[i]->own = vals; }
    void setBeat(double v) { if (!playing && std::fabs(beat - v) > 0.06) beat = v; }
    void setSong(Song&& sg) {
        static const int ok[5] = { 16, 32, 64, 96, 128 }; bool found = false; for (int b : ok) if (sg.bars == b) found = true; if (!found) sg.bars = 16;
        // loop ends in quarter bars, so a loop can be half or a quarter of a bar
        sg.loopA = std::round(sg.loopA * 4) / 4; sg.loopB = std::round(sg.loopB * 4) / 4;
        sg.loopA = std::max(0.0, std::min(sg.bars - 0.25, sg.loopA)); sg.loopB = std::max(sg.loopA + 0.25, std::min((double)sg.bars, sg.loopB));
        std::vector<Lane> good; for (auto& ln : sg.lanes) if (ln.a >= 0 && ln.a < NP && ln.keys.size() >= 3) { ln.keys.resize(ln.keys.size() / 3 * 3); good.push_back(std::move(ln)); }
        sg.lanes = std::move(good);
        for (auto& nt : sg.notes) nt.resize(nt.size() / 3 * 3);
        song = std::move(sg);
    }
    void installPins(int l, std::vector<Pin>&& out, Trash& trash) {
        Layer& y = L[l];
        for (auto& p : out) if (p.c) p.c->env.lv = lv;
        const bool onPin = y.pcur >= 0 && playing;
        if (onPin) { y.cs = nullptr; y.pinVals = nullptr; }   // the script that was playing is about to be freed; the next block picks the new one
        for (auto& p : pins[l]) trash.push_back(std::move(p.c));
        pins[l] = std::move(out); y.pforce = true;
    }
    void setPins(int l, const std::vector<PinSource>& list) { Trash t; installPins(l, compilePins(list), t); }
    void play(bool on, double at) { hostSync = false; playing = on; if (on) pos = at; }
    void hostTransport(bool on, double at) { hostSync = true; playing = on; pos = at; }
    void layerNote(int l, bool on, double n) { Layer& y = L[l]; y.seq = true; if (on) { y.note = n; y.held = 1; y.st = 0; y.pe = P[198 + l * 100]; } else y.held = 0; }
    void layerSeq(int l, bool on) { Layer& y = L[l]; y.seq = on; if (!on) y.held = 0; }
    static int findIn(const double* a, int n, double v) { for (int i = 0; i < n; i++) if (a[i] == v) return i; return -1; }
    static void removeAt(double* a, int& n, int i) { for (int j = i; j < n - 1; j++) a[j] = a[j + 1]; n--; }
    static double sclip(double x) { return x <= -3 ? -1 : x >= 3 ? 1 : x * (27 + x * x) / (27 + 9 * x * x); }
    void noteOn(double nn, double v = 1) {
        const bool arp = P[501] >= 0.5; const int was = nphys;
        vel = v < 0 ? 0 : v > 1 ? 1 : v;
        if (P[514] >= 0.5 && was == 0) { glj = true; dglj = true; }   // Glide in Legato mode only slides between overlapping keys
        if (arp && P[508] >= 0.5 && !nphys) nkeys = 0;                 // Latch: a new chord replaces the held one
        if (findIn(phys, nphys, nn) < 0 && nphys < 32) phys[nphys++] = nn;
        if (findIn(keys, nkeys, nn) < 0 && nkeys < 32) { if (!nkeys) { arpFresh = true; arpStep = -1000000000; } keys[nkeys++] = nn; }
        held++;
        dnote = nn;
        if (arp) {
            if (P[518] >= 0.5 && was > 0) return;
            for (int i = 0; i < NL; i++) if (!L[i].seq && P[587 + i] >= 0.5) { L[i].st = 0; L[i].pe = P[198 + i * 100]; }
            return;
        }
        note = nn;
        if (P[518] >= 0.5 && was > 0) return;           // Legato: the envelopes keep running
        ntrig++;
        for (int i = 0; i < NL; i++) if (!L[i].seq) { L[i].st = 0; L[i].pe = P[198 + i * 100]; }
    }
    void noteOff(double nn) {
        int i = findIn(phys, nphys, nn); if (i >= 0) removeAt(phys, nphys, i);
        if (!(P[501] >= 0.5 && P[508] >= 0.5)) { i = findIn(keys, nkeys, nn); if (i >= 0) removeAt(keys, nkeys, i); }
        held = std::max(0, held - 1);
    }
    void allNotesOff() { held = 0; nkeys = 0; nphys = 0; }
    static void sortUp(double* a, int n) { for (int i = 1; i < n; i++) { const double v = a[i]; int j = i - 1; while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; } a[j + 1] = v; } }
    // Arpeggiator (globals 501 to 512): the held keys as a tempo-synced pattern; see the web engine for the modes
    void arpTick() {
        const double* K = nkeys ? keys : tkeys; const int nK = nkeys ? nkeys : ntk;   // held keys first, otherwise the timeline's notes
        if (!(P[501] >= 0.5) || !nK) { arpGate = 0; return; }
        static const double RB[12] = { 0.125, 1.0 / 6, 0.25, 1.0 / 3, 0.375, 0.5, 2.0 / 3, 0.75, 1, 1.5, 2, 4 };
        const double SL = RB[std::min(11, std::max(0, (int)jsRound(P[503])))], sw = P[507], b = beat;
        const double pr = std::floor(b / (2 * SL)), x = b - pr * 2 * SL, l1 = SL * (1 + sw);
        long long k; double st, len; if (x < l1) { k = (long long)pr * 2; st = pr * 2 * SL; len = l1; } else { k = (long long)pr * 2 + 1; st = pr * 2 * SL + l1; len = SL * (1 - sw); }
        if (arpFresh) { arpK0 = k; arpFresh = false; }
        const int R = std::max(1, std::min(4, (int)jsRound(P[509]))); const double sl = len / R; const int sub = std::min(R - 1, (int)std::floor((b - st) / sl));
        const bool inG = (b - st) - sub * sl < std::max(0.05, (double)P[506]) * sl;
        long long idx = k - arpK0; const int stp = (int)jsRound(P[511]); if (stp > 0) idx = ((idx % stp) + stp) % stp;
        const int mode = (int)jsRound(P[502]), O = std::max(1, std::min(4, (int)jsRound(P[504]))), om = (int)jsRound(P[505]);
        double base[32]; for (int i = 0; i < nK; i++) base[i] = K[i]; if (mode != 6) sortUp(base, nK);
        double oc[4]; int no = 1; oc[0] = 0; for (int j = 1; j < O; j++) oc[no++] = om == 1 ? -j : om == 2 ? ((j % 2) ? (j + 1) / 2 : -j / 2) : j;
        int n0 = 0; for (int a = 0; a < no; a++) for (int c = 0; c < nK; c++) arpE[n0++] = base[c] + 12 * oc[a];
        if (mode != 6) sortUp(arpE, n0);
        double* S = arpS; int L2 = 0;
        if (mode == 1) { for (int i = 0; i < n0; i++) S[L2++] = arpE[n0 - 1 - i]; }
        else if (mode == 2 || mode == 3 || mode == 4) {
            const bool upFirst = mode != 3;
            for (int i = 0; i < n0; i++) S[L2++] = upFirst ? arpE[i] : arpE[n0 - 1 - i];
            const int from = mode == 4 ? 0 : 1, to = mode == 4 ? n0 : n0 - 1;
            for (int i = from; i < to; i++) S[L2++] = upFirst ? arpE[n0 - 1 - i] : arpE[i];
        }
        else if (mode == 7 || mode == 8) { double o2[128]; int m2 = 0, lo = 0, hi = n0 - 1; while (lo <= hi) { o2[m2++] = arpE[lo]; if (hi != lo) o2[m2++] = arpE[hi]; lo++; hi--; } for (int i = 0; i < m2; i++) S[L2++] = mode == 7 ? o2[i] : o2[m2 - 1 - i]; }
        else if (mode == 9 || mode == 10) { const double pin = mode == 9 ? arpE[0] : arpE[n0 - 1]; const int r0 = mode == 9 ? 1 : 0, r1 = mode == 9 ? n0 : n0 - 1; if (r1 <= r0) S[L2++] = pin; for (int c = r0; c < r1; c++) { S[L2++] = pin; S[L2++] = arpE[c]; } }
        else { for (int i = 0; i < n0; i++) S[L2++] = arpE[i]; }
        const double nn = mode == 5 ? S[(int)((long long)std::floor(ihash((double)idx * 31 + (double)arpK0 * 7 + 1) * L2) % L2)] : S[(int)(((idx % L2) + L2) % L2)];
        const bool rest = P[510] > 0 && ihash((double)idx * 17 + (double)arpK0 * 3 + 5) < P[510];
        const long long id = k * 4 + sub;
        if (id != arpStep) {
            arpStep = id;
            if (!rest) { note = nn; if (P[512] >= 0.5 || sub == 0) { ntrig++; for (int i = 0; i < NL; i++) if ((!L[i].seq || ntk) && !(P[587 + i] >= 0.5)) { L[i].st = 0; L[i].pe = P[198 + i * 100]; } } }
        }
        arpGate = !rest && inG ? 1 : 0;
    }
    void setMouse(double x, double y) { mx = x; my = y; }

    // ---- render ----
    // Audio react (globals 66 to 98): band loudness pulses a layer's size and drives six routings; only this block's P changes
    void react(int n, const float* iL, const float* iR) {
        double* e = renv; double* lv = rlev;
        bool any = false; for (int s = 0; s < 6; s++) { const int r = (int)jsRound(P[75 + s * 4]); if (r == 5 || r == 6) any = true; }
        const bool reactOn = P[66] >= 0.5, lr = P[572] >= 0.5 || P[575] >= 0.5 || P[578] >= 0.5 || P[581] >= 0.5;
        if (!reactOn && !lr) { lv[0] = lv[1] = lv[2] = lv[3] = 0; rsm[0] = rsm[1] = rsm[2] = rsm[3] = 0; if (!any) return; }
        else {
        const double cl = 1 - std::exp(-TAU * P[69] / sr), ch = 1 - std::exp(-TAU * P[70] / sr), at = 1 - std::exp(-1 / (sr * 0.01)), rl = 1 - std::exp(-1 / (sr * std::max(0.01, (double)P[68])));
        for (int i = 0; i < n; i++) {
            const double x = iL ? ((double)iL[i] + (double)(iR ? iR[i] : iL[i])) * 0.5 : 0;
            rlp1 += (x - rlp1) * cl; rlp2 += (x - rlp2) * ch;
            const double v0 = x < 0 ? -x : x, v1 = rlp1 < 0 ? -rlp1 : rlp1, m = rlp2 - rlp1, v2 = m < 0 ? -m : m, hh = x - rlp2, v3 = hh < 0 ? -hh : hh;
            e[0] += (v0 - e[0]) * (v0 > e[0] ? at : rl); e[1] += (v1 - e[1]) * (v1 > e[1] ? at : rl);
            e[2] += (v2 - e[2]) * (v2 > e[2] ? at : rl); e[3] += (v3 - e[3]) * (v3 > e[3] ? at : rl);
        }
        const double g = P[67]; static const double KN[4] = { 2.5, 3, 4, 6 };
        // Glide (global 99): every band eases toward its new value, so motion flows
        const double gk = 1 - std::exp(-n / (sr * std::max(0.005, (double)P[99])));
        for (int j = 0; j < 4; j++) { const double v = e[j] * g * KN[j]; rsm[j] += ((v > 1.5 ? 1.5 : v) - rsm[j]) * gk; lv[j] = rsm[j]; }
        }
        auto clampP = [&](int a, double lo, double hi) { P[a] = P[a] < lo ? (float)lo : P[a] > hi ? (float)hi : P[a]; };
        const int pl = (int)jsRound(P[71]), pb = std::min(3, std::max(0, (int)jsRound(P[72])));
        if (reactOn && pl > 0) for (int l = 0; l < NL; l++) if (pl == 5 || pl - 1 == l) { const int b = 100 + l * 100; const double f = 1 + P[73] * lv[pb]; for (int a = 0; a < 3; a++) { P[b + 10 + a] = (float)(P[b + 10 + a] * f); clampP(b + 10 + a, 0, 6); } }
        for (int s = 0; s < 6; s++) {
            const int q = 75 + s * 4, src = (int)jsRound(P[q]); if (src < 1 || src > 6) continue;
            const double sv = src == 5 ? P[500] : src == 6 ? P[28] : lv[src - 1];   // 5 mod wheel, 6 pitch bend
            const int l = std::min(3, std::max(0, (int)jsRound(P[q + 1]) - 1)), tg = (int)jsRound(P[q + 2]), b = 100 + l * 100; const double v = P[q + 3] * sv;
            if (tg == 0) { for (int a = 0; a < 3; a++) { P[b + 10 + a] = (float)(P[b + 10 + a] * (1 + v)); clampP(b + 10 + a, 0, 6); } }
            else if (tg <= 3) P[b + 7 + tg - 1] = (float)(P[b + 7 + tg - 1] + v * 180);
            else if (tg <= 6) P[b + 4 + tg - 4] = (float)(P[b + 4 + tg - 4] + v);
            else if (tg == 7) { P[b] = (float)(P[b] + v); clampP(b, 0, 1); }
            else if (tg <= 39) { const int fs = (tg - 8) >> 2, pi = (tg - 8) & 3, a = pi < 3 ? b + 20 + fs * 5 + 2 + pi : b + 89 + fs; P[a] = (float)(P[a] + v); clampP(a, 0, 1); }
        }
        // React on the layer itself: 0 grow, 1 spin, 2 bounce, 3 shake, 4 brighter (level)
        if (lr) for (int l = 0; l < NL; l++) {
            const int q = 572 + l * 3, band = (int)jsRound(P[q]); if (band < 1 || band > 4) continue;
            const double v = P[q + 1] * lv[band - 1]; const int mv = (int)jsRound(P[q + 2]), b = 100 + l * 100;
            if (mv == 0) { for (int a = 0; a < 3; a++) { P[b + 10 + a] = (float)(P[b + 10 + a] * (1 + v)); clampP(b + 10 + a, 0, 6); } }
            else if (mv == 1) P[b + 9] = (float)(P[b + 9] + v * 180);
            else if (mv == 2) P[b + 5] = (float)(P[b + 5] + v * 0.5);
            else if (mv == 3) P[b + 4] = (float)(P[b + 4] + v * 0.5 * std::sin(TAU * 7 * time));
            else { P[b] = (float)(P[b] + v * 0.5); clampP(b, 0, 1); }
        }
    }
    // with the arpeggiator running, a block is worked in 32-sample pieces so its steps land within 0.7 ms
    void process(float* oL, float* oR, int n, const float* iL, const float* iR) {
        // smaller pieces while the arpeggiator plays (32) or a fast LFO runs (32, 16 or 8 samples above 20, 60, 150 Hz)
        int cs = P[501] >= 0.5 && (nkeys || ntk) ? 32 : 0;
        const double fh = fastHz(); if (fh > 20) { const int c = fh > 150 ? 8 : fh > 60 ? 16 : 32; if (!cs || c < cs) cs = c; }
        if (cs && n > cs) { for (int o = 0; o < n; o += cs) { const int m = std::min(cs, n - o); process1(oL + o, oR + o, m, iL ? iL + o : iL, iR ? iR + o : iR); } return; }
        process1(oL, oR, n, iL, iR);
    }
    double fastHz() const {
        double f = 0;
        for (int i = 0; i < 8; i++) {
            const Lfo& q = lfo[i]; if (!q.on || !q.nd) continue;
            const double r = q.sync ? (double)P[1] / 60 / q.beats : q.hz * std::pow(2.0, q.fine / 12 + q.kt * (gn - 60) / 12);
            if (r > f) f = r;
        }
        return f;
    }
    void process1(float* oL, float* oR, int n, const float* iL, const float* iR) {
        const double dt = n / sr, k = 1 - std::exp(-dt / 0.02);
        timeline();
        for (int a = 0; a < NP; a++) { const double d = (double)T[a] - (double)Q[a]; if (d != 0) Q[a] = d < 1e-6 && d > -1e-6 ? T[a] : (float)((double)Q[a] + d * k); }
        std::copy(Q, Q + NP, P);
        arpTick();
        // Glide: the keyboard note slides to each new note over Glide time (global 513)
        if (P[513] <= 0.0005 || glj) { gn = note; glj = false; }
        else gn += (note - gn) * (1 - std::exp(-n / (sr * (double)P[513])));
        if (P[513] <= 0.0005 || dglj) { dgn = dnote; dglj = false; }
        else dgn += (dnote - dgn) * (1 - std::exp(-n / (sr * (double)P[513])));
        ecv = (int)jsRound(P[520]);
        for (int i = 0; i < NMOD; i++) runLfo(lfo[i], dt);
        react(n, iL, iR);
        const double master = P[0];
        bool anySolo = false;
        for (int l = 0; l < NL; l++) if (P[100 + l * 100 + 17] >= 0.5) anySolo = true;
        for (int l = 0; l < NL; l++) {
            Layer& y = L[l];
            const bool co = camOn(l);
            if (co != y.camWas) { y.camWas = co; y.rg = 0; if (!co && !y.cs && !y.xn && !y.input) restore(y); }
            if ((y.cs || y.xn || co) && P[100 + l * 100 + 97] >= 0.5) { y.rg -= n; if (y.rg <= 0) { const double iv = 1024.0 * std::max(1.0, std::ceil(y.n / 1024.0)); y.rg += iv; if (y.rg < 0) y.rg = 0; runScript(y, l, iv / sr); } }
            y.fade += (y.fadeT - y.fade) * std::min(1.0, k * 4);
            setup(y, 100 + l * 100, dt, anySolo);
        }
        // masks: each source layer (Mask effect, or a script calling mask()) hides what falls outside its outline on its target
        // Global > Masks (params 62 to 65): layer k is cut by layer v (0 = none); any layer can mask any set of layers
        int ms0[NL], mbits = 0;
        for (int l = 0; l < NL; l++) tm[l] = -1;
        for (int k = 0; k < NL; k++) { const int v = (int)jsRound(P[62 + k]); ms0[k] = v >= 1 && v <= 4 && v - 1 != k ? v - 1 : -1; if (ms0[k] >= 0) mbits |= 1 << ms0[k]; }
        for (int l = 0; l < NL; l++) {
            Layer& y = L[l]; if (!(y.cs || y.xn)) y.smkT = -1;
            const int T = y.fxMask >= 0 ? y.fxMask : y.smkT;
            y.mkOn = (T >= 0 || ((mbits >> l) & 1)) && y.onn ? 1 : 0;
            if (!y.mkOn) { y.mkAge = 1e9; continue; }
            if (T < 0) { y.mkT = 6; y.mkInv = 0; y.mkEdge = 0; y.mkShow = 1; }
            else if (y.fxMask >= 0) { y.mkT = T; y.mkInv = y.fxMkI; y.mkEdge = y.fxMkE; y.mkShow = y.fxMkS; } else { y.mkT = T; y.mkInv = y.smkI; y.mkEdge = y.smkE; y.mkShow = y.smkS; }
            y.mkAge += n; if (y.mkAge >= 1024) { y.mkAge = 0; maskBuild(y); }
        }
        for (int l = 0; l < NL; l++) {
            const Layer& y = L[l]; if (!y.mkOn) continue;
            if (y.mkT == 0) { if (l > 0) tm[l - 1] = l; }
            else if (y.mkT <= 4) { if (y.mkT - 1 != l) tm[y.mkT - 1] = l; }
            else if (y.mkT == 5) { for (int k = 0; k < NL; k++) if (k != l) tm[k] = l; }
            else if (y.mkT >= 8) for (int k = 0; k < NL; k++) if (k != l && (((y.mkT - 8) >> k) & 1)) tm[k] = l;   // 8 + bits: script cuts a chosen set of layers
        }
        for (int k = 0; k < NL; k++) if (ms0[k] >= 0 && L[ms0[k]].mkOn) tm[k] = ms0[k];
        // audio track (globals 23 to 27): volume, use (0 play along, 1 draw on a layer, 2 both), layer, offset in beats, on
        const bool trOn = trN > 1 && playing && P[27] >= 0.5; const int trMode = (int)jsRound(P[24]), trLay = std::min(3, std::max(0, (int)jsRound(P[25]) - 1)); const double trVol = P[23];
        const bool trMix = trOn && trMode != 1, trDraw = trOn && trMode >= 1; const double trStep = trSr / sr;
        if (trOn) { const double rp0 = (tbeat - P[26]) * 60 / P[1] * trSr; if (std::fabs(rp0 - trExp) > 64) trFade = 0; trRp = rp0; }
        // in Auto, while the sound is moving the shapes (Audio react, or a layer's React), it does not also replace a layer
        const bool rIn = P[66] >= 0.5 || P[539] >= 0.5 || P[572] >= 0.5 || P[575] >= 0.5 || P[578] >= 0.5 || P[581] >= 0.5;
        const int xm = (int)jsRound(P[21]), xl = std::min(3, std::max(0, (int)jsRound(P[22]) - 1)); const double hold = sr * 0.6;
        // mono input (left = right): Y becomes the same sound a quarter cycle of the drawing layer's frequency later
        const double mf = P[100 + xl * 100 + 1]; const int mD = std::max(4, std::min(2000, (int)jsRound(sr / (4 * (mf > 1 ? mf : 1)))));
        // Output (globals 524 to 534): feedback, stereo mode, rotate, DC offset, clipping, smoothing, gain
        const int mon = (int)jsRound(P[539]); const double mlv = P[584], slv = P[585]; const bool keepLv = P[586] < 0.5;
        const int osK = jsRound(P[536]) >= 2 ? 4 : jsRound(P[536]) >= 1 ? 2 : 1;
        if (osK > 1 && osK != osKc) { osKc = osK; osCoef(osc, 0.42 / osK); for (int l = 0; l < NL; l++) std::fill(L[l].osz, L[l].osz + 8, 0.0); } else if (osK == 1) osKc = 1;
        const bool zdf = P[535] > 0 && (P[537] < 19999 || P[538] > 0); const double zla = P[537] < 19999 ? 1 - std::exp(-TAU * (double)P[537] / sr) : 1, zha = P[538] > 0 ? 1 - std::exp(-TAU * (double)P[538] / sr) : 0;
        const double fbA = P[524], ah = 1 - std::exp(-TAU * (double)P[525] / sr), al = 1 - std::exp(-TAU * (double)P[526] / sr);
        const int stm = (int)jsRound(P[527]); const double rot = (double)P[528] * M_PI / 180, rc = std::cos(rot), rs = std::sin(rot);
        const bool scl = P[529] >= 0.5; const double cl = P[530], dcx = P[531], dcy = P[532], og = P[533], smk = 1 - (double)P[534] * 0.98;
        for (int i = 0; i < n; i++) {
            const double t = time + i / sr;
            const double ea = iL ? iL[i] : 0; double eb = iR ? iR[i] : ea;
            const double ia = ea, ib = eb;
            if (xm > 0 && xm < 3) {
                mbuf[mbw & 4095] = (float)ea; mbw = (mbw + 1) & 0x3fffffff;
                const double dif = ea > eb ? ea - eb : eb - ea, sum = (ea < 0 ? -ea : ea) + (eb < 0 ? -eb : eb);
                mdif += (dif - mdif) * 0.001; msum += (sum - msum) * 0.001;
                mono += ((msum > 1e-4 && mdif < msum * 0.03 ? 1 : 0) - mono) * 0.0005;
                if (mono > 0.001) eb += (mbuf[(mbw - 1 - mD) & 4095] - eb) * mono;
            }
            if ((ea > 0.008 || ea < -0.008 || eb > 0.008 || eb < -0.008) && xm > 0) extHold = hold; else if (extHold > 0) extHold--;
            const bool xon = xm >= 2 || (xm == 1 && extHold > 0 && !rIn);
            extOn = xon;
            double ta = 0, tb = 0;
            if (trOn) {
                const double rp = trRp, jd = std::floor(rp);
                if (jd >= 0 && jd < (double)(trN - 1)) { const long long j = (long long)jd; const double f = rp - jd, g = trFade; ta = (trL[j] + (trL[j + 1] - trL[j]) * f) * g; tb = (trR[j] + (trR[j + 1] - trR[j]) * f) * g; }
                trRp = rp + trStep; if (trFade < 1) { trFade += 1.0 / 256; if (trFade > 1) trFade = 1; }
            }
            double sl = 0, sr2 = 0, dl = 0, dr = 0;
            for (int l = 0; l < NL; l++) {
                Layer& y = L[l]; double x = 0, yy = 0, bl = 0; bool on = false; double ax = 0, ay = 0; bool cpy = false;
                const bool tin = trDraw && l == trLay, xin = (xon && l == xl) || tin;
                if (!y.onn && !xin) bl = 3;
                else if (y.input || xin) {
                    const double a = (tin ? ta * trVol : ea) * y.gin, b2 = (tin ? tb * trVol : eb) * y.gin;
                    y.ph += y.inc; if (y.ph >= 1) { y.ph -= std::floor(y.ph); y.cyc++; }
                    xf(y, y.swap ? b2 : a, y.swap ? a : b2, xm == 3 && !tin ? (a + b2) * 0.5 * P[74] : 0, y.ph, t, 0); x = o[0]; yy = o[1]; on = true;
                } else if (y.n > 0) {
                    const double p0 = y.ph;
                    if (y.pe != 0) { y.ph += y.inc * std::exp(y.pe * 0.057762265046662105); y.pe *= y.kp; if (y.pe < 0.001 && y.pe > -0.001) y.pe = 0; } else y.ph += y.inc;
                    const double dph = y.ph - p0;
                    if (y.ph >= 1) { y.ph -= std::floor(y.ph); y.cyc++; }
                    if (osK > 1) {   // Oversampling (global 536): read the shape at 2 or 4 points in this sample and average
                        double* z = y.osz; const double* c = osc; double fx = 0, fy = 0;
                        for (int j = 1; j <= osK; j++) {
                            double u = p0 + dph * j / osK; u -= std::floor(u); pt(y, u, t);
                            double vx = o[0], vy = o[1];
                            for (int q = 0; q < 2; q++) {   // two low-pass sections (4th order Butterworth) at the oversampled rate
                                const int k = q * 5, zq = q * 4;
                                const double ox = c[k] * vx + z[zq]; z[zq] = c[k + 1] * vx - c[k + 3] * ox + z[zq + 1]; z[zq + 1] = c[k + 2] * vx - c[k + 4] * ox; vx = ox;
                                const double oy = c[k] * vy + z[zq + 2]; z[zq + 2] = c[k + 1] * vy - c[k + 3] * oy + z[zq + 3]; z[zq + 3] = c[k + 2] * vy - c[k + 4] * oy; vy = oy;
                            }
                            fx = vx; fy = vy;
                        }
                        x = fx; yy = fy; bl = o[2];
                    } else { pt(y, y.ph, t); x = o[0]; yy = o[1]; bl = o[2]; }
                    if (zdf && bl <= 0) {   // Far side dim filters (537 low-pass, 538 high-pass)
                        const double d0 = bl < 0 ? -bl : 0;
                        y.zl += (d0 - y.zl) * zla; double d = y.zl;
                        if (zha > 0) { y.zh += (d - y.zh) * zha; d -= y.zh; if (d < 0) d = 0; }
                        bl = d > 0.001 ? -(d > 0.95 ? 0.95 : d) : 0;
                    }
                    if (y.phs > 0.0005) { double u2 = y.ph + y.phs; u2 -= std::floor(u2); pt(y, u2, t); yy = o[1]; }
                    // Copies keep the level (586 = 0): the sound plays the shape once at full size, read with the copy effects set aside
                    if (keepLv && (y.dupN > 1 || y.grid > 1 || y.zN > 0 || y.z2N > 0 || y.flyN > 0)) {
                        const int s0 = y.dupN, s1 = y.grid, s2 = y.zN, s3 = y.z2N, s4 = y.flyN;
                        y.dupN = 1; y.grid = 0; y.zN = 0; y.z2N = 0; y.flyN = 0;
                        pt(y, y.ph, t); ax = o[0]; ay = o[1];
                        if (y.phs > 0.0005) { double u2 = y.ph + y.phs; u2 -= std::floor(u2); pt(y, u2, t); ay = o[1]; }
                        y.dupN = s0; y.grid = s1; y.zN = s2; y.z2N = s3; y.flyN = s4; cpy = true;
                    }
                    on = true;
                }
                if (on) {
                    if (y.gt) { if (y.st == 0) { y.genv += y.ka; if (y.genv >= 1) { y.genv = 1; y.st = 1; } } else y.genv += (y.sus - y.genv) * y.kd; }
                    else { y.st = 0; y.genv += (0 - y.genv) * y.kr; }
                    y.jg += ((y.hide ? 0 : 1) - y.jg) * 0.03;
                    const double ge = ecv == 1 ? std::sqrt(y.genv) : ecv == 2 ? y.genv * y.genv : y.genv;
                    const double g = y.lvl * master * y.fade * ge * y.jg; x *= g; yy *= g;
                    if (cpy) { ax *= g; ay *= g; if (!(ax > -8 && ax < 8)) ax = 0; if (!(ay > -8 && ay < 8)) ay = 0; }
                    if (y.mkOn) { const int q = ((int)(y.ph * 256)) & 255; y.mk[q * 2] = (float)x; y.mk[q * 2 + 1] = (float)yy; }
                    const int ms = tm[l];
                    if (ms >= 0) {
                        const Layer& M = L[ms]; const int ix = (int)std::floor((x + 1) * 64), iy = (int)std::floor((yy + 1) * 64);
                        const bool inside = ix >= 0 && ix < 128 && iy >= 0 && iy < 128 && M.mkGrid[iy * 128 + ix] == 1;
                        if (inside == (M.mkInv == 1)) {
                            double best = 1e9, bx = x, by = yy;
                            for (int j = 0; j < 512; j += 2) { const double dx = M.mk[j] - x, dy = M.mk[j + 1] - yy, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; bx = M.mk[j]; by = M.mk[j + 1]; } }
                            x = bx; yy = by;
                            if (!M.mkEdge && bl < 1) bl = 1;
                        }
                    }
                    if (y.mkOn && !y.mkShow) { x = 0; yy = 0; bl = 3; }
                    if (y.hide && y.jg < 0.05) bl = 3;
                    if (!(x > -8 && x < 8)) x = 0;
                    if (!(yy > -8 && yy < 8)) yy = 0;
                    if (y.sm < 1) { y.sx += (x - y.sx) * y.sm; y.sy += (yy - y.sy) * y.sm; x = y.sx; yy = y.sy; }
                    if (cpy) { if (bl >= 3 && (y.hide || (y.mkOn && !y.mkShow))) { ax = x; ay = yy; } else if (y.sm < 1) { y.ax += (ax - y.ax) * y.sm; y.ay += (ay - y.ay) * y.sm; ax = y.ax; ay = y.ay; } }
                }
                const int v = l * 3 * VB + vi;
                vizBuf[v] = (float)x; vizBuf[v + VB] = (float)yy; vizBuf[v + 2 * VB] = (float)bl;
                if ((y.act && y.onn) || xin) { sl += x; sr2 += yy; if (cpy) { dl += ax - x; dr += ay - yy; } }
            }
            if (fbA > 0) { sl += fbA * fbx; sr2 += fbA * fby; }
            if (stm != 0) {
                const double a = sl, c = sr2;
                if (stm == 1) { sl = c; sr2 = a; } else if (stm == 2) { sl = (a + c) * 0.5; sr2 = sl; }
                else if (stm == 3) { sl = (a + c) * 0.7071067811865476; sr2 = (a - c) * 0.7071067811865476; } else if (stm == 4) sr2 = a; else sl = c;
            }
            if (rot != 0) { const double a = sl; sl = a * rc - sr2 * rs; sr2 = a * rs + sr2 * rc; }
            if (dcx != 0) sl += dcx;
            if (dcy != 0) sr2 += dcy;
            if (scl) { sl = cl * sclip(sl / cl); sr2 = cl * sclip(sr2 / cl); }
            else { sl = sl > cl ? cl : sl < -cl ? -cl : sl; sr2 = sr2 > cl ? cl : sr2 < -cl ? -cl : sr2; }
            if (smk < 1) { so1 += (sl - so1) * smk; so2 += (sr2 - so2) * smk; sl = so1; sr2 = so2; } else { so1 = sl; so2 = sr2; }
            if (fbA > 0) { fh1 += (sl - fh1) * ah; fh2 += (sr2 - fh2) * ah; fbx += (sl - fh1 - fbx) * al; fby += (sr2 - fh2 - fby) * al; }
            else { fbx = 0; fby = 0; fh1 = 0; fh2 = 0; }
            if (og != 1) { sl *= og; sr2 *= og; }
            sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2;
            vizBuf[12 * VB + vi] = (float)sl; vizBuf[13 * VB + vi] = (float)sr2;
            if (dl != 0 || dr != 0) { sl += dl; sr2 += dr; sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2; }
            // Sound (global 539): 0 the shapes, 1 the input, 2 both (input at Input level, 584); the scope shows the shapes
            // Shape level (585): how loud the shapes are, without changing their size on the scope
            if (mon != 0 || slv != 1) {
                if (mon == 1) { sl = ia * mlv; sr2 = ib * mlv; } else if (mon == 2) { sl = sl * slv + ia * mlv; sr2 = sr2 * slv + ib * mlv; } else { sl *= slv; sr2 *= slv; }
                sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2;
            }
            if (trMix) { sl += ta * trVol; sr2 += tb * trVol; sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2; }
            oL[i] = (float)sl; oR[i] = (float)sr2;
            if (++vi >= VB) { vi = 0; if (host) host->viz(vizBuf, tbeat, playing); }
        }
        for (int l = 0; l < NL; l++) lv[l] = L[l].onn ? (float)(L[l].genv * L[l].fade * (L[l].hide ? 0 : 1)) : 0.f;
        time += dt;
        trExp = trOn ? trRp : -1e9;
        if (playing) { if (!hostSync) pos += dt * P[1] / 60; }
        else { beat += dt * P[1] / 60; if (beat > 1e6) beat -= 1e6; }
    }

private:
    Script* chain[10]; int nchain = 0;
    std::unique_ptr<Script> cam[NL];   // the camera: one copy of the fly-around script per layer
    unsigned long long rs = 0x2545F4914F6CDD1DULL;
    double rnd() { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return (double)(rs >> 11) / 9007199254740992.0; }
    static double jsRound(double x) { return std::floor(x + 0.5); }
    void timeline() {
        const Song& sg = song;
        if (playing) {
            const double len = sg.loopOn ? (sg.loopB - sg.loopA) * 4 : sg.bars * 4;
            double w = std::fmod(pos, len); if (w < 0) w += len;
            const double b = sg.loopOn ? sg.loopA * 4 + w : w;
            tbeat = b; beat = b;
            for (const Lane& ln : sg.lanes) {
                const double* k = ln.keys.data(); const int n = (int)ln.keys.size();
                if (ln.a == 1 && hostSync) continue;
                double v = k[n - 2];
                if (b <= k[0]) v = k[1];
                else for (int j = 0; j < n - 3; j += 3) if (b < k[j + 3]) {
                    if (k[j + 2] == 2) v = k[j + 1];
                    else { double span = k[j + 3] - k[j]; if (span == 0) span = 1; double f = (b - k[j]) / span; if (k[j + 2] == 0) f = f * f * (3 - 2 * f); v = k[j + 1] + (k[j + 4] - k[j + 1]) * f; }
                    break;
                }
                if (ln.i == 2) v = v >= 0.5 ? 1 : 0; else if (ln.i == 1) v = jsRound(v);
                T[ln.a] = (float)v; if (ln.i) { Q[ln.a] = (float)v; P[ln.a] = (float)v; }
            }
            // with the arpeggiator on, every timeline note sounding now is one of its keys (in the order they started)
            const int had = ntk; ntk = 0;
            if (P[501] >= 0.5) for (int l = 0; l < NL; l++) {
                if (P[587 + l] >= 0.5) continue;   // this layer skips the arpeggiator
                const std::vector<double>& nt = sg.notes[l];
                for (int j = 0; j < (int)nt.size(); j += 3) if (nt[j] <= b && b < nt[j] + nt[j + 1] && findIn(tkeys, ntk, nt[j + 2]) < 0 && ntk < 32) {
                    int q = ntk; while (q > 0 && tks[q - 1] > nt[j]) { tkeys[q] = tkeys[q - 1]; tks[q] = tks[q - 1]; q--; }
                    tkeys[q] = nt[j + 2]; tks[q] = nt[j]; ntk++;
                }
            }
            if (!had && ntk && !nkeys) { arpFresh = true; arpStep = -1000000000; }
            for (int l = 0; l < NL; l++) {
                Layer& y = L[l]; const std::vector<Pin>& pl = pins[l]; const std::vector<double>& nt = sg.notes[l];
                int idx = -1; double bt = -1;
                for (int j = 0; j < (int)pl.size(); j++) if (pl[j].t <= b && pl[j].t >= bt) { idx = j; bt = pl[j].t; }
                if (idx >= 0 && pl[idx].e >= 0 && b >= pl[idx].e) idx = -1;   // the pin has ended: back to the layer's own script
                if (idx != y.pcur || y.pforce) {
                    y.pcur = idx; y.pforce = false; y.rg = 0; y.errSent = false;
                    if (idx >= 0) { y.cs = pl[idx].c.get(); y.pin = true; y.pinVals = &pl[idx].vals; } else { y.cs = y.own.get(); y.pin = false; y.pinVals = nullptr; }
                    if (!y.cs && !y.xn) restore(y);
                }
                if (!nt.empty()) {
                    int best = -1; double bs = -1;
                    for (int j = 0; j < (int)nt.size(); j += 3) if (nt[j] <= b && b < nt[j] + nt[j + 1] && nt[j] >= bs) { best = j; bs = nt[j]; }
                    if (!y.nseq || best != y.nkey) {
                        y.nseq = true; y.nkey = best; y.seq = true;
                        if (best >= 0) { y.note = nt[best + 2]; y.held = 1; y.st = 0; y.pe = P[198 + l * 100]; } else y.held = 0;
                    }
                } else if (y.nseq) { y.nseq = false; y.nkey = -1; y.seq = false; y.held = 0; }
            }
        } else if (wasPlaying) {
            for (int l = 0; l < NL; l++) {
                Layer& y = L[l];
                if (y.pcur >= 0) { y.cs = y.own.get(); y.pin = false; y.pinVals = nullptr; y.rg = 0; if (!y.cs && !y.xn) restore(y); }
                y.pcur = -1;
                if (y.nseq) { y.nseq = false; y.nkey = -1; y.seq = false; y.held = 0; }
            }
            ntk = 0;
        }
        loopReset = playing && !wasPlaying;
        wasPlaying = playing;
    }
    void restore(Layer& y) { y.dots = 0; y.fadeT = 1; std::copy(y.base.begin(), y.base.begin() + y.bn * 4, y.tab.begin()); y.n = y.bn; }
    static bool lookup(const std::vector<std::pair<std::string, double>>& m, const std::string& name, double& out) { for (const auto& p : m) if (p.first == name) { out = p.second; return true; } return false; }
    static void to3(const Val& v, double* out) {
        if (v.n == 0) { out[0] = v.x; out[1] = 0; out[2] = 0; if (std::isnan(out[0])) out[0] = 0; return; }
        out[0] = std::isnan(v.x) ? 0 : v.x; out[1] = std::isnan(v.y) ? 0 : v.y; out[2] = v.n > 2 && !std::isnan(v.z) ? v.z : 0;
    }

    void runLfo(Lfo& q, double dt) {
        if (!q.on || !q.nd) return;
        const int gate = P[501] >= 0.5 ? arpGate : held > 0 ? 1 : 0;
        bool trig = false; if (q.lt != ntrig) { q.lt = ntrig; trig = true; }
        double v = 0;
        if (q.kind == 0) {
            if (trig && q.reset) { q.ph = 0; q.cyc++; q.rb = beat; }
            double ph, cyc;
            if (q.sync) { const double x = (beat - (q.reset ? q.rb : 0)) / q.beats; cyc = std::floor(x); ph = x - cyc; }
            else {
                const double hz = q.hz * std::pow(2.0, q.fine / 12 + q.kt * (gn - 60) / 12);
                q.ph += hz * dt; if (q.ph >= 1) { q.cyc += std::floor(q.ph); q.ph -= std::floor(q.ph); } ph = q.ph; cyc = q.cyc;
            }
            if (q.phase0 != 0) { ph += q.phase0; ph -= std::floor(ph); }
            double u;
            const double r = ihash(cyc * 7 + q.id * 1009 + 3);
            switch (q.shape) {
                case 0: u = 0.5 + 0.5 * std::sin(TAU * ph); break;
                case 1: u = 1 - std::fabs(2 * ph - 1); break;
                case 2: u = ph < 0.5 ? 1 : 0; break;
                case 3: if (cyc != q.sc) { q.sc = cyc; q.a = rnd(); } u = q.a; break;
                case 4: { const double w = ph * 8, qi = std::floor(w) + cyc * 8; if (qi != q.sc) { q.sc = qi; q.a = q.b; q.b = rnd(); } const double f = w - std::floor(w); u = q.a + (q.b - q.a) * f * f * (3 - 2 * f); break; }
                case 5: u = ph; break;
                case 6: u = 1 - ph; break;
                case 7: u = (std::exp(4 * ph) - 1) / 53.598; break;
                case 8: u = (std::exp(4 * (1 - ph)) - 1) / 53.598; break;
                case 9: q.nk++; u = ihash(q.nk * 7919 + q.id * 131 + 17); break;
                case 10: u = 0.5 + (ph < 0.5 ? 0.5 : -0.5) * r; break;
                case 11: u = 0.5 + (0.5 - std::fabs(2 * ph - 1)) * r; break;
                case 12: u = 0.5 + (ph - 0.5) * r; break;
                case 13: { const double pk = 0.1 + 0.8 * r; u = ph < pk ? ph / pk : (1 - ph) / (1 - pk); break; }
                case 14: { const double k = std::floor(ph * 2) + cyc * 2, a = ihash(k * 5 + q.id * 77 + 9), b = ihash((k + 1) * 5 + q.id * 77 + 9), f = ph * 2 - std::floor(ph * 2); u = a + (b - a) * f; break; }
                default: u = q.phase0;
            }
            v = q.bi ? (q.inv ? 1 - u * 2 : u * 2 - 1) : (q.inv ? 1 - u : u);
            if (q.rgain > 0) v *= 1 - q.rgain * ihash(cyc * 13 + q.id * 7 + 11);
            if (q.env) v *= envStep(q, gate, trig, dt, q.dly);
        } else if (q.kind == 1) {
            const double e = envStep(q, gate, trig, dt, 0);
            v = q.curve == 1 ? std::sqrt(e) : q.curve == 2 ? e * e : e;
            if (q.inv) v = 1 - v;
            if (q.bi) v = v * 2 - 1;
        } else if (q.kind == 2) {
            if (trig && q.reset) q.pos = 0;
            q.pos += dt * (q.sync ? (double)P[1] / 60 : 1) / q.len;
            if (q.loop) q.pos -= std::floor(q.pos); else if (q.pos > 1) q.pos = 1;
            const double x = q.pos; const int n = q.np; const double* X = q.px; const double* Y = q.py;
            if (!n) v = 0; else if (x <= X[0]) v = Y[0]; else if (x >= X[n - 1]) v = Y[n - 1];
            else { int k = 1; while (k < n - 1 && X[k] < x) k++; const double d = X[k] - X[k - 1]; v = d > 0 ? Y[k - 1] + (Y[k] - Y[k - 1]) * (x - X[k - 1]) / d : Y[k]; }
            if (q.inv) v = 1 - v;
            if (q.bi) v = v * 2 - 1;
        } else {
            const double x = q.src == 0 ? (double)P[28] : q.src == 1 ? (double)P[500] : q.src == 2 ? vel : q.src == 3 ? press : q.src == 4 ? (gn - 60) / 60 : cc[q.ccn];
            if (q.smooth <= 0.0005) q.y = x; else q.y += (x - q.y) * (1 - std::exp(-dt / q.smooth));
            v = q.dc + q.amp * q.y;
        }
        v *= q.gain;
        if (q.lp > 0) { q.f1 += (v - q.f1) * (1 - std::exp(-TAU * q.lp * dt)); v = q.f1; }
        if (q.hp > 0) { q.f2 += (v - q.f2) * (1 - std::exp(-TAU * q.hp * dt)); v -= q.f2; }
        q.out = v;
        for (int j = 0; j < q.nd; j++) {
            const LfoDest& d = q.dests[j]; const int a = d.a; const double span = d.max - d.min;
            if (!(span > 0) || a < 0 || a >= NP) continue;
            double nn = d.log ? std::log(std::max(d.min, (double)P[a]) / d.min) / std::log(d.max / d.min) : d.pow ? std::pow(std::max(0.0, (P[a] - d.min) / span), 1 / d.pow) : (P[a] - d.min) / span;
            nn += v * d.amt; nn = nn < 0 ? 0 : nn > 1 ? 1 : nn;
            double w = d.log ? d.min * std::pow(d.max / d.min, nn) : d.min + span * (d.pow ? std::pow(nn, d.pow) : nn);
            if (d.disc) w = jsRound(w);
            P[a] = (float)w;
        }
    }
    double envStep(Lfo& q, int gate, bool trig, double dt, double dly) {
        if (trig) { q.est = 0; q.et = 0; }
        if (!gate) { if (q.est < 4) q.est = 4; q.e += (0 - q.e) * (1 - std::exp(-4 * dt / std::max(0.002, q.rel))); return q.e; }
        if (q.est >= 4) { q.est = 0; q.et = 0; }
        q.et += dt;
        if (q.est == 0) { if (q.et >= dly) { q.est = 1; } else return q.e; }
        if (q.est == 1) { q.e += dt / std::max(0.0005, q.att); if (q.e >= 1) { q.e = 1; q.est = 2; } return q.e; }
        q.e += (q.sus - q.e) * (1 - std::exp(-4 * dt / std::max(0.002, q.dec)));
        return q.e;
    }

    void runScript(Layer& y, int li, double dtf) {
        const int b = 100 + li * 100;
        nchain = 0;
        if (y.cs) chain[nchain++] = y.cs;
        for (auto& x : y.xs) if (x) chain[nchain++] = x.get();
        if (y.xmode == 1 && y.xn && nchain > 1) { Script* pick = chain[(long long)std::floor(std::max(0.0, beat) / y.xbeats) % nchain]; nchain = 0; chain[nchain++] = pick; }
        if (camOn(li)) chain[nchain++] = cam[li].get();
        if (!nchain) return;
        int copies = 1, dots = 0; Script* gen = nullptr; double fade = 1; Script* bad = nullptr; bool smk = false;
        for (int q = 0; q < nchain && !bad; q++) {
            Script* c = chain[q]; ScriptEnv& e = c->env; const bool main = c == y.cs;
            e.time = time; e.mouseX = mx; e.mouseY = my; e.bpm = P[1]; e.beat = beat; e.dt = dtf; e.layer = li; e.copy = 0; e.ops = 0; e.calls = 0;
            e.base = y.base.data(); e.bn = y.bn; e.sr = sr; e.gp = e.gt; e.gt = beat / 4;
            for (int k = 0; k < 4; k++) { e.xt[k] = y.an[k] ? y.at[k].data() : nullptr; e.xn[k] = y.an[k]; }
            e.tx = P[b + 4]; e.ty = P[b + 5]; e.tz = P[b + 6];
            for (size_t i = 0; i < c->sliders.size(); i++) {
                const Slider& s = c->sliders[i];
                if (c->camp) { const double v = i < 6 ? (double)P[15 + i] : s.def; c->setSlider((int)i, v < s.min ? s.min : v > s.max ? s.max : v); }
                else if (main && !y.pin) c->setSlider((int)i, s.min + (s.max - s.min) * P[i < 16 ? b + 60 + (int)i : 540 + li * 8 + (int)i - 16]);
                else { double pv; c->setSlider((int)i, lookup(main ? (y.pinVals ? *y.pinVals : y.pv) : c->own, s.name, pv) && std::isfinite(pv) ? std::min(s.max, std::max(s.min, pv)) : s.def); }
            }
            e.mkT = -1; c->frame();
            if (c->failed) { bad = c; break; }
            if (e.mkT >= 0) { y.smkT = e.mkT; y.smkI = e.mkI; y.smkE = e.mkE; y.smkS = e.mkS; smk = true; }
            double g3 = jsRound(c->G[3].x); if (std::isnan(g3) || g3 == 0) g3 = 1;
            copies = std::max(copies, (int)std::max(1.0, std::min(32.0, g3)));
            if (!gen && c->hasPoint) gen = c;
            if (c->G[2].n != 0 || c->G[2].x != 0) dots = 1;
            const double f = c->G[1].x; fade *= f >= 0 ? (f > 1 ? 1 : f) : f < 0 ? 0 : 1;
        }
        if (!bad) {
            if (!smk) y.smkT = -1;
            const int src = gen ? std::max(8, std::min(2048, (int)P[b + 3])) : y.bn;
            if (!src) return;
            const int n = std::max(2, std::min(src, 4096 / copies)); const double step = (double)src / n;
            float* tab = y.tab.data(); const float* base = y.base.data(); double v[3];
            for (int cp = 0; cp < copies && !bad; cp++) {
                for (int q = 0; q < nchain; q++) chain[q]->env.copy = cp;
                bool prev = true;
                for (int i = 0; i < n; i++) {
                    int bl = i == 0 && copies > 1 ? 1 : 0; bool pen = true;
                    if (gen) { gen->G[0] = Val(1.0); to3(gen->run(gen->unit ? (double)i / n : (double)i / n * TAU), v); if (gen->failed) { bad = gen; break; } if (gen->G[0].n == 0 && gen->G[0].x == 0) pen = false; }
                    else {
                        const int k0 = (int)std::floor(i * step), k1 = std::min(src, (int)std::floor((i + 1) * step)), kk = k0 * 4;
                        for (int q = k0; q < k1; q++) if (base[q * 4 + 3] > 0.5) bl = 1;
                        v[0] = base[kk]; v[1] = base[kk + 1]; v[2] = base[kk + 2];
                    }
                    for (int q = 0; q < nchain; q++) {
                        Script* c = chain[q]; if (!c->hasWarp) continue;
                        c->G[0] = Val(1.0); to3(c->warp(Val(v[0], v[1], v[2]), (double)i / n), v);
                        if (c->failed) { bad = c; break; }
                        if (c->G[0].n == 0 && c->G[0].x == 0) pen = false;
                    }
                    if (bad) break;
                    const int j = (cp * n + i) * 4;
                    tab[j] = (float)v[0]; tab[j + 1] = (float)v[1]; tab[j + 2] = (float)v[2];
                    tab[j + 3] = bl || !pen || !prev ? 1.f : 0.f; prev = pen;
                }
            }
            if (!bad) {
                y.n = n * copies; y.dots = dots; y.fadeT = fade;
                // a heavy script is redrawn less often, so its work per second stays within the budget
                double cost = 0; for (int q = 0; q < nchain; q++) cost += chain[q]->env.ops + chain[q]->env.calls;
                const double wait = cost * sr / budget; if (y.rg < wait) y.rg = wait;
            }
        }
        if (bad) { const char* msg = bad->error; bad->failed = false; if (!y.errSent) { y.errSent = true; if (host) host->scriptError(li, msg); } }
    }

    // Duplicate formations: copies per row, top row first
    static const int* frows(int n, int& R) {
        static const int T[17][5] = { { 1 }, { 1 }, { 2 }, { 1, 2 }, { 2, 2 }, { 2, 3 }, { 3, 3 }, { 3, 4 }, { 4, 4 }, { 3, 3, 3 }, { 1, 2, 3, 4 }, { 3, 4, 4 }, { 4, 4, 4 }, { 3, 5, 5 }, { 4, 5, 5 }, { 1, 2, 3, 4, 5 }, { 4, 4, 4, 4 } };
        static const int RN[17] = { 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 4, 3, 3, 3, 3, 5, 4 };
        R = RN[n]; return T[n];
    }
    // the Grid position square for step k in the moving patterns: 3 diagonal, 4 rows, 5 columns, 7 around the edge
    static int gpSq(int mode, long long k, int s0) {
        if (mode == 3) { const long long tf = ((s0 & 7) + k) % 14, tr = ((s0 >> 3) + k) % 14; const int f = (int)((tf + 14) % 14), r = (int)((tr + 14) % 14); return (f < 8 ? f : 14 - f) + (r < 8 ? r : 14 - r) * 8; }
        if (mode == 4) { const int i = (int)((((s0 + k) % 64) + 64) % 64), r = i >> 3, f = i & 7; return ((r & 1) ? 7 - f : f) + r * 8; }
        if (mode == 5) { const int i = (int)(((((s0 & 7) * 8 + (s0 >> 3) + k) % 64) + 64) % 64), c = i >> 3, r = i & 7; return c + ((c & 1) ? 7 - r : r) * 8; }
        const int f0 = s0 & 7, r0 = s0 >> 3; int st = 0;
        if (r0 == 0) st = f0; else if (f0 == 7) st = 7 + r0; else if (r0 == 7) st = 14 + (7 - f0); else if (f0 == 0) st = 21 + (7 - r0);
        const int i = (int)((((st + k) % 28) + 28) % 28);
        if (i < 7) return i; if (i < 14) return 7 + (i - 7) * 8; if (i < 21) return (7 - (i - 14)) + 56; return (7 - (i - 21)) * 8;
    }
    static double sstep(double x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }

    void setup(Layer& y, int b, double dt, bool anySolo) {
        static const double FZ[31][4] = { { -1, -1, -1, -1 }, { -1, -1, 1, -1 }, { 0, 1, -1, -1 }, { 0.5, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0, -1, -1, -1 }, { 1, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0.5, -1, -1, -1 }, { 0.5, -1, -1, -1 },
            { 0, 0, -1, -1 }, { 0, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0, 1, -1, -1 }, { 0.5, -1, -1, -1 }, { 0.5, -1, -1, -1 },
            { 0, -1, -1, -1 }, { -1, -1, -1, -1 }, { 0, -1, -1, -1 }, { 0.5, 0.5, -1, -1 }, { 0, -1, -1, -1 }, { 0.5, -1, 0, -1 }, { -1, -1, -1, -1 }, { 0.5, -1, 0.5, -1 }, { -1, -1, -1, -1 }, { 0.5, -1, 0.5, -1 },
            { -1, 0, -1, -1 }, { -1, -1, 0, -1 }, { 0, -1, 0.5, -1 } };
        static const double FR[4] = { 1, 0.618, 0.382, 0.5 };
        static const double RATIO[11] = { 1.0 / 32, 1.0 / 16, 1.0 / 8, 1.0 / 4, 1.0 / 2, 1, 2, 4, 8, 16, 32 };
        static const int LOOPN[7] = { 0, 1, 2, 4, 8, 16, 32 };
        static const int KF[8] = { 1, 2, 2, 1, -1, -2, -2, -1 }, KR[8] = { 2, 1, -1, -2, -2, -1, 1, 2 };
        const double D = M_PI / 180;
        // the keyboard (with the pitch-bend wheel, global 28, over a range of global 29 semitones) sets the pitch of layers that follow it
        // Voice: Tempo lock (522), Master rate (521), Harmonic (517), Octave (516), Tune in cents (515)
        const double f0 = P[522] >= 0.5 ? (double)P[1] / 60 * (double)P[523] : (double)P[b + 1];
        const double pm = (double)P[521] * jsRound(P[517]) * std::pow(2.0, jsRound(P[516]) + (double)P[515] / 1200);
        // Arp off on this layer (587 + layer): it plays the keys and its own notes directly while others arpeggiate
        const bool arpL = P[501] >= 0.5 && !(P[587 + (b - 100) / 100] >= 0.5), viaArp = arpL && ntk > 0;
        y.inc = f0 * pm * (P[b + 18] >= 0.5 ? std::pow(2.0, ((y.seq && !viaArp ? y.note : P[501] >= 0.5 && !arpL ? dgn : gn) - 60 + P[28] * P[29]) / 12) : 1) / sr;
        // pitch envelope: each note starts Pitch drop semitones away (98) and glides home over Pitch time (99)
        y.kp = std::exp(-4 / (sr * std::max(0.001, (double)P[b + 99])));
        y.gt = y.seq && !viaArp ? y.held : arpL ? arpGate : P[6] >= 0.5 ? (held > 0 ? 1 : 0) : 1;
        y.ka = 1 / (std::max(0.0005, (double)P[b + 77]) * sr); y.kd = 1 - std::exp(-4 / (sr * std::max(0.002, (double)P[b + 78])));
        y.kr = 1 - std::exp(-4 / (sr * std::max(0.002, (double)P[b + 80]))); y.sus = P[b + 79];
        y.lvl = (double)P[b] * (y.seq ? 1 : 1 - (double)P[519] * (1 - vel)); y.phs = P[b + 2] / 360.0; y.gin = P[b + 19]; y.swap = P[b + 76] >= 0.5 ? 1 : 0;
        y.act = P[b + 16] >= 0.5 ? 0 : anySolo ? (P[b + 17] >= 0.5 ? 1 : 0) : 1;
        y.tx = P[b + 4]; y.ty = P[b + 5]; y.tz = P[b + 6];
        y.dupN = 1; y.dupOff = 0; y.dupSpr = 1; y.fold = 0; y.wob = 0; y.crush = 0; y.trLen = 1;
        y.kal = 0; y.tw = 0; y.bend = 0; y.rip = 0; y.pulse = 1; y.jit = 0; y.sm = 1; y.dash = 0; y.fish = 0; y.hide = 0; y.ball = 0; y.grid = 0; y.flo = 0; y.shx = 0; y.shy = 0; y.strA = 0; y.zN = 0; y.z2N = 0; y.flyN = 0; y.gpOn = 0; y.wobZ = 0; y.wobT = -1; y.bendAx = 0; y.shz = 0; y.fxMask = -1; y.exE = 0; y.cin = 0; y.pol = 0;
        y.onn = P[b + 97] >= 0.5 ? 1 : 0;
        bool spun = false;
        for (int s = 0; s < 8; s++) {
            const int oo = b + 20 + s * 5, type = (int)jsRound(P[oo]);
            if (!type || P[oo + 1] < 0.5 || type > 30 || type < 0) { y.fph[s] = 0; continue; }
            // Loops: how many times the effect's motion runs before it rests (0 = for ever)
            const int li = (b - 100) / 100, nIdx = std::max(0, std::min(6, (int)jsRound(P[30 + li * 8 + s]))), N = LOOPN[nIdx], sig = type * 16 + nIdx;
            if (y.lsig[s] != sig || loopReset) { y.lsig[s] = sig; y.lc[s] = 0; y.ldone[s] = false; y.sc[s] = 0; y.sbt[s] = 0; }
            const bool run = !y.ldone[s];
            double p1 = P[oo + 2], p2 = P[oo + 3], p3 = P[oo + 4], p4 = P[b + 89 + s];
            const double sp = P[b + 81 + s];
            double cyc = sp > 0.0005 ? sp * sp * 4 : 0;
            if (sp > 0.0005) {
                if (run) { y.fph[s] = (float)(y.fph[s] + sp * sp * 4 * dt); if (y.fph[s] > 1e4) y.fph[s] -= 1e4f; }
                const double* z = FZ[type]; const double ph = y.fph[s];
                if (z[0] >= 0) p1 = z[0] + (p1 - z[0]) * (0.5 - 0.5 * std::cos(TAU * ph * FR[0]));
                if (z[1] >= 0) p2 = z[1] + (p2 - z[1]) * (0.5 - 0.5 * std::cos(TAU * ph * FR[1]));
                if (z[2] >= 0) p3 = z[2] + (p3 - z[2]) * (0.5 - 0.5 * std::cos(TAU * ph * FR[2]));
            } else y.fph[s] = 0;
            switch (type) {
                // Duplicate: Count (1 to 16), Layout (formation, row, column, ring, diagonal, nested), Spacing, Z motion
                case 1: {
                    const int n = 1 + (int)jsRound(p1 * 15), lay = std::min(5, (int)std::floor(p2 * 6)), zm = std::min(7, (int)std::floor(p4 * 8)); const double sp = 0.3 + 0.7 * p3;
                    const double zc = N ? y.sbt[s] : beat, zi = std::floor(zc), zf = zc - zi;
                    y.dupN = n; y.dupLay = lay; y.dupOff = lay == 4 ? p3 * 0.6 : 0; y.dupSpr = lay == 5 ? sp : 1;
                    int RR = 1; const int* rows = frows(n, RR); const int R = lay == 0 ? RR : 1;
                    int C = 1; if (lay == 0) for (int r = 0; r < R; r++) if (rows[r] > C) C = rows[r];
                    const double cell = lay == 0 ? 2.0 / (R > C ? R : C) : 2.0 / n;
                    int k = 0;
                    for (int r = 0; r < R; r++) {
                        const int m = lay == 0 ? rows[r] : n;
                        for (int i = 0; i < m; i++, k++) {
                            double cx = 0, cy = 0, h = 1; int par = k & 1;
                            if (lay == 0) { cx = (i - (m - 1) / 2.0) * cell; cy = ((R - 1) / 2.0 - r) * cell; h = cell / 2; par = (r + i) & 1; }
                            else if (lay == 1) { cx = (k - (n - 1) / 2.0) * cell; h = cell / 2; }
                            else if (lay == 2) { cy = ((n - 1) / 2.0 - k) * cell; h = cell / 2; }
                            else if (lay == 3) { const double a = M_PI / 2 - k * TAU / n; cx = 0.6 * std::cos(a); cy = 0.6 * std::sin(a); h = n <= 2 ? 0.4 : std::min(0.4, 0.6 * std::sin(M_PI / n)); }
                            double z = 0;
                            if (zm == 1) { const double a = ihash(k * 7919 + zi * 131 + 17) * 2 - 1, b2 = ihash(k * 7919 + (zi + 1) * 131 + 17) * 2 - 1; z = a + (b2 - a) * sstep(zf); }
                            else if (zm == 2) z = std::sin(TAU * (zc / 4 - (double)k / n));
                            else if (zm == 3) z = std::sin(TAU * (zc / 4 - std::sqrt(cx * cx + cy * cy) * 0.8));
                            else if (zm == 4) z = (par ? 1 : -1) * std::sin(TAU * zc / 4);
                            else if (zm == 5) z = std::sin(TAU * zc / 4);
                            else if (zm == 6) { double d = std::fmod(zc - k, (double)n); if (d < 0) d += n; z = d < 1 ? std::sin(M_PI * d) : 0; }
                            else if (zm == 7) { const double q = zc / 2 + ihash(k * 7919 + 5); z = std::fabs(std::sin(M_PI * q)) * 2 - 1; }
                            const double zs = zm ? std::pow(2.0, 0.6 * z) : 1;
                            y.dCx[k] = cx; y.dCy[k] = cy; y.dS[k] = (lay == 5 ? std::pow(sp, (double)k) : lay == 4 ? 1 : h * sp) * zs;
                        }
                    }
                    if (zm) cyc = P[1] / 60 / 4;
                    break;
                }
                case 2: y.fold = 1; y.drive = 1 + p1 * 7; y.thr = 0.2 + 0.8 * p2; y.fmix = p3; break;
                case 3: { spun = true; const double r = (p1 * 2 - 1) * 2; if (run) y.spin[std::min(2, (int)std::floor(p2 * 3))] += r * TAU * dt; cyc = std::fabs(r); break; }
                case 4: y.wob = p1 * 0.4; y.wobRate = p2 * 8; y.wobWaves = 1 + jsRound(p3 * 11); y.wobZ = (p4 * 2 - 1) * 0.4; if (N) y.wobT = y.sc[s]; cyc = p2 * 8; break;
                case 5: y.crush = 2 + (int)jsRound((1 - p1) * 62); break;
                case 6: y.trLen = std::max(0.02, p1); if (run) y.tr += p2 * 4 * dt; y.tr -= std::floor(y.tr); cyc = p2 * 4; break;
                case 7: y.kal = 2 + (int)jsRound(p1 * 10); y.kalM = p2 >= 0.5 ? 1 : 0; break;
                case 8: y.tw = (p1 * 2 - 1) * 3; y.twAx = std::min(2, (int)std::floor(p2 * 3)); break;
                case 9: y.bend = (p1 * 2 - 1) * 1.2; y.bendAx = p2 < 1.0 / 3 ? 1 : p2 < 2.0 / 3 ? 0 : 2; break;
                case 10: y.rip = p1 * 0.3; y.ripW = p2 * 10; if (run) y.ripPh += (p3 * 2 - 1) * 4 * dt; y.ripPh -= std::floor(y.ripPh); cyc = std::fabs(p3 * 2 - 1) * 4; break;
                case 11: y.pulse = 1 + p1 * 0.8 * std::sin(TAU * p2 * 8 * (N ? y.sc[s] : time)); cyc = p2 * 8; break;
                case 12: {
                    const double r = p1 * 0.6, a = TAU * (p2 * 2 - 1) * 4 * (N ? y.sc[s] : time); const int pl = p3 < 1.0 / 3 ? 0 : p3 < 2.0 / 3 ? 1 : 2;
                    if (pl == 1) { y.tx += r * std::cos(a); y.ty += r * std::sin(a); } else if (pl == 0) { y.tx += r * std::cos(a); y.tz += r * std::sin(a); } else { y.ty += r * std::cos(a); y.tz += r * std::sin(a); }
                    cyc = std::fabs(p2 * 2 - 1) * 4; break;
                }
                case 13: y.jit = p1 * 0.2; break;
                case 14: y.sm = 1 - std::exp(-TAU * 20000 * std::pow(0.0025, p1) / sr); break;
                case 15: y.dash = 2 + (int)jsRound(p1 * 30); y.duty = 0.1 + 0.8 * p2; if (run) y.dashPh += p3 * 4 * dt; y.dashPh -= std::floor(y.dashPh); cyc = p3 * 4; break;
                case 16: y.fish = (p1 * 2 - 1) * 0.9; break;
                case 23: y.zN = 2 + (int)jsRound(p2 * 10); y.zSn = p3 * 0.8; y.zW = 0.5 + p4 * 3.5; if (run) y.zph += (p1 * 2 - 1) * P[1] / 60 * dt; y.zph -= std::floor(y.zph); cyc = std::fabs(p1 * 2 - 1) * P[1] / 60 / y.zN; break;
                // Fly-through: copies come out of the distance one after another, tumbling, growing in at the back and dissolving at the front
                case 27: y.flyN = 2 + (int)jsRound(p2 * 10); y.flyS = (p3 * 2 - 1) * 2; y.flyF = p4; if (run) y.flyPh += (p1 * 2 - 1) * P[1] / 60 * dt; y.flyPh -= std::floor(y.flyPh); cyc = std::fabs(p1 * 2 - 1) * P[1] / 60 / y.flyN; break;
                case 26: y.fxMask = std::min(5, std::max(0, (int)jsRound(p1 * 5))); y.fxMkI = p2 >= 0.5 ? 1 : 0; y.fxMkE = p3 >= 0.5 ? 1 : 0; y.fxMkS = p4 >= 0.5 ? 1 : 0; break;
                case 25: y.z2N = 2 + (int)jsRound(p2 * 10); y.z2T = (p3 * 2 - 1) * 2; y.z2Ax = std::min(2, (int)std::floor(p4 * 3)); if (run) y.zph2 += (p1 * 2 - 1) * P[1] / 60 * dt; y.zph2 -= std::floor(y.zph2); cyc = std::fabs(p1 * 2 - 1) * P[1] / 60 / y.z2N; break;
                case 24: {
                    // Moves: 0 typed, 1 random, 2 knight, 3 diagonal, 4 rows, 5 columns, 6 vanish and reappear, 7 round the edge
                    const double stepB = RATIO[(int)jsRound(p2 * 10)] * 4; const std::vector<int>& list = y.gsq[s]; const int mode = std::min(7, (int)std::floor(p1 * 8));
                    const bool typed = mode == 0 && !list.empty(); const int per = typed ? (int)list.size() : mode == 3 ? 14 : mode == 4 || mode == 5 ? 64 : mode == 7 ? 28 : 8;
                    const double clock = N ? y.sbt[s] : beat, q = clock / stepB, kd = std::floor(q), f = q - kd; const long long k = (long long)kd;
                    int cur, prev;
                    if (typed) { const long long n = (long long)list.size(); cur = list[(size_t)(((k % n) + n) % n)]; prev = list[(size_t)((((k - 1) % n) + n) % n)]; }
                    else if (mode == 2) {
                        const int start = list.empty() ? 1 : list[0];
                        if (kd < y.gkK[s] || y.gkS0[s] != start) { y.gkK[s] = 0; y.gkSq[s] = start; y.gkPv[s] = start; y.gkS0[s] = start; }
                        if (kd - y.gkK[s] > 4096) y.gkK[s] = kd - 4096;
                        while (y.gkK[s] < kd) {
                            const int c0 = y.gkSq[s], fi = c0 & 7, ri = c0 >> 3; int cnt = 0, pick = c0;
                            for (int d = 0; d < 8; d++) { const int nf = fi + KF[d], nr = ri + KR[d]; if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) cnt++; }
                            int j = std::min(cnt - 1, (int)std::floor(ihash(y.gkK[s] * 977 + s * 131 + 7) * cnt));
                            for (int d = 0; d < 8; d++) { const int nf = fi + KF[d], nr = ri + KR[d]; if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) { if (j == 0) { pick = nf + nr * 8; break; } j--; } }
                            y.gkPv[s] = c0; y.gkSq[s] = pick; y.gkK[s] += 1;
                        }
                        cur = y.gkSq[s]; prev = k > 0 ? y.gkPv[s] : cur;
                    } else if (mode >= 3 && mode != 6) { const int s0 = list.empty() ? 0 : list[0]; cur = gpSq(mode, k, s0); prev = gpSq(mode, k - 1, s0); }
                    else { cur = (int)std::floor(ihash(kd * 31 + s * 7 + 11) * 64); prev = (int)std::floor(ihash((kd - 1) * 31 + s * 7 + 11) * 64); }
                    double g = 1;
                    if (mode == 6) { prev = cur; if (f < (p3 < 0.01 ? 0.25 : p3 > 0.9 ? 0.9 : p3)) y.hide = 1; }
                    else if (p3 > 0.01) { g = f / p3; g = g > 1 ? 1 : g; g = g * g * (3 - 2 * g); }
                    const double cx = -0.875 + 0.25 * (cur & 7), cy = -0.875 + 0.25 * (cur >> 3), px = -0.875 + 0.25 * (prev & 7), py = -0.875 + 0.25 * (prev >> 3);
                    y.gpOn = 1; y.gx = px + (cx - px) * g; y.gy = py + (cy - py) * g; y.gs = 0.125 * (1 + 7 * p4);
                    cyc = P[1] / 60 / (stepB * per); break;
                }
                case 22: y.strA = p1; y.strE = p2; y.strS = p3 * 3; y.strAx = std::min(2, (int)std::floor(p4 * 3)); break;
                case 18: y.ball = p1; y.ballR = 0.3 + 1.2 * p2; break;
                case 19: y.grid = 1 + (int)jsRound(p1 * 4); y.gridS = 0.4 + 0.6 * p2; break;
                case 20: y.flo = p1 * 0.6; y.floN = 1 + jsRound(p2 * 15); if (run) y.floPh += (p3 * 2 - 1) * 2 * dt; y.floPh -= std::floor(y.floPh); cyc = std::fabs(p3 * 2 - 1) * 2; break;
                case 21: y.shx = (p1 * 2 - 1) * 1.5; y.shy = (p2 * 2 - 1) * 1.5; y.shz = (p3 * 2 - 1) * 1.5; break;
                // Explode: the lines come apart and fly out, then back; Cycle 0 holds them apart
                case 28: {
                    const int ci = (int)jsRound(p3 * 11);
                    y.exPat = std::min(3, (int)std::floor(p1 * 4)); y.exD = p2 >= 0.995 ? 4 : p2 * 2.5; y.exTb = p4 * 2;
                    y.exN = std::max(8, std::min(64, (int)jsRound(y.n / 8.0)));
                    if (!ci) y.exE = 1;
                    else {
                        const double cb = RATIO[ci - 1] * 4, q = (N ? y.sbt[s] : beat) / cb, ph = q - std::floor(q);
                        y.exE = ph < 0.1 ? 0 : ph < 0.45 ? sstep((ph - 0.1) / 0.35) : ph < 0.6 ? 1 : ph < 0.95 ? 1 - sstep((ph - 0.6) / 0.35) : 0;
                        cyc = P[1] / 60 / cb;
                    }
                    break;
                }
                // Cinematic: twelve moves on a tempo-synced cycle
                case 29: {
                    const double cb = RATIO[(int)jsRound(p2 * 10)] * 4, clk = N ? y.sbt[s] : beat, q = clk / cb, kq = std::floor(q), ph = q - kq, hold = p4 * 0.8;
                    y.cin = 1 + std::min(11, (int)std::floor(p1 * 12)); y.cinPh = ph; y.cinK = (long long)kq; y.cinAm = p3; y.cinClk = clk;
                    y.cinA = ph >= 1 - hold ? 1 : ph / (1 - hold);
                    if (y.cin == 10) { const double st = std::floor(clk * 8); if (ihash(st * 31 + 7) < 0.3 * p3) y.hide = 1; }
                    cyc = P[1] / 60 / cb;
                    break;
                }
                // Polar warp: rows become rings, rings unroll into rows, or a tunnel
                case 30: {
                    y.pol = p1; y.polM = std::min(2, (int)std::floor(p2 * 3)); y.polTw = (p3 * 2 - 1) * 2;
                    const double sp2 = (p4 * 2 - 1) * 1;
                    if (run) { y.polRot += sp2 * TAU * P[1] / 60 * dt; if (y.polRot > 1e4 || y.polRot < -1e4) y.polRot = std::fmod(y.polRot, TAU); }
                    cyc = std::fabs(sp2) * P[1] / 60;
                    break;
                }
                case 17: {
                    const double vis = RATIO[(int)jsRound(p3 * 10)] * 4; const int k4 = (int)jsRound(p4 * 11); const double gap = k4 ? RATIO[k4 - 1] * 4 : 0, jc = vis + gap;
                    double ph = std::fmod(N ? y.sbt[s] : beat, 2 * jc); if (ph < 0) ph += 2 * jc;
                    const bool second = ph >= jc; if (second) ph -= jc;
                    if (ph >= vis) y.hide = 1;
                    if (second) { const double d = (p1 * 2 - 1) * 1.5; const int ax = std::min(2, (int)std::floor(p2 * 3)); if (ax == 0) y.tx += d; else if (ax == 1) y.ty += d; else y.tz += d; }
                    cyc = P[1] / 60 / (2 * jc);
                    break;
                }
            }
            if (run) { y.sc[s] += dt; y.sbt[s] += dt * P[1] / 60; if (N) { y.lc[s] += cyc * dt; if (y.lc[s] >= N) { y.lc[s] = N; y.ldone[s] = true; } } }
        }
        if (!spun) { y.spin[0] = 0; y.spin[1] = 0; y.spin[2] = 0; }
        for (int q = 0; q < 3; q++) if (y.spin[q] > 1e4 || y.spin[q] < -1e4) y.spin[q] = std::fmod(y.spin[q], TAU);
        const double ax = P[b + 7] * D + y.spin[0], ay = P[b + 8] * D + y.spin[1], az = P[b + 9] * D + y.spin[2];
        const double cx = std::cos(ax), sx = std::sin(ax), cy = std::cos(ay), sy = std::sin(ay), cz = std::cos(az), sz = std::sin(az);
        const double X = P[b + 10], Y = P[b + 11], Z = P[b + 12]; float* m = y.m;
        m[0] = (float)((cz * cy - sz * sx * sy) * X); m[1] = (float)(-sz * cx * Y); m[2] = (float)((cz * sy + sz * sx * cy) * Z);
        m[3] = (float)((sz * cy + cz * sx * sy) * X); m[4] = (float)(cz * cx * Y); m[5] = (float)((sz * sy - cz * sx * cy) * Z);
        m[6] = (float)(-cx * sy * X); m[7] = (float)(sx * Y); m[8] = (float)(cx * cy * Z);
    }

    void pt(Layer& y, double u, double t) {
        if (y.trLen < 1) { u = y.tr + u * y.trLen; u -= std::floor(u); }
        const int n = y.n; const float* tab = y.tab.data(); const double f = u * n;
        int i0 = (int)f; if (i0 >= n) i0 = n - 1;
        const double fr = y.dots ? 0 : f - i0; int i1 = i0 + 1; if (i1 >= n) i1 = 0;
        const int a = i0 * 4, c = i1 * 4;
        double x = tab[a] + ((double)tab[c] - tab[a]) * fr, yy = tab[a + 1] + ((double)tab[c + 1] - tab[a + 1]) * fr, z = tab[a + 2] + ((double)tab[c + 2] - tab[a + 2]) * fr, bl = y.dots ? 2 : tab[c + 3];
        // Explode: each piece of the outline moves as one; the pen lifts between pieces
        if (y.exE > 0) {
            const int ns = y.exN; const double fs = u * ns; int sg = (int)std::floor(fs); if (sg >= ns) sg = ns - 1;
            int im = (int)std::floor((sg + 0.5) / ns * n); if (im >= n) im = n - 1;
            const double mx = tab[im * 4], my = tab[im * 4 + 1], mz = tab[im * 4 + 2], hv = ihash(sg * 977 + 3), e = y.exE;
            double dx, dy, dz;
            if (y.exPat == 2) { dx = ihash(sg * 31 + 1) * 2 - 1; dy = ihash(sg * 31 + 2) * 2 - 1; dz = ihash(sg * 31 + 5) * 2 - 1; }
            else if (y.exPat == 1) { const double m = std::max(std::fabs(mx), std::fabs(my)); if (m < 1e-4) { dx = hv * 2 - 1; dy = 0; } else { dx = mx / m; dy = my / m; } dz = 0; }
            else { const double m = std::sqrt(mx * mx + my * my + mz * mz); if (m < 1e-4) { dx = hv * 2 - 1; dy = ihash(sg * 31 + 2) * 2 - 1; dz = 0; } else { dx = mx / m; dy = my / m; dz = mz / m; } }
            const double k = y.exD * e * (0.6 + 0.8 * hv);
            double ox = dx * k, oy = dy * k;
            if (y.exPat == 3) { const double a2 = e * M_PI, c2 = std::cos(a2), s2 = std::sin(a2), q = ox * c2 - oy * s2; oy = ox * s2 + oy * c2; ox = q; }
            if (y.exTb > 0) { const double a2 = y.exTb * TAU * e * (hv < 0.5 ? -1 : 1), c2 = std::cos(a2), s2 = std::sin(a2), rx = x - mx, ry = yy - my; x = mx + rx * c2 - ry * s2; yy = my + rx * s2 + ry * c2; }
            x += ox; yy += oy; z += dz * k;
            if (fs - sg < 0.04 + 1.5 * y.inc * ns) bl = 3;
        }
        // Cinematic laser etch: drawn up to the laser's point; the beam runs from there to the emitter
        if (y.cin == 4 && y.cinA < 1) {
            const double pr = y.cinA, bw = 0.05;
            if (u > pr) {
                if (u < pr + bw && pr < 0.98) {
                    int j = (int)std::floor(pr * n); if (j >= n) j = n - 1;
                    xf(y, tab[j * 4], tab[j * 4 + 1], tab[j * 4 + 2], pr, t, 0);
                    const double w = (u - pr) / bw, ex = -0.95, ey = 0.95;
                    o[0] = (float)(o[0] + (ex - o[0]) * w); o[1] = (float)(o[1] + (ey - o[1]) * w); o[2] = 0;
                    return;
                }
                xf(y, x, yy, z, u, t, bl); o[2] = 3; return;
            }
        }
        xf(y, x, yy, z, u, t, bl);
    }
    void xf(Layer& y, double x, double yy, double z, double u, double t, double bl) {
        if (y.wob > 0 || y.wobZ != 0) {
            const double tt = y.wobT >= 0 ? y.wobT : t, w = TAU * (y.wobWaves * u);
            x += y.wob * std::sin(w + TAU * y.wobRate * tt); yy += y.wob * std::cos(w + TAU * y.wobRate * tt * 1.31);
            if (y.wobZ != 0) z += y.wobZ * std::sin(w * 0.5 + TAU * y.wobRate * tt * 0.77);
        }
        if (y.strA > 0) {
            const double v = y.strAx == 0 ? x : y.strAx == 1 ? yy : z, a = v < 0 ? -v : v, c = 4 * y.strE, A = y.strA * (1 + c);
            double I;
            if (c < 1e-6) I = (A < 1 ? A : 1) * a;
            else { const double s1 = (A - 1) / c, s0 = A / c, l1 = s1 <= 0 ? 0 : s1 < a ? s1 : a, l2 = s0 < l1 ? l1 : s0 < a ? s0 : a; I = l1 + A * (l2 - l1) - c * 0.5 * (l2 * l2 - l1 * l1); }
            const double w = v + (v < 0 ? -1 : 1) * y.strS * I;
            if (y.strAx == 0) x = w; else if (y.strAx == 1) yy = w; else z = w;
        }
        if (y.tw != 0) {
            if (y.twAx == 1) { const double a = y.tw * yy, c = std::cos(a), s = std::sin(a), q = x * c + z * s; z = z * c - x * s; x = q; }
            else if (y.twAx == 0) { const double a = y.tw * x, c = std::cos(a), s = std::sin(a), q = yy * c - z * s; z = yy * s + z * c; yy = q; }
            else { const double a = y.tw * std::sqrt(x * x + yy * yy), c = std::cos(a), s = std::sin(a), q = x * c - yy * s; yy = x * s + yy * c; x = q; }
        }
        if (y.bend != 0) { if (y.bendAx == 0) x += y.bend * yy * yy; else if (y.bendAx == 1) yy += y.bend * x * x; else z += y.bend * (x * x + yy * yy); }
        if (y.shz != 0) z += y.shz * yy;
        double fyd = 0;
        if (y.flyN > 0) {
            fyd = ((double)(y.cyc % y.flyN) + y.flyPh) / y.flyN; fyd -= std::floor(fyd);
            const double a = y.flyS * 2 * M_PI * fyd, c = std::cos(a), s = std::sin(a), c2 = std::cos(a * 0.5), s2 = std::sin(a * 0.5);
            double q = x * c + z * s; z = z * c - x * s; x = q;
            q = yy * c2 - z * s2; z = yy * s2 + z * c2; yy = q;
        }
        double z2d = 0;
        if (y.z2N > 0) {
            const int n2 = y.z2N; const long long k2 = y.cyc % n2; z2d = ((double)k2 + y.zph2) / n2; z2d -= std::floor(z2d);
            const double a = y.z2T * TAU * z2d, c = std::cos(a), s = std::sin(a);
            if (y.z2Ax == 0) { const double q = yy * c - z * s; z = yy * s + z * c; yy = q; } else if (y.z2Ax == 1) { const double q = x * c + z * s; z = z * c - x * s; x = q; } else { const double q = x * c - yy * s; yy = x * s + yy * c; x = q; }
        }
        if (y.dupN > 1 && y.dupLay >= 4) { const long long kk = y.cyc % y.dupN; const double s = y.dS[kk], d = y.dupOff * (kk - (y.dupN - 1) / 2.0); x = x * s + d; yy = yy * s + d * 0.6; z = z * s - d; }
        const float* m = y.m;
        double X = m[0] * x + m[1] * yy + m[2] * z + y.tx, Y = m[3] * x + m[4] * yy + m[5] * z + y.ty;
        const double Z = m[6] * x + m[7] * yy + m[8] * z + y.tz;
        double pk = 1 - Z * 0.25; if (pk < 0.2) pk = 0.2;
        X /= pk; Y /= pk;
        if (y.fish != 0) { double d = 1 + y.fish * (X * X + Y * Y); if (d < 0.25) d = 0.25; X /= d; Y /= d; }
        if (y.rip > 0) { const double r = std::sqrt(X * X + Y * Y) + 1e-6, d = y.rip * std::sin(TAU * (y.ripW * r - y.ripPh)) / r; X += X * d; Y += Y * d; }
        if (y.shx != 0 || y.shy != 0) { const double q = X + y.shx * Y; Y = Y + y.shy * X; X = q; }
        if (y.ball > 0) { const double r = std::sqrt(X * X + Y * Y) + 1e-9, q = r / y.ballR, k = q < 1 ? y.ballR * std::sin(q * 1.5707963267948966) / r : 1; X += (X * k - X) * y.ball; Y += (Y * k - Y) * y.ball; }
        if (y.flo > 0) { const double k = 1 + y.flo * std::sin(y.floN * std::atan2(Y, X) + TAU * y.floPh); X *= k; Y *= k; }
        if (y.pol > 0) {
            double nx, ny;
            if (y.polM == 1) { double th = std::atan2(Y, X) + y.polRot; th -= TAU * std::floor((th + M_PI) / TAU); const double r = std::sqrt(X * X + Y * Y); nx = th / M_PI; ny = r * 2 - 1 + y.polTw * 0.25 * nx; }
            else { const double v = (Y + 1) * 0.5, r = y.polM == 2 ? 0.04 * std::pow(25.0, v) : 0.12 + 0.88 * v, th = M_PI * X + y.polRot + y.polTw * M_PI * v; nx = r * std::cos(th); ny = r * std::sin(th); }
            X += (nx - X) * y.pol; Y += (ny - Y) * y.pol;
        }
        if (y.kal > 0) { const long long kk = y.cyc % y.kal; const double a = kk * TAU / y.kal, c = std::cos(a), s = std::sin(a); if (y.kalM && (kk & 1)) X = -X; const double q = X * c - Y * s; Y = X * s + Y * c; X = q; }
        if (y.dupN > 1) {
            if (y.dupLay < 4) { const long long kk = y.cyc % y.dupN; const double s = y.dS[kk]; X = X * s + y.dCx[kk]; Y = Y * s + y.dCy[kk]; }
            if (u < 1.5 * y.inc) bl = 3;   // lift the pen as the beam jumps from one copy to the next
        }
        if (y.grid > 1) { const int g = y.grid; const long long k = y.cyc % (g * g); const double sc = y.gridS / g; X = X * sc + ((k % g) + 0.5) * 2 / g - 1; Y = Y * sc + 1 - (std::floor((double)k / g) + 0.5) * 2 / g; }
        if (y.zN > 0) {
            const int nz = y.zN; const long long kz = y.cyc % nz; double dz = ((double)kz + y.zph) / nz; dz -= std::floor(dz);
            const double sc = 0.03 * std::pow(1.8 / 0.03, dz), az = 2 * M_PI * y.zW * dz, fz = y.zSn * (1 - dz);
            X = X * sc + fz * std::sin(az); Y = Y * sc + fz * 0.6 * std::cos(az * 0.75);
            if ((X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) && bl < 1) bl = 1;
        }
        if (y.z2N > 0) {
            const double sc = 0.03 * std::pow(1.8 / 0.03, z2d); X *= sc; Y *= sc;
            if ((X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) && bl < 1) bl = 1;
        }
        if (y.flyN > 0) {
            const double sc = 0.04 * std::pow(2.6 / 0.04, fyd); X *= sc; Y *= sc;
            if (bl < 1) {
                // dissolve: a growing share of the copy's points goes dark, at the back as it appears and at the front as it passes
                const double back = fyd < 0.12 ? 1 - fyd / 0.12 : 0, fw = 0.6 * y.flyF, front = fw > 0 ? (fyd - 1 + fw) / fw : 0, th = back > front ? back : front;
                if ((th > 0 && ihash(std::floor(u * 4096) + (double)(y.cyc % y.flyN) * 7919) < th) || X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) bl = 1;
            }
        }
        if (y.gpOn) { X = X * y.gs + y.gx; Y = Y * y.gs + y.gy; }
        if (y.cin > 0) {
            const int m = y.cin; const double A = y.cinA, am = y.cinAm, ph = y.cinPh;
            if (m <= 3) {
                const double off = (m == 1 ? -2.4 : 2.4) * ph;
                double v = (m == 3 ? Y : X) + off + 1.2; v -= 2.4 * std::floor(v / 2.4); v -= 1.2;
                if (m == 3) Y = v; else X = v;
                if (v > 1.02 || v < -1.02) bl = 3;
            } else if (m == 5) {
                const double g = std::sin(M_PI * A) * (0.3 + 0.7 * am), col = std::floor((X + 1) * 12), cx = (col + 0.5) / 12 - 1;
                X += (cx - X) * g;
                if (g > 0.02) {
                    double f = ph * 3 + ihash(col * 17 + 3); f -= std::floor(f);
                    double v = Y + 1.2 - g * 2.4 * (0.5 + 0.5 * ihash(col * 131 + 7)) * f; v -= 2.4 * std::floor(v / 2.4); Y = v - 1.2;
                    if (ihash(std::floor(u * 900) + col * 7) < 0.45 * g || Y > 1.02 || Y < -1.02) bl = 3; else if (g > 0.15 && bl < 2) bl = 2;
                }
            } else if (m == 6) { if (Y < 1.05 - 2.2 * A) bl = 3; }
            else if (m == 7) {
                const double g = std::floor(y.cinClk * 4), sl = std::floor((Y + 1) * 10);
                if (ihash(sl * 31 + g * 977) < 0.35 * am) X += (ihash(sl * 7 + g * 13) - 0.5) * 0.8 * am;
            } else if (m == 8) {
                const double g = (A < 0.8 ? A / 0.8 : 1 - (A - 0.8) / 0.2), st = 1 + g * g * am * 3 * ihash(std::floor(u * 512));
                X *= st; Y *= st; if (X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) bl = 3;
            } else if (m == 9) { if (std::sqrt(X * X + Y * Y) > A * 1.6) bl = 3; }
            else if (m == 10) {
                const double st = std::floor(y.cinClk * 8);
                X += (ihash(st * 13 + 1) - 0.5) * 0.03 * am; Y += (ihash(st * 17 + 3) - 0.5) * 0.08 * am + 0.01 * am * std::sin(TAU * y.cinClk * 3);
            } else if (m == 11) {
                const double f = y.cinClk - std::floor(y.cinClk), bt = std::floor(y.cinClk), e = std::exp(-6 * f) * am * 0.12, w = std::sin(TAU * f * 7);
                X += e * w * (ihash(bt * 31 + 1) * 2 - 1); Y += e * w * (ihash(bt * 31 + 2) * 2 - 1);
            } else if (m == 12) {
                double b2 = A, h;
                if (b2 < 1 / 2.75) h = 7.5625 * b2 * b2;
                else if (b2 < 2 / 2.75) { b2 -= 1.5 / 2.75; h = 7.5625 * b2 * b2 + 0.75; }
                else if (b2 < 2.5 / 2.75) { b2 -= 2.25 / 2.75; h = 7.5625 * b2 * b2 + 0.9375; }
                else { b2 -= 2.625 / 2.75; h = 7.5625 * b2 * b2 + 0.984375; }
                Y += (1 - h) * 2.4 * (0.3 + 0.7 * am); if (Y > 1.05) bl = 3;
            }
        }
        if (y.pulse != 1) { X *= y.pulse; Y *= y.pulse; }
        if (y.fold) {
            const double th = y.thr, q = 4 * th;
            double v = X * y.drive; v = std::fabs(std::fmod(std::fmod(v - th, q) + q, q) - 2 * th) - th; X += (v - X) * y.fmix;
            v = Y * y.drive; v = std::fabs(std::fmod(std::fmod(v - th, q) + q, q) - 2 * th) - th; Y += (v - Y) * y.fmix;
        }
        if (y.crush) { X = jsRound(X * y.crush) / y.crush; Y = jsRound(Y * y.crush) / y.crush; }
        if (y.jit > 0) { X += (rnd() - 0.5) * y.jit; Y += (rnd() - 0.5) * y.jit; }
        if (y.dash > 0 && bl < 2) { double d = u * y.dash + y.dashPh; d -= std::floor(d); if (d > y.duty) bl = 1; }
        // Depth darkness (global 535): the far side of a 3D shape is drawn dimmer
        if (bl == 0 && P[535] > 0) { double d = (1 - Z) * 0.5 * (double)P[535]; d = d > 0.95 ? 0.95 : d; if (d > 0.001) bl = -d; }
        o[0] = (float)X; o[1] = (float)Y; o[2] = (float)bl;
    }
};

}  // namespace vs
