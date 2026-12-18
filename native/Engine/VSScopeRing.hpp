// Scope blocks from the audio thread to the interface, without tearing, waiting or allocating.
//
// The audio thread finishes a block of VB points x 14 channels about every 21 ms (VB = 1024 at 48 kHz) and push()es it.
// The interface pops every block it has not drawn yet, typically one or two per display frame, so the whole signal is drawn.
//
// Single producer (render thread), single consumer (main thread). A slot belongs to exactly one side at a time:
// the producer writes only free slots and publishes them with a release store; the consumer reads only published slots
// and hands them back with a release store. No slot is ever read while it is written, so a block can never tear.
// When the consumer is not reading (view closed, app in the background) the ring fills and new blocks are dropped
// (counted); when it resumes, blocks older than `maxAge` are skipped, so latency never builds up.
#pragma once
#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstring>

namespace vs {

template <uint32_t SLOTS, uint32_t FLOATS>
struct ScopeRing {
    static_assert(SLOTS && (SLOTS & (SLOTS - 1)) == 0, "SLOTS must be a power of two");
    struct Block { float data[FLOATS]; uint64_t serial; double beat; int64_t madeNs; bool playing; };
    Block slot[SLOTS];
    std::atomic<uint32_t> w { 0 }, r { 0 };
    std::atomic<uint64_t> made { 0 };       // blocks finished by the audio thread, dropped or not
    std::atomic<uint32_t> dropped { 0 };    // blocks the audio thread could not hand over (nobody reading)

    static int64_t nowNs() { return std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

    // audio thread: copy one finished block in (FLOATS floats), or drop it if every slot is still unread
    void push(const float* src, double beat, bool playing) {
        const uint64_t serial = made.load(std::memory_order_relaxed) + 1;
        made.store(serial, std::memory_order_release);
        const uint32_t wi = w.load(std::memory_order_relaxed);
        if (wi - r.load(std::memory_order_acquire) >= SLOTS) { dropped.fetch_add(1, std::memory_order_relaxed); return; }
        Block& b = slot[wi & (SLOTS - 1)];
        std::memcpy(b.data, src, sizeof(float) * FLOATS);
        b.serial = serial; b.beat = beat; b.playing = playing; b.madeNs = nowNs();
        w.store(wi + 1, std::memory_order_release);
    }

    // main thread: f(block) for every unread block no more than maxAge blocks behind the newest; returns how many
    template <class F> uint32_t pop(F&& f, uint64_t maxAge = 4) {
        const uint32_t wi = w.load(std::memory_order_acquire);
        uint32_t ri = r.load(std::memory_order_relaxed), n = 0;
        const uint64_t newest = made.load(std::memory_order_acquire);
        for (; ri != wi; ri++) {
            const Block& b = slot[ri & (SLOTS - 1)];
            if (newest - b.serial >= maxAge) continue;       // stale: the interface was not reading; skip it
            f(b); n++;
        }
        r.store(ri, std::memory_order_release);
        return n;
    }
};

}  // namespace vs
