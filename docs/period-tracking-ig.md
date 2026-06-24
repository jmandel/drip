# Period Tracking IG integration notes

## Success checklist

- Settings > Data can seed a rich local demonstration dataset into Drip's Realm database.
- Settings > Data can build a FHIR R4 Period Tracking MVP Bundle from stored Drip data.
- The Android app encrypts the exact Bundle locally as a compact JWE using AES-256-GCM.
- The app uploads only ciphertext to `https://ktc.joshuamandel.com` and shows a SMART Health Link QR/link inside Drip, with an explicit copy-link action.
- The local dev server remains available for offline development; it serves the IG's client-side viewer, reports ciphertext-only health diagnostics, and serves encrypted direct-file SHLink payloads.

## Mapping decisions

- `CycleDay.isCycleStart` is derived by Drip and is not exported.
- `bleeding.value` maps to `cycle#menstrual-flow`. Drip values map as spotting, light, moderate, heavy.
- Non-excluded bleeding maps to LOINC `8678-5` with SNOMED menstruating. Excluded bleeding maps to SNOMED not-menstruating plus the flow fact, preserving intermenstrual spotting.
- Non-excluded basal body temperature maps to LOINC `8310-5` in Celsius with SNOMED basal measurement method. Excluded temperature is omitted from the normalized viewer path because Drip says not to use it for fertility detection.
- Pain and mood booleans map to LOINC symptom or mood facts when there is a suitable SNOMED finding. Drip-specific or uncertain labels use `https://dripapp.org/fhir/CodeSystem/drip-symptoms`.
- Daily free-text notes map to `Observation.note` on the daily tracking panel.
- Cervical mucus, cervix, sex, desire, predictions, reminders, and settings are intentionally out of this MVP normalized export.

## Android demo

Prerequisites:

- Android SDK installed with platform/build tools for compile SDK 34.
- `ANDROID_SDK_ROOT` set, or `android/local.properties` containing `sdk.dir=/path/to/Android/Sdk`.
- One active Android target: either a running emulator or a USB-connected phone visible in `adb devices`.

Install dependencies from the Drip repo:

```sh
yarn install
yarn postinstall
```

Start Metro:

```sh
yarn start
```

In another terminal, install the debug app on the active Android target:

```sh
yarn android
```

Open Drip and go to Settings > Data. Tap "Load sample data", then tap "Show SMART Health Link QR".

By default, the app:

- Builds the FHIR Bundle from ordinary Drip `CycleDay` records already visible in Calendar and Chart.
- Creates KTC share material locally: a raw-DEFLATE compressed compact JWE, SHLink key, and bearer management token.
- Calls `POST https://ktc.joshuamandel.com/api/links` with expiry and max-use policy.
- Uploads the compact JWE ciphertext to `POST https://ktc.joshuamandel.com/api/manage/files`.
- Shows a scannable QR and copyable `https://periodicity.fhir.me/#shlink:/...` link.

KTC stores ciphertext and opaque link metadata only. The plaintext FHIR Bundle and SHLink decryption key are not sent to KTC; the key stays in the URL fragment after `#`.

The public viewer at `https://periodicity.fhir.me/` pre-fills the `shlink:/...` from the URL fragment and asks the viewer user to tap "Open link" before it retrieves/decrypts the ciphertext.

### Local fallback

The local server is still useful for offline development and unit tests:

```sh
yarn shl-dev-server
adb reverse tcp:8787 tcp:8787
```

The explicit local code path uploads to `http://127.0.0.1:8787/shl` first, then falls back to `http://10.0.2.2:8787/shl` for emulator-only development. It opens the local viewer at `/viewer/#shlink:/...`. Chrome WebCrypto works reliably on `127.0.0.1` via `adb reverse`; `10.0.2.2` is a fallback only.

## Verification run

Current local checks:

- `TMPDIR=$PWD/.codex-tmp yarn test smart-health-link share-fhir-data qr-code --runInBand --forceExit` passes 23 Jest suites / 107 tests, including Bundle mapping, unsupported source-value failure, KTC upload behavior, local SHLink URL/fallback behavior, QR rendering, clipboard copy behavior, and local server diagnostics.
- `yarn lint ...` reports 0 errors and two pre-existing React hook warnings outside the FHIR sharing code.
- The generated rich demo Bundle transforms through the IG viewer core into 7 cycles and 161 daily records.
- `yarn shl-dev-server` serves `/viewer/`, reports `{ ok, viewerDir, shares }` from `/healthz`, accepts compact JWE uploads at `POST /shl`, logs ciphertext payload IDs and retrievals, and returns ciphertext as `application/jose` with `Cache-Control: no-store` from direct-file SHLink URLs.
- The Android native module source compiles against temporary React Native/Android stubs; invoking `ShlinkCryptoModule.createCompactJwe(...)` in that harness produces a 5-part compact JWE that decrypts with the IG viewer's `decryptCompact`.
- `./gradlew :app:assembleDebug` completes with the local Android SDK configured in `android/local.properties`.
- On the `drip_api34` emulator, the rebuilt `com.drip` debug APK can load the sample data and show a scannable in-app SMART Health Link QR for `https://periodicity.fhir.me/#shlink:/...`.
