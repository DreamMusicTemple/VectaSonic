// Audio Unit tests for Vektur Sonic, run on an iOS Simulator (CI: .github/workflows/native-checks.yml).
// They drive VSAudioUnit the way a host does: allocate, render, automate, save and restore the full state,
// change the sample rate and buffer size, and instantiate it repeatedly. Timings come from the CI Mac's simulator,
// not from a device, and are printed for the record rather than asserted tightly.
import AVFoundation
import AudioToolbox
import XCTest
import VectaSonicKit

final class VSAudioUnitTests: XCTestCase {
    static let NP = 600      // floats in the engine's parameter table

    // ---------- helpers ----------
    private func makeUnit(effect: Bool = false, rate: Double = 48000) throws -> VSAudioUnit {
        let desc = effect ? VSAudioUnit.componentDescriptionForVectaSonicFX() : VSAudioUnit.componentDescriptionForVectaSonic()
        let unit = try VSAudioUnit(componentDescription: desc, options: [])
        if rate != 48000 { try unit.outputBusses[0].setFormat(AVAudioFormat(standardFormatWithSampleRate: rate, channels: 2)!) }
        try unit.allocateRenderResources()
        unit.handleMessage(["t": "all", "buf": defaults(unit).base64EncodedString()])
        return unit
    }
    /// every parameter at its default, as the interface sends it on start
    private func defaults(_ unit: AUAudioUnit) -> Data {
        var v = [Float](repeating: 0, count: Self.NP)
        for p in unit.parameterTree?.allParameters ?? [] where Int(p.address) < Self.NP { v[Int(p.address)] = p.value }
        return v.withUnsafeBufferPointer { Data(buffer: $0) }
    }
    /// a shape for a layer: n points of x, y, z, w
    private func circle(_ n: Int = 128) -> String {
        var f = [Float](repeating: 0, count: n * 4)
        for i in 0..<n { let a = Float(i) / Float(n) * 2 * .pi; f[i * 4] = cos(a) * 0.8; f[i * 4 + 1] = sin(a) * 0.8 }
        return f.withUnsafeBufferPointer { Data(buffer: $0) }.base64EncodedString()
    }
    private func shape(_ unit: VSAudioUnit, layer: Int) { unit.handleMessage(["t": "tab", "l": layer, "n": 128, "buf": circle()]) }

    private var sampleTime: Double = 0
    /// one render call as a host makes it; returns the status and the two channels
    @discardableResult
    private func render(_ unit: AUAudioUnit, _ frames: AVAudioFrameCount = 256, pull: AURenderPullInputBlock? = nil) -> (OSStatus, [Float], [Float]) {
        let buf = AVAudioPCMBuffer(pcmFormat: unit.outputBusses[0].format, frameCapacity: frames)!
        buf.frameLength = frames
        var flags = AudioUnitRenderActionFlags()
        var ts = AudioTimeStamp(); ts.mSampleTime = sampleTime; ts.mFlags = .sampleTimeValid
        let status = unit.renderBlock(&flags, &ts, frames, 0, buf.mutableAudioBufferList, pull)
        sampleTime += Double(frames)
        let n = Int(frames)
        return (status, Array(UnsafeBufferPointer(start: buf.floatChannelData![0], count: n)),
                Array(UnsafeBufferPointer(start: buf.floatChannelData![1], count: n)))
    }
    private func rms(_ unit: AUAudioUnit, buffers: Int, frames: AVAudioFrameCount = 256) -> (Double, Bool) {
        var sum = 0.0, count = 0, finite = true
        for _ in 0..<buffers {
            let (s, l, r) = render(unit, frames)
            XCTAssertEqual(s, noErr)
            for i in 0..<l.count { if !l[i].isFinite || !r[i].isFinite { finite = false }; sum += Double(l[i] * l[i] + r[i] * r[i]); count += 2 }
        }
        return (count > 0 ? (sum / Double(count)).squareRoot() : 0, finite)
    }

