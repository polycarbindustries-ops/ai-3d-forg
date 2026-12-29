# Jungle Ludo scene architecture, navigation and visual quality contract

This contract describes the current client-side implementation and the explicit options it supports. It does not claim physical-device acceptance.

## Module boundaries (jl-001)

- `boardConfig.js` owns canonical board topology, player starts, home stretches, safe/power tile metadata and index lookup. It has no Three.js or DOM dependency.
- `sceneConfig.js` owns pure board-to-world transforms, asset metadata, HUD projections, camera framing, navigation/collision anchors, quality presets and tile readability tokens. It has no renderer or network dependency.
- `jungleScene3D.js` owns Three.js scene construction, GLB loading, procedural visual fallback, pointer selection, camera/resize/context recovery, rendering and disposal. It receives callbacks and a quality tier; it does not own game rules or online sessions.
- `gameEngine.js` owns deterministic game state, legal moves, dice and bot decisions. It does not import rendering or browser APIs.
- `playable.js` is the browser composition layer. It connects DOM controls to the game engine and scene, and owns mode selection, audio preferences and online-client lifecycle.
- `jungleOnlineClient.js` owns the room transport/client protocol. Server room authority remains in `server/jungleLudoRooms.js` and `server/jungleLudoTransport.js`.
- Keep `/health`, `/api/agent/*`, and `/ws/jungle-ludo` service boundaries isolated; scene modules must not call agent endpoints.

Dependency direction: board/game rules -> pure scene projections -> scene renderer -> browser composition. Online transport is composed by the browser layer, not imported into the game engine or renderer.

## Navigation anchors and collision bounds (jl-015)

- The 52 perimeter route anchors follow the canonical `BOARD_CONFIG.path` order.
- The four six-tile home stretches add 24 home anchors, each tagged with its player ID and local index.
- Every anchor is transformed by `boardToWorld` at pawn navigation height 0.22.
- The conservative pawn collision radius is 42% of the 0.49 world-unit tile size. It is a navigation/overlap contract, not a physics engine.
- Stable anchor IDs are `route-{globalIndex}` and `home-{playerId}-{localIndex}`. No runtime random values are used.

## Low-end Android quality profiles (jl-018)

- `low`: pixel ratio cap 1, antialias off, shadows off, 12 fireflies.
- `balanced` (default): pixel ratio cap 1.5, antialias on, 512px shadow map, 24 fireflies.
- `high`: pixel ratio cap 2, antialias on, 1024px shadow map, 36 fireflies.
- Unknown quality labels resolve to balanced. The caller can explicitly select a tier; this contract does not guess device capability from user-agent strings.
- Quality settings change visual cost only. Game rules, tile coordinates, input handling, online behavior and WebGL restoration remain independent.

## Scene asset fallback (jl-019)

- GLB loading is asynchronous and isolated behind `loadSceneAssetWithFallback`.
- A successful loader result is passed through unchanged.
- A rejected load reports the original error to the fallback callback and resolves with a procedural fallback instead of rejecting scene readiness.
- Asset fallback does not mutate the canonical manifest or game state.

## Lighting and tile readability (jl-020)

- Keep normal route tiles warm wood, safe tiles green, boost tiles gold and swap tiles violet. These four semantic colors must remain distinct.
- Safe, boost and swap tiles retain a restrained emissive cue; normal tiles do not glow. Use the tile color and ring cue together rather than relying on color alone.
- Preserve the existing broad hemisphere fill plus warm directional key and cool-green fill. Avoid increasing exposure or emissive intensity as a substitute for contrast.
- Pawns and interactive tile centers must remain unobscured by decorative props. Shadows are a quality-tier feature, not a gameplay signal.
- Recheck visual legibility on a physical Android screen before release; automated color-token tests do not replace device QA.
