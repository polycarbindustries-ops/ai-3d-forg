# Jungle Ludo Multiplayer Lifecycle and Gameplay QA Contract

## jl-076 Lobby ready/start lifecycle
Current lobby lifecycle is waiting → playing → finished. The host starts the match; unoccupied seats become named bots. There is no per-seat ready flag or readiness quorum. UI must not display a ready-check that the server does not enforce.

## jl-077 Membership transitions
A room begins with the host in the amber seat. Joining assigns the next available canonical seat. A room has four seats and rejects a fifth member. A room stops accepting joins after the host starts the match. Explicit leave and socket close both detach the member and transfer the seat to a bot.

## jl-078 Disconnect grace and bot takeover
Current policy is immediate bot takeover on explicit leave, socket close or socket error; there is no grace timer. The session digest is invalidated and the disconnected seat is marked as a bot. The UI should explain that the seat is bot-controlled and must not promise a reconnect grace period.

## jl-079 Snapshot reconciliation
The server room snapshot is authoritative. Clients should replace their displayed room/game snapshot with the newest room_state broadcast and derive local controls from the current player, pending roll and legalMoves. Do not merge client-predicted token positions into the server snapshot. A snapshot is a detached clone and excludes session-token hashes.

## jl-081 Board path traversal
The shared route is 52 unique orthogonally connected coordinates and wraps from tile 51 to tile 0. Player-specific global tile indices are offsets over this route. Home stretches and exact finish are separate from the shared route.

## jl-082 Pawn selection and movement
Only the active player's legal token IDs may be selected after a server/game dice roll. A base token requires a six to leave; a route token may advance only when it does not overshoot the finish. A rejected move does not mutate the supplied game state.

## jl-083 Power-tile scenarios
Boost tiles add exactly three progress when the result stays within finish. Swap tiles select the eligible opponent route pawn with greatest progress, then token ID ascending. Capture resolves before power-tile targeting; power effects do not override normal turn rules.

## jl-084 Capture and respawn
Landing on an unsafe shared-route tile captures opposing pawns on that tile and returns each captured pawn to base (progress -1). Safe tiles prevent capture. Capture is a presentation event only and grants no score, currency or reward.

## jl-085 Multiplayer turn order
The room server owns turn index and pending roll. A six retains the active player's turn; an ordinary completed move advances it. Illegal or absent legal moves advance the turn. Clients must render the authoritative turn index rather than infer ownership from animation completion.

## Verification and intentionally open work
The deterministic unit suite covers these contracts. jl-080 remains pending because transport currently enforces payload size and schema checks but has no per-socket or per-room rate limiter. jl-075 remains pending because request idempotency is not implemented.
