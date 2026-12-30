# Jungle Ludo Multiplayer Protocol Contract

This records the existing server-owned room protocol and identifies hardening boundaries. It does not claim reconnect resume or command idempotency, which are not implemented.

## jl-071 Room and identity
The server allocates a 4–6 character room code, assigns seats from the canonical board player list, and issues a random per-seat session token. Only a SHA-256 digest is retained. Public room snapshots omit token hashes and pending server internals. Display names are sanitized and limited to 32 characters.

## jl-072 Server-authoritative turns
The server owns dice generation, current turn, legal move calculation and token movement. The client cannot supply a trusted dice face. A move requires an authenticated connected human seat, active match, current turn and a token in the pending roll legal-move list. Host identity is required to start a match.

## jl-073 Reconnect boundary
Current transport supports room-state retrieval only for an already attached socket. A new socket cannot reclaim an existing seat after disconnect because session-token resume is not implemented. Disconnect converts the seat to a named bot and invalidates the previous token. Do not advertise reconnect/resume as supported.

## jl-074 Message schema
Inbound messages are JSON objects with an action discriminator. Supported actions: create_room(displayName, seed), join_room(code, displayName), room_state, start_match, roll_dice, move_token(tokenId), leave_room. Payloads are capped at 8 KiB by default. Invalid JSON, non-object payloads, unsupported actions and oversized messages return an error. The server ignores client-supplied dice faces.

## jl-075 Idempotency
The current protocol does not accept a request ID or deduplicate repeated state-changing commands. Clients must not automatically retry start_match, roll_dice or move_token after uncertain delivery. A future protocol revision must add bounded request IDs, per-seat deduplication, replay-safe responses and expiry before marking this task complete.

## Security and compatibility
Keep /ws/jungle-ludo isolated from /health and /api/agent/*. Never expose session tokens in room_state broadcasts. Preserve server validation as authority.