    // ---------- tests ----------
    func testRendersSoundWithDefaults() throws {
        let unit = try makeUnit()
        shape(unit, layer: 0)
        let (level, finite) = rms(unit, buffers: 100)
        print("[measure] default patch RMS \(level)")
        XCTAssertTrue(finite, "no NaN or infinity in the output")
        XCTAssertGreaterThan(level, 0.001, "the default patch makes sound once it has a shape")
        XCTAssertEqual(unit.renderMisses, 0)
    }

    func testBufferSizes() throws {
        let unit = try makeUnit()
        shape(unit, layer: 0)
        for frames: AVAudioFrameCount in [1, 15, 64, 128, 333, 512, 1024, 4096] {
            let (s, l, _) = render(unit, frames)
            XCTAssertEqual(s, noErr, "\(frames) frames")
            XCTAssertTrue(l.allSatisfy { $0.isFinite }, "\(frames) frames stay finite")
        }
    }

    func testFullStateRoundTrip() throws {
        let a = try makeUnit()
        shape(a, layer: 0); shape(a, layer: 1)
        a.handleMessage(["t": "p", "a": 101, "v": 220.0])          // L1 frequency
        a.handleMessage(["t": "p", "a": 216, "v": 0.0])            // L2 unmuted
        a.handleMessage(["t": "p", "a": 213, "v": 300.0])          // L2 hue
        let reply = a.handleMessage(["t": "script", "l": 1, "src": "vec2 point(float t) { return vec2(cos(t * 6.2832) * 0.5, sin(t * 18.85) * 0.5); }", "pin": false])
        XCTAssertEqual(reply?["ok"] as? Bool, true, "script compiles")
        a.handleMessage(["t": "state", "json": "{\"view\":\"stack\",\"preset\":\"Test\"}"])
        let before = rms(a, buffers: 60).0

        let saved = a.fullState                                     // what the host writes into its project
        let b = try makeUnit()
        b.fullState = saved                                         // what the host does when it reopens the project
        XCTAssertEqual(b.interfaceState, "{\"view\":\"stack\",\"preset\":\"Test\"}", "interface state restored")
        for (addr, value) in [(101, 220.0), (216, 0.0), (213, 300.0)] {
            XCTAssertEqual(Double(b.parameterTree!.parameter(withAddress: AUParameterAddress(addr))!.value), value, accuracy: 1e-4, "parameter \(addr) restored")
        }
        let after = rms(b, buffers: 60).0
        print("[measure] state round trip RMS before \(before) after \(after)")
        XCTAssertGreaterThan(after, 0.001, "restored unit makes sound without its interface open")
        XCTAssertEqual(after, before, accuracy: max(0.02, before * 0.25), "restored sound is the same patch")
    }

