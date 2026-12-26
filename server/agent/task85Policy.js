export function decomposeTask(input = {}) {
 const goal = typeof input.goal === "string" ? input.goal.trim() : "";
 const subtasks = input.subtasks;
 if (!goal || goal.length>500 || !Array.isArray(subtasks) || subtasks.length<1 || subtasks.length>20 || subtasks.some(s=>typeof s!=="string" || !s.trim() || s.length>200)) return { ok:false, subtasks:[], reason:"invalid-goal-or-subtasks" };
 return { ok:true, goal, subtasks:subtasks.map(s=>s.trim()) };
}