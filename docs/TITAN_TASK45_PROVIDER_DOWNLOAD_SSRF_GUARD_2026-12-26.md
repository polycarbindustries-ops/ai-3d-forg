# TITAN BRAIN V50 — Task 45: Provider Download SSRF Guard

Date: 2026-12-26
Branch: `titan-v50/task-45-provider-download-ssrf-guard`

## Objective
Harden server-side model downloads returned by the Hugging Face/Gradio generation providers against SSRF, unsafe redirects, DNS rebinding, credential leakage, and oversized responses.

## Changes
- Added `server/security/providerDownloadGuard.js`.
- Restricts downloads to HTTPS on approved Hugging Face provider domains (`hf.space`, `huggingface.co`, `hf.co`) and their subdomains; rejects URL credentials, nonstandard ports, IP literals, and unapproved hosts.
- Resolves each hop before connecting; rejects the entire DNS answer set if any address is private, loopback, link-local, reserved, or otherwise non-public.
- Uses a pinned DNS result with the HTTPS request lookup callback, preventing a second DNS resolution from silently changing the connected address.
- Handles redirects manually, revalidating each destination and limiting redirect count to three.
- Sends the Hugging Face bearer token only on the first provider request; never forwards it to redirect destinations.
- Applies timeouts and a 100 MiB streamed response cap; verifies the downloaded bytes still have the GLB signature in the server integration.
- Added adversarial unit tests for URL policy, private IPs, mixed DNS answers, redirects, token forwarding, size limits, and empty responses.
- Replaced direct `fetch(... redirect: "follow")` in `server/server.js` with the guarded downloader.

## Security notes and limits
- The host allowlist is intentionally conservative. If Hugging Face changes its legitimate file-delivery domains, downloads will fail closed until the new domain is reviewed and explicitly added.
- DNS answers are checked and the chosen address is pinned for each request; TLS certificate validation and hostname SNI remain enabled by Node HTTPS.
- The response size limit is enforced while streaming, not solely from Content-Length.
- This does not establish provider authenticity beyond HTTPS, domain allowlisting, and the returned GLB signature; deeper GLB parsing/malware scanning remains separate work.
- Tests use injected DNS and transport adapters for deterministic adversarial cases. CI does not perform live provider downloads, production probes, or deployment changes.
- No secrets, paid services, production environment changes, merges, or deployments were used.

## Verification
Final GitHub Actions run: `51949319366` — success. All unit/integration tests passed and `npm run build` succeeded.
