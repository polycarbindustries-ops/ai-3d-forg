# Jungle Ludo animation manifest, blending, budgets and licensing

This contract closes `jl-046`–`jl-050`. It defines a safe integration boundary only; it does not claim that animation clips or rigged pawn models have been shipped. The six current pawn GLBs are static geometry and remain the default presentation.

## Manifest schema (jl-046)

- Schema version is `1`, asset format is local GLB, and pawn IDs are exactly lion, snake, monkey, turtle, fox and rat.
- Each pawn exposes the same `idle`, `move` and `capture` slots.
- A slot is either `unavailable` with a null clip and `not-reviewed` license status, or `ready` with a safe relative GLB path, rig ID, source, approved license status, attribution and SHA-256 digest.
- Remote URLs, absolute paths, traversal paths and unreviewed clips are rejected.
- No third-party clips are currently included. All 18 slots intentionally remain unavailable.

## Transition and blend rules (jl-047)

- Allowed transitions are idle→move, move→idle, move→capture, capture→idle and idle→capture.
- Default cross-fade is 120 ms; capture reaction blend is 100 ms; no blend may exceed 180 ms.
- At most one clip is active per pawn. Capture is a brief, non-contact reaction; no violent staging or impact is required.
- Root motion is in-place only. The game engine remains authoritative for tile position, collision, turn ownership and multiplayer state.
- Missing or invalid clips do not delay or block a turn.

## Compression and clip budgets (jl-048)

| Clip | Maximum duration | Maximum encoded size per pawn |
|---|---:|---:|
| Idle | 4.0 s | 32 KiB |
| Move | 1.25 s | 48 KiB |
| Capture reaction | 0.9 s | 48 KiB |

- Maximum total animation payload is 128 KiB per pawn and 768 KiB across all six pawns.
- Target keyframe sampling is at most 30 Hz; translation and rotation channels use 16-bit quantization where supported by the export pipeline.
- Animation payload is separate from the existing 256 KiB per-static-GLB budget; it must not silently inflate the static pawn asset budget.
- These are acceptance ceilings for future assets, not measurements of assets that do not yet exist.

## Missing-animation fallback (jl-049)

`resolvePawnAnimation` returns a clip only when the manifest entry is complete, local, ready and license-approved. Missing, unknown, malformed or unlicensed entries return `null`, which means keep the current static GLB or procedural pawn. The fallback must never block match setup, movement, capture resolution or multiplayer synchronization.

## Attribution and license review (jl-050)

Before any animation asset is committed, record:

1. Original source URL or repository path and the retrieval/generation date.
2. Author/creator, asset title, exact license version and required attribution.
3. Permission for modification, retargeting, redistribution and commercial use.
4. Original file SHA-256, rig identity, target pawn IDs and source commit.
5. Reviewer and approval status; unapproved assets must remain unavailable in the manifest.

Do not scrape, mirror or redistribute assets from Mixamo or another catalog without checking its current terms and the specific asset license. Do not add paid services or paid content. This checklist is an engineering gate, not legal advice.

## Current limitations

The checked-in animal GLBs contain no skins and no animation clips. The idle, movement and capture clip mapping tasks `jl-041`–`jl-043` remain pending until six compatible rigged assets and approved clips exist. No fake clip paths or placeholder animations are presented as completed work.
