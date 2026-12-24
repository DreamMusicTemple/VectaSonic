// VectaSonic Audio Unit: AUv3 shell around the C++ engine.
//
// Threads. The engine is touched from two places: the render block (audio thread) and handleMessage: (main thread).
// A single os_unfair_lock guards it. The main thread takes the lock; the audio thread only ever TRIES it and
// renders silence for that one buffer if an edit is in progress, so the audio thread never waits.
// To keep that rare, the lock is held only for short installs:
//  - parameter changes (sliders, host automation) go through a lock-free queue the render thread drains;
//  - scripts are compiled before the lock is taken, and the scripts they replace are freed after it is released;
//  - audio-track memory is allocated and freed outside the lock.
// Every skipped buffer is counted (renderMisses). The render path allocates nothing.

#import "VSAudioUnit.h"
#import <os/lock.h>
#include <atomic>
#include <string>
#include <vector>
#include "../Engine/VSEngine.hpp"
#include "../Engine/VSParamQueue.hpp"
#include "../Engine/VSScopeRing.hpp"
#include "VectaLink.h"

namespace {

// One producer, one consumer, no locks: carries input audio from a non-audio thread (the Vektur Vortex link reader,
// or the microphone tap in the standalone app) to the render thread. 32768 frames, about two thirds of a second at 48 kHz.
struct InputRing {
    static const uint32_t N = 32768;
    float L[N], R[N];
    std::atomic<uint32_t> w { 0 }, r { 0 };
    double pos = 0; float lastL = 0, lastR = 0;          // producer side: linear resampling state
    InputRing() { memset(L, 0, sizeof L); memset(R, 0, sizeof R); }
    // producer: n frames at rate `from`, written at rate `to`
    void push(const float *l, const float *r2, uint32_t n, double from, double to) {
        if (!(from > 0) || !(to > 0)) return;
        const double step = from / to; uint32_t wi = w.load(std::memory_order_relaxed);
        for (uint32_t i = 0; i < n; i++) {
            const float a = l[i], b = r2 ? r2[i] : l[i];
            while (pos < 1.0) { const float f = (float)pos; L[wi & (N - 1)] = lastL + (a - lastL) * f; R[wi & (N - 1)] = lastR + (b - lastR) * f; wi++; pos += step; }
            pos -= 1.0; lastL = a; lastR = b;
        }
        w.store(wi, std::memory_order_release);
    }
    // consumer (render thread): up to n frames into l and r; returns how many
    uint32_t pop(float *l, float *r2, uint32_t n) {
        const uint32_t wi = w.load(std::memory_order_acquire); uint32_t ri = r.load(std::memory_order_relaxed);
        if (wi - ri > N / 2) ri = wi - 2048;               // fallen behind (the two clocks drift): keep the newest
        uint32_t k = wi - ri; if (k > n) k = n;
        for (uint32_t i = 0; i < k; i++) { l[i] = L[(ri + i) & (N - 1)]; r2[i] = R[(ri + i) & (N - 1)]; }
        r.store(ri + k, std::memory_order_release);
        return k;
    }
};

struct Kernel : vs::Host {
    std::unique_ptr<vs::Engine> engine;
    os_unfair_lock lock = OS_UNFAIR_LOCK_INIT;
    vs::ParamQueue<1024> params;                        // interface and host -> audio thread, lock-free
    std::atomic<uint32_t> missed { 0 };                 // buffers rendered as silence because an edit held the lock

    // scope: every finished block (VB points x 14 channels) goes into a ring the interface drains; see VSScopeRing.hpp
    vs::ScopeRing<8, vs::VB * 14> scope;

    // small event mailboxes, audio thread -> main thread
    std::atomic<uint32_t> ccQueue[64];
    std::atomic<uint32_t> ccW { 0 };
    uint32_t ccR = 0;
    std::atomic<uint32_t> paramQueue[256];
    std::atomic<uint32_t> paramW { 0 };
    uint32_t paramR = 0;
    char errText[4][200];
    std::atomic<bool> errFlag[4];
    std::atomic<double> hostTempo { 0 }, scopeBeat { 0 };
    std::atomic<bool> scopePlaying { false };
    bool hostWasMoving = false;

    // input: the host's input bus (Vektur Sonic FX), else the Vektur Vortex link, else the microphone (standalone app)
    InputRing ring[2];                                  // 0: link, 1: microphone
    float inL[4096], inR[4096];
    std::atomic<double> rate { 48000 };
    std::atomic<bool> linkAlive { false }, extOn { false };
    bool isEffect = false;
    // the audio track's samples (the engine only reads them); filled off the render thread, under the lock
    std::vector<float> trackL, trackR; double trackSr = 48000;

    AUHostMusicalContextBlock musicalContext = nil;
    AUHostTransportStateBlock transportState = nil;

    Kernel() { for (auto &f : errFlag) f.store(false); for (auto &q : ccQueue) q.store(0); for (auto &q : paramQueue) q.store(0); memset(errText, 0, sizeof errText); }

    void viz(const float *buf, double beat, bool playing) override {
        extOn.store(engine && engine->extOn, std::memory_order_relaxed);
        scope.push(buf, beat, playing);                   // one copy, no wait; dropped if the interface is not reading
    }
    void scriptError(int layer, const char *message) override {
        if (layer < 0 || layer > 3) return;
        strncpy(errText[layer], message, sizeof errText[layer] - 1);
        errFlag[layer].store(true, std::memory_order_release);
    }

