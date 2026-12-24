#include <cmath>
// Command-driven harness: reads the same message stream the web engine was given and writes the rendered audio,
// so compare.js can check the C++ engine against the JavaScript one sample by sample.
#include "../VSEngine.hpp"
#include <cstdio>
#include <iostream>
#include <sstream>
#include <cstdlib>
#include <new>
using namespace vs;
// count heap allocations made while rendering: the render block must make none
static long g_allocs = 0; static bool g_count = false;
void* operator new(std::size_t n) { if (g_count) g_allocs++; void* p = std::malloc(n ? n : 1); if (!p) throw std::bad_alloc(); return p; }
void operator delete(void* p) noexcept { std::free(p); }
void operator delete(void* p, std::size_t) noexcept { std::free(p); }
static std::string unhex(const std::string& h) { std::string s; for (size_t i = 0; i + 1 < h.size(); i += 2) s.push_back((char)std::stoi(h.substr(i, 2), nullptr, 16)); return s; }
static std::vector<std::pair<std::string, double>> vals(std::istringstream& in) { int n; in >> n; std::vector<std::pair<std::string, double>> v; for (int i = 0; i < n; i++) { std::string k; double d; in >> k >> d; v.push_back({ k, d }); } return v; }
struct H : Host { int nviz = 0; char lastErr[160] = ""; void viz(const float*, double, bool) override { nviz++; } void scriptError(int l, const char* m) override { snprintf(lastErr, sizeof lastErr, "%d: %s", l, m); } };
static double sigA = 0, sigF1 = 0, sigF2 = 0; static long long sigN = 0; static float inL[128], inR[128];
static std::vector<float> trackL, trackR; static double trackSr = 48000;
int main(int argc, char** argv) {
    if (argc < 3) return 2;
    FILE* out = fopen(argv[1], "wb"); FILE* res = fopen(argv[2], "w");
    std::unique_ptr<Engine> e; H host; std::string line; std::vector<float> a(128), b(128);
    while (std::getline(std::cin, line)) {
        std::istringstream in(line); std::string c; in >> c;
        if (c == "new") { double sr; in >> sr; e.reset(new Engine(sr)); e->host = &host; }
        else if (c == "p") { int ad, i; double v; in >> ad >> v >> i; e->setParam(ad, v, i != 0); }
        else if (c == "all") { std::vector<float> f(NP); for (auto& x : f) in >> x; e->setAll(f.data(), NP); }
        else if (c == "tab") { int l, n; in >> l >> n; std::vector<float> f(std::max(4, n * 4)); for (int i = 0; i < n * 4; i++) in >> f[i]; e->setTable(l, f.data(), n); }
        else if (c == "xshape") { int l, k, n; in >> l >> k >> n; std::vector<float> f(std::max(4, n * 4)); for (int i = 0; i < n * 4; i++) in >> f[i]; e->setShape(l, k, f.data(), n); }
        else if (c == "cam") { std::string h; in >> h; e->setCam(unhex(h.substr(1))); }
        else if (c == "script") { int l, pin; std::string h; in >> l >> pin >> h; auto v = vals(in); ScriptResult r = e->setScript(l, unhex(h), pin != 0, v); if (r.ok) fprintf(res, "ok %s %zu\n", r.gen ? "gen" : "mod", r.sliders.size()); else fprintf(res, "err %s\n", r.err.c_str()); }
        else if (c == "noscript") { int l; in >> l; e->noScript(l); }
        else if (c == "input") { int l; in >> l; e->setInput(l); }
        else if (c == "stack") { int l, n; std::string mode; double beats; in >> l >> mode >> beats >> n; std::vector<StackItem> items; for (int i = 0; i < n; i++) { std::string h; in >> h; StackItem it; it.src = unhex(h); it.vals = vals(in); items.push_back(it); } auto er = e->setStack(l, items, mode == "seq", beats); fprintf(res, "stack %zu\n", er.size()); }
        else if (c == "stackvals") { int l, i; in >> l >> i; e->stackVals(l, i, vals(in)); }
        else if (c == "pinvals") { int l; in >> l; e->setPinVals(l, vals(in)); }
        else if (c == "song") { Song sg; int lo, nl; in >> sg.bars >> lo >> sg.loopA >> sg.loopB >> nl; sg.loopOn = lo; for (int i = 0; i < nl; i++) { Lane ln; int nk; in >> ln.a >> ln.i >> nk; ln.keys.resize(nk); for (auto& x : ln.keys) in >> x; sg.lanes.push_back(ln); } for (int l = 0; l < NL; l++) { int nn; in >> nn; sg.notes[l].resize(nn); for (auto& x : sg.notes[l]) in >> x; } e->setSong(std::move(sg)); }
        else if (c == "pins") { int l, n; in >> l >> n; std::vector<PinSource> ps; for (int i = 0; i < n; i++) { PinSource q; std::string h; in >> q.t >> q.e >> h; q.src = h == "-" ? "" : unhex(h); q.vals = vals(in); ps.push_back(q); } e->setPins(l, ps); }
        else if (c == "play") { int on; double at; in >> on >> at; e->play(on != 0, at); }
        else if (c == "host") { int on; double at; in >> on >> at; e->hostTransport(on != 0, at); }
        else if (c == "beat") { double v; in >> v; e->setBeat(v); }
        else if (c == "lnote") { int l, on; double n; in >> l >> on >> n; e->layerNote(l, on != 0, n); }
        else if (c == "lseq") { int l, on; in >> l >> on; e->layerSeq(l, on != 0); }
        else if (c == "note") { int on; double n, v; in >> on >> n >> v; if (on) e->noteOn(n, v); else e->noteOff(n); }
        else if (c == "env") { double x, y; in >> x >> y; e->setMouse(x, y); }
        else if (c == "lfo") { int i; Lfo q; in >> i >> q.on >> q.shape >> q.bi >> q.sync >> q.hz >> q.beats >> q.inv >> q.reset >> q.phase0 >> q.fine >> q.kt >> q.gain >> q.rgain >> q.env >> q.dly >> q.att >> q.dec >> q.sus >> q.rel >> q.curve >> q.hp >> q.lp >> q.len >> q.loop >> q.src >> q.ccn >> q.smooth >> q.amp >> q.dc >> q.np; for (int k = 0; k < q.np; k++) in >> q.px[k] >> q.py[k]; in >> q.nd; for (int k = 0; k < q.nd; k++) { int lg, ds; in >> q.dests[k].a >> q.dests[k].amt >> q.dests[k].min >> q.dests[k].max >> lg >> q.dests[k].pow >> ds; q.dests[k].log = lg; q.dests[k].disc = ds; } e->setLfo(i, q); }
        else if (c == "alloff") e->allNotesOff();
        else if (c == "cc") { int n; double v; in >> n >> v; e->setCC(n, v); }
        else if (c == "press") { double v; in >> v; e->setPressure(v); }
        else if (c == "grid") { int l, s, n; in >> l >> s >> n; std::vector<int> q(n); for (int i = 0; i < n; i++) in >> q[i]; e->setGrid(l, s, q); }
        else if (c == "trackBegin") { long long n; in >> n >> trackSr; trackL.assign((size_t)n, 0.f); trackR.assign((size_t)n, 0.f); e->setTrack(n ? trackL.data() : nullptr, n ? trackR.data() : nullptr, n, trackSr); }
        else if (c == "trackPart") { long long off, k; in >> off >> k; std::vector<float> f((size_t)(2 * k)); for (auto& v : f) in >> v; for (long long q = 0; q < k && off + q < (long long)trackL.size(); q++) { trackL[(size_t)(off + q)] = f[(size_t)q]; trackR[(size_t)(off + q)] = f[(size_t)(k + q)]; } }
        else if (c == "trackClear") { trackL.clear(); trackR.clear(); e->setTrack(nullptr, nullptr, 0, 48000); }
        else if (c == "sig") { in >> sigA >> sigF1 >> sigF2; }
        else if (c == "run") { int n; in >> n; g_count = true; for (int k = 0; k < n; k++) { const float* pl = nullptr; const float* pr = nullptr; if (sigA > 0) { for (int q = 0; q < 128; q++, sigN++) { inL[q] = (float)(sigA * std::sin(6.283185307179586 * sigF1 * sigN / 48000.0)); inR[q] = (float)(sigA * std::sin(6.283185307179586 * sigF2 * sigN / 48000.0)); } pl = inL; pr = inR; } e->process(a.data(), b.data(), 128, pl, pr); g_count = false; fwrite(a.data(), 4, 128, out); fwrite(b.data(), 4, 128, out); g_count = true; } g_count = false; }
    }
    fprintf(res, "viz %d, allocations while rendering %ld\nerr %s\n", host.nviz, g_allocs, host.lastErr);
    fclose(out); fclose(res); return 0;
}
