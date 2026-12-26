# TITAN BRAIN V50 — Task 54: Public Software Market Signals

Date: 2026-12-26
Branch: `titan-v50/task-54-public-software-market-signals`
Status: draft implementation committed; CI passed.

## Goals
Create a privacy-preserving first signal layer for researching public software ecosystems, popularity indicators and public feedback volume.

## Implemented
- `server/agent/publicSoftwareSignals.js`: fixed-endpoint public metadata adapters for GitHub repository search, GitHub issue-count search, npm Registry search and Hugging Face Hub model search.
- Bounded query length, fixed HTTPS hosts, redirect rejection, 8-second timeout, 1 MiB response cap, maximum 5 records per platform, partial-failure handling, and rate-limit-aware failure states.
- Collects platform-native metrics only: GitHub stars/forks/open issues and matching issue volume; npm weekly/monthly downloads and dependents; Hugging Face model downloads and likes.
- Does not collect issue bodies, author profiles, private data, app-store reviews, account analytics or credentials.
- Explicitly warns that platform metrics are not directly comparable and do not establish revenue, active users, customer satisfaction or market share.
- Unit tests cover all platforms, partial failures, rate limits, query validation, redirects and response-size limits.

## Official API constraints reviewed
- GitHub unauthenticated public REST requests are limited; search endpoints have a separate stricter limit. No retry loop is used after rate limiting. See GitHub REST rate limits and search endpoint docs.
- npm public registry is the default public package registry and is governed by npm terms.
- Hugging Face Hub exposes public repository search APIs and applies API rate limits.

## Limitations
- These are public software-ecosystem signals, not a full app-store market dataset.
- No Google Play/App Store reviews or rankings are fetched; those require an authorized official interface and terms review.
- Issue volume is not sentiment analysis; no issue body or author data is collected.
- No production route or UI is connected yet. This module is not automatically invoked on user prompts.
- No paid services, credentials, database migrations, production configuration, merge or deployment.

## Validation
Workflow: `.github/workflows/task54-public-software-market-signals-tests.yml`
Checks: `npm test` and `npm run build`.
CI result: PASS — run 51952801111; 256/256 tests passed and `npm run build` passed.
