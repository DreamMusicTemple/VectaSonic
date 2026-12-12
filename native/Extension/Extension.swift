// The extension has no code of its own: its principal class, VSViewController, lives in VectaSonicKit
// so that the app and the extension share one implementation. This file only links the framework in.
import VectaSonicKit

let vectaSonicExtensionLinksKit: VSViewController.Type = VSViewController.self
