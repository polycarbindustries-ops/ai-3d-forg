# TITAN BRAIN V50 — Batch 135: Local Files & Privacy
Status: focused tests (50), full unit regression, Vite build and Android web build passed in GitHub Actions run 52072501744. Android APK packaging is queued by the Android workflow. Draft PR; review required. Free-only, local-first prototype.

## 50-task scope
1–10 file intake: extension allowlist, MIME checks, filename cleanup, size caps, batch cap, metadata records, PDF metadata-only contract, image preview contract, text preview contract, reject unsupported formats.
11–20 text analysis: bounded read, UTF-8 byte limit, null stripping, newline normalization, word count, line count, paragraph count, excerpt cap, truncation flag, empty document behavior.
21–30 preview UX: multi-file listing, first-file preview, text/Markdown/CSV/JSON display as plain text, image object URL preview, PDF metadata notice, safe textContent rendering, clear selection, object URL cleanup, error states.
31–40 export and lifecycle: export text preview, safe filename, no auto-upload, no remote calls, no local persistent file copy, no hidden background processing, 20-file cap, 1 MiB text cap, 5 MiB image cap, bounded DOM output.
41–50 validation: 50 focused tests, full unit regression, Vite build, Android web build, CI workflow, accessible labels, status announcements, docs, review checklist, ₹0/no-provider assertion.

## Boundaries
The browser reads only files the user explicitly selects. Text is displayed as text, never interpreted as HTML. Images use temporary object URLs revoked on clear/unload. PDF contents are not extracted. No file is uploaded, persisted, or sent to a model.
