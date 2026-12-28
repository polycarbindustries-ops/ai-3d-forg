# Google Play listing and privacy review — TITAN BRAIN V50

> **Publisher-review draft only — NOT a published privacy policy and NOT a completed Google Play Data safety declaration.** This document deliberately avoids unsupported claims. Before Play submission, reconcile it against the exact signed AAB, generated Android manifest, Gradle dependency tree, runtime network traffic, backend/provider configuration and actual retention settings. The publisher is responsible for the final legal and Play Console declarations.

## Store listing draft

**App name:** TITAN BRAIN V50 — AI 3D FORGE  
**Short description:** A mobile workspace for 3D previews, AI chat, project files and creative workflows.

TITAN BRAIN V50 brings creative tools into one mobile workspace. Preview compatible 3D models, organize local conversations and project files, and use available AI-assisted workflows where backend services are configured.

### Prototype features
- Import and preview compatible GLB/GLTF 3D models with touch controls.
- Keep local-first conversation history and use conversation export/import.
- Organize project files and cached previews on the device.
- Connect to protected backend features when the service is available and correctly configured.
- Use offline/demo behavior for supported functions when network services are unavailable.

### Important limitations
- This is a prototype/debug build, not a production release.
- AI features depend on server configuration, provider availability and genuinely free quota. Provider-backed features must remain disabled when free eligibility, terms or privacy handling cannot be verified.
- The zero-spend policy means the app must not initiate paid API usage, paid plans, billing, credit purchases or automatic top-ups.
- Server idempotency is process-local and is not a billing-grade exactly-once guarantee.
- A successful CI build does not establish real-device acceptance, Play policy compliance or production security certification.

## Privacy policy text — publisher must complete before publication

### 1. Information the app may handle
Depending on the feature the user deliberately chooses, the app may handle:
- Text typed into chat, research or generation forms.
- Files, images and 3D models selected by the user for import or processing.
- Local app preferences, conversation history, project metadata, cached previews and queued requests.
- Basic technical request information processed by the backend for service operation, troubleshooting, rate limiting and abuse prevention.

Do not enter passwords, payment-card data, government identifiers, authentication secrets or other highly sensitive personal information into prompts or uploads.

### 2. On-device storage
Some conversation and project information may be stored in browser/WebView storage on the device. Export information before clearing app storage or uninstalling. The publisher must confirm the exact storage keys, deletion behavior, backup behavior and whether any Android backup mechanism includes app data before publication.

### 3. Backend and third-party processing
When a user deliberately invokes a connected feature, the relevant input may be transmitted to the TITAN backend over HTTPS. If a provider-backed feature is enabled, the necessary input may then be sent to that provider for processing.

The project must keep provider integrations disabled unless the operator has verified the provider's terms, privacy commitments, retention, processing location and genuinely free usage eligibility. Zero-spend compliance does not establish provider privacy, data residency or regulatory compliance. List each enabled provider by name in the published policy and Data safety declaration.

### 4. Collection, sharing and sale
The project does not intentionally sell personal data. No advertising or analytics SDK is declared in the repository's direct npm dependency list reviewed for this draft. **This is not proof that the final Android package contains no analytics, advertising, crash-reporting or other data-collection SDKs.** Transitive npm packages, generated Android/Gradle dependencies, platform services and any later integrations must be inventoried from the exact release artifact.

Do not claim “no data collected” or “no data shared” merely because the app has local-first features. User-submitted content may leave the device when a connected feature is invoked, and operational request data may be processed by the backend. The publisher must classify each data type and recipient from observed behavior before completing Play Console.

### 5. Retention and deletion
Local information remains until the user deletes it, clears app storage or uninstalls the app, subject to Android backup behavior. Backend and provider retention periods, backup retention, deletion procedures and user deletion-request handling have not been fully established by the reviewed source snapshot. The publisher must set, verify and disclose exact retention periods and contact-based deletion procedures before publication. Do not promise immediate deletion unless it is technically implemented and verified across backups and providers.

### 6. Security
Protected backend routes require the owner access code and use fail-closed configuration. The secret must never be embedded in the app, placed in a URL, committed to source control or exposed in screenshots, logs or support messages. HTTPS must be used for production network traffic. These controls do not replace a production security assessment or a review of all third-party processors.

### 7. Children and audience
The intended audience and age rating have not been established in this draft. The publisher must complete the Play Console target-audience, content-rating and Families questions truthfully. Do not claim that the app is designed for children or suitable for all ages without the required review.

### 8. Publisher details — required fields
- **Publisher / legal entity:** [insert verified legal publisher name]
- **Privacy contact:** [insert monitored support email]
- **Public privacy policy URL:** [publish this policy at a stable HTTPS URL]
- **Effective date:** [set on publication]
- **Countries/regions of operation:** [confirm]
- **Data deletion request process:** [publish a monitored contact and verified process]

## Google Play Data safety — evidence worksheet

**Current declaration status: NOT READY TO SUBMIT.** Use the exact release AAB and the final production configuration. Select “collected” and “shared” only after verifying each data type, purpose, recipient and processing path. Do not use guessed answers.

