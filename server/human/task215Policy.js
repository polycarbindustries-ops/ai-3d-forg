// Task 215: Model dated local surroundings as an initial opportunity context, not a fixed destiny.
// Contract foundation only: not a trained or validated prediction model.
const REQUIRED_FIELDS = ["birthplace","observationRadiusKm","observationDate","localSignals","sourceRefs"];
const MAX_BYTES = 1024 * 1024;
export function validateTask215Input(input) {
 const errors=[];
 if (!input || typeof input !== "object" || Array.isArray(input)) return {ok:false,taskId:215,errors:["input must be an object"]};
 for (const key of REQUIRED_FIELDS) if (!(key in input)) errors.push(`missing required field: ${key}`);
 let encoded; try { encoded=JSON.stringify(input); } catch { errors.push("input must be JSON serializable"); }
 if (encoded && Buffer.byteLength(encoded,"utf8")>MAX_BYTES) errors.push("input exceeds 1 MiB");
 if (input.externalCalls===true || input.paidSpend===true || input.productionWrites===true) errors.push("external calls, paid spend and production writes are disabled");
 return {ok:errors.length===0,taskId:215,errors,policy:{externalCalls:false,paidSpend:false,productionWrites:false,deterministicForecast:false,requiresEvidence:true}};
}
export const TASK_215_REQUIRED_FIELDS=Object.freeze([...REQUIRED_FIELDS]);