    void midi(const uint8_t *d, int len) {
        if (len < 2) return;
        const uint8_t st = d[0] & 0xF0;
        if (st == 0x90 && len > 2 && d[2] > 0) engine->noteOn(d[1], d[2] / 127.0);
        else if (st == 0x80 || (st == 0x90 && len > 2 && d[2] == 0)) engine->noteOff(d[1]);
        else if (st == 0xB0 && len > 2) {
            if (d[1] == 123 || d[1] == 120) engine->allNotesOff();
            if (d[1] == 1) hostParam(500, d[2] / 127.0f);   // mod wheel: global 500, from 0 to 1
            engine->setCC(d[1], d[2] / 127.0);           // every CC is also a MIDI source for the Mod tab
            const uint32_t w = ccW.load(std::memory_order_relaxed);
            ccQueue[w & 63].store(0x80000000u | ((uint32_t)d[1] << 8) | d[2], std::memory_order_release);
            ccW.store(w + 1, std::memory_order_release);
        }
        else if (st == 0xE0 && len > 2) {   // pitch-bend wheel: global 28, from -1 to 1, over the range set in global 29
            const int v = ((int)(d[2] & 127) << 7 | (d[1] & 127)) - 8192;
            hostParam(28, v / 8192.0f);
        }
        else if (st == 0xD0 && len > 1) engine->setPressure((d[1] & 127) / 127.0);   // channel pressure (aftertouch)
        else if (st == 0xA0 && len > 2) engine->setPressure((d[2] & 127) / 127.0);   // polyphonic pressure: the latest key's
        else if (st == 0xC0 && len > 1) {   // program change: the interface picks a Program chain step or a preset
            const uint32_t w = ccW.load(std::memory_order_relaxed);
            ccQueue[w & 63].store(0xC0000000u | (uint32_t)(d[1] & 127), std::memory_order_release);
            ccW.store(w + 1, std::memory_order_release);
        }
    }
    // under the engine lock (render thread or main thread): apply queued parameter changes in order
    void drainParams() {
        params.drain([this](const vs::ParamEvent &e) {
            engine->setParam(e.a, e.v, e.immediate != 0);
            if (e.notify) {
                const uint32_t w = paramW.load(std::memory_order_relaxed);
                paramQueue[w & 255].store((uint32_t)e.a, std::memory_order_release);
                paramW.store(w + 1, std::memory_order_release);
            }
        });
    }
    void hostParam(AUParameterAddress address, float value) {
        if (address >= vs::NP) return;
        engine->setParam((int)address, value, false);
        const uint32_t w = paramW.load(std::memory_order_relaxed);
        paramQueue[w & 255].store((uint32_t)address, std::memory_order_release);
        paramW.store(w + 1, std::memory_order_release);
    }

    void event(const AURenderEvent *ev) {
        if (ev->head.eventType == AURenderEventMIDI) midi(ev->MIDI.data, ev->MIDI.length);
        else if (ev->head.eventType == AURenderEventParameter || ev->head.eventType == AURenderEventParameterRamp) hostParam(ev->parameter.parameterAddress, ev->parameter.value);
    }

    // Called on the audio thread. The buffer is rendered in slices of at most 64 frames, so that MIDI, host
    // automation and the timeline (lanes, notes, script pins) land within about a millisecond of where they belong.
    void render(AUAudioFrameCount frames, double sampleTime, float *outL, float *outR, const AURenderEvent *events, const float *busL, const float *busR) {
        if (!os_unfair_lock_trylock(&lock)) { missed.fetch_add(1, std::memory_order_relaxed); memset(outL, 0, frames * sizeof(float)); memset(outR, 0, frames * sizeof(float)); return; }
        if (!engine) { os_unfair_lock_unlock(&lock); memset(outL, 0, frames * sizeof(float)); memset(outR, 0, frames * sizeof(float)); return; }
        drainParams();
        double tempo = 0, beatPos = 0; bool haveBeat = false, moving = false;
        if (musicalContext && musicalContext(&tempo, nullptr, nullptr, &beatPos, nullptr, nullptr) && tempo > 0) {
            haveBeat = true;
            if (fabs(tempo - engine->T[1]) > 0.005) engine->setParam(1, fmin(240.0, fmax(40.0, tempo)), true);
            hostTempo.store(tempo, std::memory_order_relaxed);
        }
        if (transportState) {
            AUHostTransportStateFlags flags = 0;
            if (transportState(&flags, nullptr, nullptr, nullptr)) moving = (flags & AUHostTransportStateMoving) != 0;
        }
        // While the host is playing, its position drives the timeline. When it stops, the timeline stops once,
        // and the Play button in the interface is free to run the timeline by itself.
        const bool follow = moving && haveBeat;
        if (!follow && hostWasMoving) engine->hostTransport(false, beatPos);
        hostWasMoving = follow;

        // input for this buffer: the host's input bus when there is one, otherwise whatever the link or the microphone delivered
        const float *srcL = busL, *srcR = busR ? busR : busL;
        if (!srcL && frames <= 4096) {
            for (int q = 0; q < 2 && !srcL; q++) {
                const uint32_t got = ring[q].pop(inL, inR, frames);
                if (got) { for (uint32_t i = got; i < frames; i++) { inL[i] = 0; inR[i] = 0; } srcL = inL; srcR = inR; }
            }
        }
        const AURenderEvent *ev = events;
        AUAudioFrameCount done = 0;
        while (done < frames) {
            const AUAudioFrameCount n = frames - done < 64 ? frames - done : 64;
            const AUEventSampleTime sliceEnd = (AUEventSampleTime)sampleTime + done + n;
            while (ev != nullptr && ev->head.eventSampleTime < sliceEnd) { event(ev); ev = ev->head.next; }
            if (follow) engine->hostTransport(true, beatPos + (double)done / engine->sr * tempo / 60.0);
            engine->process(outL + done, outR + done, (int)n, srcL ? srcL + done : nullptr, srcL ? srcR + done : nullptr);
            done += n;
        }
        for (; ev != nullptr; ev = ev->head.next) event(ev);
        os_unfair_lock_unlock(&lock);
    }
};

std::vector<std::pair<std::string, double>> valuesFrom(id obj) {
    std::vector<std::pair<std::string, double>> out;
    if (![obj isKindOfClass:NSDictionary.class]) return out;
    for (NSString *key in (NSDictionary *)obj) {
        id v = ((NSDictionary *)obj)[key];
        if ([key isKindOfClass:NSString.class] && [v isKindOfClass:NSNumber.class]) out.push_back({ std::string(key.UTF8String), [v doubleValue] });
    }
    return out;
}
std::string stringFrom(id obj) { return [obj isKindOfClass:NSString.class] ? std::string(((NSString *)obj).UTF8String ?: "") : std::string(); }
double numberFrom(id obj, double fallback) { return [obj isKindOfClass:NSNumber.class] ? [obj doubleValue] : fallback; }
bool truthy(id obj) { return [obj isKindOfClass:NSNumber.class] && [obj doubleValue] != 0; }

}  // namespace

@interface VSAudioUnit () {
    Kernel _kernel;
    AUAudioUnitBusArray *_outputBusArray;
    AUAudioUnitBus *_outputBus;
    AUAudioUnitBusArray *_inputBusArray;         // only for Vektur Sonic FX (a music effect): the audio it draws
    AUAudioUnitBus *_inputBus;
    dispatch_source_t _linkTimer;                // reads the Vektur Vortex link (standalone app)
    BOOL _linkWas;
    AVAudioPCMBuffer *_spare;                    // used when the host passes no output memory
    AUParameterTree *_tree;
    NSMutableDictionary<NSString *, NSDictionary *> *_cache;   // latest message of each kind, to rebuild the engine
    NSMutableData *_allParams;                   // 600 floats: the current value of every parameter
    NSMutableData *_ranges;                      // 600 x (min, max, default), so a state saved by an older version is repaired on load
    NSMutableData *_scopeOut;                    // reused for every delivery: no allocation per frame once grown
    double _scopeAgeMs;
    NSUInteger _scopeDelivered;
    double _scopeBeat;
    BOOL _scopePlaying;
    BOOL _applyingFromInterface;
}
@end

