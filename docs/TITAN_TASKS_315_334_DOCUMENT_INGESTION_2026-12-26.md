# TITAN Tasks 315-334 — Document Ingestion

Date: 2026-12-26  
Branch: `titan-v50/task-295-494-universal-program`

## Implemented

- 315 safe document metadata validation and MIME allowlist.
- 316 unsupported active/executable file type rejection.
- 317 file-size bounds.
- 318 SHA-256 integrity verification.
- 319 extracted-text Unicode and line-ending normalization.
- 320 extraction-result contract validation.
- 321 page-offset segmentation.
- 322 deterministic token-count estimation.
- 323 bounded text chunking with overlap.
- 324 access-controlled document provenance attachment.
- 325 page-reference validation.
- 326 bounded table-row normalization.
- 327 structured-document validation and size accounting.
- 328 extraction coverage measurement.
- 329 ingestion manifest with review status and limitations.
- 330 basic email/phone pattern redaction helper.
- 331 archive path traversal rejection.
- 332 document search record construction.
- 333 aggregate file/byte/chunk limits.
- 334 ingestion quality summary and audit-event record.

## Validation

Focused tests are in `tests/unit/documentIngestion315334.test.js`. The repository workflow runs this focused suite plus the complete unit-test suite and Vite build.

## Important limitations

This is a deterministic ingestion contract and preprocessing layer. It does not itself parse PDF/DOCX/XLSX/PPTX binaries, run OCR, scan for malware, sandbox archives, or persist files. Those require separately integrated, tested parsers, scanners, storage and worker services. The phone/email redactor is heuristic and must not be treated as complete PII detection. A successful CI run proves code/test/build status only, not production readiness.
