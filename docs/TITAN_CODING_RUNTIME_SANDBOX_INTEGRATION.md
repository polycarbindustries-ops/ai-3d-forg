# TITAN coding runtime + Docker sandbox integration

## Purpose
Connects the provider-neutral coding proposal runtime to an injected test runner. The Docker adapter can be supplied as `testRunner` using `createDockerSandboxRunner({ image: "registry/name@sha256:<reviewed-digest>" })`.

## Result states
- `TESTS_NOT_RUN_REVIEW_REQUIRED`: no runner supplied; no claim that generated code ran.
- `TESTS_PASSED_REVIEW_REQUIRED`: injected runner reported a passing test result.
- `TESTS_FAILED_REVIEW_REQUIRED`: test process ran and reported failure.
- `TESTS_BLOCKED_REVIEW_REQUIRED`: runner could not execute or returned an invalid result.

All states require human review. Failed and blocked workspaces are preserved for review and can be removed with `runtime.dispose(result)`. Model/proposal exceptions and invalid proposals trigger cleanup.

## Safety boundary
The runtime never commits, merges, deploys, or performs external actions. The Docker adapter uses a fixed `node --test` command, digest-pinned local image, no network, read-only root filesystem, dropped capabilities, non-root user and resource limits. The Docker daemon remains a privileged host capability; these settings are defense-in-depth, not a formal sandbox guarantee.

CI uses injected mock runners. No Docker daemon, image pull, model provider, API key, production environment, or generated-code execution on the host is used by this change. A real runner requires operator provisioning and review of an immutable image digest.