@implementation VSAudioUnit

+ (AudioComponentDescription)componentDescriptionForVectaSonic {
    AudioComponentDescription d = {};
    d.componentType = kAudioUnitType_MusicDevice;       // 'aumu'
    d.componentSubType = 'Vsnc';
    d.componentManufacturer = 'DMTp';
    return d;
}

+ (AudioComponentDescription)componentDescriptionForVectaSonicFX {
    AudioComponentDescription d = {};
    d.componentType = kAudioUnitType_MusicEffect;       // 'aumf': takes audio in (and MIDI), draws it
    d.componentSubType = 'Vsfx';
    d.componentManufacturer = 'DMTp';
    return d;
}

- (instancetype)initWithComponentDescription:(AudioComponentDescription)componentDescription options:(AudioComponentInstantiationOptions)options error:(NSError **)outError {
    self = [super initWithComponentDescription:componentDescription options:options error:outError];
    if (!self) return nil;

    AVAudioFormat *format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:48000 channels:2];
    _outputBus = [[AUAudioUnitBus alloc] initWithFormat:format error:outError];
    if (!_outputBus) return nil;
    _outputBus.maximumChannelCount = 2;
    _outputBusArray = [[AUAudioUnitBusArray alloc] initWithAudioUnit:self busType:AUAudioUnitBusTypeOutput busses:@[ _outputBus ]];
    _kernel.isEffect = componentDescription.componentType != kAudioUnitType_MusicDevice;
    if (_kernel.isEffect) {
        _inputBus = [[AUAudioUnitBus alloc] initWithFormat:format error:outError];
        if (!_inputBus) return nil;
        _inputBus.maximumChannelCount = 2;
        _inputBusArray = [[AUAudioUnitBusArray alloc] initWithAudioUnit:self busType:AUAudioUnitBusTypeInput busses:@[ _inputBus ]];
    }
    self.maximumFramesToRender = 4096;

    _cache = [NSMutableDictionary dictionary];
    _allParams = [NSMutableData dataWithLength:vs::NP * sizeof(float)];
    _kernel.engine.reset(new vs::Engine(48000));
    _kernel.engine->host = &_kernel;
    _kernel.engine->budget = 8000000;
    [self buildParameterTree];
    return self;
}

// The parameter tree is fixed: 466 addresses that never change, whatever is loaded (see Resources/params.json).
- (void)buildParameterTree {
    NSURL *url = [[NSBundle bundleForClass:VSAudioUnit.class] URLForResource:@"params" withExtension:@"json"];
    NSData *data = url ? [NSData dataWithContentsOfURL:url] : nil;
    NSArray *list = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
    NSMutableArray<AUParameterNode *> *nodes = [NSMutableArray array];
    float *all = (float *)_allParams.mutableBytes;
    _ranges = [NSMutableData dataWithLength:vs::NP * 3 * sizeof(float)];
    float *rg = (float *)_ranges.mutableBytes;
    for (int a = 0; a < vs::NP; a++) { rg[a * 3] = -INFINITY; rg[a * 3 + 1] = INFINITY; rg[a * 3 + 2] = 0; }
    for (NSDictionary *p in list) {
        if (![p isKindOfClass:NSDictionary.class]) continue;
        AUParameterAddress address = (AUParameterAddress)[p[@"address"] unsignedLongLongValue];
        if (address >= vs::NP) continue;
        NSString *identifier = [[p[@"id"] description] stringByReplacingOccurrencesOfString:@"." withString:@"_"];
        BOOL isBool = [p[@"bool"] boolValue], isStep = [p[@"disc"] boolValue];
        AUParameter *param = [AUParameterTree createParameterWithIdentifier:identifier name:[p[@"name"] description] address:address
                                                                        min:[p[@"min"] floatValue] max:[p[@"max"] floatValue]
                                                                       unit:isBool ? kAudioUnitParameterUnit_Boolean : isStep ? kAudioUnitParameterUnit_Indexed : kAudioUnitParameterUnit_Generic
                                                                   unitName:nil flags:kAudioUnitParameterFlag_IsReadable | kAudioUnitParameterFlag_IsWritable
                                                               valueStrings:nil dependentParameters:nil];
        param.value = [p[@"def"] floatValue];
        all[address] = [p[@"def"] floatValue];
        rg[address * 3] = [p[@"min"] floatValue]; rg[address * 3 + 1] = [p[@"max"] floatValue]; rg[address * 3 + 2] = [p[@"def"] floatValue];
        [nodes addObject:param];
    }
    _tree = [AUParameterTree createTreeWithChildren:nodes];
    self.parameterTree = _tree;

    __unsafe_unretained VSAudioUnit *unit = self;       // the tree is owned by self; no retain cycle
    Kernel *kernel = &_kernel;
    // Called for every change: from the interface (main thread) and from the host (any non-render thread).
    _tree.implementorValueObserver = ^(AUParameter *param, AUValue value) {
        if (param.address >= vs::NP) return;
        if (unit->_applyingFromInterface) return;        // already applied in handleMessage:
        ((float *)unit->_allParams.mutableBytes)[param.address] = value;
        if (kernel->params.push({ (int32_t)param.address, value, 0, 1 })) return;   // the render thread applies it and tells the interface
        os_unfair_lock_lock(&kernel->lock);              // queue full: apply it here
        if (kernel->engine) kernel->engine->setParam((int)param.address, value, false);
        ((float *)unit->_allParams.mutableBytes)[param.address] = value;
        const uint32_t w = kernel->paramW.load(std::memory_order_relaxed);
        kernel->paramQueue[w & 255].store((uint32_t)param.address, std::memory_order_release);
        kernel->paramW.store(w + 1, std::memory_order_release);
        os_unfair_lock_unlock(&kernel->lock);
    };
    _tree.implementorValueProvider = ^AUValue(AUParameter *param) {
        return param.address < vs::NP ? ((const float *)unit->_allParams.bytes)[param.address] : 0;
    };
}

