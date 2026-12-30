# Jungle Ludo Performance, Android and Release Readiness

## jl-086 Low-end Android performance budget
Target 30 FPS on low quality (33.3 ms/frame). Keep shadows off, pixel ratio capped at 1, reduce decorative particles/fireflies and avoid per-frame allocations. This is a design budget, not a claim of device measurement; physical-device profiling remains required.

## jl-087 Asset loading and memory budget
Nine shipped GLB v2 assets have a per-file ceiling of 256 KiB and combined ceiling of 1 MiB, checked by existing deterministic tests. Loaders use procedural fallback on failure and dispose temporary resources/listeners. Texture/GPU memory needs device profiling and is not measured by GLB byte size.

## jl-088 Crash-safe save/resume
A strict versioned game-state codec rejects unknown fields, invalid state and unsupported schemas. Durable autosave, crash recovery and user-facing resume are not implemented. Keep jl-088 pending until a persistence adapter and interruption/recovery tests exist.

## jl-089 Visual regression capture checklist
Capture portrait/landscape; low/balanced quality; lobby, active turn, selected pawn, dice, boost, swap, capture, victory, Crown Cave and offline fallback. Fix viewport, device scale, seed and lighting. Compare board bounds, pawn pivots, HUD overlap, safe areas, text clipping and VFX layering. Screenshots are review evidence, not automated pixel-diff coverage.

## jl-090 Manual Android screen-size QA matrix
| Profile | Viewport | Checks |
|---|---:|---|
| Compact portrait | 360 × 640 CSS px | HUD fit, dice reachable, no horizontal scroll |
| Standard portrait | 390 × 844 CSS px | safe areas, board scale, status readability |
| Large portrait | 432 × 960 CSS px | proportional board, no stretched controls |
| Compact landscape | 640 × 360 CSS px | two-column fit, controls visible |
| Tablet landscape | 1280 × 800 CSS px | three-column fit, board remains primary |
| Cutout/gesture navigation | device-dependent | safe-area insets, no system gesture obstruction |

Also cover keyboard, TalkBack labels, reduced motion, audio toggles, offline mode and WebGL context loss.

## jl-091 Capacitor Android configuration checklist
Current config: appId com.polycarb.ai3dforge; appName AI 3D FORGE; webDir dist; androidScheme https; allowMixedContent false. Build uses Node 24, Java 21, relative Vite base, Capacitor sync and Gradle assembleDebug. Verify package identity, HTTPS-only assets, cleartext policy, version metadata, generated manifest permissions and target SDK before store release. Generated Android files are not tracked, so manifest review must use generated output.

## jl-093 Debug APK artifact naming and upload
Dedicated workflow uploads app-debug.apk as titan-brain-v50-debug-apk using actions/upload-artifact@v4, errors if absent, and retains it seven days. This is a debug artifact, not a signed Play release.

## jl-094 Release signing secret policy
Never commit keystores, passwords or service-account JSON. Debug builds do not use release keys. Future signing must use protected GitHub Environment secrets, least-privilege permissions, explicit approval and a separate release job. Never echo secrets or include them in artifacts.

## jl-095 Artifact existence verification
The upload step uses if-no-files-found: error, so missing APK fails the job. Verify completed run, artifact name, size, commit SHA and expiration before sharing a download link.

## jl-096 GitHub Actions job boundaries
Separate web validation (tests/build/android-web check), Android toolchain (Node/Java/Gradle), Capacitor sync, assembleDebug and artifact upload. Keep contents permission read-only unless explicitly required; do not grant release signing permissions to debug jobs.

## jl-097 Workflow permission and branch safety
The dedicated debug workflow declares permissions.contents=read and has no release-signing or main-branch write step. PR merges remain guarded by green checks and squash merge.

## jl-098 Version code and version name policy
Use monotonically increasing Android versionCode for store releases; never reuse a published code. versionName uses MAJOR.MINOR.PATCH and debug builds are distinguished from release candidates. Current tracked Capacitor config does not define versionCode/versionName; set these in generated/native Gradle before store release.

## jl-099 Play internal testing checklist
Verify application ID and signing identity; increment versionCode; upload signed release AAB/APK to internal track; add tester groups; provide release notes and privacy/data-safety disclosures; test install/update, launch, offline, multiplayer, audio, safe areas and crash reporting. Halt rollout for blockers. Do not publish production as part of this prototype sprint.

## jl-100 End-to-end APK smoke checklist
Install debug APK on physical Android; launch cold/warm; verify portrait/landscape; start local game; roll/move pawns; check boost/swap/capture/finish; toggle SFX/ambience; background/resume; test offline and multiplayer; rotate; inspect logcat for fatal errors; confirm relaunch and no blank WebView. Record device, Android version, artifact SHA/size and result.

## Verification boundary
These are readiness contracts and workflow-level tests, not proof of physical-device installation or Play Console acceptance. jl-088 and jl-092 remain pending: durable crash recovery is not wired, and generated AndroidManifest.xml is not tracked for a source-level capability audit.
