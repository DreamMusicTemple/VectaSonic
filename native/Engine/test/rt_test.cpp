// Real-time safety tests for the parts of the audio path that can be built off Apple platforms.
//   g++ -std=c++17 -O1 -g -fsanitize=thread rt_test.cpp -o rt_test -pthread && ./rt_test
// 1. ParamQueue: three producer threads against one consumer; every event arrives once, in per-producer order,
//    and ThreadSanitizer sees no data race.
// 2. Compile apart from install: compiling outside the lock and installing gives the same sound as setScript,
//    and replaced scripts land in the Trash (freed by the caller after its lock) instead of being freed in place.
#include "../VSEngine.hpp"
#include "../VSParamQueue.hpp"
#include "../VSScopeRing.hpp"
#include <chrono>
#include <cassert>
#include <cmath>
#include <cstdio>
#include <thread>
#include <vector>

using namespace vs;

static int failures = 0;
#define CHECK(cond, msg) do { if (!(cond)) { fprintf(stderr, "FAIL: %s\n", msg); failures++; } } while (0)

static void queueTest() {
    static ParamQueue<1024> q;
    const int perProducer = 200000, producers = 3;
    std::atomic<bool> go { false };
    std::vector<std::thread> threads;
    for (int p = 0; p < producers; p++) threads.emplace_back([&, p] {
        while (!go.load()) std::this_thread::yield();
        for (int i = 0; i < perProducer; i++) {
            ParamEvent e { p, (float)i, 0, 1 };
            while (!q.push(e)) std::this_thread::yield();      // full: a real caller falls back to the lock instead
        }
    });
    std::vector<int> next(producers, 0); long long got = 0; bool ordered = true;
    go.store(true);
    while (got < (long long)perProducer * producers) {
        got += q.drain([&](const ParamEvent& e) { if ((int)e.v != next[e.a]) ordered = false; next[e.a] = (int)e.v + 1; });
    }
    for (auto& t : threads) t.join();
    got += q.drain([&](const ParamEvent&) { got = -1; });
    CHECK(got == (long long)perProducer * producers, "queue: every event arrives exactly once");
    CHECK(ordered, "queue: events from one producer stay in order");
    printf("param queue: %d producers x %d events, %s\n", producers, perProducer, ordered ? "all delivered in order" : "OUT OF ORDER");
}

// the defaults every parameter starts from (the plug-in's own parameter list)
static std::vector<float> defaults() {
    std::vector<float> d(NP, 0.f);
    FILE* f = fopen("../../Kit/Resources/params.json", "rb"); if (!f) { fprintf(stderr, "params.json not found\n"); return d; }
    std::string j; char buf[65536]; size_t n; while ((n = fread(buf, 1, sizeof buf, f)) > 0) j.append(buf, n); fclose(f);
    for (size_t at = j.find("\"address\":"); at != std::string::npos; at = j.find("\"address\":", at + 1)) {
        const int a = atoi(j.c_str() + at + 10); const size_t dp = j.find("\"def\":", at);
        if (dp != std::string::npos && a >= 0 && a < NP) d[a] = (float)atof(j.c_str() + dp + 6);
    }
    return d;
}

static double render(Engine& e, int blocks) {
    std::vector<float> l(256), r(256); double sum = 0;
    for (int b = 0; b < blocks; b++) { e.process(l.data(), r.data(), 256, nullptr, nullptr); for (int i = 0; i < 256; i++) sum += std::fabs(l[i]) + std::fabs(r[i]); }
    return sum;
}

