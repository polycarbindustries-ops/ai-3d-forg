# Jungle Ludo safe tiles, home entry and capture events

This contract closes roadmap tasks `jl-057`–`jl-060`. It records and tests deterministic game-engine behavior; it does not add a reward economy or change multiplayer authority.

## Safe tiles (jl-057)
- Safe-tile identifiers are **global route indices**, not player-relative progress values.
- The safe indices are `0, 8, 13, 21, 26, 34, 39, 47`.
- Landing on a safe tile never captures an opposing pawn sharing that global tile.
- Safe-tile status suppresses capture; it does not rewrite turn ownership or disable a separately configured Power Tile.

## Home entry and exact finish (jl-057, jl-058)
- The shared route contains progress values `0`–`51`.
- Home-stretch entry begins at progress `52`; the finish boundary is exactly `57`.
- A pawn must land exactly on `57` to finish. Overshoot is illegal and leaves the pawn in place.
- Home-stretch and finished pawns do not resolve shared-route Power Tiles or captures.
- Dice faces must be integers from 1 through 6.

## Capture event and presentation (jl-059)
- A capture is emitted only after a legal move lands on a non-safe shared-route tile occupied by an opponent.
- The captured pawn returns to base (`progress: -1`).
- The event type remains `capture`; its presentation cue is the non-violent `soft-leaf-burst`.
- The visual cue is presentation-only. The game engine remains authoritative for pawn position and turn state.

## Reward-state boundary (jl-060)
- The current game state has no score, currency, loot or capture-reward system.
- Capture grants no reward and does not independently grant an extra turn.
- No reward fields are added to capture events. Future reward mechanics require a separately reviewed game-design change and deterministic tests.

## Verification
`tests/unit/jungleLudoSafeTileHomeEntryCapture.test.js` covers safe-tile mapping, safe landing behavior, home-stretch entry, exact finish, overshoot rejection, dice validation, capture event payload, no-reward behavior and turn ownership.
