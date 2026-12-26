const TEMPLATES = new Set(["3d-scene","app","game","website","education","blank"]);
export function createWorkspace(input = {}) {
 const name = typeof input.name === "string" ? input.name.trim() : "";
 if (!TEMPLATES.has(input.template) || !name || name.length>80) return { ok:false, reason:"invalid-template-or-name" };
 return { ok:true, workspace:{ id:null, name, template:input.template, status:"draft", createdAt:null } };
}