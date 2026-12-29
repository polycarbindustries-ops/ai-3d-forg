# Jungle Ludo world, fallback and camera specification

This document records behavior verified in the current implementation. It is a project contract, not a claim that every visual has been physically QA-tested on Android.

## Offline single-player fallback (jl-009)

- Local Pass & Play and Play vs Jungle Bots are client-side game modes and do not require the WebSocket room service.
- The online client is initialized only when the online mode is opened. A failed connection, missing WebSocket implementation, server wake-up timeout, or dropped connection is reported as an offline/error state with retry or local-mode guidance.
- Online connection failure does not replace the local game engine or require a room session to play locally.
- Online session tokens remain private; public online state strips the token.
- A free Render instance may need time to wake. The UI explains this rather than silently treating a slow wake-up as a local game.

## Jungle board geometry and visual direction (jl-011, jl-012)

- The board uses a 14 × 14 integer grid (coordinates 0–13) and a 52-tile perimeter route.
- The route is a single ordered perimeter: top edge left-to-right, right edge top-to-bottom, bottom edge right-to-left, then left edge bottom-to-top, without duplicate corner tiles.
- Four six-tile home stretches run inward toward the center along the cardinal axes. Player starts are at global route indices 0, 13, 26 and 39.
- Eight safe tiles and eight power tiles are data-driven by global route index. Four boost tiles advance three steps; four swap tiles trigger a swap effect.
- The scene is a readable jungle board: earthy wood/stone base, foliage-green safe tiles, gold boost tiles, violet swap tiles, four player-color home lanes, and a central Crown Cave/crown landmark. Existing GLB assets are preferred; procedural fallback geometry preserves playability if an asset fails to load.
- Keep the four player lanes, route markings and central landmark visually distinct. Avoid decorative props obscuring tile centers or pawn selection.

## Board-to-world transform (jl-013)

- boardToWorld({x,y}, height) maps board-grid X to world X and board-grid Y to world Z.
- The board origin is centered at (6.5, 6.5); spacing is 0.56 world units per grid step.
- World X = (x - 6.5) × 0.56; world Z = (y - 6.5) × 0.56; world Y is the supplied height (default 0).
- The perimeter route and home stretches use this same transform. Invalid/non-finite coordinates are rejected rather than silently clamped.

## Camera framing (jl-017)

- Landscape and near-square containers retain the current 42° perspective framing and baseline camera position.
- Narrow portrait containers use a modestly wider field of view and a bounded pull-back to keep the complete board in frame.
- Resizing and WebGL context restoration must recompute the same deterministic framing. Reset View must use the current container aspect ratio.
- This is a responsive framing rule; actual device-specific visual acceptance still requires Android hardware testing.
