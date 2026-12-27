# TITAN BRAIN V50 — Local-first / offline-first implementation

## Source files
- `www/js/localFirstStore.js`: IndexedDB asset cache, bounded chat queue, localStorage queue fallback.
- `www/js/localFirstBootstrap.js`: service-worker registration and online/offline events.
- `public/service-worker.js`: offline shell and bounded static-asset cache; API requests are never cached.
- `www/js/prototype/prototypeShell.js`: local pending-chat queue and retry when connectivity returns.
- `www/js/app.js`: cache uploaded and locally generated blob-backed GLB previews; restore most recent cached preview.
- `index.html`: registers the local-first bootstrap.
- `tests/unit/localFirstStore.test.js`: queue bounds and LRU policy tests.

## Storage limits
- 24 MiB maximum IndexedDB GLB preview cache.
- 12 MiB maximum per GLB preview.
- Oldest/least-recently-used previews are evicted first.
- 100 queued chat requests maximum; each serialized request is limited to 256 KiB.
- Static service-worker cache is capped at 45 entries.
- Chat transcript/preferences continue to use the existing localStorage workspace envelope and its export/import flow.

## Queue semantics
- User messages are saved in the local conversation first.
- If offline, backend is not configured, or the request fails with a network/temporary authorization/server error, the bounded queue stores the conversation ID and last 20 messages.
- Retry is triggered at startup and on the browser online event.
- HTTP 401/429/502/503/504 keeps the queue item for later; permanent non-retryable client errors are discarded.
- Queue replay still passes through the existing API client and server owner gate. It does not bypass auth or enable a provider.
- Provider generation remains subject to the zero-spend lock. A successful queue transport response does not itself prove an external AI provider was called.

## Cache semantics
- The service worker caches only same-origin GET shell/static assets; all API paths and cross-origin requests bypass it.
- Uploaded and locally generated blob-backed GLB previews are stored in IndexedDB and the newest cached preview is restored when WebGL is available.
- Remote cross-origin generated URLs are not copied into IndexedDB by this browser-only path.
- Cache storage may be cleared by Android/WebView OS storage management; exports remain the durable chat backup.

## Acceptance still required
- Physical Android/WebView offline → online test.
- Force-stop/relaunch and validate queue durability on supported Android devices.
- Verify actual GLB preview restore and download on device.
- Test low-storage eviction and quota-denied browser behavior.
- Verify service worker scope on GitHub Pages and Capacitor origins.
- Verify owner-code configuration separately; missing server code must remain fail-closed.

## Security and spend
No API key or owner code is stored in this cache module. No provider API is called by the service worker. No paid provider, billing, credit, or fallback behavior is introduced.
