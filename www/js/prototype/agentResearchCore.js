export const AGENT_TASK_STATES=Object.freeze(["queued","running","passed","failed","blocked","cancelled"]);
export const MAX_AGENT_TASKS=100,MAX_AGENT_CONCURRENCY=10,MAX_RETRIES=3,MAX_RESEARCH_SOURCES=10;
const text=(v,n=2000)=>typeof v==="string"?v.replace(/\u0000/g,"").trim().slice(0,n):"";
const idOk=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(v);
export function createAgentTask(id,title,description="",dependsOn=[],priority=3){
 if(!idOk(id)||!text(title,120)||!Array.isArray(dependsOn)||dependsOn.some(x=>!idOk(x))||!Number.isInteger(priority)||priority<1||priority>5)throw new Error("Invalid agent task");
 return {id,title:text(title,120),description:text(description,1000),dependsOn:[...new Set(dependsOn)],priority,state:"queued",attempts:0};
}
export function validateAgentPlan(tasks){
 const issues=[];
 if(!Array.isArray(tasks)||tasks.length<1||tasks.length>MAX_AGENT_TASKS)return {ok:false,issues:["INVALID_TASK_COUNT"]};
 const ids=new Set();
 for(const task of tasks){if(!task||!idOk(task.id)||ids.has(task.id))issues.push("INVALID_OR_DUPLICATE_ID");else ids.add(task.id);}
 for(const task of tasks){if(!text(task?.title,120))issues.push("INVALID_TITLE");if(!Array.isArray(task?.dependsOn))issues.push("INVALID_DEPENDENCIES");else for(const dep of task.dependsOn)if(!ids.has(dep))issues.push("MISSING_DEPENDENCY");if(task?.dependsOn?.includes(task.id))issues.push("SELF_DEPENDENCY");if(!Number.isInteger(task?.priority)||task.priority<1||task.priority>5)issues.push("INVALID_PRIORITY");}
 if(!issues.length){try{getExecutionWaves(tasks);}catch{issues.push("DEPENDENCY_CYCLE");}}
 return {ok:issues.length===0,issues:[...new Set(issues)]};
}
export function getExecutionWaves(tasks){
 const validation=Array.isArray(tasks)&&tasks.every(t=>t.state===undefined||AGENT_TASK_STATES.includes(t.state))?null:validateAgentPlan(tasks);
 if(validation&&!validation.ok)throw new Error(validation.issues.join(","));
 const pending=new Set(tasks.map(t=>t.id)),done=new Set(),waves=[];
 while(pending.size){const wave=tasks.filter(t=>pending.has(t.id)&&t.dependsOn.every(d=>done.has(d))).sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));if(!wave.length)throw new Error("DEPENDENCY_CYCLE");waves.push(wave.map(t=>t.id));for(const t of wave){pending.delete(t.id);done.add(t.id);}}
 return waves;
}
export function createAgentPlan(tasks){const normalized=tasks.map(t=>createAgentTask(t.id,t.title,t.description,t.dependsOn||[],t.priority??3));const validation=validateAgentPlan(normalized);if(!validation.ok)throw new Error(validation.issues.join(","));return {schemaVersion:1,tasks:normalized,waves:getExecutionWaves(normalized),createdAt:Date.now()};}
export function createDemoPlanFromPrompt(prompt){
 const p=text(prompt,500);if(!p)throw new Error("A task description is required");
 return createAgentPlan([
  {id:"inspect",title:"Inspect request",description:"Clarify the local demo request",priority:1},
  {id:"prepare",title:"Prepare safe task plan",description:p,dependsOn:["inspect"],priority:1},
  {id:"simulate",title:"Run bounded mock workflow",description:"Use deterministic local fixtures only",dependsOn:["prepare"],priority:2},
  {id:"report",title:"Create audit summary",description:"Summarize simulated task outcomes",dependsOn:["simulate"],priority:2}
 ]);
}
export function createAgentQueue(plan){
 if(!plan||plan.schemaVersion!==1||!validateAgentPlan(plan.tasks).ok)throw new Error("Invalid agent plan");
 return {schemaVersion:1,status:"queued",tasks:plan.tasks.map(t=>({...t,state:"queued",attempts:0})),audit:[],createdAt:Date.now(),updatedAt:Date.now()};
}
export function executeMockQueue(queue,options={}){
 if(!queue||queue.schemaVersion!==1||!Array.isArray(queue.tasks)||queue.tasks.length>MAX_AGENT_TASKS)throw new Error("Invalid queue");
 const maxConcurrency=Math.min(MAX_AGENT_CONCURRENCY,Math.max(1,Math.floor(options.maxConcurrency??3)));
 const maxTasks=Math.min(MAX_AGENT_TASKS,Math.max(1,Math.floor(options.maxTasks??MAX_AGENT_TASKS)));
 const failIds=new Set(Array.isArray(options.failIds)?options.failIds.filter(idOk):[]);
 const tasks=queue.tasks.map(t=>({...t})),audit=[...queue.audit],byId=new Map(tasks.map(t=>[t.id,t]));
 const waves=getExecutionWaves(tasks);let processed=0;
 for(const wave of waves){
  for(let i=0;i<wave.length;i+=maxConcurrency){
   for(const id of wave.slice(i,i+maxConcurrency)){
    const task=byId.get(id);if(task.state!=="queued")continue;
    if(processed>=maxTasks){audit.push({taskId:id,event:"limit_reached"});continue;}
    if(task.dependsOn.some(dep=>byId.get(dep)?.state!=="passed")){task.state="blocked";audit.push({taskId:id,event:"blocked_dependency"});continue;}
    task.state="running";task.attempts++;audit.push({taskId:id,event:"started",attempt:task.attempts});
    task.state=failIds.has(id)?"failed":"passed";audit.push({taskId:id,event:task.state,attempt:task.attempts});processed++;
   }
  }
 }
 const status=tasks.some(t=>t.state==="failed")?"failed":tasks.some(t=>t.state==="blocked"||t.state==="queued")?"blocked":"completed";
 return {...queue,tasks,audit,status,updatedAt:Date.now(),execution:{mode:"mock",externalCalls:0,maxConcurrency,maxTasks,processed}};
}
export function canRetryTask(queue,taskId,maxAttempts=MAX_RETRIES){
 const task=queue?.tasks?.find(t=>t.id===taskId);if(!task||!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>MAX_RETRIES||task.attempts>=maxAttempts||!["failed","blocked"].includes(task.state))return false;
 return task.dependsOn.every(id=>queue.tasks.find(t=>t.id===id)?.state==="passed");
}
export function retryAgentTask(queue,taskId,maxAttempts=MAX_RETRIES){
 if(!canRetryTask(queue,taskId,maxAttempts))throw new Error("Task is not eligible for retry");
 return {...queue,status:"queued",tasks:queue.tasks.map(t=>t.id===taskId?{...t,state:"queued"}:{...t}),audit:[...queue.audit,{taskId,event:"retry_queued"}],updatedAt:Date.now()};
}
export function cancelAgentQueue(queue){
 if(!queue||!Array.isArray(queue.tasks))throw new Error("Invalid queue");
 const tasks=queue.tasks.map(t=>t.state==="queued"?{...t,state:"cancelled"}:t);
 return {...queue,tasks,status:"cancelled",audit:[...queue.audit,{event:"queue_cancelled"}],updatedAt:Date.now()};
}
export function getAgentProgress(queue){
 const counts=Object.fromEntries(AGENT_TASK_STATES.map(s=>[s,queue.tasks.filter(t=>t.state===s).length]));
 const total=queue.tasks.length,finished=counts.passed+counts.failed+counts.blocked+counts.cancelled;
 return {total,finished,percent:total?Math.round(finished/total*100):0,counts};
}
export function createAuditReport(queue){
 if(!queue||!Array.isArray(queue.tasks)||!Array.isArray(queue.audit))throw new Error("Invalid audit input");
 return {schemaVersion:1,mode:"mock",externalCalls:0,status:queue.status,progress:getAgentProgress(queue),tasks:queue.tasks.map(t=>({id:t.id,title:t.title,state:t.state,attempts:t.attempts})),events:queue.audit.map(e=>({...e}))};
}
function safePublicUrl(value){
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port&&u.port!=="443")return null;const h=u.hostname.toLowerCase();if(!h||h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h.endsWith(".internal")||/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h)||h==="::1"||h.startsWith("fc")||h.startsWith("fd")||h.startsWith("fe80:"))return null;return u.href;}catch{return null;}
}
export function createResearchRequest(query,options={}){
 const q=text(query,500);if(!q)throw new Error("Research query is required");
 return {id:"research-"+Date.now(),query:q,scope:"public_sources_only",maxSources:Math.min(MAX_RESEARCH_SOURCES,Math.max(1,Math.floor(options.maxSources??5))),includeUndated:Boolean(options.includeUndated),externalFetch:false};
}
export function validateResearchSource(source){
 const issues=[];const url=safePublicUrl(source?.url);if(!url)issues.push("UNSAFE_OR_INVALID_URL");if(!text(source?.title,180))issues.push("MISSING_TITLE");if(text(source?.snippet,1200).length===0)issues.push("MISSING_SNIPPET");
 return {ok:issues.length===0,issues,url};
}
export function createResearchReport(request,sources=[]){
 if(!request||request.scope!=="public_sources_only"||request.externalFetch!==false)throw new Error("Invalid research request contract");
 if(!Array.isArray(sources)||sources.length>MAX_RESEARCH_SOURCES)throw new Error("Invalid source list");
 const checked=sources.map((s,i)=>({index:i+1,...s,validation:validateResearchSource(s)}));
 return {schemaVersion:1,status:"user_supplied_sources_only",query:text(request.query,500),scope:"public_sources_only",sources:checked.filter(s=>s.validation.ok).map(s=>({index:s.index,title:text(s.title,180),snippet:text(s.snippet,1200),url:s.validation.url})),rejected:checked.filter(s=>!s.validation.ok).map(s=>({index:s.index,issues:s.validation.issues})),notice:"No web fetch was performed. Source statements require independent verification; this report does not assert truth.",externalFetch:false};
}
export function analyzeDocumentFixture(file,consent=false){
 if(!consent)throw new Error("Explicit local analysis consent is required");
 const name=text(file?.name,180),type=text(file?.type,80),size=file?.size;
 if(!name||!Number.isFinite(size)||size<0||size>1024*1024)throw new Error("Invalid document metadata or size");
 if(!["text/plain","text/markdown"].includes(type))return {status:"metadata_only",name,type,size,extracted:false,notice:"This prototype only extracts plain text and Markdown locally. Other document formats are metadata-only."};
 const body=text(file.text,50000);if(!body)throw new Error("No text content supplied");
 const words=body.split(/\s+/).filter(Boolean);const lines=body.split(/\r?\n/).length;
 return {status:"local_fixture_analysis",name,type,size,extracted:true,characters:body.length,wordCount:words.length,lineCount:lines,excerpt:body.slice(0,600),notice:"Local text fixture statistics only; no external model or upload was used."};
}
export function exportAgentAudit(queue){return JSON.stringify(createAuditReport(queue),null,2);}
