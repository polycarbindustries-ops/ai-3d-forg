import test from "node:test";
import assert from "node:assert/strict";
// Task 96: data-classification-router. Deterministic, draft-only policy test.
export function routeDataClass(dataClass='public'){const routes={public:['eligible-reviewed-providers'],internal:['local-only'],confidential:['blocked-external'],sensitive:['blocked-external']};return routes[dataClass]?{allowed:true,routes:routes[dataClass]}:{allowed:false,reason:'unknown-class'}}
test("Task 96 policy contract",()=>{assert.equal(routeDataClass('confidential').routes[0],'blocked-external');assert.equal(routeDataClass('unknown').allowed,false);});
