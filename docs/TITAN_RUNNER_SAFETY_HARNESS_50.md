# TITAN BRAIN V50 — Runner Safety Harness (50-task batch)

Status: implementation branch / draft validation only. This is not a deployed worker and does not make external model calls.

## Scope
This batch adds an offline adapter boundary, deterministic mock adapter, proposal schema and path validation, bounded adapter gateway, provider-neutral error classification, secret redaction, and a zero-spend dry-run preview. It deliberately does not add provider credentials, network access, shell execution, automatic commits, merges, or deployment.

## 50-task ledger
1. Define provider-neutral adapter contract — implemented in offline harness\n2. Require explicit adapter injection — implemented in offline harness\n3. Add deterministic mock adapter — implemented in offline harness\n4. Support fixture selection by task ID — implemented in offline harness\n5. Clone fixture output to prevent mutation — implemented in offline harness\n6. Validate mock delay bounds — implemented in offline harness\n7. Honor pre-aborted cancellation signals — implemented in offline harness\n8. Propagate cancellation during mock delay — implemented in offline harness\n9. Bound adapter timeout configuration — implemented in offline harness\n10. Bound adapter serialized output — implemented in offline harness\n11. Validate proposal object shape — implemented in offline harness\n12. Reject arrays and null proposals — implemented in offline harness\n13. Allow only summary and files at top level — implemented in offline harness\n14. Require files array — implemented in offline harness\n15. Limit proposal to ten files — implemented in offline harness\n16. Limit each file to 128 KiB — implemented in offline harness\n17. Limit total file payload to 512 KiB — implemented in offline harness\n18. Limit summary length — implemented in offline harness\n19. Validate file object shape — implemented in offline harness\n20. Reject unknown file fields — implemented in offline harness\n21. Require relative file paths — implemented in offline harness\n22. Reject absolute paths — implemented in offline harness\n23. Reject traversal segments — implemented in offline harness\n24. Reject backslash path separators — implemented in offline harness\n25. Restrict writes to approved workspace roots — implemented in offline harness\n26. Reject duplicate paths — implemented in offline harness\n27. Measure UTF-8 byte sizes — implemented in offline harness\n28. Return normalized proposal payload — implemented in offline harness\n29. Classify rate-limit errors — implemented in offline harness\n30. Classify server errors — implemented in offline harness\n31. Classify client errors — implemented in offline harness\n32. Classify timeout errors — implemented in offline harness\n33. Classify cancellation errors — implemented in offline harness\n34. Keep unknown errors non-retryable — implemented in offline harness\n35. Redact bearer credentials — implemented in offline harness\n36. Redact API-key and token assignments — implemented in offline harness\n37. Redact private-key blocks — implemented in offline harness\n38. Cap redacted log size — implemented in offline harness\n39. Require explicit adapter in gateway — implemented in offline harness\n40. Pass AbortSignal into adapter — implemented in offline harness\n41. Enforce gateway timeout — implemented in offline harness\n42. Enforce serialized output cap — implemented in offline harness\n43. Validate gateway output before returning — implemented in offline harness\n44. Create dry-run queue preview — implemented in offline harness\n45. Limit dry-run to 100 tasks — implemented in offline harness\n46. Limit concurrency to ten — implemented in offline harness\n47. Limit attempts to three — implemented in offline harness\n48. Lock dry-run budget to zero USD — implemented in offline harness\n49. Disable external network and side effects in preview — implemented in offline harness\n50. Add 50 deterministic unit tests — covered by test suite

## Validation
Run:
```sh
node --test tests/unit/adapterSafetyHarness.test.js
npm test
npm run build
```
The focused file contains 50 deterministic tests. CI is the authoritative execution result; do not treat source creation as a passing test run.

## Operational boundary
- No provider is configured by default.
- Mock adapter only; no network transport exists in this module.
- No secrets are read, stored, or printed.
- Dry-run preview does not execute tasks.
- Actual worker activation still requires a reviewed persistent host, encrypted key management, sandbox runtime validation, monitoring, and explicit deployment approval.
- A test pass is not proof of production isolation.
