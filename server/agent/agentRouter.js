import {getProviderStatuses} from "../ai/providerRegistry.js";
import {storageAdapterRegistry} from "../../www/js/storage/adapterRegistry.js";

const AGENT_ROLES=Object.freeze([
  {id:"planner",label:"TITAN Planner",purpose:"Task decomposition and 3D workflow planning",provider:"local"},
  {id:"research-reviewer",label:"Research Reviewer",purpose:"Review source-backed research suggestions",provider:"advisory"},
  {id:"model-reviewer",label:"Model Reviewer",purpose:"Review model metadata and validation reports",provider:"local"},
  {id:"provider-advisors",label:"External Provider Advisors",purpose:"Report provider readiness without making calls",provider:"configured-providers"}
]);

export function buildAgentMeshSnapshot(env=process.env){
  const providers=getProviderStatuses(env).map(({id,label,configured,enabled,mode,advisory})=>({id,label,configured,enabled,mode,decision:advisory.decision,applied:false}));
  return {
    version:"1.0.0",
    mode:"coordinated-advisory-only",
    sharedState:{source:"device-local IndexedDB/workspace export",serverPromptRetention:false,serverPersistentMemory:false},
    agents:AGENT_ROLES.map(agent=>({...agent,status:agent.provider==="local"?"available":"advisory-only",liveModelCalls:false,autoApply:false})),
    providers,
    storage:{mode:"device-local-first",remoteWritesEnabled:false,remoteAdapters:"skipped-until-authorized-free-quota-is-verified"},
    safety:{paidCallsAllowed:false,liveProviderCallsEnabled:false,credentialsExposed:false,autoApply:false},
    note:"This is a routing/readiness snapshot, not evidence of live Gemini/Claude/ChatGPT model-to-model collaboration. No external provider call was made."
  };
}
