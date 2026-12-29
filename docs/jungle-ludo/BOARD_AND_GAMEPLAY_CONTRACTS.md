# Jungle Ludo board and gameplay contracts

## Board coordinate and tile indexing (jl-002)

- The shared outer route contains exactly 52 tiles, indexed from 0 through 51.
- Each route entry is a board-grid coordinate: `x` and `y` are finite integer grid positions in the 0–13 board coordinate space.
- `BOARD_CONFIG.path[index]` is the authoritative mapping from global tile index to board coordinate.
- Player progress is relative to that player's start tile. For progress 0–51, the global index is `(player.startIndex + progress) % 52`.
- Home-stretch progress 52–57 is not part of the shared outer route and is read from that player's six-coordinate home stretch.
- The 3D scene transform is centered at board coordinate (6.5, 6.5): world X = (x − 6.5) × 0.56, world Z = (y − 6.5) × 0.56. The optional world Y is supplied by the caller.
- Invalid global tile indices return null from `getTileCoordinate`; invalid player/progress pairs return null from `getGlobalTileIndex`.

## Game-state serialization (jl-005)

- Serialized snapshots are JSON envelopes with `schemaVersion: 1` and a `game` object.
- The codec validates the four-player/four-token layout, turn fields, deterministic RNG state, bot-player identifiers, token progress/finish consistency, and winner consistency.
- Deserialization rejects malformed JSON, unsupported schema versions, and invalid snapshots. It returns a detached copy.
- The snapshot contains gameplay state only. Online session tokens, room secrets, WebSocket state, DOM nodes, and Three.js resources must never be included.

## Turn and gameplay event contracts (jl-007, jl-010)

- Turns cycle in the fixed player order Amber → Jade → Azure → Crimson.
- A legal six grants an extra turn; a third consecutive six forfeits the turn and resets the streak.
- A non-six legal move advances the turn. A no-legal-move bot turn also advances. A completed game records its winner and stops further play.
- Stable gameplay event types are: `move`, `finish`, `win`, `capture`, `power-boost`, and `power-swap`. Event payloads may add fields, but consumers should branch on these stable type strings.
