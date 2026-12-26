const MAX_ITEMS = 12;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function listItems(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_ITEMS).map(item => escapeHtml(item));
}

function renderList(title, values) {
  const items = listItems(values);
  if (!items.length) return "";
  return `<div class="agent-blueprint-block"><h4>${escapeHtml(title)}</h4><ul>${items.map(item => `<li>${item}</li>`).join("")}</ul></div>`;
}

function renderKeyValues(title, values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) return "";
  const entries = Object.entries(values).slice(0, MAX_ITEMS);
  if (!entries.length) return "";
  return `<div class="agent-blueprint-block"><h4>${escapeHtml(title)}</h4><ul>${entries.map(([key, value]) => `<li><strong>${escapeHtml(key)}:</strong> ${escapeHtml(value)}</li>`).join("")}</ul></div>`;
}

export function renderAgentBlueprint(plan) {
  if (!plan || typeof plan !== "object" || !plan.designBlueprint) {
    return "<p>Blueprint details are not available for this plan.</p>";
  }

  const blueprint = plan.designBlueprint;
  const analysis = plan.promptAnalysis || {};
  const category = plan.objectAnalysis?.category || blueprint.objectCategory || "General object";
  const detail = analysis.detailLevel || blueprint.detailLevel || "standard";
  const material = blueprint.materialPlan || {};

  return `
    <section class="agent-research-panel agent-blueprint-panel">
      <h3>TITAN BRAIN — 3D DESIGN BLUEPRINT</h3>
      <p><strong>Planning status:</strong> ${escapeHtml(plan.status || "planned")}</p>
      <p><strong>Object category:</strong> ${escapeHtml(category)}</p>
      <p><strong>Detail target:</strong> ${escapeHtml(detail)}</p>
      <p><strong>Texture requested:</strong> ${material.required ? "Yes" : "No"}</p>
      ${renderList("Suggested model parts", blueprint.suggestedParts)}
      ${renderKeyValues("Geometry plan", blueprint.geometryPlan)}
      ${renderList("Suggested materials", material.suggested)}
      ${renderList("Quality targets", blueprint.qualityTargets)}
      ${renderList("Execution steps", plan.steps)}
      ${renderList("Recovery strategies", (plan.recoveryStrategies || []).map(item => item.description || item.action))}
      <p class="status-text">This is an AI-generated design plan, not a completed 3D model. Model generation is available only when a compatible engine is configured.</p>
    </section>
  `;
}
