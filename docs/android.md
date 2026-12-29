# Android application

T106 (#274), 0.3 parent #271, owner decisions #272; signed delivery from T197 (#282) and durable saves from T198 (#286); The release preparation examples below use 0.7.2 (0.7.1-rc.1 was an earlier pre-release candidate). The owner selected Android only and approved Tauri 2; the app wraps the released frontend and bundles the game, fonts and manual for offline use. Google Play stays deferred.

## Build

A fresh Linux x86-64 checkout needs Node 22+, Python 3.12+ and Rust (1.90+).
From the repository root:

```sh
npm ci
python3 tools/android/setup-linux.py --emulator
npm run android:build:debug
```

The setup downloads checksum-pinned Temurin JDK 21.0.13+9 and Android command-line
tools 23, then installs SDK 36, build-tools 37.0.0, NDK 29.0.14206865 and Rust's
ARM64/x86-64 Android targets. `--emulator` also installs the Android 16/API 36
Google APIs x86-64 emulator image. Review Google's SDK terms when installing.
Downloads, the SDK, Gradle cache and Rust compilation output stay under ignored
`artifacts/`; Rust targets use the normal rustup installation.

On another host, install the same versions and set `JAVA_HOME`, `ANDROID_HOME`
and `NDK_HOME`. The build script respects these variables. Android Studio is
optional for the command-line build; Tauri's [prerequisites](https://v2.tauri.app/start/prerequisites/#android)
describe interactive setup.

`npm run android:build:debug -- --target x86_64` builds just the emulator APK;
`--target aarch64` builds just the ARM64 phone APK. Without that option it builds
both architectures. APKs and `BUILD.json` are copied to a fresh directory under
`artifacts/T106-build/`, with source commit, APK SHA-256 and the bundled assets'
`BUILD.json`/`SHA256SUMS`.

The Tauri build runs `npm run package:playable` and embeds
`release/malpaco-playable/`, the same release-mode frontend used by the web
archive. Installed builds do not depend on Vite, Netlify, a Node launcher or a
network connection. The debug application ID is `io.github.diegoami.malpaco.debug`; the only native
commands are the lifecycle and fixed-scope snapshot bridges (T108, T198). The island launcher icon is
original SVG artwork in `src-tauri/icons/source.svg`, rasterized with Tauri's icon
tool; it is provisional and still subject to the owner's visual judgment.

## Signed release and pre-release (T197)

`.github/workflows/prerelease.yml` builds, on a pushed tag `v<version>-rc.<n>`, a GitHub
**pre-release** with the signed arm64 APK, the Windows setup and portable executables, the web
archive, their `.sha256` files, `README-WINDOWS-<version>.txt` and `INSTALL-<version>.txt`.
The repository is public, so the pre-release is public. Only the owner pushes the tag, and this
does not authorize publishing a final release (T193).

`<version>` must equal `version` in `package.json` of the tagged commit, and `<n>` is 1-98;
anything else fails in the first job. From a clean clone, with the commit to publish pushed:

```sh
git fetch origin
git checkout origin/release/0.7.2          # or the commit to publish
node -p "require('./package.json').version" # must print 0.7.2, or the tag below is rejected
git tag v0.7.2-rc.1
git push origin v0.7.2-rc.1
```

Android ships in 0.7.2. Until that release's version bump reaches `package.json`, the check
above prints the older version: do not tag then, because a mismatched tag is rejected. The
0.7.1-rc.1 pre-release remains available at
`https://github.com/diegoami/malpaco/releases/tag/v0.7.1-rc.1`.

The next candidate of the same version is `v0.7.2-rc.2`. The 0.7.2 assets appear under
`https://github.com/diegoami/malpaco/releases/tag/v0.7.2-rc.1` when the `release` job is green.
On the phone, open that page, download `malpaco-0.7.2-android-arm64.apk` and open it.

**Dry run (publishes nothing).** Change the number in `.github/prerelease/dry-run.json` on a
`claude/**` or `task/**` branch and push. The same jobs build, sign and start-check the files;
the `release` job is skipped because the ref is not a tag. The files are the run's
`prerelease-files` artifact (14 days).

**Signing.** The repository secrets are `ANDROID_KEYSTORE_BASE64` (a PKCS12 keystore, base64)
and `ANDROID_KEYSTORE_PASSWORD` (store and key password), key alias `malpaco`. The owner keeps
the keystore and a backup outside Git: without it no later build installs over an earlier one.
Only the `sign` job sees the secrets, on a fresh runner that installs no dependencies. The APKs
are built unsigned first, then aligned, signed and verified (`tools/android/sign-release.mjs`).
There is no pull-request trigger and no fallback key: a missing secret fails the job by name.

**Version.** The version name is the package version. The version code `[designed]` is
`major*1000000 + minor*10000 + patch*100 + rc` (`tools/android/release.mjs`), with rc 0 for a
dry run, so it rises with every version and candidate.

**What the start check proves.** The `emulator` job installs the x86_64 APK from the same
R8-optimized build and key on an Android 14 (AOSP) emulator, starts a game, presses Home and returns to
the Resume control. The published arm64 APK is not run by CI: its native library has to be
judged on a real device.

## Device validation

Build success does not establish Android behavior. Use the smoke command recorded
with this task's final evidence to install on a named emulator/device, turn off
Wi-Fi and mobile data, and drive real placement/combat, pending-choice rotation,
close/relaunch and Back/background. Record API/WebView versions, 46 visible
countries, page errors, action/state continuity, screenshots and exact APK hash.
A desktop Chromium pass cannot replace these checks.

Web and app data have separate origins and are never synchronized. The app’s own
records live in private device storage (T198) and survive WebView site-data loss and
same-identity updates; browser data is not imported. Back/pause policies are tracked
in #272. Keep the debug identity separate from any eventual signed release identity.

## Development

`npm run android:dev` uses Tauri's development server flow and requires an installed
Android toolchain. It is separate from the bundled offline acceptance build.
Generated native project sources live in `src-tauri/gen/android/`; build products,
local SDK properties, schemas, caches and signing files are ignored. Never commit
a keystore or store credentials.

## Prototype evidence and remaining work

The first complete native smoke used source `c66708de5b7d`, ARM64 + x86-64 debug APK
SHA-256 `79d264f24651b204a575fb593486c8bcfeab69f65fca7d5c56618f7abf800e13`.
Android 16/API 36, medium-phone emulator, WebView 133.0.6943.137, offline: all
46 countries loaded; real placement/combat reached a capture; rotation and
force-stop/relaunch preserved that exact pending game, with no JavaScript/console
errors in the checked flows. The source's native/web payload is unchanged by the
subsequent smoke-driver fixes. This is emulator evidence, not physical-device
acceptance or a minimum-Android-version guarantee.

Run the same flow on an already booted ADB device:

```sh
node tools/android/smoke.mjs --apk <debug-apk> --serial <adb-serial>
```

The driver uses Playwright's Android WebView API. It chooses an unused diagnostic
seed, drives controls without injecting an engine snapshot, compares exchanges
with the core, saves the pending replay and captures the device screen. It disables
Wi-Fi/mobile data for the offline check; re-enable these afterwards on a physical
test device. Evidence goes to a fresh `artifacts/T106-smoke-*/` directory. It also
records Back/background behavior without claiming that the production policy is
implemented. Use a dedicated test emulator/device profile for automated smoke.

Observed prototype gaps: Android backgrounding left the pause flag false, and Back
navigated from a seeded game to the root instead of dismissing the open menu. The
owner selected save/pause on background, explicit Resume on return, and Back that
closes/folds the current surface or backgrounds the main map. Those behaviors and
durable save/upgrade storage belong to the next native slice. Native status-bar
contrast and safe-area placement still need device judgment. Debug native symbols
make the first universal APK about 250 MiB; this is not a production-size estimate.
Signed APK download is the selected 0.3 distribution; Google Play is deferred.

## Native lifecycle policy (T108)

The activity exposes only lifecycle state and explicit Resume acknowledgment through
`MalpacoHost`. Backgrounding records a small app-private resume requirement, pauses
playback and force-keeps the current replay, including a partial computer turn.
Returning and closing Help/Settings cannot release that pause; the Resume button can.
The native Back callback is installed with the created WebView, after Tauri's default
history callback: it dismisses an optional surface or folds a required choice, then
backgrounds the app at the map. It never confirms a capture or navigates history.
Retiring a game also retires its native listeners, preserving the replacement game's
metadata. Core rules, RNG and match identities are unchanged.

```sh
node tools/android/lifecycle-smoke.mjs --apk <debug-apk> --serial <adb-serial>
```

This extends the prototype smoke with real Android Home/Back, restart while a
computer turn is paused, explicit Resume and modal-close protection. The driver
uses an unused diagnostic seed and disconnects its old WebView session before
force-stop/reconnect. Device reports include the exact APK hash and API/WebView
identities; no engine snapshot is injected.

Measured on source `84a406a0c58b`, Android 16/API 36 and WebView 133.0.6943.137:
all 13 native checks pass, including unchanged game replay after capture/rotation,
background and restart. The tested emulator APK SHA-256 is
`ba4fb6b5be568bdf92eba7be54280ade31c29f8b54d4a4cde92cc6745b20463a`.
Browser integration separately covers Help and Settings, and a cleanup omission
causes the retired host to write stale game IDs, which the regression rejects.

**Emulator limitation:** the original SwiftShader/Vulkan configuration produced an
HWUI/WebView rendering ANR on Home; its main/render-thread wait matches an older
prototype ANR from before lifecycle integration, while the Java bridge thread was
idle. The unchanged APK passes with Vulkan disabled. Retained logs/ANR traces and
reports disclose both outcomes. Use Google's documented renderer workaround for
this host:

```sh
emulator -avd <name> -gpu swiftshader -feature -Vulkan -no-snapshot
```

See [Android emulator troubleshooting](https://developer.android.com/studio/run/emulator-troubleshooting).
This is emulator evidence, not a physical-device or broad WebView compatibility
claim. Test the real device matrix before signed delivery. Native durable game-data
snapshots, atomic recovery, storage failure reporting and upgrade guarantees were
delivered by T198 (#286) below; T108 itself uses the existing game store plus its
native lifecycle flag.

## Durable saved data (T198)

The activity exposes a fixed-scope `MalpacoStorage` bridge backed by
`NativeSnapshotStore`: one opaque `{version:1,entries:{...}}` image under the app's
private files directory (`malpaco-snapshots/current.json`, with `previous.json` and
`recovery.bin` kept for recovery). Values are stored as strings and never parsed or
rewritten. The store validates the envelope, serializes all instances, writes
atomically with sync and read-back verification, recovers an interrupted or
previous image, preserves malformed originals before repair, and refuses to
replace an unsupported future envelope.

Before the game mounts, the web adapter reads the native snapshot, checks its
envelope and restores every `malpaco:*` WebView record (current and per-seed games
and metadata, scoreboard, next-game settings, presentation settings and card
positions). If no snapshot exists—or it is empty—existing WebView data from an
earlier install is imported instead of being cleared. If the native read fails,
the failure is reported visibly and existing WebView data is left untouched.
Every later namespaced write commits the whole snapshot atomically before updating
WebView storage; a failed commit keeps the last good record, shows a visible
warning and leaves the current match playable in memory. The web build remains on
plain browser storage. Clearing app data or uninstalling removes the private
snapshot; normal rotation, process restart, WebView site-data clearing and updates
signed with the same identity keep it.

Native snapshot instrumentation tests run on an emulator:

```sh
node tools/android/test-snapshot.mjs --serial emulator-5554
```

The upgrade smoke (`tools/android/storage-upgrade-smoke.mjs`) installs an older
debug-signed build, plays, writes settings/scoreboard/match state, clears WebView
storage, restarts, verifies restoration, then installs a newer build signed with
the same debug key over it and verifies exact continuation. CI runs both on an
Android emulator. Emulator evidence is not physical-device acceptance: the owner
tests on a physical device before 0.7.2 ships.