    func testSampleRateChangeKeepsTheSound() throws {
        let unit = try makeUnit()
        shape(unit, layer: 0)
        unit.handleMessage(["t": "p", "a": 101, "v": 330.0])
        XCTAssertGreaterThan(rms(unit, buffers: 40).0, 0.001)
        unit.deallocateRenderResources()
        try unit.outputBusses[0].setFormat(AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)!)
        try unit.allocateRenderResources()
        XCTAssertGreaterThan(rms(unit, buffers: 40).0, 0.001, "sound after 48 -> 44.1 kHz")
        unit.deallocateRenderResources()
        try unit.outputBusses[0].setFormat(AVAudioFormat(standardFormatWithSampleRate: 96000, channels: 2)!)
        try unit.allocateRenderResources()
        XCTAssertGreaterThan(rms(unit, buffers: 40).0, 0.001, "sound after 44.1 -> 96 kHz")
        XCTAssertEqual(Double(unit.parameterTree!.parameter(withAddress: 101)!.value), 330, accuracy: 1e-4, "parameters survive")
    }

    func testHostAutomationReachesEngineAndInterface() throws {
        let unit = try makeUnit()
        shape(unit, layer: 0)
        _ = unit.takeEvents()
        let param = unit.parameterTree!.parameter(withAddress: 114)!   // L1 brightness
        DispatchQueue.global(qos: .userInitiated).sync { param.setValue(0.25, originator: nil) }   // host thread
        render(unit)
        let events = unit.takeEvents().compactMap { $0 as? [String: Any] }
        let p = events.first { ($0["t"] as? String) == "param" && ($0["a"] as? NSNumber)?.intValue == 114 }
        XCTAssertNotNil(p, "the interface hears about host automation")
        XCTAssertEqual((p?["v"] as? NSNumber)?.doubleValue ?? -1, 0.25, accuracy: 1e-5, "the engine has the automated value")
    }

    func testMIDIControllerAndProgramChangeReachTheInterface() throws {
        let unit = try makeUnit()
        _ = unit.takeEvents()
        let midi = unit.scheduleMIDIEventBlock!
        var cc: [UInt8] = [0xB0, 74, 99]; midi(AUEventSampleTimeImmediate, 0, 3, &cc)
        var pc: [UInt8] = [0xC0, 5]; midi(AUEventSampleTimeImmediate, 0, 2, &pc)
        render(unit)
        let events = unit.takeEvents().compactMap { $0 as? [String: Any] }
        XCTAssertTrue(events.contains { ($0["t"] as? String) == "cc" && ($0["n"] as? NSNumber)?.intValue == 74 && ($0["v"] as? NSNumber)?.intValue == 99 })
        XCTAssertTrue(events.contains { ($0["t"] as? String) == "pc" && ($0["n"] as? NSNumber)?.intValue == 5 })
    }

    func testEffectDrawsItsInput() throws {
        let unit = try makeUnit(effect: true)
        XCTAssertEqual(unit.inputBusses.count, 1, "Vektur Sonic FX has an input bus")
        var phase = 0.0
        let pull: AURenderPullInputBlock = { _, _, frames, _, list in
            let abl = UnsafeMutableAudioBufferListPointer(list)
            for i in 0..<Int(frames) {
                let s = Float(sin(phase)) * 0.5, c = Float(cos(phase)) * 0.5; phase += 2 * .pi * 220 / 48000
                if let l = abl[0].mData?.assumingMemoryBound(to: Float.self) { l[i] = s }
                if abl.count > 1, let r = abl[1].mData?.assumingMemoryBound(to: Float.self) { r[i] = c }
            }
            return noErr
        }
        var n = 0, got = 0
        for i in 0..<200 {                            // read the scope as the app does (every few buffers), not once at the end
            XCTAssertEqual(render(unit, 256, pull: pull).0, noErr)
            if i % 3 == 2 { _ = unit.takeScopeFrames(withMask: 0x3FFF, count: &n); got += n }
        }
        XCTAssertGreaterThan(got, 0)
        XCTAssertTrue(unit.scopeExternal, "Input on Auto switches to drawing the incoming signal")
    }

    /* ---------- scope pipeline: what the interface receives ---------- */

    private func scopeBlocks(_ unit: VSAudioUnit, mask: UInt32) -> (Int, Int) {
        var n = 0
        let b64 = unit.takeScopeFrames(withMask: mask, count: &n)
        return (n, b64.flatMap { Data(base64Encoded: $0) }?.count ?? 0)
    }

    /// Reading 60 times a second (the display rate) collects every block the engine made: no part of the signal is lost.
    func testScopeDeliversEveryBlockAtDisplayRate() throws {
        let unit = try makeUnit(); shape(unit, layer: 0)
        var got = 0
        for frame in 0..<180 {                       // 3 seconds of audio, read in 1/60 s steps
            for _ in 0..<(800 / 256 + (frame % 8 < 1 ? 1 : 0)) { render(unit, 256) }
            got += scopeBlocks(unit, mask: 0x3FFF).0
        }
        let made = Int(unit.scopeMade)
        XCTAssertGreaterThan(made, 100)
        XCTAssertEqual(got, made, "every block reached the interface")
        XCTAssertEqual(Int(unit.scopeDelivered), made)
    }

    /// Only the channels the current view draws are sent: 1024 floats (4096 bytes) per channel per block.
    func testScopeMaskSendsOnlyDrawnChannels() throws {
        let unit = try makeUnit(); shape(unit, layer: 0)
        for (mask, chans) in [(UInt32(0x3FFF), 14), (0xFFF, 12), (0x7, 3), (0x3 << 12, 2)] {
            for _ in 0..<8 { render(unit, 256) }     // 2048 frames: two blocks
            let (n, bytes) = scopeBlocks(unit, mask: mask)
            XCTAssertGreaterThan(n, 0)
            XCTAssertEqual(bytes, n * chans * 1024 * 4, "mask \(String(mask, radix: 16))")
        }
    }

    /// When the interface stops reading (hidden, busy), old blocks are not replayed afterwards: at most the newest few are shown.
    func testScopeDropsStaleBlocks() throws {
        let unit = try makeUnit(); shape(unit, layer: 0)
        for _ in 0..<400 { render(unit, 256) }       // about 100 blocks with nobody reading
        XCTAssertEqual(scopeBlocks(unit, mask: 0x7).0, 0, "blocks from the pause are skipped, not replayed late")
        for _ in 0..<4 { render(unit, 256) }
        let n = scopeBlocks(unit, mask: 0x7).0
        XCTAssertGreaterThan(n, 0, "new blocks flow again at once")
        XCTAssertLessThanOrEqual(n, 2)
    }

    /// The age of the newest block when it is collected is measured, so the interface can report audio-to-picture latency.
    func testScopeReportsBlockAge() throws {
        let unit = try makeUnit(); shape(unit, layer: 0)
        var ages: [Double] = []
        for _ in 0..<60 {
            for _ in 0..<4 { render(unit, 256) }
            if scopeBlocks(unit, mask: 0x7).0 > 0 { ages.append(unit.scopeAgeMs) }
        }
        XCTAssertFalse(ages.isEmpty)
        XCTAssertTrue(ages.allSatisfy { $0 >= 0 && $0 < 1000 })
        print("[measure] scope block age at collection, offline render: median \(String(format: "%.3f", ages.sorted()[ages.count / 2])) ms")
    }

    func testRepeatedInstantiation() throws {
        for i in 0..<30 {
            try autoreleasepool {
                let unit = try makeUnit(effect: i % 2 == 1)
                shape(unit, layer: 0)
                for _ in 0..<5 { render(unit) }
                unit.deallocateRenderResources()
            }
        }
    }

    /// Slider storms, script changes and preset loads from the interface while the audio thread renders.
    /// Before 0.14 every overlap of a slider move with a buffer rendered that buffer as silence.
    func testEditsWhileRenderingDoNotSilenceTheAudio() throws {
        let unit = try makeUnit()
        for l in 0..<4 { shape(unit, layer: l); unit.handleMessage(["t": "p", "a": 116 + l * 100, "v": 0.0]) }
        let running = ManagedAtomicFlag(), done = DispatchSemaphore(value: 0), stats = RenderStats()
        nonisolated(unsafe) let unitRef = unit
        running.set(true)
        Thread.detachNewThread {                                    // stands in for the audio thread
            Thread.current.qualityOfService = .userInteractive
            var st = 0.0
            let buf = AVAudioPCMBuffer(pcmFormat: unitRef.outputBusses[0].format, frameCapacity: 128)!
            buf.frameLength = 128
            while running.get() {
                var flags = AudioUnitRenderActionFlags(); var ts = AudioTimeStamp(); ts.mSampleTime = st; ts.mFlags = .sampleTimeValid
                let t0 = DispatchTime.now().uptimeNanoseconds
                _ = unitRef.renderBlock(&flags, &ts, 128, 0, buf.mutableAudioBufferList, nil)
                let dt = DispatchTime.now().uptimeNanoseconds - t0
                stats.add(dt); st += 128
                usleep(500)                                         // leave the lock free most of the time, like a real device
            }
            done.signal()
        }
        let missesBefore = unit.renderMisses
        let script = "vec2 point(float t) { float a = t * 6.2832; return vec2(cos(a * 3.0) * 0.6, sin(a * 2.0) * 0.6); }"
        let start = Date()
        var edits = 0
        for i in 0..<20000 {                                        // a fast two-finger slider drag, many times over
            unit.handleMessage(["t": "p", "a": 101 + (i % 4) * 100, "v": 100.0 + Double(i % 500)])
            unit.handleMessage(["t": "p", "a": 114 + (i % 4) * 100, "v": Double(i % 100) / 100])
            edits += 2
            if i % 400 == 0 { unit.handleMessage(["t": "script", "l": i % 4, "src": script, "pin": false]); edits += 1 }
            if i % 4000 == 0 { unit.handleMessage(["t": "all", "buf": defaults(unit).base64EncodedString()]); edits += 1 }
        }
        let seconds = Date().timeIntervalSince(start)
        running.set(false); done.wait()
        let misses = unit.renderMisses - missesBefore
        let (buffers, total, worst) = stats.read()
        let mean = buffers > 0 ? Double(total) / Double(buffers) / 1000 : 0
        print(String(format: "[measure] %d edits in %.2f s while rendering %d buffers of 128 frames: %d rendered as silence; render mean %.1f µs, worst %.1f µs (budget 2667 µs at 48 kHz)",
                     edits, seconds, buffers, Int(misses), mean, Double(worst) / 1000))
        XCTAssertGreaterThan(buffers, 100)
        XCTAssertLessThanOrEqual(Double(misses), Double(buffers) * 0.005, "fewer than 1 in 200 buffers skipped during a storm of edits")
    }

    /// Render cost of a busy patch: four layers with shapes and a script each, 128-frame buffers.
    func testRenderCost() throws {
        let unit = try makeUnit()
        for l in 0..<4 {
            shape(unit, layer: l); unit.handleMessage(["t": "p", "a": 116 + l * 100, "v": 0.0])
            unit.handleMessage(["t": "script", "l": l, "src": "vec2 point(float t) { float a = t * 6.2832; return vec2(cos(a * 5.0) * 0.6, sin(a * 4.0) * 0.6); }", "pin": false])
        }
        for _ in 0..<200 { render(unit, 128) }
        var perBuffer = Double.infinity                             // best of three rounds: least disturbed by the CI machine
        for _ in 0..<3 {
            let n = 2000, t0 = DispatchTime.now().uptimeNanoseconds
            for _ in 0..<n { render(unit, 128) }
            perBuffer = min(perBuffer, Double(DispatchTime.now().uptimeNanoseconds - t0) / Double(n) / 1000)
        }
        let load = perBuffer / (128.0 / 48000.0 * 1e6) * 100
        print(String(format: "[measure] 4 layers + 4 scripts: %.1f µs per 128-frame buffer = %.1f%% of real time (simulator on the CI Mac, includes test overhead)", perBuffer, load))
        XCTAssertLessThan(load, 50, "comfortably inside real time")
    }
}

/// render timings gathered on the stand-in audio thread
final class RenderStats: @unchecked Sendable {
    private var n = 0, total: UInt64 = 0, worst: UInt64 = 0; private let l = NSLock()
    func add(_ dt: UInt64) { l.lock(); n += 1; total += dt; worst = max(worst, dt); l.unlock() }
    func read() -> (Int, UInt64, UInt64) { l.lock(); defer { l.unlock() }; return (n, total, worst) }
}

/// a tiny thread-safe flag for the render thread in the stress test
final class ManagedAtomicFlag: @unchecked Sendable {
    private var v = false; private let l = NSLock()
    func set(_ x: Bool) { l.lock(); v = x; l.unlock() }
    func get() -> Bool { l.lock(); defer { l.unlock() }; return v }
}
