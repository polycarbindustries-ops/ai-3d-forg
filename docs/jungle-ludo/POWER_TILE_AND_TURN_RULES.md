# Jungle Ludo Power Tile and turn-resolution contract

This contract closes roadmap tasks `jl-051`–`jl-056`. It documents and tests the existing deterministic rules; it does not introduce network-authoritative changes or new game modes.

## +3 Power Tile (jl-051, jl-054)

- Boost tiles are at global route indices 5, 18, 31 and 44.
- A legal pawn landing on a boost tile receives exactly three additional progress steps.
- The boost is applied only when the resulting progress does not exceed the exact finish boundary (`FINISH_PROGRESS`). An overshoot does not apply the boost.
- The emitted event is `power-boost` with `steps: 3`.
- Boost resolution happens after landing/capture handling and before turn advancement.

## Swap Power Tile (jl-052, jl-055)

- Swap tiles are at global route indices 11, 24, 37 and 50.
- Eligible targets are opponent pawns that are not finished and are currently on the shared route (progress 0–51). Pawns at base or already finished are excluded.
- Deterministic target order: highest player-relative progress first; ties resolve by ascending token ID.
- Swap exchanges the two progress values and emits `power-swap` with both pawn identities.
- If no eligible opponent pawn exists, the tile is a no-op and no swap event is emitted.

## Resolution order (jl-053)

For a legal move, the authoritative sequence is:

1. Validate the rolled face and selected token.
2. Move the token and emit `move`.
3. If the landing tile is unsafe, resolve any capture and emit `capture`.
4. Resolve the landing Power Tile, if any, and emit `power-boost` or `power-swap`.
5. Apply turn ownership/extra-turn rules.

A finish transition is resolved before route-tile effects; a pawn that enters the home stretch or finishes does not trigger a route Power Tile.

## Turn ownership and extra turns (jl-056)

- A rolled six grants the current player another roll, subject to the existing three-consecutive-sixes limit.
- The third consecutive six forfeits the turn and resets the streak.
- A normal move advances to the next player. A no-legal-move turn also advances.
- Power Tile effects never independently grant or remove a turn. Turn ownership is controlled by the dice/turn state machine, not by a boost or swap.
- The same deterministic game engine remains shared by local, bot and server-authoritative room flows.

## Verification

`tests/unit/jungleLudoPowerTileRules.test.js` covers all eight Power Tile coordinates, +3 movement, deterministic swap tie-breaking, no-target behavior, capture-before-swap ordering, and turn ownership on ordinary and six rolls.
