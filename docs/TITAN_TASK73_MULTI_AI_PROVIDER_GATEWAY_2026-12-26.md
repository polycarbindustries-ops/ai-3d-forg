# TITAN BRAIN V50 — Task 73: Multi-AI Provider Gateway

## Goal
Prepare a provider-neutral, opt-in gateway for Gemini and Claude so TITAN can delegate approved research, code review and documentation tasks to multiple AI providers.

## What is implemented
- Official HTTPS API endpoints only: Gemini generateContent and Anthropic Messages.
- Credentials are read only from server environment variables (GEMINI_API_KEY and ANTHROPIC_API_KEY); they are never accepted in prompts, returned, logged, or placed in URLs.
- Both providers are disabled unless explicitly configured.
- Per-call owner approval, public/owner-approved data classification, verified included/free quota and a hard zero-spend declaration are required.
- Bounded prompt size, output token count, timeout and per-run provider call limits.
- Redirects rejected; response text returned as untrusted output requiring human review.
- Unit tests use mocked transports; no real provider requests are made.

## Subscription and billing caveat
A consumer chat subscription and API access are separate unless the provider explicitly grants API credits/access to that plan. Gemini API uses a Google AI Studio/Google Cloud API credential and has its own quotas/billing. Claude API uses a Claude Console credential; current Anthropic documentation describes API credits for eligible Max, Ultra and Team plans, while a subscription-only organization without API access cannot use linked billing. The exact account plan must be checked before enabling either provider.

## Not implemented
- No browser-cookie/session reuse, scraping, password login automation or Gmail-account takeover.
- No automatic spend, key creation, external calls, account changes or production secret configuration.
- No background worker or live provider connection yet.
- No promise that consumer plan limits transfer to this gateway.

## Activation gate
Before enabling: confirm exact plan entitlements and provider terms, establish a verified zero-cost quota or included credits, store keys in approved server-side secret storage, set a strict call quota, and obtain owner approval. Never paste API keys into chat or commit them to Git.

## Account-specific zero-spend assessment (2026-12-26)
The user reports Claude Free and a Gemini Advanced consumer subscription.
- Claude Free provides consumer-app access, but Anthropic's current API pricing documentation says the Claude API has no free tier or self-serve trial. Therefore Claude API must remain disabled for this zero-spend project.
- The label Gemini Advanced does not, by itself, establish a usable developer API quota or included API credits. Do not infer API access from a consumer-app subscription. No verified zero-cost developer quota has been supplied, so Gemini API must also remain disabled.
- No credentials were requested, stored, or used. No live provider calls were made.
- The user can independently use their existing consumer AI apps and bring back non-sensitive outputs for review; this is manual collaboration, not an automated connection.
- Do not enable either adapter until a permitted, age-appropriate, official access route and a verifiable zero-cost quota are confirmed. No paid billing, card setup, credits purchase, or spend is authorized.

## CI verification
- Task-specific gateway tests: passed.
- Full repository test suite: passed.
- Production build: passed.
- GitHub Actions run: 51966723970 (success).
