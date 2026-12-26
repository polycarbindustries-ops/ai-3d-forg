import test from "node:test";
import assert from "node:assert/strict";
// Task 119: workspace-project-registry. Draft-only deterministic policy foundation.
export function registerProject(list,p){if(!Array.isArray(list)||!p||typeof p.id!=='string'||!p.id.trim())throw new TypeError('invalid project');if(list.some(x=>x.id===p.id))return {ok:false,reason:'duplicate'};return {ok:true,projects:[...list,{id:p.id.trim(),name:String(p.name??'Untitled').slice(0,120)}]}}
test("Task 119 contract",()=>{assert.equal(registerProject([],{id:'p',name:'Demo'}).projects.length,1);assert.equal(registerProject([{id:'p'}],{id:'p'}).reason,'duplicate');assert.throws(()=>registerProject([],{name:'x'}));});
