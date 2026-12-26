# TITAN BRAIN V50 — Task 40: Learning Provenance & Quality Gate

Date: 2026-12-26
Branch: `titan-v50/task-40-learning-provenance-quality-gate`
Base: Task 39 consent-aware learning core

## Goal

Add a provenance and content-quality gate before any candidate can enter a future learning review queue.

## Implemented

- `www/js/learningProvenance.js`
  - Supports only explicit source categories: public source, user-selected upload, user-selected workspace export.
  - Public URLs must use HTTPS, contain no embedded credentials, and match an explicitly configured domain allowlist.
  - User-contributed data must carry a consent reference.
  - Requires approved license class and rights evidence.
  - Requires valid collection timestamp, SHA-256-shaped content hash, supported media type, and bounded file size (25 MiB).
  - Fails closed unless malware, privacy, and prompt-injection/content-safety review statuses are clean/passed.
  - Rejects duplicate content hashes and failed/incomplete candidate quality checks.
  - All accepted candidates remain human-review-only and explicitly not eligible for automatic model training.
- `tests/unit/learningProvenance.test.js`
  - Tests allowlists, HTTPS, URL credentials, consent reference, rights evidence, file limits, scan/review gates, duplicate hashes, and human-review-only behavior.
- `.github/workflows/task40-learning-provenance-quality-gate-tests.yml`
  - Runs complete test suite and frontend build on this branch.

## Important limits

This is a deterministic policy module only. It does not crawl the internet, download user files, inspect devices, run malware scanning, perform privacy classification, or train models. The caller must supply verified scan/review results from trusted services; these status strings alone are not proof that such services ran. Server-side enforcement and audit-backed verification are required before real ingestion.

A Terms of Service acceptance must not be treated as unlimited permission to inspect a user's device or reuse all private work for model training. Provide clear notice and purpose-specific, revocable choices. Have final terms and privacy notices reviewed for applicable law before launch.

## Verification

CI result: pending at report creation. Update after confirmed workflow result.

## Safety / deployment

No live data ingestion, network crawling, model training, paid calls, secrets access, production changes, merge, or deployment occurred.
