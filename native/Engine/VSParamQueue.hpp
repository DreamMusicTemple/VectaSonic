// Parameter changes from non-audio threads (the interface, the host) to the audio thread, which never waits.
//
// Producers may be several threads; they take turns through a tiny spin flag that the audio thread never touches.
// The single consumer is whoever holds the engine lock: the render thread (it only ever try-locks) or the main thread
// while it applies a whole-state change. Fixed size, no allocation. When full, push() returns false and the caller
// falls back to applying the change under the engine lock.
#pragma once
#include <atomic>
#include <cstdint>
#include <thread>

namespace vs {

struct ParamEvent { int32_t a; float v; uint8_t immediate; uint8_t notify; };

template <uint32_t N>
struct ParamQueue {
    static_assert(N && (N & (N - 1)) == 0, "N must be a power of two");
    ParamEvent q[N];
    std::atomic<uint32_t> w { 0 }, r { 0 };
    std::atomic_flag busy = ATOMIC_FLAG_INIT;

    bool push(const ParamEvent& e) {
        while (busy.test_and_set(std::memory_order_acquire)) std::this_thread::yield();
        const uint32_t wi = w.load(std::memory_order_relaxed);
        const bool room = wi - r.load(std::memory_order_acquire) < N;
        if (room) { q[wi & (N - 1)] = e; w.store(wi + 1, std::memory_order_release); }
        busy.clear(std::memory_order_release);
        return room;
    }
    // consumer only: calls f(event) for everything pushed so far, in order; returns how many
    template <class F> uint32_t drain(F&& f) {
        const uint32_t wi = w.load(std::memory_order_acquire);
        uint32_t ri = r.load(std::memory_order_relaxed);
        const uint32_t n = wi - ri;
        for (; ri != wi; ri++) f(q[ri & (N - 1)]);
        r.store(ri, std::memory_order_release);
        return n;
    }
};

}  // namespace vs
