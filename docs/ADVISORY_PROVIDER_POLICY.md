# Advisory-only provider review policy

## Core decision rule

TITAN BRAIN may receive warnings, bug reports, model recommendations, and suggestions from providers or external research. Every such result is stored and displayed as a structured **Advisory / Suggestion**.

- Advisory records are evidence for human review, not instructions.
- `decision` is always `advisory-only`.
- `applied` is always `false`.
- Provider suggestions cannot edit source files, change environment variables, switch providers, change models, alter quotas, disable safety checks, or execute actions.
- The project owner/maintainer reviews a suggestion and decides whether it is correct and aligned with the original architecture.

## API behavior

- Owner-authenticated `GET /api/advisories` returns recent advisory records.
- Owner-authenticated `POST /api/advisories` accepts a bounded, sanitized advisory record.
- Public `GET /api/providers` exposes only credential-presence and advisory-mode status, not private advisory history.
- `GET /api/providers`, `GET /api/config`, and successful agent-plan responses include advisory-only diagnostics.
- `POST /api/chat` returns a structured advisory when live provider execution is locked or unavailable.
- Background Wikipedia research does not delay agent planning. Its completion/failure is recorded as an advisory; it does not change the plan.

## Credentials and spend controls

- API credentials are read only by backend modules from `process.env` / Render environment secrets.
- Never place API keys in HTML, browser JavaScript, local storage, URLs, logs, chat messages, or repository files.
- A configured key proves only that a value exists. It does not prove authentication, free-tier eligibility, remaining quota, or successful API access.
- Gemini, Groq, Cohere, Cloudflare Workers AI, and other model-provider calls remain disabled by the zero-spend policy unless an independent free-tier verification mechanism is implemented and reviewed.
- Hugging Face quota environment flags are treated as claims only. `HF_FREE_QUOTA_VERIFIED=true` and a positive declared count cannot enable calls. HF generation remains fail-closed until independent verification exists.
- Automated tests use mock data and do not call real provider APIs.

## Advisory payload

A record contains `source`, `severity`, `code`, `title`, `message`, `suggestion`, `decision`, `applied`, and `receivedAt`. The server bounds field sizes, redacts common credential patterns, keeps a bounded in-memory history, and logs metadata only.
