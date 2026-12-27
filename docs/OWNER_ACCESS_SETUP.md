# Owner access control setup

The backend fails closed: AI POST routes return HTTP 503 until `TITAN_ACCESS_CODE` is configured.

## Render setup

1. Open the Render service's Environment page.
2. Add `TITAN_ACCESS_CODE` with a private random value of at least 16 characters (32 or more is recommended).
3. Add `TITAN_RATE_PER_MINUTE=10` and `TITAN_DAILY_LIMIT=200` if you want the defaults explicitly pinned.
4. Save and allow Render to deploy.
5. Open the app's AI Chat workspace and enter the same access code in **Private owner access code**. It is stored only in that browser's local storage and sent in the Authorization header.
6. Do not paste the code into chat, source files, issues, commits, or screenshots.

## Protection behavior

- `/api/agent/plan`, `/api/agent/generate`, `/api/image-to-3d`, `/api/image-to-3d-textured`, `/api/chat`, and `/api/generate` require a valid bearer code.
- Five failed attempts per server-observed client address are throttled for one minute.
- Successful requests are limited to 10 per minute and 200 per UTC day by default.
- `POST /api/stop` is authenticated and can enable/disable the in-memory Emergency Stop. `TITAN_EMERGENCY_STOP=1` keeps it enabled across restarts.
- Rate-limit counters are in-memory and reset when the service restarts. This is a single-instance guard, not a distributed WAF.
- Health and read-only provider/config diagnostics remain public and do not expose secret values.

## Zero-spend policy

Access control does not enable paid or unverified provider usage. Existing provider adapters remain subject to the separate zero-spend/free-quota guards. Do not set free-quota verification flags unless eligibility and remaining free calls have been independently confirmed.
