# TITAN Task 57 — Global AI Network & Education

Date: 2026-12-26
Branch: titan-v50/task-57-global-ai-network-and-education
Base: titan-v50/task-56-autonomous-runner-and-research-history

## Strategic architecture
Build a provider-neutral intelligence network, not a data-harvesting system:
1. Official provider APIs for permitted task requests and responses.
2. MCP for controlled agent-to-tool/data access.
3. A2A for explicit task delegation and result exchange between independent agents.
4. User-confirmed exports for portable memories, preferences and project context where provider export terms allow.
5. Public/appropriately licensed research, datasets, software docs and educational content.
6. A capability registry, source provenance, quality evaluation and a unified knowledge index.

## Hard boundaries
- No access to provider-private memory, hidden chain-of-thought, private training data, credentials or account data.
- Protocol support does not itself grant access; provider authentication, terms and explicit grants remain mandatory.
- Never scrape private accounts or bypass paywalls, quotas, robots restrictions or terms.
- No silent device/file/message collection and no automatic training from imported material.
- Each connector defaults disabled and requires reviewed license/terms, narrow data classes, bounded quotas and owner/user authorization.
- External outputs are untrusted: validate, attribute, cross-check, label confidence and retain source hashes.
- Free storage/compute is quota-limited, may change, and is not a substitute for an owned durable backup. No accounts or paid services are activated by this task.

## Education program
Build a structured learning capability alongside engineering:
- Learning paths for programming, AI/ML fundamentals, software architecture, cybersecurity, databases, cloud, 3D graphics, product design and entrepreneurship.
- Beginner-to-advanced progression, short lessons, examples, quizzes, project-based practice and spaced review.
- Source-backed explanations with license metadata and last-reviewed timestamps.
- Adapt pacing to learner feedback without collecting sensitive personal data.
- Keep educational content distinct from verified system knowledge and production policy.

## Implemented in this task
- `server/agent/globalKnowledgeNetworkPolicy.js`: connector validation, authorization modes, data-class allowlist, provenance records and import gates.
- `tests/unit/globalKnowledgeNetworkPolicy.test.js`: security and consent policy tests.

## Not implemented yet
- Live MCP/A2A adapters, provider integrations, memory export importer, connector UI, knowledge vector index, education curriculum engine and background scheduler.
- No provider data is imported and no model is trained.
- CI result to be added after workflow validation.

## Next
Task 58: trusted connector registry and provider-neutral MCP adapter interface, plus Education Learning Path schema and lesson evaluator.
