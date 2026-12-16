# Vektur Sonic: identifiers, keys and App Groups

The full project is in `native/` (XcodeGen `project.yml`). Step-by-step testing and submission: `native/Handover/HANDOVER.md`. Listing text: `native/Handover/APPSTORE.md`.

## Identifiers (set in the project; same scheme as Vektur Drum and Vektur VJ)

| What | Value |
|---|---|
| App | `com.dreammusictemple.vektursonic` |
| AUv3 extension | `com.dreammusictemple.vektursonic.auv3` |
| Shared framework | `com.dreammusictemple.vektursonic.kit` (no App ID needed; frameworks aren't registered) |
| App Group (presets, MIDI map; app + extension) | `group.com.dreammusictemple.vektursonicV3` |
| App Group shared with Vecta Vortex (app only) | `group.com.dreammusictemple.linkV3` |
| AU manufacturer | `DMTp` (same as Vektur Drum, Vektur VJ) |
| AU instrument | `aumu` / `Vsnc` "Dream Music Temple: Vektur Sonic" |
| AU music effect | `aumf` / `Vsfx` "Dream Music Temple: Vektur Sonic FX" |
| Version / build | `0.13.0` / CI uses 13 + run number |
| Privacy policy URL | https://dreammusictemple.github.io/privacy.html |
| Support email | dmtcymatics@humanoid.net |
| Support URL | https://dreammusictemple.github.io/vektur-sonic.html#support |

The manufacturer and subtype codes, and the bundle IDs, are permanent once released.

## 1. Apple Developer portal (Certificates, Identifiers & Profiles → Identifiers)

1. **App Groups → +** `group.com.dreammusictemple.vektursonicV3`. Also create `group.com.dreammusictemple.linkV3` if Vecta Vortex hasn't already.
2. **App IDs → + → App → Explicit** `com.dreammusictemple.vektursonic`. Enable **App Groups** and tick both groups.
3. **App IDs → + → Explicit** `com.dreammusictemple.vektursonic.auv3`. Enable **App Groups** and tick `group.com.dreammusictemple.vektursonicV3`.

You don't make certificates or profiles by hand, and no devices need registering: the TestFlight workflow creates one Apple Distribution certificate through the API (kept encrypted between runs) and fresh App Store profiles each run (`tools/ci/asc_signing.py`, the same method as Vektur VJ). It never revokes a certificate. If Apple's limit on distribution certificates is reached it stops and says so.

## 2. App Store Connect

1. **Apps → + → New App**: iOS, "Vektur Sonic", bundle ID `com.dreammusictemple.vektursonic`, SKU e.g. `VEKTURSONIC001`.
2. **TestFlight → Internal Testing**: make a group and add yourself (no review needed for internal testers).

## 3. API key for the TestFlight workflow

**Users and Access → Integrations → App Store Connect API → Team Keys → +**, role **Admin** (needed so CI can sign with a cloud-managed certificate). Download the `.p8` straight away: Apple lets you download it only once. A team key you already use for your other apps works too.

Add these as **repository secrets** in VectaSonic (Settings → Secrets and variables → Actions). Never commit them.

| Secret | Value |
|---|---|
| `APPLE_TEAM_ID` | 10-character Team ID (Membership details) |
| `ASC_KEY_ID` | the key's Key ID |
| `ASC_ISSUER_ID` | Issuer ID shown above the keys list |
| `ASC_KEY_P8` | the whole text of the `.p8` file, including the `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----` lines (or `ASC_KEY_P8_BASE64` with it base64-encoded) |

## 4. Build

- **Without a Mac:** GitHub → Actions → **TestFlight** → Run workflow. It generates the project, archives with Xcode 26 on a `macos-26` runner, signs and uploads. The build shows in TestFlight after Apple finishes processing it (usually 10–30 minutes). In a private repo, macOS runner minutes count 10× against the plan's allowance.
- **On a Mac:** `brew install xcodegen`, `cd native && ./sync_web.sh && xcodegen`, open `VectaSonic.xcodeproj`, pick your team, Product → Archive → Distribute App → App Store Connect.

Submitting for App Review is never automatic.
