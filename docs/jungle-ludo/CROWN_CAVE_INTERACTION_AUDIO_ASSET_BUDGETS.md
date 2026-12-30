# Crown Cave interaction, ambience and asset budgets

This document closes the Crown Cave interaction-boundary, visibility, ambience and asset-budget requirements. The limits below are design/QA contracts; they do not claim that unimplemented texture variants or additional audio recordings already exist.

## Interaction trigger boundary (jl-026)

- The interaction volume is a vertical cylinder centered on the Crown Cave scene origin.
- Horizontal radius: 1.35 scene units.
- Vertical range: Y=0 through Y=1.65, inclusive.
- The pure helper `isWithinCrownCaveInteraction(point)` rejects missing or non-finite coordinates and points outside the cylinder.
- This helper defines a reusable spatial boundary only. It does not award a win, alter pawn movement, or bypass game-engine state validation.

## Central landmark visibility (jl-027)

- The crown landmark group and rune meshes remain attached to the board scene graph in Low, Balanced and High quality tiers.
- Quality tiers may reduce effects such as antialiasing, shadows and firefly count; they must not hide the crown landmark.
- Visibility regression tests verify the scene graph attachment and guard against a hard-coded hidden crown group.
- Physical-screen contrast and camera occlusion still require manual Android QA.

## Ambience and event cue map (jl-028)

| Cue | Event / state | Expected behavior |
|---|---|---|
| Jungle ambience | User enables Ambience | Quiet, continuous low-level bed; current oscillator-based implementation uses 72 Hz and 108 Hz sine tones. |
| Dice rattle | Dice roll | Short per-action sound, independent of ambience. |
| Chime | Boost or swap tile | Brief positive confirmation. |
| Drum | Win event | Short victory accent. |
| Click | UI or pawn action | Short confirmation tone. |
| Mute All | User enables global mute | Stops ambience and suppresses sound effects. |

- Audio remains opt-in and is started only through the existing user-controlled Ambience toggle.
- Respect persisted preferences and the existing Mute All / SFX mute controls.
- Do not introduce autoplay, external audio downloads, paid sound services, or new dependencies.

## Cave asset LOD and texture limits (jl-029)

The current Crown Cave is primarily procedural geometry with one pedestal GLB. These are target budgets for future imported cave assets and QA checks:

| Asset class | Target triangle budget | Texture limit |
|---|---:|---|
| Cave base / entrance | 4,000 | 512 × 512 |
| Pedestal | 2,000 | 512 × 512 |
| Crown landmark | 1,500 | 256 × 256 |
| Rune / small accent | 250 each | 128 × 128 |

- Prefer one material per procedural landmark part and avoid unnecessary transparent materials.
- Any future LOD variants should retain the same pivot, scale and origin contract; do not add duplicate variants until a measured low-end device need is demonstrated.
- Keep the existing nine local GLBs and mobile payload budget tests intact.
- Texture limits are maxima, not a requirement to add textures to currently untextured procedural parts.

## Missing-asset fallback behavior (jl-030)

- The central pedestal is the only GLB-backed Crown Cave manifest entry.
- Its load path resolves through the manifest ID `central-pedestal` and uses the manifest's `pedestal` procedural fallback when the GLB fails.
- Fallback errors continue to be reported through the existing `onAssetFallback` callback.
- Unknown or procedural-only manifest IDs are rejected by the focused helper instead of silently selecting another asset.
- Cave base, entrance, crown and runes remain procedural and therefore do not depend on network asset availability.

## Compatibility and safety

These contracts do not change game rules, win validation, player turns, room-code multiplayer, WebSocket messages, agent APIs, accessibility controls, or the Sprint Bot. They introduce no external services, new dependencies, or paid assets.
