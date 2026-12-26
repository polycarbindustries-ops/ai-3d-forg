# TITAN BRAIN V50 — Task 52: Research Expansion & Engine Privacy

Date: 2026-12-26
Branch: `titan-v50/task-52-research-expansion-engine-privacy`
Status: draft implementation; follow-up CI exposed one outdated integration assertion, corrected in Task 53.

## Goals
1. Keep internal model/provider/engine identifiers, endpoint URLs, routing alternatives, fallback internals and tokens out of public API responses and the normal user UI.
2. Move generation routing behind the backend generation endpoint; the browser requests a capability, not a provider endpoint.
3. Expand research planning beyond a single encyclopedia by cataloguing independent source families.
4. Preserve source URLs/titles when needed for attribution, verification and reproducibility. Hiding implementation details does not waive a source's license or attribution obligations.

## Changes
- `server/security/publicResponsePolicy.js`: recursively strips internal routing/provider fields from plan responses and projects generation responses to user-needed fields only.
- `server/security/researchSourceCatalog.js`: records 12 candidate source families across scholarly research, preprints, open-access full text, government/international datasets, standards, product docs, app listings, public feedback, code metadata, patents and public reports.
- `server/server.js`: applies the public response policy to plan and generation API responses.
- `www/js/agent.js`: removes provider/engine/endpoint labels; uses generic research error text; sends generation requests to the backend's unified route; broadens safe HTTPS reference links beyond Wikipedia; avoids rendering raw research errors.
- Unit tests cover redaction, generation response projection, multi-family catalog coverage and default-deny review state.

## Research source governance
Catalog entries are candidates only. Every source remains disabled until exact endpoint, current terms, license, permitted purpose, attribution, rate limits, freshness, data minimization and privacy implications are reviewed. No crawler, bulk scraper, live fetcher, training pipeline or automatic source activation is added by this task. Source-specific attribution remains visible where required.

## Known limitations
- This is not a production rollout; branch remains unmerged and undeployed.
- The catalog is a discovery/governance inventory, not proof that every listed provider currently offers an unrestricted API or commercial reuse rights.
- Live research backend may still be Wikipedia-only until the server research adapter is implemented and integrated in a later task.
- API response redaction is implemented for the agent plan and generation routes; other endpoints must be audited separately.
- Owner diagnostics may retain internal routing details behind existing owner authorization. Public responses must not include secrets.
- No production secrets, database migrations, paid services, or external permissions were changed.

## Validation
- Automated CI workflow: `.github/workflows/task52-research-expansion-engine-privacy-tests.yml`
- Expected checks: `npm test`, `npm run build`.
- CI status: pending at documentation creation; update this report after workflow completion.


## Follow-up validation note
The final Task 52 run (51951737424) exposed one outdated integration test that expected the internal `HF_TOKEN` configuration detail. The public response was intentionally changed to a generic message. Task 53 updates the assertion to verify the generic message instead.
