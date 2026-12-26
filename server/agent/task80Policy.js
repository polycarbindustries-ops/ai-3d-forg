const STATES = new Set(["draft","pending","approved","rejected","revision-requested"]);
export function transitionReview(input = {}) {
 const { state, action } = input;
 if (!STATES.has(state)) return { ok:false, reason:"invalid-state" };
 const allowed = { draft:["submit"], pending:["approve","reject","request-changes"], "revision-requested":["submit"], approved:[], rejected:[] };
 if (!allowed[state].includes(action)) return { ok:false, reason:"invalid-transition" };
 const next = { submit:"pending", approve:"approved", reject:"rejected", "request-changes":"revision-requested" }[action];
 return { ok:true, state:next };
}