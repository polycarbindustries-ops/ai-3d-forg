# TITAN BRAIN V50 — Task 39: Consent-Aware Learning Core

Date: 2026-12-26
Branch: `titan-v50/task-39-consent-aware-learning-core`
Base: Task 38 smart image compute optimizer

## Goal

Establish a strict, testable permission gate before the product accepts user-contributed work material or public research material for future learning workflows.

## Implemented

- `www/js/learningConsent.js`
  - Creates narrow, purpose-specific, time-limited consent records.
  - Supports explicit scopes only: selected files, selected project assets, workflow metadata, anonymized usage metrics, and explicit feedback.
  - Supports only user-selected uploads, user-selected workspace exports, and public sources.
  - Validates a contribution against the exact consent ID, subject, purpose, scope, source type, expiry, and revocation state.
  - Requires rights/license verification and rejects secrets, sensitive personal data, and private messages.
  - Bounds optional retention to 1–365 days.
  - Makes revocation visible in consent summaries.
  - Marks allowed contributions as requiring review; authorization is intake-only, not automatic model training or production changes.
- `tests/unit/learningConsent.test.js`
  - Covers narrow consent, expiry, revocation, scope/source/purpose mismatch, unselected sources, unverified rights, secrets, sensitive data, private messages, and retention bounds.
- `.github/workflows/task39-consent-aware-learning-core-tests.yml`
  - Runs the full unit/integration test suite and production build on the Task 39 branch.

## Consent and data boundaries

Permission must be granular, informed, purpose-specific, and revocable. A user granting access to one selected project export does not grant access to their whole computer, phone, account, messages, or other files. Device resources and background observation are not enabled by this module. Public content still requires provenance and rights checks.

This module is a policy gate, not a data collector, crawler, model trainer, or background agent. It does not access device data, transmit user files, fetch internet content, train weights, or make production changes.

## Verification

CI result: pending at report creation. Update this section only after the workflow confirms the final test and build result.

## Remaining work

- Add an explicit consent/revocation interface and account-backed persistence.
- Add provenance, license evidence, retention/deletion enforcement, and audit events.
- Add a safe public research connector with domain allowlists, rate limits, and source-quality checks.
- Add a sandbox evaluation pipeline before any knowledge or model update.
- Integrate the gate with actual upload/agent workflows only after server-side authorization and tests exist.

## Safety / deployment

No production deployment, main-branch merge, external data collection, user-device scanning, paid inference, or secret access was performed.
