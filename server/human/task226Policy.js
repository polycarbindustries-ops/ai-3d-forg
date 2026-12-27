// Task 226: Model festival-linked category demand without assuming every household behaves alike.
// Contract foundation only: not a trained or validated prediction model.
const REQUIRED_FIELDS = ["region","festival","productCategories","baselineDemand","historicalUpliftEvidence"];
const MAX_BYTES = 1024 * 1024;
export function validateTask226Input(input) {
 const errors=[];
 if (!input || typeof input !== "object" || Array.isArray(input)) return {ok:false,taskId:226,errors:["input must be an object"]};
 for (const key of REQUIRED_FIELDS) if (!(key in input)) errors.push(`missing required field: ${key}`);
 let encoded; try { encoded=JSON.stringify(input); } catch { errors.push("input must be JSON serializable"); }
 if (encoded && Buffer.byteLength(encoded,"utf8")>MAX_BYTES) errors.push("input exceeds 1 MiB");
 if (input.externalCalls===true || input.paidSpend===true || input.productionWrites===true) errors.push("external calls, paid spend and production writes are disabled");
 return {ok:errors.length===0,taskId:226,errors,policy:{externalCalls:false,paidSpend:false,productionWrites:false,deterministicForecast:false,requiresEvidence:true}};
}
export const TASK_226_REQUIRED_FIELDS=Object.freeze([...REQUIRED_FIELDS]);