- (AUAudioUnitBusArray *)outputBusses { return _outputBusArray; }
- (AUAudioUnitBusArray *)inputBusses { return _inputBusArray ?: [super inputBusses]; }
- (BOOL)canProcessInPlace { return NO; }
- (BOOL)supportsUserPresets { return YES; }
- (NSArray<NSNumber *> *)channelCapabilities { return _kernel.isEffect ? @[ @2, @2, @1, @2 ] : @[ @0, @2 ]; }
- (BOOL)scopeExternal { return _kernel.extOn.load(std::memory_order_relaxed); }
- (BOOL)linkConnected { return _kernel.linkAlive.load(std::memory_order_relaxed); }
- (NSUInteger)renderMisses { return _kernel.missed.load(std::memory_order_relaxed); }

#pragma mark - Input from Vektur Vortex and the microphone

- (void)pushInputLeft:(const float *)left right:(const float *)right frames:(NSUInteger)frames sampleRate:(double)sampleRate {
    if (!left || frames == 0) return;
    _kernel.ring[1].push(left, right, (uint32_t)frames, sampleRate, _kernel.rate.load(std::memory_order_relaxed));
}

// Standalone only. Polls the shared link file that Vektur Vortex writes (see VectaLink.h) every 5 ms on a background queue.
- (void)startLinkWithAppGroup:(NSString *)group {
    if (_linkTimer) return;
    NSURL *dir = [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:group];
    if (!dir) return;                                    // the App Group is not in this build's entitlements
    NSString *path = [[dir URLByAppendingPathComponent:@"VectaLink/link.ring"] path];
    std::string cpath(path.UTF8String ?: "");
    Kernel *kernel = &_kernel;
    __block VectaLinkReader reader; memset(&reader, 0, sizeof reader); reader.fd = -1;
    __block int retry = 0;
    float *buf = (float *)calloc(8192, sizeof(float));
    dispatch_queue_t q = dispatch_queue_create("com.dreammusictemple.vektursonic.link", dispatch_queue_attr_make_with_qos_class(DISPATCH_QUEUE_SERIAL, QOS_CLASS_USER_INTERACTIVE, 0));
    _linkTimer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, q);
    dispatch_source_set_timer(_linkTimer, dispatch_time(DISPATCH_TIME_NOW, 0), 5 * NSEC_PER_MSEC, 1 * NSEC_PER_MSEC);
    dispatch_source_set_event_handler(_linkTimer, ^{
        if (!reader.h) { if (retry-- > 0) return; retry = 200; if (vectalink_reader_open(&reader, cpath.c_str()) != 0) { kernel->linkAlive.store(false); return; } }
        const bool alive = vectalink_alive(&reader);
        kernel->linkAlive.store(alive, std::memory_order_relaxed);
        if (!alive) { vectalink_read(&reader, nullptr, nullptr, 0); return; }
        const uint32_t n = vectalink_read(&reader, buf, buf + 4096, 4096);
        if (n) kernel->ring[0].push(buf, buf + 4096, n, reader.h->sampleRate, kernel->rate.load(std::memory_order_relaxed));
    });
    dispatch_source_set_cancel_handler(_linkTimer, ^{ vectalink_reader_close(&reader); free(buf); });
    dispatch_resume(_linkTimer);
}

- (void)stopLink { if (_linkTimer) { dispatch_source_cancel(_linkTimer); _linkTimer = nil; } _kernel.linkAlive.store(false); }
- (void)dealloc { [self stopLink]; }

- (BOOL)allocateRenderResourcesAndReturnError:(NSError **)outError {
    if (![super allocateRenderResourcesAndReturnError:outError]) return NO;
    const double rate = _outputBus.format.sampleRate;
    _kernel.rate.store(rate, std::memory_order_relaxed);
    _spare = [[AVAudioPCMBuffer alloc] initWithPCMFormat:_outputBus.format frameCapacity:self.maximumFramesToRender];
    _kernel.musicalContext = self.musicalContextBlock;
    _kernel.transportState = self.transportStateBlock;
    if (!_kernel.engine || _kernel.engine->sr != rate) {
        std::unique_ptr<vs::Engine> fresh(new vs::Engine(rate));
        fresh->host = &_kernel;
        fresh->budget = 8000000;        // native code runs scripts far faster than the browser
        os_unfair_lock_lock(&_kernel.lock);
        _kernel.engine.swap(fresh);
        os_unfair_lock_unlock(&_kernel.lock);
        [self replayCache];
    }
    return YES;
}

- (void)deallocateRenderResources {
    _kernel.musicalContext = nil;
    _kernel.transportState = nil;
    [super deallocateRenderResources];
}

- (AUInternalRenderBlock)internalRenderBlock {
    Kernel *kernel = &_kernel;                           // captured by pointer: no Objective-C in the render block
    AVAudioPCMBuffer *__strong *spare = &_spare;          // address of the ivar; the block captures only this C pointer
    return ^AUAudioUnitStatus(AudioUnitRenderActionFlags *actionFlags, const AudioTimeStamp *timestamp, AVAudioFrameCount frameCount,
                              NSInteger outputBusNumber, AudioBufferList *outputData, const AURenderEvent *realtimeEventListHead, AURenderPullInputBlock pullInputBlock) {
        if (outputData->mNumberBuffers < 1) return kAudioUnitErr_FormatNotSupported;
        __unsafe_unretained AVAudioPCMBuffer *own = *spare;   // no retain/release on the render thread
        float *left = (float *)outputData->mBuffers[0].mData;
        float *right = outputData->mNumberBuffers > 1 ? (float *)outputData->mBuffers[1].mData : nullptr;
        if (!left) {
            if (!own || frameCount > own.frameCapacity) return kAudioUnitErr_TooManyFramesToProcess;
            left = own.floatChannelData[0]; outputData->mBuffers[0].mData = left;
        }
        if (outputData->mNumberBuffers > 1 && !right) {
            if (!own || frameCount > own.frameCapacity) return kAudioUnitErr_TooManyFramesToProcess;
            right = own.floatChannelData[1]; outputData->mBuffers[1].mData = right;
        }
        float scratch[4096];
        if (!right) { if (frameCount > 4096) return kAudioUnitErr_TooManyFramesToProcess; right = scratch; }
        // Vektur Sonic FX: pull the audio coming in from the host (for example Vektur Vortex before it in AUM)
        const float *busL = nullptr, *busR = nullptr;
        if (kernel->isEffect && pullInputBlock && frameCount <= 4096) {
            struct { AudioBufferList list; AudioBuffer second; } in;
            in.list.mNumberBuffers = 2;
            in.list.mBuffers[0].mNumberChannels = 1; in.list.mBuffers[0].mDataByteSize = frameCount * sizeof(float); in.list.mBuffers[0].mData = kernel->inL;
            in.second.mNumberChannels = 1; in.second.mDataByteSize = frameCount * sizeof(float); in.second.mData = kernel->inR;
            AudioUnitRenderActionFlags pullFlags = 0;
            if (pullInputBlock(&pullFlags, timestamp, frameCount, 0, &in.list) == noErr && in.list.mBuffers[0].mData) {
                busL = (const float *)in.list.mBuffers[0].mData;
                busR = in.list.mNumberBuffers > 1 && in.list.mBuffers[1].mData ? (const float *)in.list.mBuffers[1].mData : busL;
            }
        }
        kernel->render(frameCount, timestamp ? timestamp->mSampleTime : 0, left, right, realtimeEventListHead, busL, busR);
        return noErr;
    };
}

