// The standalone VectaSonic app: runs the same Audio Unit in-process and shows the same interface,
// so the app is the full synth by itself and also carries the AUv3 extension for hosts.
import AVFoundation
import CoreMIDI
import SwiftUI
import VectaSonicKit

@main
struct VectaSonicApp: App {
    var body: some Scene {
        WindowGroup { SynthView().ignoresSafeArea().preferredColorScheme(.dark).statusBarHidden(true) }
    }
}

final class Standalone {
    static let shared = Standalone()
    let engine = AVAudioEngine()
    private(set) var unit: VSAudioUnit?
    private var node: AVAudioUnit?

    func start(_ ready: @escaping (VSAudioUnit?) -> Void) {
        if let unit = unit { ready(unit); return }
        let desc = VSAudioUnit.componentDescriptionForVectaSonic()
        AUAudioUnit.registerSubclass(VSAudioUnit.self, as: desc, name: "Dream Music Temple: Vektur Sonic (in app)", version: 1)
        AVAudioUnit.instantiate(with: desc, options: []) { node, error in
            DispatchQueue.main.async {
                guard let node = node, let unit = node.auAudioUnit as? VSAudioUnit else { print("VectaSonic could not start:", error?.localizedDescription ?? "unknown error"); ready(nil); return }
                self.node = node
                self.unit = unit
                do {
                    let session = AVAudioSession.sharedInstance()
                    try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
                    try session.setActive(true)
                    self.engine.attach(node)
                    self.engine.connect(node, to: self.engine.mainMixerNode, format: node.outputFormat(forBus: 0))
                    try self.engine.start()
                } catch { print("VectaSonic audio could not start:", error.localizedDescription) }
                // Vecta Vortex, open at the same time, streams its left and right output through this shared App Group
                unit.startLink(withAppGroup: "group.com.dreammusictemple.linkV3")
                unit.inputRequested = { [weak self] in self?.openInput() }
                self.startMIDI()
                ready(unit)
            }
        }
    }

    // MIDI devices (USB, Bluetooth, network) play the standalone app directly; in a host the host sends MIDI instead.
    private var midiClient = MIDIClientRef()
    private var midiPort = MIDIPortRef()
    func startMIDI() {
        guard midiClient == 0 else { return }
        let ok = MIDIClientCreateWithBlock("Vektur Sonic" as CFString, &midiClient) { [weak self] note in
            if note.pointee.messageID == .msgSetupChanged { DispatchQueue.main.async { self?.connectMIDISources() } }
        }
        guard ok == noErr else { return }
        MIDIInputPortCreateWithProtocol(midiClient, "Vektur Sonic input" as CFString, ._1_0, &midiPort) { [weak self] list, _ in self?.receiveMIDI(list) }
        connectMIDISources()
    }
    private func connectMIDISources() {
        guard midiPort != 0 else { return }
        for i in 0..<MIDIGetNumberOfSources() { MIDIPortConnectSource(midiPort, MIDIGetSource(i), nil) }
    }
    // MIDI 1.0 channel messages arrive as Universal MIDI Packets (message type 2); each goes to the Audio Unit as bytes
    private func receiveMIDI(_ list: UnsafePointer<MIDIEventList>) {
        guard let schedule = unit?.scheduleMIDIEventBlock else { return }
        for packet in list.unsafeSequence() {
            let count = Int(packet.pointee.wordCount)
            withUnsafeBytes(of: packet.pointee.words) { raw in
                let words = raw.bindMemory(to: UInt32.self)
                for i in 0..<min(count, words.count) {
                    let w = words[i]
                    guard w >> 28 == 2 else { continue }
                    var bytes: [UInt8] = [UInt8((w >> 16) & 0xFF), UInt8((w >> 8) & 0x7F), UInt8(w & 0x7F)]
                    let kind = bytes[0] & 0xF0
                    let length = (kind == 0xC0 || kind == 0xD0) ? 2 : 3
                    schedule(AUEventSampleTimeImmediate, 0, length, &bytes)
                }
            }
        }
    }

    // The microphone (or an audio interface) is opened only when a layer is set to Audio input, never at launch.
    private var inputOpen = false
    func openInput() {
        guard !inputOpen else { return }
        let go: (Bool) -> Void = { granted in DispatchQueue.main.async { if granted { self.attachInput() } } }
        if #available(iOS 17.0, *) { AVAudioApplication.requestRecordPermission(completionHandler: go) }
        else { AVAudioSession.sharedInstance().requestRecordPermission(go) }
    }
    private func attachInput() {
        guard !inputOpen, let unit = unit else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            engine.stop()
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
            try session.setActive(true)
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { try engine.start(); return }
            input.installTap(onBus: 0, bufferSize: 512, format: format) { buffer, _ in
                guard let data = buffer.floatChannelData else { return }
                let right = buffer.format.channelCount > 1 ? UnsafePointer(data[1]) : nil
                unit.pushInputLeft(data[0], right: right, frames: UInt(buffer.frameLength), sampleRate: buffer.format.sampleRate)
            }
            engine.prepare()
            try engine.start()
            inputOpen = true
        } catch {
            print("VectaSonic could not open audio input:", error.localizedDescription)
            try? engine.start()
        }
    }
}

struct SynthView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> VSViewController {
        let controller = VSViewController()
        Standalone.shared.start { unit in controller.audioUnit = unit }
        return controller
    }
    func updateUIViewController(_ controller: VSViewController, context: Context) {}
}
