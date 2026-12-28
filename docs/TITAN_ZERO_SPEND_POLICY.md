# TITAN BRAIN V50 — Zero-Spend and Internet Access Policy

## Purpose
Zero-spend means **no additional monetary spend**, not offline operation and not a ban on internet access.

## Allowed at zero additional cost
- Public web research, public documentation, open datasets and ordinary web fetching.
- Free public endpoints and free web tools, subject to their published terms and reasonable rate limits.
- Provider/API free tiers only when the selected operation is genuinely free, the account is not silently upgraded, and usage remains within free quotas.
- GitHub public repository operations and free GitHub Actions usage within the account's available free allowance.
- Existing free hosting/runtime allowances while they remain free and do not trigger usage-based charges.

## Blocked
- Paid API calls, paid model tiers, credit-card billing, paid subscriptions, paid cloud resources, usage-based services that can incur charges, and any operation that requires enabling billing.
- Automatic upgrades, paid fallback providers, or retries that may incur charges.
- Any provider whose pricing/free eligibility cannot be verified must remain disabled until reviewed.

## Required implementation behavior
1. Network access is permitted by default for public/free resources; do not interpret zero-spend as `offline-only`, `no-fetch`, or `no-internet`.
2. Before a provider operation, verify that the selected endpoint and account route can remain within a genuine free allowance. If uncertain, stop that paid-risk operation but continue unrelated public/free research.
3. Do not ask for, store, or expose payment-card details to unlock a provider.
4. Keep a zero-spend guard around chargeable operations, not around harmless public HTTP reads.
5. Log provider eligibility and estimated charge risk without logging secrets.
6. Keep owner authorization independent: protected operations still require the correct `TITAN_ACCESS_CODE`. Never weaken or bypass the fail-closed server gate to improve convenience.

## Owner access code UX
When a protected request reports a missing or incorrect code, direct the owner to **AI Chat → Private owner access code** and have them save the same value configured as `TITAN_ACCESS_CODE` in Render. The server must continue rejecting requests until the code validates.