#pragma mark - Messages from the interface

- (void)remember:(NSDictionary *)m key:(NSString *)key { _cache[key] = m; }

// Rebuild the engine's contents from the remembered messages (after a sample-rate change or a restored state).
- (void)replayCache {
    NSMutableDictionary *all = [@{ @"t": @"all", @"buf": [_allParams base64EncodedStringWithOptions:0] } mutableCopy];
    [self apply:all remember:NO];
    NSArray<NSString *> *order = @[ @"tab", @"in", @"scr", @"stk", @"pins" ];
    for (int l = 0; l < vs::NL; l++) for (NSString *kind in order) {
        NSDictionary *m = _cache[[NSString stringWithFormat:@"%@%d", kind, l]];
        if (m) [self apply:m remember:NO];
    }
    for (int i = 0; i < vs::NMOD; i++) { NSDictionary *m = _cache[[NSString stringWithFormat:@"lfo%d", i]]; if (m) [self apply:m remember:NO]; }
    for (int l = 0; l < vs::NL; l++) for (int k = 0; k < 4; k++) { NSDictionary *m = _cache[[NSString stringWithFormat:@"xs%d_%d", l, k]]; if (m) [self apply:m remember:NO]; }
    for (int l = 0; l < vs::NL; l++) for (int s = 0; s < 8; s++) { NSDictionary *m = _cache[[NSString stringWithFormat:@"grid%d_%d", l, s]]; if (m) [self apply:m remember:NO]; }
    // the audio track stays in the kernel; a new engine (after a sample-rate change) just points at it again
    os_unfair_lock_lock(&_kernel.lock);
    if (_kernel.engine && !_kernel.trackL.empty()) _kernel.engine->setTrack(_kernel.trackL.data(), _kernel.trackR.data(), (long long)_kernel.trackL.size(), _kernel.trackSr);
    os_unfair_lock_unlock(&_kernel.lock);
    if (_cache[@"cam"]) [self apply:_cache[@"cam"] remember:NO];
    if (_cache[@"song"]) [self apply:_cache[@"song"] remember:NO];
}

- (NSDictionary *)handleMessage:(NSDictionary *)message { return [self apply:message remember:YES]; }