// 3. ScopeRing: blocks from an audio-rate producer reach a consumer that reads at uneven speeds; every delivered block
//    is whole (no tearing) and in order, and blocks left unread while the consumer paused are skipped, not replayed.
static void scopeRingTest() {
    static ScopeRing<8, 14 * 1024> ring;
    const int total = 6000;
    std::atomic<bool> stop { false };
    std::thread producer([&] {
        static float block[14 * 1024];
        for (int i = 1; i <= total; i++) {
            for (float& f : block) f = (float)i;                       // every value of block i is i
            ring.push(block, i * 0.25, true);
            if (i % 50 == 0) std::this_thread::sleep_for(std::chrono::microseconds(200));
        }
        stop.store(true);
    });
    long delivered = 0, torn = 0, backwards = 0; uint64_t last = 0; int round = 0;
    while (!stop.load() || ring.w.load() != ring.r.load()) {
        ring.pop([&](const decltype(ring)::Block& b) {
            const float v = b.data[0];
            for (uint32_t k = 0; k < 14 * 1024; k += 97) if (b.data[k] != v) { torn++; break; }
            if (b.data[14 * 1024 - 1] != v || (uint64_t)v != b.serial) torn++;
            if (b.serial <= last) backwards++;
            last = b.serial; delivered++;
        }, 1000000);
        if (++round % 7 == 0) std::this_thread::sleep_for(std::chrono::microseconds(900));   // an uneven reader
    }
    producer.join();
    CHECK(torn == 0, "scope ring: no torn blocks");
    CHECK(backwards == 0, "scope ring: blocks arrive in order");
    CHECK(delivered + (long)ring.dropped.load() == total, "scope ring: every block is either delivered or counted as dropped");
    printf("scope ring: %d blocks, %ld delivered whole and in order, %u dropped while the reader lagged, 0 torn\n", total, delivered, ring.dropped.load());

    // a paused reader: 20 blocks made while nobody reads; on resume nothing stale is shown, the next new block is
    static ScopeRing<8, 16> small; float blk[16] = {};
    for (int i = 0; i < 20; i++) small.push(blk, 0, false);
    uint32_t stale = small.pop([](const decltype(small)::Block&) {});
    small.push(blk, 0, false);
    uint32_t fresh = small.pop([](const decltype(small)::Block&) {});
    CHECK(stale == 0 && fresh == 1, "scope ring: blocks from a paused reader are skipped, the next block is shown");
    printf("scope ring: after a pause %u stale blocks shown, then %u new block\n", stale, fresh);
}

static void installTest() {
    const char* src = "vec2 point(float t) { return vec2(cos(t * 6.2832) * 0.7, sin(t * 12.5664) * 0.7); }";
    std::vector<float> circle(64 * 4);
    for (int i = 0; i < 64; i++) { circle[i * 4] = std::cos(i / 64.0 * 6.2832); circle[i * 4 + 1] = std::sin(i / 64.0 * 6.2832); }

    Engine a(48000), b(48000);
    const std::vector<float> d = defaults();
    for (Engine* e : { &a, &b }) { e->setAll(d.data(), NP); e->setTable(0, circle.data(), 64); }
    ScriptResult ra = a.setScript(0, src, false, {});
    Engine::Trash trash;
    ScriptResult rb = b.installScript(0, Engine::compile(src), false, {}, trash);
    CHECK(ra.ok && rb.ok, "script compiles both ways");
    const double sa = render(a, 40), sb = render(b, 40);
    CHECK(sa > 0 && std::fabs(sa - sb) < 1e-6 * sa, "compile-then-install sounds the same as setScript");
    printf("install: setScript %.3f, compile+install %.3f\n", sa, sb);

    // replacing a script moves the old one into the trash instead of freeing it under the caller's lock
    Engine::Trash t2;
    b.installScript(0, Engine::compile(src), false, {}, t2);
    size_t kept = 0; for (auto& p : t2) if (p) kept++;
    CHECK(kept == 1, "replaced script goes to the trash");
    // a bad script reports its error and leaves the running one alone
    Engine::Trash t3;
    ScriptResult bad = b.installScript(0, Engine::compile("vec2 point(float t) { return ; "), false, {}, t3);
    CHECK(!bad.ok && !bad.err.empty(), "compile error is reported");
    CHECK(render(b, 4) > 0, "the previous script keeps playing after a compile error");

    // stacks, pins and the camera go through the same split
    std::vector<StackItem> items(2); items[0].src = src; items[1].src = "vec2 point(float t) { return vec2(t, t); }";
    Engine::Trash t4;
    auto errs = b.installStack(0, Engine::compileStack(items), false, 4, t4);
    CHECK(errs.empty(), "stack installs");
    auto errs2 = b.installStack(0, Engine::compileStack(items), true, 4, t4);
    size_t old = 0; for (auto& p : t4) if (p) old++;
    CHECK(errs2.empty() && old == 2, "replaced stack scripts go to the trash");
    std::vector<PinSource> pins(1); pins[0].t = 0; pins[0].src = src;
    b.installPins(0, Engine::compilePins(pins), t4);
    CHECK(b.installCam(Engine::compileCam(""), t4).empty(), "empty camera script removes the camera");
    CHECK(!b.installCam(Engine::compileCam("nonsense ((("), t4).empty(), "camera compile error is reported");
    CHECK(render(b, 4) >= 0, "renders after stack, pins and camera changes");
}

int main() {
    queueTest();
    scopeRingTest();
    installTest();
    if (failures) { fprintf(stderr, "%d failure(s)\n", failures); return 1; }
    printf("rt_test: all passed\n");
    return 0;
}