| Data category / flow | Evidence currently available | Required publisher verification |
|---|---|---|
| App activity — prompts and chat | User-entered text can be sent to the backend when a connected feature is invoked. | Whether transmitted data is collected by the developer or provider, purposes, optional/required status, deletion and sharing recipients. |
| Photos, files and 3D assets | User-selected files can be imported locally and may be transmitted for a connected processing feature. | Exact file types, destinations, provider recipients, purposes, retention and whether any background upload occurs. |
| App info and performance / diagnostics | Backend operational request data may be processed. | Exact log fields, crash/diagnostic tools, retention, access, deletion and whether third-party processors receive them. |
| Device or other identifiers | No advertising/analytics SDK is declared in direct npm dependencies reviewed. | Inspect the final APK/AAB, all transitive and Gradle dependencies, Android permissions and runtime traffic. Do not infer “not collected” from the direct dependency list. |
| Location, contacts, calendar, financial and health data | Not required by the documented prototype workflows. | Confirm final manifest permissions, SDK behavior and runtime traffic before declaring these categories absent. |
| Sharing and encryption | Backend requests are intended to use HTTPS; provider-backed features may transmit submitted content to configured providers. | Verify all production endpoints use TLS, identify each recipient, and answer Play's encryption-in-transit question for every relevant data type. |

## Pre-submission release checklist

1. Build and inspect the exact production-signed AAB; inventory manifest permissions, SDKs, transitive dependencies and network destinations.
2. Exercise every user-facing flow and capture evidence of what stays on-device, what is sent to the backend, and what is sent to each provider.
3. Set and verify backend/provider retention, deletion, backup and access-control behavior; publish those exact terms.
4. Publish this policy at a stable HTTPS URL and replace every bracketed publisher/contact placeholder.
5. Complete Play Console Data safety, target audience, content rating and ads declarations from the evidence above. If no ads are served, declare that truthfully; do not infer it solely from the source dependency list.
6. Obtain publisher/legal review and real-device acceptance before production release.

## Review boundary
This file is a careful engineering disclosure draft, not legal advice and not proof of Play policy compliance. The final publisher must attest to the actual shipped artifact and production service behavior. No paid services, paid API usage, advertising SDK integration or analytics integration should be introduced without a separately reviewed change that preserves the zero-spend requirement and updates this document.


## Evidence addendum — automated Android build 52229415995

**Snapshot:** commit `076a77c72ea0ec651583c390cc2f02c64e116978`; build run 52229415995; artifact ID 18023661466; generated 2026-12-28 05:11:46 UTC. The workflow completed successfully, including dependency installation, Android web build, Capacitor platform generation/sync, Gradle Debug APK build and artifact upload.

### Dependency inventory (source snapshot)

The repository's `package.json` declares these direct runtime dependencies:
- `@capacitor/android@9.2.1`
- `@capacitor/core@9.2.1`
- `@gradio/client@^1.15.0`
- `three@^0.180.0`

Direct development dependencies:
- `@capacitor/cli@9.2.1`
- `vite@^7.0.0`

**Lockfile evidence:** `package-lock.json` was not present at this commit (GitHub contents lookup returned 404). Therefore a reproducible, complete npm transitive dependency inventory/SBOM cannot be asserted from the checked-in source snapshot. The workflow's successful dependency-install step proves installation completed, not which exact transitive versions were resolved. Preserve the generated lockfile or emit an npm SBOM in CI before production release.

### Android artifact observations

The downloaded workflow artifact contains one `app-debug.apk` (4,989,806 bytes). Its SHA-256 is:

`8ffbfc6c3bf73cf22e4d7db1656f166953e76a196b1d229b7b3cd08a992f3610`

The APK contains seven DEX files and `assets/capacitor.plugins.json` is an empty array. A targeted DEX string scan did not find recognizable package/class signatures for common Firebase Analytics/Crashlytics, Google measurement, Facebook SDK, AppsFlyer, Adjust, Sentry, Mixpanel, Amplitude, OneSignal, AppLovin or ironSource integrations. This is a useful negative indicator, **not a complete SDK absence proof**: obfuscation, renamed/shaded code, other SDKs and native libraries can evade signature searches.

The binary `AndroidManifest.xml` is present in the APK, but the available inspection environment did not provide a binary-XML decoder. The source tree lookup at this commit did not find checked-in `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, or `android/build.gradle`; the workflow creates/adds the Android platform when missing. Consequently the merged manifest, full permission set, Gradle dependency graph and generated plugin/SDK inventory remain **unverified**. Do not publish a definitive “no hidden SDK”, “no extra permissions”, or “no data collected” claim on this evidence alone.

### Audit conclusion

- **Direct npm declarations:** no explicitly named advertising or analytics package.
- **Capacitor plugin registry in this APK:** empty.
- **Common analytics/ad signatures in targeted DEX scan:** none detected.
- **Complete transitive dependency / merged Android manifest / permission audit:** NOT COMPLETE; source lockfile and generated Gradle/manifest evidence are missing.
- **Runtime network destination and retention audit:** NOT performed by this artifact inspection.
- **Publisher action required:** generate and retain the resolved npm lock/SBOM, decode and archive the final merged manifest, run Gradle `dependencies` (runtime classpath) and an SDK inventory against the exact signed AAB, review all declared permissions, and capture production runtime network destinations before completing Play Data safety.

This addendum is an engineering evidence record, not a Play policy or legal certification. It does not change the zero-spend restriction or authorize paid services.
