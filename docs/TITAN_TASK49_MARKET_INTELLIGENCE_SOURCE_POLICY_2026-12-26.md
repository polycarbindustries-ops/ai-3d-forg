# TITAN BRAIN V50 — Task 49: Market Intelligence Source Policy

Date: 2026-12-26
Branch: `titan-v50/task-49-market-intelligence-source-policy`

## Objective
Prepare safe source-specific authorization, quota and provenance contracts for TITAN Market Intelligence & Opportunity Engine. The future engine should study public app listings, public reviews, rankings, official documentation and licensed datasets without private analytics, unauthorized scraping or personal-data harvesting.

## Changes
- Added `server/security/marketIntelligenceSourcePolicy.js`.
- Supports metadata classes for official APIs, reviewed public web sources and licensed public datasets.
- Requires public HTTPS endpoint, provider terms URL, license evidence URL, reviewed terms/license, explicit public data classes, and personal-data minimization.
- Credentials/API secrets are prohibited in source manifests.
- User-authorized sources require purpose-specific, unexpired, non-revoked market-research consent.
- Enforces source-specific request/hour, response-byte and record-count quotas at the policy layer.
- Produces provenance records containing source/provider/category/license, retrieval timestamp, request ID and SHA-256 content digest.
- Every source remains disabled, human-review-only and ineligible for automatic training.

## Important limitations
- No connector performs live network fetches in this task.
- The policy evaluator expects a caller-supplied request count; a future shared quota store must atomically enforce it across instances.
- Terms/license evidence URLs and review flags are declarations, not proof of legal permission. Independent review and source-specific API terms approval remain required.
- No source connector should collect private account analytics, private messages, personal profiles, login-only/paywalled content, or bypass access controls.
- Public app-store reviews and rankings may have provider-specific access restrictions; use official APIs or explicit permission and verify terms before enabling.
- Estimates such as revenue, active users or downloads must be labeled estimates unless the source provides verified values.
- No fetcher, crawler, scraping engine, training pipeline, production changes, database migration, merge, or deployment was created.

## Future connector requirements
- Provider-specific API adapter and terms/robots policy review.
- Shared distributed quota and concurrency controls.
- DNS/IP validation and redirect revalidation through the secure egress gateway.
- Response content-type/size limits, hostile-content quarantine and prompt-injection isolation.
- Provenance and human review before product-opportunity scoring or model use.

## Verification
Final GitHub Actions run: `51950752163` — success. All unit/integration tests passed and `npm run build` succeeded.
