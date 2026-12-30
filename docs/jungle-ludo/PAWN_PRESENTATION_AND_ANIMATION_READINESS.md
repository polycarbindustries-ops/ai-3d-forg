# Jungle Ludo pawn presentation, provenance and animation-readiness contract

This document closes the asset-contract tasks `jl-037`–`jl-040` and records the preconditions for `jl-044`–`jl-045`. It does not claim that Mixamo clips have been downloaded, licensed, retargeted or shipped.

## Shared scale and ground contact (jl-037)

- Each shipped animal GLB root uses a finite, positive, uniform authored scale. The scale value is asset metadata and is not assumed to be exactly 1.0.
- The authored model's lowest point is normalized to local Y=0. The root must not be re-scaled or vertically offset by the renderer.
- The game scene places the model at the shared board anchor Y=0.22. Board navigation, home positions and collision sizing remain game-space concerns, separate from the GLB pivot.
- Horizontal pivot offsets must remain within 0.1 scene units. The shared collision radius remains `PAWN_COLLISION_RADIUS`.
- `PAWN_PRESENTATION_CONTRACT` is the source of truth; tests cover all six shipped GLBs and board/home anchors.

## GLB metadata validation (jl-038)

The deterministic test suite verifies GLB 2.0 magic/version/declared byte length, a bounded JSON first chunk, glTF asset version, scene and root references, root matrix finiteness and uniform positive scale, grounded pivot, valid child-to-mesh references, POSITION/NORMAL attributes, accessors and buffer declarations. These checks validate structural metadata, not visual quality or physical-device rendering.

## Thumbnail and loading placeholder policy (jl-039)

- Current pawn selection is text-labelled and keyboard/touch operable; do not block match setup on optional thumbnail generation.
- The existing scene loading message remains the first-load placeholder. Asset-load failure must continue to use the current procedural fallback and must not leave a blank pawn.
- If original local thumbnails are introduced later, each must map to the same six pawn IDs, have meaningful alternative text, preserve aspect ratio, and have a text fallback. No remote image service or runtime thumbnail request is allowed.
- A thumbnail is decorative and must never become the only way to identify or select a pawn.

## Asset provenance and licensing (jl-040)

| Asset set | Current source | External asset dependency | Review status |
|---|---|---|---|
| Six animal pawns | Repository generator `scripts/generate-jungle-ludo-glbs.mjs`, using procedural Three.js geometry and materials | None recorded | Generated in-repository; retain source and review repository ownership/redistribution rights before external release |
| Jungle tree, wooden dice, pedestal | Same repository generator | None recorded | Generated in-repository; retain source and review repository ownership/redistribution rights before external release |

The generator and checked-in GLBs are the provenance trail available in this repository. This is not a legal opinion or proof of copyright ownership. Before public distribution, record the responsible author, source commit, generation command, asset hash, and any applicable third-party license or attribution. Do not add third-party models, textures, Mixamo clips or paid services without a separate license and zero-spend review.

## Mixamo rig compatibility checklist (jl-044)

The currently shipped pawn GLBs are static geometry assets; they are not asserted to contain a skin, skeleton or animation clips. Before a Mixamo clip can be used, a future rigged pawn asset must pass all of the following:

1. A skinned mesh and skin are present, and every joint index resolves to a valid node.
2. The skeleton has a stable root/hips chain and documented bone names, axes and rest pose.
3. Mesh bind pose and inverse-bind matrices are valid; no negative or non-uniform scale is introduced.
4. Each of the six pawn identities has a verified compatible rig, or a documented retarget map with explicit exceptions.
5. Idle, locomotion and capture-reaction clips are checked for foot sliding, clipping, and visual readability at the shipped camera distance.
6. Clip source, license, attribution, author and source hash are recorded before inclusion.

A static GLB must not be treated as animation-ready merely because it loads successfully.

## Retargeting and root-motion policy (jl-045)

- Game rules own pawn position. Animation is presentation-only and must not change tile index, collision, turn ownership or multiplayer state.
- Retargeted clips must be in-place. Root translation and yaw are stripped or neutralized before playback; the board path remains the sole movement authority.
- Preserve the authored grounded pivot and positive uniform root scale. The scene anchor is applied once by the renderer.
- Missing, invalid or incompatible clips fall back to the current static GLB/procedural pawn without blocking the match.
- Blend changes must be bounded and deterministic; no clip may create a second independent movement controller.
- Animation files remain out of the repository until source and license review is complete.
