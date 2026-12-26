# TITAN BRAIN V50 — Task 48: Plugin Worker Isolation & Threat Model

Date: 2026-12-26
Branch: `titan-v50/task-48-plugin-worker-isolation-design`

## Objective
Define the minimum isolated-worker security contract and review the plugin threat model before any plugin runtime or execution feature is implemented.

## Deliverables
- `server/security/pluginWorkerPolicy.js`: validates a proposed worker profile as metadata only.
- `tests/unit/pluginWorkerPolicy.test.js`: adversarial tests for host-boundary, resource, identity, network, credential, and kill-switch requirements.
- This document: trust boundaries, threat scenarios, required mitigations, residual risks, and rollout gates.

## Worker isolation contract
Every future untrusted plugin worker must use one of:
- MicroVM isolation (preferred for arbitrary native/runtime code), or
- WASM with a restricted host-function interface and no ambient system access.

Mandatory profile:
- Host process access, host network namespace, and host IPC disabled.
- Default-deny network; only exact owner-approved and manifest-declared egress hostnames.
- DNS resolution and each redirect revalidated; public-IP pinning and response limits enforced by a dedicated egress proxy/gateway.
- Read-only root filesystem, bounded temporary storage, no host mounts, no Docker/container runtime socket.
- Non-root identity, no-new-privileges, drop-all Linux capabilities, seccomp and AppArmor policy.
- Per-worker CPU, memory, process, execution-time, request-size and network quotas.
- Short-lived, capability-scoped credentials; provider master secrets never enter plugin memory.
- No direct database access; use narrow host APIs with authorization and schema validation.
- All plugin output treated as untrusted input; validate before rendering, storage, model/tool use or external actions.
- Central audit trail, owner-controlled kill switch, immediate revocation and worker termination.
- Immutable, signed/version-pinned worker image/runtime; dependency/SBOM and vulnerability checks before admission.

## Threat model (STRIDE)
| Threat | Example | Required mitigation |
|---|---|---|
| Spoofing | Fake publisher or substituted package | Verify publisher key and signature against a managed trust root; pin digest and version |
| Tampering | Manifest or dependency changed after review | Signed canonical manifest, content digest, immutable artifacts, provenance verification |
| Repudiation | Plugin denies an external action | Append-only owner audit with plugin/version/grant/consent/request IDs |
| Information disclosure | Plugin reads host files or provider keys | MicroVM/WASM isolation, no host mounts, scoped short-lived credentials, no secret injection |
| Denial of service | Infinite loop, fork bomb, oversized response | CPU/memory/PID/time/bytes quotas, concurrency ceilings, watchdog and kill switch |
| Elevation of privilege | Plugin escapes sandbox or calls privileged APIs | Default-deny host API, no direct DB, seccomp/AppArmor, patched runtime, independent security review |

## Trust boundaries
1. Marketplace/source metadata is untrusted until provenance, publisher identity, signature and license are verified.
2. Manifest requests are not permissions. Only a separate, exact, expiring owner grant can authorize scopes.
3. Plugin worker is untrusted even after signature verification.
4. Egress gateway is the only network route; workers cannot open arbitrary sockets.
5. Host APIs are privileged boundaries and must re-check identity, scope, quota, consent and emergency-stop state on every call.
6. Worker output is untrusted and must be schema-validated and sanitized by the receiving subsystem.

## Abuse cases and controls
- Prompt injection in plugin content: isolate content as untrusted data; tool execution requires independent policy checks.
- SSRF via URLs or DNS rebinding: egress proxy resolves, rejects private/reserved IPs, pins addresses, and revalidates redirects.
- Credential exfiltration: do not inject provider master keys; issue short-lived scoped tokens; block unapproved egress.
- Cross-plugin compromise: one worker per plugin execution or strongly isolated tenant; never share writable volumes or credentials.
- Resource exhaustion: enforce per-plugin and global quotas outside the worker, not merely self-reported limits.
- Supply-chain compromise: pinned digest, signature verification, SBOM, dependency policy, revocation and rollback.
- Emergency Stop: owner control plane denies new leases, marks active leases cancelled, and terminates workers through the supervisor.

## Current implementation status
- Task47 validates plugin metadata and exact default-deny capability grants.
- This task validates worker-profile metadata and tests policy invariants.
- `enforcementImplemented: false` and `executionEnabled: false` are explicit.
- No plugin code is fetched, installed, launched, or executed.
- No container, microVM, WASM runtime, egress proxy, seccomp profile, AppArmor profile, supervisor or worker kill path has been deployed.

## Release gates before enabling any plugin
1. Implement and independently test the supervisor/worker boundary.
2. Verify cryptographic signatures and publisher trust/revocation.
3. Enforce network egress through a separate gateway with DNS/IP and redirect protections.
4. Prove quotas, concurrency, timeouts, memory/PID limits and emergency termination under adversarial tests.
5. Run SBOM, SAST, dependency, image and authorized DAST testing.
6. Perform sandbox escape review and independent penetration testing.
7. Obtain explicit owner approval before any production enablement.

## Verification
Final GitHub Actions run: `51950560885` — success. All unit/integration tests passed and `npm run build` succeeded.
