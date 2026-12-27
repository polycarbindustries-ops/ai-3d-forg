import { resolve } from "node:path";
import { createAiTaskExecutor } from "./aiTaskExecutor.js";
import { createIsolatedWorkspace, removeIsolatedWorkspace } from "./isolatedWorkspace.js";

export function createCodingTaskRuntime({
  repositoryRoot,
  workspaceParent,
  modelAdapter,
  workspaceLimits = {},
  proposalLimits = {}
}) {
  if (typeof modelAdapter !== "function") throw new Error("A trusted modelAdapter function is required");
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
        const result = await executeProposal(task);
        return {
          status: "REVIEW_REQUIRED",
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
            summary: result.summary,
            filesChanged: result.evidence.filesChanged,
            bytesChanged: result.evidence.totalBytes
          },
          execution: {
            generatedCodeExecuted: false,
            testsExecuted: false,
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
      if (!result || result.status !== "REVIEW_REQUIRED" || !Number.isSafeInteger(result.taskId)) {
        throw new Error("Only a result created by this runtime can be disposed");
      }
      const expected = resolve(parent, "task-task-" + result.taskId);
      if (resolve(result.workspacePath) !== expected) throw new Error("Workspace result path does not match its task id");
      return removeIsolatedWorkspace({ workspaceParent: parent, workspacePath: expected });
    }
  };
}
