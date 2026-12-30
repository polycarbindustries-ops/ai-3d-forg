# Jungle Ludo multiplayer command safety

## Duplicate-command idempotency (jl-075)
Clients should attach a unique `requestId` (8–96 ASCII letters, digits, dot, underscore, colon or hyphen) to each command and reuse that exact ID only when retrying the same payload. The transport keeps a bounded per-connection cache of the most recent 128 successful IDs. A retry with the same ID and same serialized payload is acknowledged as a duplicate and is not executed again; reusing an ID for a different payload is rejected. IDs without a matching cached entry are treated as new commands. This is an in-memory, connection-scoped guarantee, not durable exactly-once delivery across reconnects or server restarts.

## Rate limits and validation (jl-080)
The WebSocket transport rejects non-JSON/non-object messages and payloads larger than 8 KiB. It applies a sliding-window limit of 40 messages per connection per 10 seconds (configurable in tests and server construction). Invalid or over-limit requests receive an error response; rejected requests do not mutate room state. Room operations continue to validate room codes, session tokens, active turns, pending rolls and legal pawn moves in the authoritative room service. Display names are stripped of markup/control characters and capped at 32 characters. Session tokens remain private and only token hashes are stored server-side.

The guard is process-local and intentionally does not claim distributed rate limiting. A multi-instance deployment would need shared infrastructure before making that claim; no paid or external dependency is introduced here.
