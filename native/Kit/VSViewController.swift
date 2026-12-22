// The Vektur Sonic interface: an HTML interface bundled in the app (Kit/Web), shown in a WKWebView and talking to
// the native C++ engine. It is also the extension's principal class: the host asks it for the Audio Unit.
import AudioToolbox
import CoreAudioKit
import UIKit
import WebKit

@objc(VSViewController)
public final class VSViewController: AUViewController, AUAudioUnitFactory, WKScriptMessageHandler, WKNavigationDelegate {
    public var audioUnit: VSAudioUnit? { didSet { DispatchQueue.main.async { self.connect() } } }

    private var webView: WKWebView?
    private var link: CADisplayLink?
    private var pageReady = false
    private var pendingState: String?
    private let shared = UserDefaults(suiteName: "group.com.dreammusictemple.vektursonicV3")
    /// Set by the standalone app before the view loads. The interface then offers Keep screen awake.
    public var isStandalone = false
    /// Standalone app: called when the user turns Keep screen awake on or off.
    public var keepAwakeChanged: ((Bool) -> Void)?
    /// Standalone app: opens a link from the About page (an extension cannot open URLs itself).
    public var openURL: ((URL) -> Void)?
    private var saver = false
    // scope delivery
    private var scopeMask: UInt32 = 0x3FFF                     // channels the current view draws (set by the interface)
    private var inFlight = false                               // a scope delivery the page has not finished yet
    private var skippedWhileBusy = 0
    private var sysTick = 0, lastSys = ""

    // Called by the host (in the extension) to create the Audio Unit.
    public func createAudioUnit(with componentDescription: AudioComponentDescription) throws -> AUAudioUnit {
        let unit = try VSAudioUnit(componentDescription: componentDescription, options: [])
        audioUnit = unit
        return unit
    }

    public override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        preferredContentSize = CGSize(width: 1024, height: 700)

        let config = WKWebViewConfiguration()
        config.userContentController.add(WeakHandler(self), name: "vectasonic")
        // tells the interface whether it runs in the app (which controls screen sleep) or inside a host
        let info = Bundle.main.infoDictionary ?? [:]
        let version = "\(info["CFBundleShortVersionString"] as? String ?? "1.0") (\(info["CFBundleVersion"] as? String ?? "1"))"
        config.userContentController.addUserScript(WKUserScript(source: "window.VS_STANDALONE = \(isStandalone ? "true" : "false"); window.VS_CAN_OPEN = \(isStandalone ? "true" : "false"); window.VS_VERSION = '\(version)';",
                                                                injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        view.addSubview(web)
        webView = web

        let bundle = Bundle(for: VSViewController.self)
        if let page = bundle.url(forResource: "index", withExtension: "html") {
            web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        } else {
            web.loadHTMLString("<body style='background:#000;color:#8f8;font:16px sans-serif;padding:40px'>index.html is missing from the VectaSonicKit bundle. Run native/sync_web.sh and build again.</body>", baseURL: nil)
        }
    }

    public override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        if link == nil {
            let l = CADisplayLink(target: WeakTick(self), selector: #selector(WeakTick.tick))
            setRate(l)
            l.add(to: .main, forMode: .common)
            link = l
        }
    }

    public override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        link?.invalidate()                                       // no scope work while the view is not on screen
        link = nil
        inFlight = false
        if isStandalone { keepAwakeChanged?(false) }          // never keep the screen on for a view that is gone
    }

    private func connect() {
        guard let unit = audioUnit else { return }
        unit.stateRestored = { [weak self] json in self?.restore(json) }
        if let json = unit.interfaceState { restore(json) }
    }

    private func restore(_ json: String) {
        guard pageReady else { pendingState = json; return }
        call("VectaSonicNative.setState", json)
        mergeShared()
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        if let json = pendingState ?? audioUnit?.interfaceState { pendingState = nil; call("VectaSonicNative.setState", json) }
        mergeShared()
    }

