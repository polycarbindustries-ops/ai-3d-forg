const EVENTS=new Set(["queued","started","completed","failed","blocked","cancelled","retried"]);
export function createRunnerMetrics(){return {queued:0,started:0,completed:0,failed:0,blocked:0,cancelled:0,retried:0};}
export function recordRunnerEvent(metrics,event){
 if(!metrics||!EVENTS.has(event))throw new TypeError("known metric and event required");
 const next={...metrics};next[event]=(Number.isSafeInteger(next[event])?next[event]:0)+1;
 return Object.freeze(next);
}
export function summarizeRunnerMetrics(metrics){
 const total=["queued","started","completed","failed","blocked","cancelled","retried"].reduce((n,k)=>n+(Number.isSafeInteger(metrics?.[k])?metrics[k]:0),0);
 return Object.freeze({totalEvents:total,completed:metrics?.completed||0,failed:metrics?.failed||0,blocked:metrics?.blocked||0,containsPersonalData:false,containsTaskPayloads:false});
}