# TITAN BRAIN V50 — Task 41: Bounded Research Source Registry

Date: 2026-12-26  
Branch: `titan-v50/task-41-bounded-research-source-registry`

## Delivered
- Added `www/js/researchSourceRegistry.js` with HTTPS-only source validation, explicit domain allowlisting, credential and nonstandard-port rejection, local/private host rejection, approved-license and rights-evidence checks.
- Added a bounded in-memory registry with source-ID deduplication, a hard maximum of 100 sources, and a hard maximum of 10 sources per domain.
- Added deterministic freshness classification (fresh, stale, future-dated, unknown).
- All listed sources are marked human-review-only and not eligible for automatic model training.
- Added unit tests and a dedicated GitHub Actions workflow.

## Safety and scope
This is a source registry and policy layer, not a web crawler or downloader. It does not fetch pages, execute page scripts, resolve DNS, inspect devices, or train models. Before any future fetcher is connected, server-side code must enforce DNS/IP checks after resolution, redirect revalidation, response-size and content-type limits, per-domain rate limits, robots/terms/license review, malware scanning, privacy review, and prompt-injection isolation. The current in-memory registry is not durable across restarts.

## Verification
CI status: rerun pending after correcting escaped IPv4/IPv6 regular expressions found by the first test run. Do not mark complete until the Task 41 workflow passes tests and production build.

## Governance
No secrets, paid services, private user data, production changes, merges, or deployments were used. Changes remain on a separate draft branch for owner review.
