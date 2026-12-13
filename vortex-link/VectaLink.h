// VectaLink: stream stereo audio from one Dream Music Temple app to another on the same iPad, iPhone or Mac,
// while both run standalone (side by side, Stage Manager, or one in the background with audio).
//
// The sender (Vecta Vortex) writes; the receiver (Vektur Sonic) reads. They share a small file in an App Group
// that both apps belong to, mapped into memory: a header and a ring of interleaved left/right float frames.
// One writer, any number of readers, no locks: the writer publishes its position with a release store.
//
// Both apps need the App Group  group.com.dreammusictemple.linkV3  (same developer team) in their entitlements.
// File: <group container>/VectaLink/link.ring
//
// Writer, on the audio thread after rendering each buffer (the open and close happen once, off the audio thread):
//     VectaLinkWriter w; vectalink_writer_open(&w, path, sampleRate);   // at start
//     vectalink_write(&w, left, right, frames);                         // in the render callback: no allocation, no locks
//     vectalink_writer_close(&w);                                        // at shutdown
// Reader: see VSAudioUnit.mm (Vektur Sonic) - it polls every few milliseconds and feeds its own input ring.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/mman.h>
#include <time.h>
#ifdef __cplusplus
#include <atomic>
#define VL_U64 std::atomic<uint64_t>
#define vl_load(p, o) (p)->load(std::memory_order_##o)
#define vl_store(p, v, o) (p)->store((v), std::memory_order_##o)
#else
#include <stdatomic.h>
#define VL_U64 _Atomic uint64_t
#define vl_load(p, o) atomic_load_explicit((p), memory_order_##o)
#define vl_store(p, v, o) atomic_store_explicit((p), (v), memory_order_##o)
#endif

#define VECTALINK_MAGIC 0x4B4E4C56u     /* 'VLNK' */
#define VECTALINK_VERSION 1u
#define VECTALINK_FRAMES 16384u          /* ring length in frames, a power of two: about a third of a second at 48 kHz */

typedef struct {
    uint32_t magic, version, frames, sampleRate;
    VL_U64 written;            /* total frames written since the writer opened */
    VL_U64 beatMs;               /* heartbeat: the writer's clock in milliseconds at the last write */
    uint32_t channels, reserved[9];
} VectaLinkHeader;                       /* 64 bytes, followed by frames * 2 floats (L, R, L, R ...) */

typedef struct { int fd; VectaLinkHeader *h; float *data; size_t bytes; } VectaLinkWriter;
typedef struct { int fd; VectaLinkHeader *h; const float *data; size_t bytes; uint64_t read; } VectaLinkReader;

static inline size_t vectalink_bytes(void) { return sizeof(VectaLinkHeader) + (size_t)VECTALINK_FRAMES * 2 * sizeof(float); }
/* wall-clock milliseconds: deliberately not a boot-time or file-timestamp API, so neither app needs a privacy-manifest reason for it */
static inline uint64_t vectalink_now_ms(void) { struct timespec t; clock_gettime(CLOCK_REALTIME, &t); return (uint64_t)t.tv_sec * 1000u + (uint64_t)t.tv_nsec / 1000000u; }

