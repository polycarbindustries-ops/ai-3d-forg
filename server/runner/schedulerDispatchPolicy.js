export function createSchedule({intervalMs=60000,maxRuns=20,enabled=false,timezone="UTC"}={}){
 if(!Number.isSafeInteger(intervalMs)||intervalMs<60000||intervalMs>86400000)throw new TypeError("intervalMs must be 1m..24h");
 if(!Number.isSafeInteger(maxRuns)||maxRuns<1||maxRuns>100)throw new TypeError("maxRuns must be 1..100");
 if(timezone!=="UTC")throw new TypeError("only UTC schedules are supported");
 return Object.freeze({intervalMs,maxRuns,enabled:enabled===true,timezone,requiresOwnerApproval:true,overlapAllowed:false});
}
export function evaluateDispatch(schedule,{now=Date.now(),lastRunAt=0,runCount=0,activeJobs=0,emergencyStop=false,ownerApproved=false}={}){
 const reasons=[];
 if(!schedule?.enabled)reasons.push("schedule-disabled");
 if(emergencyStop)reasons.push("emergency-stop-active");
 if(!ownerApproved)reasons.push("owner-approval-required");
 if(activeJobs!==0)reasons.push("overlapping-job-blocked");
 if(runCount>=schedule?.maxRuns)reasons.push("run-limit-reached");
 if(!Number.isSafeInteger(now)||now<0||now-lastRunAt<schedule?.intervalMs)reasons.push("interval-not-reached");
 return Object.freeze({dispatchAllowed:reasons.length===0,reasons,nextEligibleAt:Number.isFinite(lastRunAt)?lastRunAt+(schedule?.intervalMs||0):null});
}