- (NSDictionary *)apply:(NSDictionary *)m remember:(BOOL)remember {
    NSString *t = m[@"t"];
    if (![t isKindOfClass:NSString.class]) return nil;
    if ([t isEqualToString:@"state"]) { if ([m[@"json"] isKindOfClass:NSString.class]) _interfaceState = [m[@"json"] copy]; return nil; }

    const int l = (int)numberFrom(m[@"l"], -1);
    const BOOL layerOK = l >= 0 && l < vs::NL;
    NSDictionary *reply = nil;
    NSData *buffer = [m[@"buf"] isKindOfClass:NSString.class] ? [[NSData alloc] initWithBase64EncodedString:m[@"buf"] options:0] : nil;
    AUParameter *touched = nil; float touchedValue = 0;

    // A slider or knob: straight to the lock-free queue, no lock at all.
    if ([t isEqualToString:@"p"]) {
        const int a = (int)numberFrom(m[@"a"], -1); const float v = (float)numberFrom(m[@"v"], 0);
        if (a < 0 || a >= vs::NP) return nil;
        ((float *)_allParams.mutableBytes)[a] = v;
        if (!_kernel.params.push({ a, v, (uint8_t)(truthy(m[@"i"]) ? 1 : 0), 0 })) {
            os_unfair_lock_lock(&_kernel.lock);
            if (_kernel.engine) { _kernel.drainParams(); _kernel.engine->setParam(a, v, truthy(m[@"i"])); }
            os_unfair_lock_unlock(&_kernel.lock);
        }
        touched = [_tree parameterWithAddress:a];
        if (touched) { _applyingFromInterface = YES; [touched setValue:v originator:nil]; _applyingFromInterface = NO; }
        return nil;
    }

    // Slow work before the lock: compile scripts, allocate audio-track memory. Replaced scripts and freed track
    // memory end up in `trash` / the swapped vectors and are released when this method returns, after the unlock.
    vs::Engine::Trash trash; trash.reserve(32);
    vs::Engine::Compiled compiled; vs::Engine::CompiledStack compiledStack; vs::Engine::CompiledCam compiledCam; std::vector<vs::Pin> compiledPins;
    if ([t isEqualToString:@"script"] && layerOK) compiled = vs::Engine::compile(stringFrom(m[@"src"]));
    else if ([t isEqualToString:@"cam"]) compiledCam = vs::Engine::compileCam(stringFrom(m[@"src"]));
    else if ([t isEqualToString:@"stack"] && layerOK) {
        std::vector<vs::StackItem> items;
        if ([m[@"items"] isKindOfClass:NSArray.class]) for (id it in (NSArray *)m[@"items"]) {
            if (![it isKindOfClass:NSDictionary.class]) continue;
            vs::StackItem s; s.src = stringFrom(it[@"src"]); s.vals = valuesFrom(it[@"vals"]); items.push_back(s);
        }
        compiledStack = vs::Engine::compileStack(items);
    } else if ([t isEqualToString:@"pins"] && layerOK) {
        std::vector<vs::PinSource> list;
        if ([m[@"pins"] isKindOfClass:NSArray.class]) for (id q in (NSArray *)m[@"pins"]) {
            if (![q isKindOfClass:NSDictionary.class]) continue;
            vs::PinSource ps; ps.t = numberFrom(q[@"t"], -1); ps.e = numberFrom(q[@"e"], -1); ps.src = stringFrom(q[@"src"]); ps.vals = valuesFrom(q[@"vals"]); list.push_back(std::move(ps));
        }
        compiledPins = vs::Engine::compilePins(list);
    }
    std::vector<float> trackSwapL, trackSwapR; double trackRate = 48000;
    if ([t isEqualToString:@"trackBegin"]) {
        // an audio track of up to 8 minutes; the samples follow in trackPart messages
        trackRate = numberFrom(m[@"sr"], 48000);
        const long long n = std::max(0LL, std::min((long long)numberFrom(m[@"n"], 0), (long long)(trackRate * 60 * 8)));
        trackSwapL.assign((size_t)n, 0.f); trackSwapR.assign((size_t)n, 0.f);
    }

    os_unfair_lock_lock(&_kernel.lock);
    vs::Engine *e = _kernel.engine.get();
    if (e) {
        if ([t isEqualToString:@"all"]) {
            _kernel.drainParams();                       // older slider moves must not land on top of the new values
            if (buffer.length >= vs::NP * sizeof(float)) { e->setAll((const float *)buffer.bytes, vs::NP); memcpy(_allParams.mutableBytes, buffer.bytes, vs::NP * sizeof(float)); }
        } else if ([t isEqualToString:@"tab"] && layerOK) {
            const int n = (int)numberFrom(m[@"n"], 0);
            if (n >= 0 && n <= vs::MAXN && buffer.length >= (NSUInteger)n * 4 * sizeof(float)) e->setTable(l, (const float *)buffer.bytes, n);
            if (remember) { [self remember:m key:[NSString stringWithFormat:@"tab%d", l]]; [_cache removeObjectForKey:[NSString stringWithFormat:@"in%d", l]]; }
        } else if ([t isEqualToString:@"trackBegin"]) {
            _kernel.trackL.swap(trackSwapL); _kernel.trackR.swap(trackSwapR); _kernel.trackSr = trackRate;   // old track freed after the unlock
            const long long n = (long long)_kernel.trackL.size();
            e->setTrack(n ? _kernel.trackL.data() : nullptr, n ? _kernel.trackR.data() : nullptr, n, trackRate);
        } else if ([t isEqualToString:@"trackPart"]) {
            // buf: k frames of left, then k frames of right
            const long long off = (long long)numberFrom(m[@"off"], 0), k = (long long)(buffer.length / sizeof(float) / 2), have = (long long)_kernel.trackL.size();
            const float *f = (const float *)buffer.bytes;
            for (long long q = 0; q < k && off + q < have && off >= 0; q++) { _kernel.trackL[(size_t)(off + q)] = f[q]; _kernel.trackR[(size_t)(off + q)] = f[k + q]; }
        } else if ([t isEqualToString:@"trackClear"]) {
            e->setTrack(nullptr, nullptr, 0, 48000);
            _kernel.trackL.swap(trackSwapL); _kernel.trackR.swap(trackSwapR);                                  // freed after the unlock
        } else if ([t isEqualToString:@"grid"] && layerOK) {
            // Grid position squares for one effect slot
            const int s = (int)numberFrom(m[@"s"], -1); std::vector<int> sq;
            if ([m[@"sq"] isKindOfClass:NSArray.class]) for (id v in (NSArray *)m[@"sq"]) if ([v isKindOfClass:NSNumber.class] && sq.size() < 64) sq.push_back([(NSNumber *)v intValue]);
            if (s >= 0 && s < 8) e->setGrid(l, s, sq);
            if (remember) [self remember:m key:[NSString stringWithFormat:@"grid%d_%d", l, s]];
        } else if ([t isEqualToString:@"xshape"] && layerOK) {
            // a shape added to the layer, read by scripts with shape(k, t)
            const int k = (int)numberFrom(m[@"k"], -1), n = (int)numberFrom(m[@"n"], 0);
            if (k >= 0 && k < 4 && n >= 0 && n <= vs::MAXN && (n == 0 || buffer.length >= (NSUInteger)n * 4 * sizeof(float))) e->setShape(l, k, n ? (const float *)buffer.bytes : nullptr, n);
            if (remember) [self remember:m key:[NSString stringWithFormat:@"xs%d_%d", l, k]];
        } else if ([t isEqualToString:@"cam"]) {
            // the camera script (Global > Camera); parameters 10 to 20 switch it on and steer it
            const std::string err = e->installCam(std::move(compiledCam), trash);
            reply = err.empty() ? @{ @"t": @"cam", @"ok": @YES } : @{ @"t": @"cam", @"ok": @NO, @"err": @(err.c_str()) };
            if (remember) [self remember:m key:@"cam"];
        } else if ([t isEqualToString:@"input"] && layerOK) {
            e->setInput(l);
            if (remember) [self remember:m key:[NSString stringWithFormat:@"in%d", l]];
            // the standalone app opens the microphone only now, when a layer first asks for audio input
            void (^want)(void) = self.inputRequested;
            if (want) dispatch_async(dispatch_get_main_queue(), want);
        } else if ([t isEqualToString:@"mic"]) {
            // Audio react or a layer's React needs the input: the standalone app opens the microphone (no layer changes)
            void (^want)(void) = self.inputRequested;
            if (want) dispatch_async(dispatch_get_main_queue(), want);
        } else if ([t isEqualToString:@"noscript"] && layerOK) {
            e->noScript(l);
            if (remember) [self remember:m key:[NSString stringWithFormat:@"scr%d", l]];
        } else if ([t isEqualToString:@"script"] && layerOK) {
            const BOOL pin = truthy(m[@"pin"]);
            vs::ScriptResult r = e->installScript(l, std::move(compiled), pin, valuesFrom(m[@"vals"]), trash);
            if (r.ok) {
                NSMutableArray *sliders = [NSMutableArray array];
                for (const vs::Slider &s : r.sliders) [sliders addObject:@{ @"name": @(s.name.c_str()), @"min": @(s.min), @"max": @(s.max), @"def": @(s.def), @"kind": @(s.kind) }];
                reply = @{ @"t": @"script", @"l": @(l), @"ok": @YES, @"pin": @(pin), @"kind": r.gen ? @"gen" : @"mod", @"sliders": sliders };
            } else reply = @{ @"t": @"script", @"l": @(l), @"ok": @NO, @"pin": @(pin), @"err": @(r.err.c_str()) };
            if (remember && !pin) [self remember:m key:[NSString stringWithFormat:@"scr%d", l]];
        } else if ([t isEqualToString:@"pinvals"] && layerOK) {
            e->setPinVals(l, valuesFrom(m[@"vals"]));
        } else if ([t isEqualToString:@"stack"] && layerOK) {
            std::vector<vs::StackError> errs = e->installStack(l, std::move(compiledStack), [m[@"mode"] isEqual:@"seq"], numberFrom(m[@"beats"], 4), trash);
            NSMutableArray *list = [NSMutableArray array];
            for (const vs::StackError &x : errs) [list addObject:@{ @"i": @(x.i), @"err": @(x.err.c_str()) }];
            reply = @{ @"t": @"stack", @"l": @(l), @"errs": list };
            if (remember) [self remember:m key:[NSString stringWithFormat:@"stk%d", l]];
        } else if ([t isEqualToString:@"stackvals"] && layerOK) {
            e->stackVals(l, (int)numberFrom(m[@"i"], -1), valuesFrom(m[@"vals"]));
        } else if ([t isEqualToString:@"song"]) {
            vs::Song sg; sg.bars = (int)numberFrom(m[@"bars"], 16); sg.loopOn = truthy(m[@"loopOn"]); sg.loopA = numberFrom(m[@"loopA"], 0); sg.loopB = numberFrom(m[@"loopB"], 4);
            if ([m[@"lanes"] isKindOfClass:NSArray.class]) for (id ln in (NSArray *)m[@"lanes"]) {
                if (![ln isKindOfClass:NSDictionary.class] || ![ln[@"keys"] isKindOfClass:NSArray.class]) continue;
                vs::Lane lane; lane.a = (int)numberFrom(ln[@"a"], -1); lane.i = (int)numberFrom(ln[@"i"], 0);
                for (id k in (NSArray *)ln[@"keys"]) lane.keys.push_back(numberFrom(k, 0));
                sg.lanes.push_back(std::move(lane));
            }
            if ([m[@"notes"] isKindOfClass:NSArray.class]) { int li = 0; for (id list in (NSArray *)m[@"notes"]) { if (li >= vs::NL) break; if ([list isKindOfClass:NSArray.class]) for (id k in (NSArray *)list) sg.notes[li].push_back(numberFrom(k, 0)); li++; } }
            e->setSong(std::move(sg));
            if (remember) [self remember:m key:@"song"];
        } else if ([t isEqualToString:@"pins"] && layerOK) {
            e->installPins(l, std::move(compiledPins), trash);
            if (remember) [self remember:m key:[NSString stringWithFormat:@"pins%d", l]];
        } else if ([t isEqualToString:@"play"]) {
            e->play(truthy(m[@"on"]), numberFrom(m[@"pos"], 0));
        } else if ([t isEqualToString:@"beat"]) {
            e->setBeat(numberFrom(m[@"v"], 0));
        } else if ([t isEqualToString:@"lnote"] && layerOK) {
            e->layerNote(l, truthy(m[@"on"]), numberFrom(m[@"n"], 60));
        } else if ([t isEqualToString:@"lseq"] && layerOK) {
            e->layerSeq(l, truthy(m[@"on"]));
        } else if ([t isEqualToString:@"note"]) {
            if (truthy(m[@"on"])) e->noteOn(numberFrom(m[@"n"], 60), m[@"v"] ? numberFrom(m[@"v"], 1) : 1); else e->noteOff(numberFrom(m[@"n"], 60));
        } else if ([t isEqualToString:@"allNotesOff"]) {
            e->allNotesOff();
        } else if ([t isEqualToString:@"env"]) {
            e->setMouse(numberFrom(m[@"x"], 0), numberFrom(m[@"y"], 0));
        } else if ([t isEqualToString:@"lfo"]) {
            const int i = (int)numberFrom(m[@"i"], -1);
            vs::Lfo q; q.on = truthy(m[@"on"]); q.shape = (int)numberFrom(m[@"shape"], 0); q.bi = m[@"bi"] ? truthy(m[@"bi"]) : (i < 8 ? 1 : 0); q.sync = truthy(m[@"sync"]);
            q.hz = numberFrom(m[@"hz"], 1); q.beats = numberFrom(m[@"beats"], 4);
            q.inv = truthy(m[@"inv"]); q.reset = truthy(m[@"reset"]); q.phase0 = numberFrom(m[@"phase"], 0); q.fine = numberFrom(m[@"fine"], 0); q.kt = numberFrom(m[@"kt"], 0);
            q.gain = numberFrom(m[@"gain"], 1); q.rgain = numberFrom(m[@"rgain"], 0); q.env = truthy(m[@"env"]); q.dly = numberFrom(m[@"dly"], 0); q.att = numberFrom(m[@"att"], 0.01);
            q.dec = numberFrom(m[@"dec"], 0.3); q.sus = numberFrom(m[@"sus"], 1); q.rel = numberFrom(m[@"rel"], 0.3); q.curve = (int)numberFrom(m[@"curve"], 0);
            q.hp = numberFrom(m[@"hp"], 0); q.lp = numberFrom(m[@"lp"], 0); q.len = numberFrom(m[@"len"], 4); q.loop = m[@"loop"] ? truthy(m[@"loop"]) : 1;
            if ([m[@"pts"] isKindOfClass:NSArray.class]) for (id pt in (NSArray *)m[@"pts"]) {
                if (![pt isKindOfClass:NSArray.class] || [(NSArray *)pt count] < 2 || q.np >= 16) continue;
                q.px[q.np] = numberFrom(((NSArray *)pt)[0], 0); q.py[q.np] = numberFrom(((NSArray *)pt)[1], 0); q.np++;
            }
            q.src = (int)numberFrom(m[@"src"], 0); q.ccn = (int)numberFrom(m[@"cc"], 1); q.smooth = numberFrom(m[@"smooth"], 0); q.amp = numberFrom(m[@"amp"], 1); q.dc = numberFrom(m[@"dc"], 0);
            if ([m[@"dests"] isKindOfClass:NSArray.class]) for (id d in (NSArray *)m[@"dests"]) {
                if (![d isKindOfClass:NSDictionary.class] || q.nd >= 8) continue;
                vs::LfoDest &o = q.dests[q.nd++];
                o.a = (int)numberFrom(d[@"a"], -1); o.amt = numberFrom(d[@"amt"], 0); o.min = numberFrom(d[@"min"], 0); o.max = numberFrom(d[@"max"], 1);
                o.log = truthy(d[@"log"]); o.pow = numberFrom(d[@"pow"], 0); o.disc = truthy(d[@"disc"]);
            }
            if (i >= 0 && i < vs::NMOD) { e->setLfo(i, q); if (remember) [self remember:m key:[NSString stringWithFormat:@"lfo%d", i]]; }
        }
    }
    os_unfair_lock_unlock(&_kernel.lock);
    (void)touched; (void)touchedValue;
    return reply;                                        // trash and swapped track memory are released here, after the unlock
}

