# Android production AAB build and signing

## Repository audit
The repository tracks capacitor.config.json and a Debug APK workflow, but no android/ Gradle project. The production workflow therefore creates the Capacitor Android project in the GitHub runner and configures it for a signed AAB. Generated Android files are not committed.

## Required GitHub Actions Secrets
- TITAN_ANDROID_KEYSTORE_BASE64: base64-encoded keystore bytes.
- TITAN_ANDROID_KEY_ALIAS: upload key alias.
- TITAN_ANDROID_KEY_PASSWORD: key password.
- TITAN_ANDROID_STORE_PASSWORD: keystore password.

Generate and back up a production upload keystore securely before creating secrets. Never paste values into chat or commit them. The workflow writes the keystore only to the ephemeral runner temp directory and removes it after the build. Missing secrets cause a fail-closed error. CI must never generate a production signing key.

## Manual build
GitHub Actions → Android Production AAB (manual, signed) → Run workflow. Set confirm_production_build to true only after release checklist and owner approval. The workflow is manual-only and does not publish to Google Play.

## R8 / ProGuard
The workflow enables release minification and resource shrinking and adds conservative Capacitor keep rules. This is first-pass configuration only. Review generated dependency rules and run install/launch/3D/chat acceptance against the signed AAB. Add narrowly scoped keep rules if reflection/plugin failures appear.

## Icons and splash
No dedicated Android launcher icon or splash asset files were found in tracked files during this audit. Capacitor-generated defaults are not final store artwork. Add reviewed icon/splash assets and verify adaptive icon, monochrome icon and splash behavior on physical devices.
