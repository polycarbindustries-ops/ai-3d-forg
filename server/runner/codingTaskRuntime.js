import { resolve } from "node:path";
import { createAiTaskExecutor } from "./aiTaskExecutor.js";
import { createIsolatedWorkspace, removeIsolatedWorkspace } from "./isolatedWorkspace.js";

function summarizeTestResult(result) {
  if (!result || typeof result !== "object" || typeof result.passed !== "boolean") {
    return { status: "BLOCKED", passed: false, exitCode: null, stdout: "", stderr: "Test runner returned an invalid result" };
  }
  const allowed = new Set(["PASSED", "FAILED", "TIMEOUT", "BLOCKED"]);
  const status = allowed.has(result.status) ? result.status : (result.passed ? "PASSED" : "FAILED");
  return {
    status,
    passed: result.passed && status === "PASSED",
    exitCode: Number.isInteger(result.exitCode) ? result.exitCode : null,
    stdout: String(result.stdout ?? "").slice(0, 1_000_000),
    stderr: String(result.stderr ?? "").slice(0, 1_000_000),
    sandbox: typeof result.sandbox === "string" ? result.sandbox : "injected-test-runner"
  };
}

export function createCodingTaskRuntime({
  repositoryRoot,
  workspaceParent,
  modelAdapter,
  testRunner = null,
  workspaceLimits = {},
  proposalLimits = {}
}) {
  if (typeof modelAdapter !== "function") throw new Error("A trusted modelAdapter function is required");
  if (testRunner !== null && typeof testRunner !== "function") throw new Error("testRunner must be a function when supplied");
  const repo = resolve(repositoryRoot);
  const parent = resolve(workspaceParent);

  return {
    async execute(task) {
      if (!task || !Number.isSafeInteger(task.id) || task.id < 1 || typeof task.title !== "string" || !task.title.trim()) {
        throw new Error("Coding task requires a positive integer id and a non-empty title");
      }
      const workspace = await createIsolatedWorkspace({
        repositoryRoot: repo,
        workspaceParent: parent,
        taskId: "task-" + task.id,
        baseCommit: task.baseCommit,
        ...workspaceLimits
      });
      try {
        const executeProposal = createAiTaskExecutor({
          modelAdapter,
          workspaceRoot: workspace.workspacePath,
          ...proposalLimits
        });
        const proposal = await executeProposal(task);
        let tests = { status: "NOT_RUN", passed: false, exitCode: null, stdout: "", stderr: "" };
        if (testRunner) {
          try {
            tests = summarizeTestResult(await testRunner({ workspacePath: workspace.workspacePath, task }));
          } catch (error) {
            tests = {
              status: "BLOCKED",
              passed: false,
              exitCode: null,
              stdout: "",
              stderr: String(error?.message ?? "Sandbox test runner failed").slice(0, 4000)
            };
          }
        }
        const status = !testRunner
          ? "TESTS_NOT_RUN_REVIEW_REQUIRED"
          : tests.status === "PASSED" && tests.passed
            ? "TESTS_PASSED_REVIEW_REQUIRED"
            : tests.status === "FAILED"
              ? "TESTS_FAILED_REVIEW_REQUIRED"
              : "TESTS_BLOCKED_REVIEW_REQUIRED";
        return {
          status,
          taskId: task.id,
          title: task.title,
          baseCommit: workspace.baseCommit,
          workspacePath: workspace.workspacePath,
          workspaceEvidence: {
            filesInSnapshot: workspace.files,
            snapshotBytes: workspace.bytes,
            source: workspace.source,
            hooksExecuted: workspace.hooksExecuted,
            filtersExecuted: workspace.filtersExecuted,
            symlinksAllowed: workspace.symlinksAllowed
          },
          proposal: {
            summary: proposal.summary,
            filesChanged: proposal.evidence.filesChanged,
            bytesChanged: proposal.evidence.totalBytes
          },
          tests,
          execution: {
            generatedCodeExecuted: Boolean(testRunner),
            testsExecuted: Boolean(testRunner),
            committed: false,
            merged: false,
            deployed: false,
            externalActions: false
          }
        };
      } catch (error) {
        await removeIsolatedWorkspace({ workspaceParent: parent, workspacePath: workspace.workspacePath });
        throw error;
      }
    },

    async dispose(result) {
      const validStatuses = new Set([
        "TESTS_NOT_RUN_REVIEW_REQUIRED",
        "TESTS_PASSED_REVIEW_REQUIRED",
        "TESTS_FAILED_REVIEW_REQUIRED",
        "TESTS_BLOCKED_REVIEW_REQUIRED"
      ]);
      if (!result || !validStatuses.has(result.status) || !Number.isSafeInteger(result.taskId)) {
        throw new Error("Only a result created by this runtime can be disposed");
      }
      const expected = resolve(parent, "task-task-" + result.taskId);
      if (resolve(result.workspacePath) !== expected) throw new Error("Workspace result path does not match its task id");
      return removeIsolatedWorkspace({ workspaceParent: parent, workspacePath: expected });
    }
  };
}
