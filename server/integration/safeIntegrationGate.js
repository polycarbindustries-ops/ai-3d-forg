const REQUIRED=["unitTests","build","securityReview","licenseReview","ownerReview","branchIsolated"];
export function evaluateIntegrationGate(report={}){
 const errors=[];
 for(const key of REQUIRED)if(report[key]!==true)errors.push(key+"-not-passed");
 if(report.productionChanges===true)errors.push("production-change-detected");
 if(report.mainBranchTarget===true)errors.push("main-branch-target-forbidden");
 if(report.knownCriticalFindings>0)errors.push("critical-findings-open");
 if(report.integrationConflicts>0)errors.push("integration-conflicts-open");
 return Object.freeze({ready:errors.length===0,errors,mergeAuthorized:false,deployAuthorized:false,requiresSeparateOwnerAuthorization:true});
}