    // A message from the page: hand it to the engine and send back any reply.
    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        // user presets and the MIDI map are shared between the app and the extension through the app group
        if body["t"] as? String == "shared" { if let json = body["json"] as? String { shared?.set(json, forKey: "shared") }; return }
        // presets and banks are shared as files: write one to a temporary folder and open the share sheet
        if body["t"] as? String == "shareFile", let name = body["name"] as? String, let text = body["text"] as? String { shareFile(name: name, text: text); return }
        // Global > Power: Battery saver halves the scope's data rate; Keep screen awake goes to the app
        if body["t"] as? String == "power" {
            saver = (body["saver"] as? Bool) == true
            if let l = link { setRate(l) }
            if isStandalone { keepAwakeChanged?((body["awake"] as? Bool) == true) }
            return
        }
        // the channels the current scope view draws (quad: 12, stack: 3 per shown layer, solo: 3, master: 2)
        if body["t"] as? String == "scopeMask" { scopeMask = UInt32(truncatingIfNeeded: (body["m"] as? Int) ?? 0x3FFF) & 0x3FFF; if scopeMask == 0 { scopeMask = 0x3FFF }; return }
        // About: only our own website, privacy policy and support address, opened outside the interface
        if body["t"] as? String == "open", let s = body["url"] as? String, let url = URL(string: s), Self.allowed(url) { openURL?(url); return }
        guard let unit = audioUnit else { return }
        if let reply = unit.handleMessage(body) as? [String: Any] { send("VectaSonicNative.engine", reply) }
    }

    static func allowed(_ url: URL) -> Bool {
        if url.scheme == "mailto" { return url.absoluteString.lowercased().hasPrefix("mailto:dmtcymatics@humanoid.net") }
        return url.scheme == "https" && url.host?.lowercased() == "dreammusictemple.github.io"
    }
    // The interface page never navigates away: our own links open outside it, anything else is ignored.
    public func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        if url?.isFileURL == true || url?.scheme == "about" { decisionHandler(.allow); return }
        if let url = url, navigationAction.navigationType == .linkActivated, Self.allowed(url) { openURL?(url) }
        decisionHandler(.cancel)
    }

    // Up to 60 deliveries a second (30 with Battery saver); every block the audio thread finished is delivered.
    /* Measurement mode, for the simulator check in CI only: launched with -VSMeasure, the app prints the scope's own figures
       (frames, draw time, latency, quality step) with CPU and memory about every 5 seconds. Nothing is stored or sent. */
    static let measuring = ProcessInfo.processInfo.arguments.contains("-VSMeasure")
    private var lastCPU = 0.0, lastWall = 0.0
    private func report(_ unit: VSAudioUnit, _ web: WKWebView) {
        var ru = rusage(); getrusage(RUSAGE_SELF, &ru)
        let cpu = Double(ru.ru_utime.tv_sec + ru.ru_stime.tv_sec) + Double(ru.ru_utime.tv_usec + ru.ru_stime.tv_usec) / 1e6
        let wall = CACurrentMediaTime(), load = lastWall > 0 ? (cpu - lastCPU) / (wall - lastWall) * 100 : 0
        lastCPU = cpu; lastWall = wall
        var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let kr = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        let mb = kr == KERN_SUCCESS ? Double(info.phys_footprint) / 1_048_576 : -1
        let native = String(format: "app cpu %.0f%% (all threads), memory %.0f MB, blocks made %lu delivered %lu, deliveries skipped while page busy %ld, audio buffers skipped %lu",
                            load, mb, unit.scopeMade, unit.scopeDelivered, skippedWhileBusy, unit.renderMisses)
        web.evaluateJavaScript("JSON.stringify(window.__vsStats||{})") { r, _ in
            let line = "[measure] \(native) | page \(r as? String ?? "?")\n"
            // measurement mode only: a file in the app's own Documents folder that CI reads from the simulator
            if let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
                let url = dir.appendingPathComponent("vs-measure.txt")
                if let h = try? FileHandle(forWritingTo: url) { h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close() }
                else { try? Data(line.utf8).write(to: url) }
            }
        }
    }

    private func setRate(_ l: CADisplayLink) {
        l.preferredFrameRateRange = saver ? CAFrameRateRange(minimum: 20, maximum: 30, preferred: 30) : CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
    }

    fileprivate func tick() {
        guard pageReady, let unit = audioUnit, let web = webView else { return }
        // Scope: never queue work behind a delivery the page is still handling. The blocks wait in the ring (stale ones are
        // dropped there), so latency cannot build up when the page is busy.
        if inFlight { skippedWhileBusy += 1 }
        else {
            var n = 0
            if let scope = unit.takeScopeFrames(withMask: scopeMask, count: &n) {
                inFlight = true
                // passed as arguments, not pasted into script text: WebKit does not have to parse a 16 to 65 KB script
                // every frame. The page also draws its frame from here when its own display timer is held back.
                let args: [String: Any] = ["s": scope, "n": n, "m": Int(scopeMask), "b": unit.scopeBeat.isFinite ? unit.scopeBeat : 0,
                                           "p": unit.scopePlaying, "e": unit.scopeExternal, "a": unit.scopeAgeMs, "t": Date().timeIntervalSince1970 * 1000]
                web.callAsyncJavaScript("VectaSonicNative.vizN(s, n, m, b, p, e, a, t)", arguments: args, in: nil, in: .page) { [weak self] _ in self?.inFlight = false }
            } else {
                inFlight = true
                web.callAsyncJavaScript("VectaSonicNative.tick && VectaSonicNative.tick()", arguments: [:], in: nil, in: .page) { [weak self] _ in self?.inFlight = false }
            }
        }
        // Low Power Mode and the thermal state: the interface lowers its drawing cost by itself (checked twice a second)
        sysTick += 1
        if sysTick % 30 == 1 {
            let p = ProcessInfo.processInfo
            let sys = "\(p.isLowPowerModeEnabled ? "true" : "false"),\(p.thermalState.rawValue)"
            if sys != lastSys { lastSys = sys; web.evaluateJavaScript("VectaSonicNative.sys(\(sys))", completionHandler: nil) }
        }
        if Self.measuring && sysTick % 300 == 0 { report(unit, web) }
        for case let event as [String: Any] in unit.takeEvents() {
            guard let kind = event["t"] as? String else { continue }
            switch kind {
            case "cc": web.evaluateJavaScript("VectaSonicNative.cc(\(number(event["n"])),\(number(event["v"])))", completionHandler: nil)
            case "pc": web.evaluateJavaScript("VectaSonicNative.pc(\(number(event["n"])))", completionHandler: nil)
            case "param": web.evaluateJavaScript("VectaSonicNative.param(\(number(event["a"])),\(number(event["v"])))", completionHandler: nil)
            case "tempo": web.evaluateJavaScript("VectaSonicNative.tempo(\(number(event["bpm"])))", completionHandler: nil)
            case "script": send("VectaSonicNative.engine", event)
            case "link": web.evaluateJavaScript("VectaSonicNative.link(\((event["on"] as? Bool) == true ? "true" : "false"))", completionHandler: nil)
            default: break
            }
        }
    }

    private func shareFile(name: String, text: String) {
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:?%*|\"<>")).joined(separator: " ")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe.isEmpty ? "Preset.vectasonic.json" : safe)
        do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let pop = sheet.popoverPresentationController {           // iPad: the sheet points at the middle of the window
            pop.sourceView = view
            pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: url) }
        present(sheet, animated: true)
    }

    private func mergeShared() { if let bank = shared?.string(forKey: "shared") { call("VectaSonicNative.shared", bank) } }

    private func number(_ value: Any?) -> String {
        guard let n = value as? NSNumber, n.doubleValue.isFinite else { return "0" }
        return n.stringValue
    }
    private func send(_ function: String, _ object: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(object), let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("\(function)(\(json))", completionHandler: nil)
    }
    // Passes a string argument safely by encoding it as a JSON string literal.
    private func call(_ function: String, _ text: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: [text]), var json = String(data: data, encoding: .utf8) else { return }
        json.removeFirst(); json.removeLast()
        webView?.evaluateJavaScript("\(function)(\(json))", completionHandler: nil)
    }

    deinit { link?.invalidate() }
}

// WKUserContentController and CADisplayLink keep strong references; these break the cycles.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var owner: VSViewController?
    init(_ owner: VSViewController) { self.owner = owner }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) { owner?.userContentController(c, didReceive: message) }
}
private final class WeakTick: NSObject {
    weak var owner: VSViewController?
    init(_ owner: VSViewController) { self.owner = owner }
    @objc func tick() { owner?.tick() }
}
