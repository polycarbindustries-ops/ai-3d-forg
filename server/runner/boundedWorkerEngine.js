const ACTIONS=new Set(["draft_code","run_tests","build_docs","research_metadata","verify_result"]);
export function createWorker({handlers={},maxTasks=5,maxRuntimeMs=30000,emergencyStop=()=>false}={}){
 if(!Number.isInteger(maxTasks)||maxTasks<1||maxTasks>20)throw new TypeError("maxTasks must be 1..20");
 if(!Number.isInteger(maxRuntimeMs)||maxRuntimeMs<100||maxRuntimeMs>60000)throw new TypeError("maxRuntimeMs must be 100..60000");
 return Object.freeze({maxTasks,maxRuntimeMs,handlers,emergencyStop});
}
export async function runWorkerTask(worker,task,{signal}={}){
 const fail=reason=>Object.freeze({state:"blocked",reason});
 if(!worker||!task||!ACTIONS.has(task.action))return fail("unsupported-task");
 if(worker.emergencyStop())return fail("emergency-stop-active");
 if(signal?.aborted)return fail("cancelled-before-start");
 if(typeof worker.handlers[task.action]!=="function")return fail("handler-not-registered");
 if(typeof task.id!=="string"||task.id.length>100)return fail("invalid-task-id");
 const controller=new AbortController(); const abort=()=>controller.abort();
 signal?.addEventListener("abort",abort,{once:true});
 let timer;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("worker-time-limit"))},worker.maxRuntimeMs)});
  const result=await Promise.race([Promise.resolve().then(()=>worker.handlers[task.action](Object.freeze({id:task.id,payload:task.payload??null,signal:controller.signal}))),timeout]);
  if(worker.emergencyStop())return fail("emergency-stop-active");
  if(signal?.aborted)return fail("cancelled");
  return Object.freeze({state:"completed",result,remoteExecution:false,productionAccess:false});
 }catch(e){return fail(e?.message==="worker-time-limit"?"worker-time-limit":"handler-failed")}
 finally{clearTimeout(timer);signal?.removeEventListener("abort",abort)}
}