#pragma mark - Audio thread to interface

- (double)scopeBeat { return _scopeBeat; }
- (BOOL)scopePlaying { return _scopePlaying; }

- (NSString *)takeScopeFramesWithMask:(uint32_t)mask count:(NSInteger *)count {
    // every block not yet shown, at most 4 blocks (85 ms) old, with only the channels the current view draws
    mask &= 0x3FFFu; if (!mask) mask = 0x3FFFu;
    int ch[14], nc = 0; for (int i = 0; i < 14; i++) if (mask & (1u << i)) ch[nc++] = i;
    if (!_scopeOut) _scopeOut = [NSMutableData dataWithCapacity:sizeof(float) * vs::VB * 14 * 8];
    _scopeOut.length = 0;
    NSMutableData *out = _scopeOut; int64_t newestNs = 0; double beat = _scopeBeat; BOOL playing = _scopePlaying;
    const uint32_t n = _kernel.scope.pop([&](const decltype(_kernel.scope)::Block &b) {
        for (int k = 0; k < nc; k++) [out appendBytes:b.data + ch[k] * vs::VB length:sizeof(float) * vs::VB];
        beat = b.beat; playing = b.playing; newestNs = b.madeNs;
    });
    if (count) *count = n;
    if (!n) return nil;
    _scopeBeat = beat; _scopePlaying = playing;
    _scopeAgeMs = (double)(decltype(_kernel.scope)::nowNs() - newestNs) / 1e6;
    _scopeDelivered += n;
    return [out base64EncodedStringWithOptions:0];
}
- (double)scopeAgeMs { return _scopeAgeMs; }
- (NSUInteger)scopeDelivered { return _scopeDelivered; }
- (NSUInteger)scopeMade { return (NSUInteger)_kernel.scope.made.load(std::memory_order_relaxed); }