static inline int vectalink_writer_open(VectaLinkWriter *w, const char *path, uint32_t sampleRate) {
    memset(w, 0, sizeof *w); w->fd = -1;
    const size_t bytes = vectalink_bytes();
    int fd = open(path, O_RDWR | O_CREAT, 0644); if (fd < 0) return -1;
    if (ftruncate(fd, (off_t)bytes) != 0) { close(fd); return -1; }
    void *p = mmap(NULL, bytes, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (p == MAP_FAILED) { close(fd); return -1; }
    w->fd = fd; w->h = (VectaLinkHeader *)p; w->data = (float *)((char *)p + sizeof(VectaLinkHeader)); w->bytes = bytes;
    w->h->magic = VECTALINK_MAGIC; w->h->version = VECTALINK_VERSION; w->h->frames = VECTALINK_FRAMES; w->h->sampleRate = sampleRate; w->h->channels = 2;
    vl_store(&w->h->written, 0, release);
    return 0;
}
static inline void vectalink_write(VectaLinkWriter *w, const float *left, const float *right, uint32_t n) {
    if (!w->h) return;
    uint64_t pos = vl_load(&w->h->written, relaxed);
    for (uint32_t i = 0; i < n; i++, pos++) { const uint32_t k = (uint32_t)(pos & (VECTALINK_FRAMES - 1)) * 2; w->data[k] = left[i]; w->data[k + 1] = right ? right[i] : left[i]; }
    vl_store(&w->h->beatMs, vectalink_now_ms(), relaxed);
    vl_store(&w->h->written, pos, release);
}
static inline void vectalink_writer_close(VectaLinkWriter *w) {
    if (w->h) { vl_store(&w->h->beatMs, 0, relaxed); munmap(w->h, w->bytes); }
    if (w->fd >= 0) close(w->fd);
    memset(w, 0, sizeof *w); w->fd = -1;
}

/* Reader. Returns 0 when open; the file may not exist yet (the sender not started), so call it again later. */
static inline int vectalink_reader_open(VectaLinkReader *r, const char *path) {
    memset(r, 0, sizeof *r); r->fd = -1;
    int fd = open(path, O_RDONLY); if (fd < 0) return -1;
    const off_t size = lseek(fd, 0, SEEK_END);                /* size by seeking, not stat: no file-metadata API */
    if (size < (off_t)vectalink_bytes()) { close(fd); return -1; }
    void *p = mmap(NULL, vectalink_bytes(), PROT_READ, MAP_SHARED, fd, 0);
    if (p == MAP_FAILED) { close(fd); return -1; }
    r->fd = fd; r->h = (VectaLinkHeader *)p; r->data = (const float *)((const char *)p + sizeof(VectaLinkHeader)); r->bytes = vectalink_bytes();
    if (r->h->magic != VECTALINK_MAGIC || r->h->version != VECTALINK_VERSION || r->h->frames != VECTALINK_FRAMES) { munmap(p, r->bytes); close(fd); memset(r, 0, sizeof *r); r->fd = -1; return -1; }
    r->read = vl_load(&r->h->written, acquire);
    return 0;
}
/* true while the writer has written within the last second */
static inline int vectalink_alive(const VectaLinkReader *r) {
    if (!r->h) return 0;
    const uint64_t b = vl_load(&r->h->beatMs, relaxed);
    return b != 0 && vectalink_now_ms() - b < 1000;
}
/* Copies up to max new frames into left/right; returns how many. Skips ahead if it has fallen too far behind. */
static inline uint32_t vectalink_read(VectaLinkReader *r, float *left, float *right, uint32_t max) {
    if (!r->h) return 0;
    const uint64_t w = vl_load(&r->h->written, acquire);
    if (w < r->read) r->read = w;
    if (!left) { if (w - r->read > VECTALINK_FRAMES / 2) r->read = w - 1024; return 0; }                                   /* the writer restarted */
    if (w - r->read > VECTALINK_FRAMES / 2) r->read = w - 1024;     /* too far behind: keep only the newest */
    uint32_t n = (uint32_t)(w - r->read); if (n > max) n = max;
    for (uint32_t i = 0; i < n; i++) { const uint32_t k = (uint32_t)((r->read + i) & (VECTALINK_FRAMES - 1)) * 2; left[i] = r->data[k]; right[i] = r->data[k + 1]; }
    r->read += n;
    return n;
}
static inline void vectalink_reader_close(VectaLinkReader *r) { if (r->h) munmap((void *)r->h, r->bytes); if (r->fd >= 0) close(r->fd); memset(r, 0, sizeof *r); r->fd = -1; }
