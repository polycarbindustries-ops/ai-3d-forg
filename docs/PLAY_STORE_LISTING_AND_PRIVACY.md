# Google Play listing and privacy draft — TITAN BRAIN V50

> Draft only. Not a published privacy policy or completed Data safety declaration. Verify actual production data flows, SDK inventory, retention and hosting regions before submission.

## Store listing
**App name:** TITAN BRAIN V50 — AI 3D FORGE  
**Short description:** A mobile workspace for 3D previews, AI chat, project files and creative workflows.

TITAN BRAIN V50 brings creative tools into one mobile workspace. Explore the 3D Studio, preview compatible GLB/GLTF models, organize local conversations and files, and review structured AI workflow plans.

Current prototype capabilities:
- 3D model upload and preview with touch controls.
- Local-first chat history and conversation export/import.
- Project and file organization on the device.
- Optional backend connectivity for protected features.
- Offline/demo behavior when network services are unavailable.

Limitations:
- AI features depend on server configuration, provider availability and verified free quota.
- Server idempotency is process-local, not a billing-grade exactly-once guarantee.
- Debug APK is a test build, not a production release.

## Privacy policy draft

### Data handled
The app may process text entered into chat/generation forms, files and 3D models deliberately selected by the user, app settings and local conversation history, queued requests stored on-device, and basic technical request data required for backend operation and abuse prevention.

### Local storage
Conversation history, local projects, cached previews and queued requests may be stored in browser/WebView storage. Clearing app storage can remove this information. Export data before clearing storage or uninstalling.

### Server processing and providers
When a user deliberately invokes a connected feature, the request may be sent to the TITAN backend. Protected routes require an owner access code. Do not enter passwords, payment information, government identifiers or other sensitive personal data in prompts or uploads.

A configured AI provider may receive submitted content when a provider-backed feature is enabled. Provider integrations must remain disabled unless the operator has verified terms, privacy commitments, data handling and genuinely free usage. The zero-spend policy does not certify provider privacy or data residency.

### Sharing, sale and retention
The project does not intentionally sell personal data. No advertising or analytics SDK is declared in the current app dependency manifest; recheck transitive dependencies and the final Android package before release. Local content remains until deleted, app storage is cleared or the app is uninstalled. Server/provider retention depends on deployment settings and must be documented before publication.

### Security
Protected backend routes require an owner access code and rate limits, with fail-closed configuration. Never include the access code in screenshots, URLs, source code or support messages. This prototype design does not replace a production security assessment.

### Children and audience
The intended audience and age rating have not been established. Complete Play Console target-audience and Families declarations accurately. Do not claim the app is designed for children without the required policy review.

### Publisher contact
Privacy contact: [add monitored support email before publication]  
Operator/legal entity: [confirm publisher legal name]  
Effective date: [set on publication]

## Data safety completion worksheet
Do not submit guessed answers. Verify the final AAB, SDK inventory, permissions, backend logs and every enabled provider.

| Category | Current understanding | Verify before declaration |
|---|---|---|
| Prompts/chat | User text may be transmitted when connected | Collected/shared, optional, encrypted in transit? |
| Files/photos/3D assets | User-selected files may be processed locally or sent when invoked | Which types leave device and which provider receives them? |
| Diagnostics | Basic backend request logs may exist | Fields, retention, access controls and deletion? |
| Device identifiers | No analytics SDK declared; verify transitive SDKs | Does any dependency collect identifiers? |
| Location/contacts/financial data | Not required by documented prototype flows | Confirm final Android permissions and behavior. |

Before submission: publish a stable HTTPS privacy URL; add monitored support contact and legal publisher details; reconcile declarations with actual SDKs, permissions and logs; complete target audience, content rating and ads declarations truthfully.
