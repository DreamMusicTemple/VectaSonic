#!/usr/bin/env python3
"""Vektur Sonic — distribution signing for the TestFlight workflow, through the App Store Connect API only (no Apple ID,
no registered devices). Adapted from Vektur VJ's tools/ci/asc_signing.py, which uploads successfully.

`setup`: checks the App IDs of the app and the AUv3 exist with App Groups on, creates an Apple Distribution certificate
(its private key never leaves the runner), App Store profiles for the two signed targets, and a build keychain.
`cleanup`: removes the keychain only.
The certificate is made ONCE: its .p12 is kept between runs in the Actions cache, encrypted with a key derived from the
.p8 secret (without the .p8 the cache is useless). Later runs reuse it while Apple still lists it.

The certificate and profiles are KEPT (a build waiting in TestFlight or App Review must not be signed with a revoked
certificate), and this script NEVER revokes a certificate: when Apple's limit on distribution certificates is reached it
falls back to Apple's cloud-managed distribution certificate (VS_SIGNING=cloud: the archive is signed
ad hoc with its entitlements and re-signed by Apple at export). Never prints the key or the certificate.
Env: KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID, APPLE_TEAM_ID, RUNNER_TEMP, GITHUB_ENV, GITHUB_RUN_ID."""
import base64, hashlib, json, os, plistlib, subprocess, sys, time
import jwt, requests

API = "https://api.appstoreconnect.apple.com/v1"
E = os.environ
STATE = os.path.join(E.get("RUNNER_TEMP", "/tmp"), "asc-signing.json")
NAME = "Vektur Sonic"
# target tag -> (bundle ID, App Groups its entitlements file asks for)
TARGETS = {
    "app": ("com.dreammusictemple.vektursonic",
            ["group.com.dreammusictemple.vektursonicV3", "group.com.dreammusictemple.linkV3"]),
    "au": ("com.dreammusictemple.vektursonic.auv3",
           ["group.com.dreammusictemple.vektursonicV3"]),
}
CACHE = os.path.expanduser("~/.vs-signing")   # kept between runs by actions/cache, ENCRYPTED with a key derived from the .p8


