const MAX_TASK_LENGTH = 12000;
const MAX_CONTEXT_LENGTH = 24000;
const MAX_OUTPUT_LENGTH = 12000;

const TEAM = [
  { id: "chatgpt", role: "orchestrator", responsibility: "Break down the task, set acceptance criteria, and synthesize the final decision." },
  { id: "claude", role: "builder-reviewer", responsibility: "Develop the proposed solution and critically review peer work." },
  { id: "gemini", role: "research-verifier", responsibility: "Research or independently analyze the task and verify factual claims." }
];

function boundedText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function createTeamPlan({ task, context = "" } = {}) {
  const cleanTask = boundedText(task, MAX_TASK_LENGTH);
  const cleanContext = boundedText(context, MAX_CONTEXT_LENGTH);
  if (!cleanTask) return { success: false, code: "TASK_REQUIRED" };
  if (task.length > MAX_TASK_LENGTH || context.length > MAX_CONTEXT_LENGTH) {
    return { success: false, code: "INPUT_TOO_LARGE" };
  }
  return {
    success: true,
    workflow: "three-ai-deliberation-v1",
    status: "plan-created",
    task: cleanTask,
    sharedContext: cleanContext,
    team: TEAM.map(member => ({ ...member })),
    stages: [
      { id: "plan", owner: "chatgpt", output: "task plan, acceptance criteria, risk checklist" },
      { id: "independent-work", owners: ["claude", "gemini"], output: "independent proposal and evidence notes" },
      { id: "cross-review", owners: ["claude", "gemini"], output: "review of peer proposal, errors, missing evidence, risks" },
      { id: "decision", owner: "chatgpt", output: "merged decision, unresolved disagreements, confidence and rationale" }
    ],
    decisionPolicy: {
      requireAllThreeModels: true,
      noSilentDisagreement: true,
      citeEvidenceWhenAvailable: true,
      unresolvedConflict: "present-both-positions-and-request-human-review",
      auditEveryStage: true
    },
    costPolicy: {
      freeTierOnly: true,
      paidFallbackAllowed: false,
      stopWhenFreeQuotaUnavailable: true,
      requireExplicitFreeTierConfirmation: true
    }
  };
}

function safeResult(value) {
  if (typeof value === "string") return value.slice(0, MAX_OUTPUT_LENGTH);
  if (value && typeof value.text === "string") return value.text.slice(0, MAX_OUTPUT_LENGTH);
  throw Object.assign(new Error("Invalid model adapter response."), { code: "INVALID_MODEL_RESPONSE" });
}

export async function runTeamwork({ task, context = "", adapters = {}, freeTierConfirmed = false, liveCallsEnabled = false } = {}) {
  const plan = createTeamPlan({ task, context });
  if (!plan.success) return plan;
  if (!freeTierConfirmed) return { ...plan, status: "blocked-free-tier-unconfirmed", code: "FREE_TIER_CONFIRMATION_REQUIRED" };
  if (!liveCallsEnabled) return { ...plan, status: "blocked-cost-guard", code: "LIVE_CALLS_DISABLED" };

  const missing = TEAM.filter(member => typeof adapters[member.id] !== "function").map(member => member.id);
  if (missing.length) return { ...plan, status: "blocked-models-unavailable", code: "TEAM_MEMBER_UNAVAILABLE", missing };

  const audit = [];
  const call = async (model, stage, input) => {
    const startedAt = new Date().toISOString();
    const output = safeResult(await adapters[model]({ model, stage, task: plan.task, context: plan.sharedContext, input }));
    audit.push({ model, stage, startedAt, completedAt: new Date().toISOString(), status: "completed", outputLength: output.length });
    return output;
  };

  const orchestration = await call("chatgpt", "plan", "Create a concise plan, acceptance criteria and risk checklist.");
  const [claudeDraft, geminiDraft] = await Promise.all([
    call("claude", "independent-work", `Produce an independent solution. Planning notes: ${orchestration}`),
    call("gemini", "independent-work", `Independently analyze and verify the task. Planning notes: ${orchestration}`)
  ]);
  const [claudeReview, geminiReview] = await Promise.all([
    call("claude", "cross-review", `Critically review Gemini's proposal: ${geminiDraft}`),
    call("gemini", "cross-review", `Critically review Claude's proposal: ${claudeDraft}`)
  ]);
  const decision = await call("chatgpt", "decision",
    `Claude proposal: ${claudeDraft}\nGemini proposal: ${geminiDraft}\nClaude review: ${claudeReview}\nGemini review: ${geminiReview}\nProduce a merged decision. Explicitly list unresolved disagreements and confidence.`);

  return {
    success: true,
    workflow: plan.workflow,
    status: "decision-ready",
    decision,
    contributions: { chatgptPlan: orchestration, claudeProposal: claudeDraft, geminiProposal: geminiDraft, claudeReview, geminiReview },
    audit,
    decisionPolicy: plan.decisionPolicy,
    costPolicy: plan.costPolicy,
    humanApprovalRequired: true
  };
}
