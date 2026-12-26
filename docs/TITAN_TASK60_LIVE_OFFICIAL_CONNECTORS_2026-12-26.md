# TITAN Task 60 — Live Official Metadata Connectors

Date: 2026-12-26
Branch: titan-v50/task-60-live-official-connectors
Base: titan-v50/task-59-open-developer-learning-network

## Implemented
- Added read-only JSON metadata adapters for GitHub, GitLab, Codeberg, Hugging Face Hub, npm, PyPI, crates.io and Crossref.
- Requests are constructed internally from exact hard-coded official API origins and source-specific resource shapes; callers cannot supply arbitrary URLs or headers.
- Requests use GET, no credentials, redirect rejection, bounded timeout and a maximum response size (128 KiB).
- Only JSON object responses are accepted. Returned records include source URL, capture time, byte count and SHA-256 response hash.
- Adapter catalogue is disabled-by-default, metadata-only, non-executable and training-ineligible.

## Safety and limitations
- This is a callable connector module, not a scheduler, crawler, automatic importer, vector database or model trainer.
- No arbitrary source URLs, private account access, credentials, code archives, model weights, package downloads or code execution.
- GitHub/GitLab/etc. metadata may include license declarations, but this is not a legal determination; repository and dependency licenses and provider terms still require review.
- arXiv XML and Stack Exchange query-specific endpoints are intentionally not implemented in this JSON-only adapter.
- A successful metadata fetch does not approve content reuse. The existing human-review and provenance gates remain required.
- No external requests are performed by tests; no external data is imported or trained on.
- No production configuration, migrations, paid services, merge or deployment changed.

## Validation
- Unit tests cover source defaults, endpoint construction, unsafe paths, content type, HTTP errors, malformed JSON, response limits and configuration bounds.
- Full repository tests and frontend build run in CI.
