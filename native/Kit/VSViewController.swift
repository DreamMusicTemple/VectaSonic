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
    private var saver = false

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
        config.userContentController.addUserScript(WKUserScript(source: "window.VS_STANDALONE = \(isStandalone ? "true" : "false");",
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
            l.preferredFramesPerSecond = saver ? 15 : 30
            l.add(to: .main, forMode: .common)
            link = l
        }
    }

    public override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        link?.invalidate()
        link = nil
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
            link?.preferredFramesPerSecond = saver ? 15 : 30
            if isStandalone { keepAwakeChanged?((body["awake"] as? Bool) == true) }
            return
        }
        guard let unit = audioUnit else { return }
        if let reply = unit.handleMessage(body) as? [String: Any] { send("VectaSonicNative.engine", reply) }
    }

    fileprivate func tick() {
        guard pageReady, let unit = audioUnit, let web = webView else { return }
        if let scope = unit.takeScopeBase64() { web.evaluateJavaScript("VectaSonicNative.viz('\(scope)',\(unit.scopeBeat.isFinite ? unit.scopeBeat : 0),\(unit.scopePlaying ? "true" : "false"),\(unit.scopeExternal ? "true" : "false"))", completionHandler: nil) }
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
