# Vektur Sonic — Apple identifiers, keys and App Group

Everything below follows the scheme already used by Vektur Drum. Config files live in `native/Config/`.

## Identifiers

| What | Value |
|---|---|
| App bundle ID | `com.dreammusictemple.vektursonic` |
| AUv3 extension bundle ID | `com.dreammusictemple.vektursonic.au` |
| App Group | `group.com.dreammusictemple.vektursonic` |
| AU component | type `aumu` · subtype `vkso` · manufacturer `DMTp` |
| AU name (shown in hosts) | `DMT CYMATICS: Vektur Sonic` |
| AU version integer | `3328` (= 0.13.0; recompute as major<<16 \| minor<<8 \| patch) |
| Version / build | `0.13.0` / `1` (bump build on every upload) |
| Min iOS / iPadOS | 16.0 · iPhone + iPad |
| Privacy policy URL | https://dreammusictemple.github.io/privacy.html (already names Vektur Sonic) |
| Support email | dmtcymatics@humanoid.net |
| Support URL | **needed** — App Store Connect requires a web page, not a mailto. Suggest `https://dreammusictemple.github.io/vektur-sonic.html` once that page exists (same pattern as `vektur-drum.html`). |

Check `vkso` isn't already used by Vektur Modular / Vortex / VJ under `DMTp`; subtypes only need to be unique per manufacturer.

## Create in the Apple Developer portal (account holder / admin)

Certificates, Identifiers & Profiles → **Identifiers**:

1. **App Group** → `+` → App Groups → description "Vektur Sonic", ID `group.com.dreammusictemple.vektursonic`.
2. **App ID** → `+` → App IDs → App → Explicit → `com.dreammusictemple.vektursonic`. Capabilities: **App Groups** (assign the group above). Nothing else is needed: background audio, microphone and CoreMIDI need no capability.
3. **App ID** for the extension → Explicit → `com.dreammusictemple.vektursonic.au`. Capabilities: **App Groups** (same group).

No manual certificates or provisioning profiles are needed: the project uses automatic signing, and Xcode / `xcodebuild -allowProvisioningUpdates` creates them. Don't revoke the existing distribution certificate used by your other Vektur apps; it's reused.

## Create in App Store Connect

1. **Apps → `+` → New App**: iOS, name "Vektur Sonic", primary language, bundle ID `com.dreammusictemple.vektursonic`, SKU e.g. `VEKTURSONIC001`.
2. **App Privacy**: privacy policy URL above. Data collection: **"No, we do not collect data"** is supported by the v0.13 code audit (no analytics, no network calls besides Google Fonts, which the native app will bundle). Re-check if any SDK is added.
3. **TestFlight → Internal Testing**: create a group and add yourself. Internal builds don't need Beta App Review.

## API key for automated uploads (CI)

Users and Access → **Integrations → App Store Connect API → Team Keys → `+`**.
- Role: **Admin** (needed for cloud-managed distribution signing in CI). "App Manager" works only if you also grant *Access to Cloud Managed Distribution Certificate*.
- Download the `.p8` **once** — Apple won't let you download it again.

Store as GitHub **repository secrets** (Settings → Secrets and variables → Actions) — never commit them:

| Secret | Value |
|---|---|
| `APPLE_TEAM_ID` | 10-char Team ID (Membership details) |
| `ASC_KEY_ID` | Key ID shown next to the key |
| `ASC_ISSUER_ID` | Issuer ID shown above the keys list |
| `ASC_KEY_P8_BASE64` | `base64 -i AuthKey_XXXX.p8` output |

If you already have a team key for your other Vektur apps, reuse it — keys are team-wide, not per app.

## Build & upload (on a Mac, once the native project exists)

```sh
xcodebuild -project native/VekturSonic.xcodeproj -scheme VekturSonic \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath build/VekturSonic.xcarchive archive \
  DEVELOPMENT_TEAM=$APPLE_TEAM_ID -allowProvisioningUpdates \
  -authenticationKeyPath AuthKey.p8 -authenticationKeyID $ASC_KEY_ID -authenticationKeyIssuerID $ASC_ISSUER_ID

xcodebuild -exportArchive -archivePath build/VekturSonic.xcarchive \
  -exportOptionsPlist native/Config/ExportOptions.plist -exportPath build/export \
  -allowProvisioningUpdates -authenticationKeyPath AuthKey.p8 \
  -authenticationKeyID $ASC_KEY_ID -authenticationKeyIssuerID $ASC_ISSUER_ID

xcrun altool --upload-app -f build/export/*.ipa -t ios \
  --apiKey $ASC_KEY_ID --apiIssuer $ASC_ISSUER_ID   # key file in ~/.appstoreconnect/private_keys/
```

## Files in `native/`

- `Config/Identifiers.xcconfig` — IDs, version, team (single source of truth)
- `Config/VekturSonic.entitlements`, `Config/VekturSonicAU.entitlements` — App Group
- `Config/App-Info.plist` — mic usage string, background audio, `ITSAppUsesNonExemptEncryption = NO`, file sharing
- `Config/AU-Info.plist` — AUv3 `AudioComponents`
- `Config/PrivacyInfo.xcprivacy` — no tracking, no collected data; UserDefaults + file timestamp reasons
- `Config/ExportOptions.plist` — App Store Connect export
- `Resources/Assets.xcassets/AppIcon.appiconset` — 1024×1024 opaque icon (iOS generates the other sizes)
