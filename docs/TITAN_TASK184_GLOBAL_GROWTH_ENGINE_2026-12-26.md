# Task 184 — Global Self-Promotion & Growth Engine
Date: 2026-12-26

## Goal
Make TITAN discoverable worldwide through relevant, transparent, sustainable, predominantly free/organic promotion. Product quality and truthful claims come first.

## Foundations in this draft
- Public HTTPS opportunity metadata and eligibility for research only after source/terms review.
- Opportunity ranking gives preference to free, reviewed, public and relevant developer/open-source channels.
- Platform-specific promotion content remains a draft with mandatory disclosure and human review.
- External actions (posts, comments, submissions, messages, campaigns) require explicit owner approval, terms review, a confirmed rate limit, an authentic account and content review.
- Basic aggregate metrics: impressions, clicks, signups, feedback and click-through rate.

## Hard boundaries
No spam, repetitive unsolicited comments, bulk messaging, fake accounts, fake reviews, vote manipulation, impersonation, moderation evasion, private-data scraping, undisclosed promotion or automatic public posting. No paid campaigns or spend without separate explicit approval. Respect age eligibility and each platform's terms.

## Not implemented
No platform connectors, account login, posting automation, live analytics ingestion, scheduled campaigns, or production UI. This is a deterministic policy foundation only. No secrets or external account access are used.

## Validation
Run `node --test tests/unit/globalPromotionPolicy.test.js`. Full integration and security review remain required before any live feature.
