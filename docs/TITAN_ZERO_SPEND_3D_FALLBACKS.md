# Zero-spend 3D Studio fallback architecture

## Execution order

1. **Existing remote image-to-3D route** — retained behind the current owner gate and Hugging Face quota guard. The guard remains fail-closed; a token or environment flag is not proof of free quota.
2. **Offline image relief GLB** — available directly from the Image-to-3D panel and automatically selected for recognized quota/provider-unavailable errors. It embeds the uploaded image as a texture on a shallow, centered standee with a circular base and exports a binary GLB using Three.js GLTFExporter.
3. **Offline text templates** — the existing procedural text-to-3D generator is used when the remote text route is unavailable or reports a quota lock.
4. **Jungle Ludo animal presets** — the six existing procedural pawn presets remain the best fully local 3D animal pawn path.

## Honest quality boundary

The image fallback is a **textured 2.5D relief/standee**, not a neural reconstruction, not a watertight scan, and not a model that infers unseen surfaces. Transparent PNG/WebP alpha is retained by the face texture; the support frame remains a rounded rectangular standee. It is suitable as a board token, sign, portrait prop, or prototype placeholder. Use the procedural animal presets for volumetric pawns until a genuinely free, reachable GPU inference service is verified.

Video continues to sample local frames and send its selected frame through the same image route. When the cloud route is quota-blocked, the selected frame can become an offline 2.5D standee GLB. This is not multi-view reconstruction.

## Open-source model candidates

- **TripoSR**: MIT-licensed single-image reconstruction model and a viable self-host candidate, but the official hosted browser workflow currently requires account credits. Do not call the hosted service under the zero-spend policy. Self-hosting still requires compatible local compute and model weights; no phone-side GPU capability is assumed.
- **InstantMesh / TRELLIS / Stable Fast 3D**: retain as adapter candidates only. A public Space showing RUNNING does not prove its endpoint is free, available to this account, or compatible with this app's request schema.
- **Shap-E**: possible low-detail research fallback, but not treated as a verified Android-browser runtime.

## Safety and release gates

- Never bypass owner access checks for remote requests.
- Never enable a paid plan, paid API, paid GPU, or automatic billing.
- Never infer free quota from an environment variable.
- Do not report 2.5D output as AI-generated 3D.
- Before a release, run unit tests, web build, Android web-bundle checks, and inspect the generated GLB in the app viewer. Physical-device performance and game integration require a real Android acceptance pass.
