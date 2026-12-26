# TITAN BRAIN V50 — Task 53: Multi-source Research & Compact Research UI

Date: 2026-12-26
Branch: `titan-v50/task-53-multi-source-research-compact-ui`
Status: draft implementation committed; CI passed.

## Goals
- Replace Wikipedia-only research with bounded, parallel discovery across independent scholarly metadata sources.
- Keep research visible and attributable, but never force users to scroll through a long report.
- Correct Task 52's outdated integration assertion after public credential errors were sanitized.

## Implemented
- `server/agent/researchAgent.js`: Crossref, Europe PMC and arXiv adapters. Requests use fixed HTTPS endpoints, redirect rejection, 10-second timeout, 1 MiB response cap, 3 records per source, partial-failure tolerance, and generic error handling. Results link to original DOI / Europe PMC / arXiv pages and identify their source.
- Research returns metadata discovery only, not a claim-verified synthesis or a license grant for full-text reuse.
- `server/agent/masterAgent.js`: removes Wikipedia-specific research metadata and describes multi-source publication discovery.
- `www/js/agent.js`: research panel uses native collapsed `details/summary`. Users see a compact Research & Sources row and can expand it only when they want the report. No research text is forced into the main scroll flow.
- `tests/integration/serverSecurity.test.js`: expects a generic public error instead of the internal HF_TOKEN configuration detail.
- `tests/unit/researchAgent.test.js`: tests multi-source results, partial failures, total failures, empty queries, redirect rejection and response size caps.

## UX decision
Research transparency remains available through original source links, while the report is collapsed by default directly beneath the 3D workflow. Opening it is optional; closing it restores the compact layout. The disclosure uses native browser semantics for keyboard and assistive-technology support.

## Limitations
- These adapters search publication metadata only. They do not download full text, perform evidence synthesis, or certify claims.
- Provider terms, per-record licensing and permitted reuse must be reviewed before any content is stored, redistributed or used for training.
- Government datasets, official software documentation, app-market listings, public reviews and product trend sources remain future adapters.
- No scraping of private accounts, paywalled content, login-only data or personal messages.
- No production changes, deployments, merges, paid services, credentials or database migrations.

## Validation
Workflow: `.github/workflows/task53-multi-source-research-compact-ui-tests.yml`
Checks: `npm test` and `npm run build`.
CI result: PASS — run 51952523429; 250/250 tests passed and `npm run build` passed.