def headers():
    tok = jwt.encode({"iss": E["ASC_ISSUER_ID"].strip(), "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
                     open(E["KEY_PATH"]).read(), algorithm="ES256", headers={"kid": E["ASC_KEY_ID"].strip(), "typ": "JWT"})
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


def call(method, path, body=None, ok=(200, 201, 204)):
    r = requests.request(method, API + path, headers=headers(), data=json.dumps(body) if body else None, timeout=60)
    if r.status_code not in ok:
        detail = "; ".join(e.get("detail") or e.get("title", "") for e in (r.json().get("errors", []) if r.text.startswith("{") else [])) or r.text[:300]
        raise RuntimeError(f"{method} {path.split('?')[0]} → {r.status_code}: {detail}")
    return r.json() if r.text else {}


def env_out(**kv):
    with open(E["GITHUB_ENV"], "a") as f:
        for k, v in kv.items(): f.write(f"{k}={v}\n")


def bundle_id(identifier):
    found = [b for b in call("GET", f"/bundleIds?filter[identifier]={identifier}&limit=20")["data"]
             if b["attributes"]["identifier"] == identifier]
    if not found:
        raise RuntimeError(f"The App ID {identifier} is not registered. Register it in Certificates, Identifiers & Profiles → Identifiers.")
    return found[0]


class CertificateLimit(RuntimeError): pass


def sh(*a, **k): return subprocess.run(a, check=True, capture_output=True, text=k.pop("text", True), **k)


def cache_pass():
    return hashlib.sha256(b"vektur-sonic-dist-cert|" + open(E["KEY_PATH"], "rb").read().strip()).hexdigest()


def reuse_certificate(tmp):
    """The distribution certificate an earlier run made, if it is still valid: (p12, password, cert) or (None, None, None)."""
    enc, meta = os.path.join(CACHE, "dist.p12.enc"), os.path.join(CACHE, "meta.json")
    if not (os.path.exists(enc) and os.path.exists(meta)): return None, None, None
    try:
        m = json.load(open(meta))
        cert = call("GET", f"/certificates/{m['id']}")["data"]
        if cert["attributes"].get("certificateType") != "DISTRIBUTION": raise RuntimeError("not a distribution certificate")
        p12 = os.path.join(tmp, "dist.p12")
        sh("openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-in", enc, "-out", p12, "-pass", f"pass:{cache_pass()}")
        print(f"reusing the distribution certificate made by an earlier run (expires {cert['attributes'].get('expirationDate')})")
        return p12, m["pw"], cert
    except Exception as e:
        print(f"the saved certificate cannot be reused ({str(e)[:120]}); making a new one")
        return None, None, None


def save_certificate(p12, pw, cert_id):
    os.makedirs(CACHE, exist_ok=True)
    sh("openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-in", p12, "-out", os.path.join(CACHE, "dist.p12.enc"), "-pass", f"pass:{cache_pass()}")
    json.dump({"id": cert_id, "pw": pw}, open(os.path.join(CACHE, "meta.json"), "w"))


def new_certificate(tmp, run):
    key, csr = os.path.join(tmp, "dist.key"), os.path.join(tmp, "dist.csr")
    sh("openssl", "genrsa", "-out", key, "2048")
    sh("openssl", "req", "-new", "-key", key, "-out", csr, "-subj", f"/CN={NAME} CI {run}/O={E['APPLE_TEAM_ID']}")
    try:
        cert = call("POST", "/certificates", {"data": {"type": "certificates", "attributes": {"certificateType": "DISTRIBUTION", "csrContent": open(csr).read()}}})["data"]
    except RuntimeError as e:
        raise CertificateLimit(f"{e}\nApple would not create another distribution certificate (the team's limit is probably reached). "
                           "This workflow never revokes certificates. In Certificates, Identifiers & Profiles → Certificates, "
                           "revoke one you no longer use (not one a build in TestFlight or App Review relies on), then run again.")
    der = os.path.join(tmp, "dist.cer"); open(der, "wb").write(base64.b64decode(cert["attributes"]["certificateContent"]))
    pem = os.path.join(tmp, "dist.pem"); sh("openssl", "x509", "-inform", "DER", "-in", der, "-out", pem)
    p12, pw = os.path.join(tmp, "dist.p12"), base64.b16encode(os.urandom(12)).decode()
    try: sh("openssl", "pkcs12", "-export", "-legacy", "-inkey", key, "-in", pem, "-out", p12, "-passout", f"pass:{pw}")
    except subprocess.CalledProcessError: sh("openssl", "pkcs12", "-export", "-inkey", key, "-in", pem, "-out", p12, "-passout", f"pass:{pw}")
    for f in (key, csr, der, pem): os.remove(f)
    return p12, pw, cert


def setup():
    tmp, run = E.get("RUNNER_TEMP", "/tmp"), E.get("GITHUB_RUN_ID", str(int(time.time())))
    state = {"keychain": None}
    try:
        ids = {tag: bundle_id(bid) for tag, (bid, _) in TARGETS.items()}

        p12, pw, cert = reuse_certificate(tmp)
        if not cert:
            try: p12, pw, cert = new_certificate(tmp, run)
            except CertificateLimit as e:
                print(f"::warning::{e}\nUsing Apple's cloud-managed distribution certificate instead (signed at export; nothing is revoked).")
                env_out(VS_SIGNING="cloud"); return
            try: save_certificate(p12, pw, cert["id"]); env_out(VS_CERT_NEW="1")
            except Exception as e: print(f"::warning::The new certificate could not be saved for later runs: {str(e)[:150]}")

        kc = os.path.join(tmp, "vs-build.keychain-db"); state["keychain"] = kc; json.dump(state, open(STATE, "w"))
        sh("security", "create-keychain", "-p", pw, kc)
        sh("security", "set-keychain-settings", "-lut", "21600", kc)
        sh("security", "unlock-keychain", "-p", pw, kc)
        existing = [l.strip().strip('"') for l in sh("security", "list-keychains", "-d", "user").stdout.splitlines() if l.strip()]
        sh("security", "list-keychains", "-d", "user", "-s", kc, *existing)
        sh("security", "import", p12, "-k", kc, "-P", pw, "-T", "/usr/bin/codesign", "-T", "/usr/bin/security")
        sh("security", "set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", pw, kc)
        os.remove(p12)

        pdir = os.path.expanduser("~/Library/MobileDevice/Provisioning Profiles"); os.makedirs(pdir, exist_ok=True)
        names, problems = {}, []
        for tag, (bid, want) in TARGETS.items():
            name = f"{NAME} CI {run} {tag}"
            p = call("POST", "/profiles", {"data": {"type": "profiles", "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
                                                    "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": ids[tag]["id"]}},
                                                                      "certificates": {"data": [{"type": "certificates", "id": cert["id"]}]}}}})["data"]
            raw = base64.b64decode(p["attributes"]["profileContent"])
            path = os.path.join(pdir, p["attributes"]["uuid"] + ".mobileprovision"); open(path, "wb").write(raw)
            plist = plistlib.loads(sh("security", "cms", "-D", "-i", path, text=False).stdout)
            groups = plist.get("Entitlements", {}).get("com.apple.security.application-groups", [])
            missing = [g for g in want if g not in groups]
            if missing: problems.append(f"{bid} needs {', '.join(missing)}")
            names[tag] = name
            print(f"profile {name}: App Store, {bid}, app groups {groups or 'none'}")
        if problems:
            raise RuntimeError("App Groups missing from the App IDs: " + "; ".join(problems) + ". To fix: Certificates, Identifiers & "
                               "Profiles → Identifiers → the App ID → App Groups → Configure → tick the group → Continue → Save, then run again.")
        env_out(VS_SIGNING="manual", VS_APP_PROFILE=names["app"], VS_AU_PROFILE=names["au"], VS_KEYCHAIN=kc)
    except (RuntimeError, subprocess.CalledProcessError) as e:
        msg = e.stderr if isinstance(e, subprocess.CalledProcessError) else str(e)
        print(f"::error::Signing setup failed: {msg}"); sys.exit(1)


def cleanup():
    try: state = json.load(open(STATE))
    except Exception: return
    if state.get("keychain"):
        subprocess.run(["security", "delete-keychain", state["keychain"]], capture_output=True)


if __name__ == "__main__":
    {"setup": setup, "cleanup": cleanup}[sys.argv[1]]()