- (NSArray<NSDictionary *> *)takeEvents {
    NSMutableArray *out = [NSMutableArray array];
    const BOOL linked = _kernel.linkAlive.load(std::memory_order_relaxed);
    if (linked != _linkWas) { _linkWas = linked; [out addObject:@{ @"t": @"link", @"on": @(linked) }]; }
    uint32_t w = _kernel.ccW.load(std::memory_order_acquire);
    if (w - _kernel.ccR > 64) _kernel.ccR = w - 64;
    for (; _kernel.ccR != w; _kernel.ccR++) {
        const uint32_t v = _kernel.ccQueue[_kernel.ccR & 63].load(std::memory_order_acquire);
        if ((v & 0xC0000000u) == 0xC0000000u) [out addObject:@{ @"t": @"pc", @"n": @(v & 127) }];
        else if (v & 0x80000000u) [out addObject:@{ @"t": @"cc", @"n": @((v >> 8) & 127), @"v": @(v & 127) }];
    }
    w = _kernel.paramW.load(std::memory_order_acquire);
    if (w - _kernel.paramR > 256) _kernel.paramR = w - 256;
    NSMutableSet<NSNumber *> *seen = [NSMutableSet set];
    for (; _kernel.paramR != w; _kernel.paramR++) [seen addObject:@(_kernel.paramQueue[_kernel.paramR & 255].load(std::memory_order_acquire))];
    if (seen.count) {
        std::vector<std::pair<uint32_t, float>> vals; vals.reserve(seen.count);
        for (NSNumber *a in seen) if (a.unsignedIntValue < vs::NP) vals.push_back({ a.unsignedIntValue, 0.f });
        os_unfair_lock_lock(&_kernel.lock);              // one short lock for all of them
        if (_kernel.engine) for (auto &p : vals) p.second = _kernel.engine->T[p.first];
        os_unfair_lock_unlock(&_kernel.lock);
        for (auto &p : vals) { ((float *)_allParams.mutableBytes)[p.first] = p.second; [out addObject:@{ @"t": @"param", @"a": @(p.first), @"v": @(p.second) }]; }
    }
    for (int l = 0; l < 4; l++) if (_kernel.errFlag[l].exchange(false)) {
        NSString *text = [NSString stringWithUTF8String:_kernel.errText[l]] ?: @"script error";
        [out addObject:@{ @"t": @"script", @"l": @(l), @"ok": @NO, @"err": [@"While running: " stringByAppendingString:text] }];
    }
    const double tempo = _kernel.hostTempo.load(std::memory_order_relaxed);
    if (tempo > 0) [out addObject:@{ @"t": @"tempo", @"bpm": @(tempo) }];
    return out;
}

#pragma mark - State the host saves with its project

- (NSDictionary<NSString *, id> *)fullState {
    NSMutableDictionary *state = [[super fullState] mutableCopy] ?: [NSMutableDictionary dictionary];
    NSMutableDictionary *own = [NSMutableDictionary dictionary];
    if (_interfaceState) own[@"interface"] = _interfaceState;
    own[@"params"] = [_allParams copy];
    own[@"messages"] = [_cache copy];
    state[@"vectasonic"] = own;
    return state;
}

- (void)setFullState:(NSDictionary<NSString *, id> *)fullState {
    [super setFullState:fullState];
    NSDictionary *own = fullState[@"vectasonic"];
    if (![own isKindOfClass:NSDictionary.class]) return;
    NSData *params = own[@"params"];
    if ([params isKindOfClass:NSData.class] && params.length >= vs::NP * sizeof(float)) {
        memcpy(_allParams.mutableBytes, params.bytes, vs::NP * sizeof(float));
        // a project saved by an older version has 0 where newer settings now live (Master rate, Harmonic, Clip level...): use their defaults
        float *all = (float *)_allParams.mutableBytes; const float *rg = (const float *)_ranges.bytes;
        if (rg) for (int a = 0; a < vs::NP; a++) if (!std::isfinite(all[a]) || all[a] < rg[a * 3] || all[a] > rg[a * 3 + 1]) all[a] = rg[a * 3 + 2];
    }
    if ([own[@"messages"] isKindOfClass:NSDictionary.class]) _cache = [own[@"messages"] mutableCopy];
    [self replayCache];
    NSString *json = own[@"interface"];
    if ([json isKindOfClass:NSString.class]) {
        _interfaceState = [json copy];
        void (^restored)(NSString *) = self.stateRestored;
        if (restored) dispatch_async(dispatch_get_main_queue(), ^{ restored(json); });
    }
}

@end
