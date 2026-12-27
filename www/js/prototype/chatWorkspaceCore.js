export const CHAT_SETTINGS_DEFAULTS=Object.freeze({theme:"system",density:"comfortable",saveHistory:true});
const MAX_EXPORT_BYTES=1024*1024;
export function safeText(value,max=4000){return typeof value==="string"?value.replace(/\u0000/g,"").trim().slice(0,Math.max(0,max)):"";}
export function isConversation(value){return Boolean(value&&typeof value.id==="string"&&Array.isArray(value.messages)&&value.messages.every(m=>m&&typeof m.id==="string"&&["user","assistant","system"].includes(m.role)&&typeof m.content==="string"));}
export function searchConversations(items,query){const q=safeText(query,200).toLocaleLowerCase();if(!Array.isArray(items))return [];if(!q)return [...items];return items.filter(c=>isConversation(c)&&[c.title,...c.messages.map(m=>m.content)].some(s=>s.toLocaleLowerCase().includes(q)));}
export function updateConversationTitle(c,title){if(!isConversation(c))throw Error("Invalid conversation");const t=safeText(title,80);if(!t)throw Error("Title required");return {...c,title:t,updatedAt:Date.now()};}
export function editMessage(c,messageId,content){if(!isConversation(c))throw Error("Invalid conversation");const value=safeText(content);if(!value)throw Error("Message required");let found=false;const messages=c.messages.map(m=>{if(m.id!==messageId)return m;if(m.role!=="user")throw Error("Only user messages can be edited");found=true;return {...m,content:value,edited:true};});if(!found)throw Error("Message not found");return {...c,messages,updatedAt:Date.now()};}
export function regenerateLastAssistant(c,replyFn){if(!isConversation(c)||typeof replyFn!=="function")throw Error("Invalid regeneration request");let i=-1;for(let n=c.messages.length-1;n>=0;n--)if(c.messages[n].role==="assistant"){i=n;break;}if(i<0)throw Error("No assistant response");const prompt=[...c.messages.slice(0,i)].reverse().find(m=>m.role==="user")?.content||"";const next=safeText(replyFn(prompt));if(!next)throw Error("Empty regenerated response");const messages=c.messages.map((m,n)=>n===i?{...m,content:next,regenerated:true}:m);return {...c,messages,updatedAt:Date.now()};}
export function assignProject(c,projectId){if(!isConversation(c))throw Error("Invalid conversation");const id=projectId===null?null:safeText(projectId,80);if(projectId!==null&&!id)throw Error("Invalid project id");return {...c,projectId:id,updatedAt:Date.now()};}
export function groupByProject(items){const groups={};for(const c of Array.isArray(items)?items:[]){if(!isConversation(c))continue;const key=c.projectId||"unassigned";(groups[key]??=[]).push(c);}return groups;}
export function createProject(id,name){const key=safeText(id,80),label=safeText(name,80);if(!key||!label)throw Error("Project id and name required");return {id:key,name:label,createdAt:Date.now()};}
export function validateSettings(input){const s={...CHAT_SETTINGS_DEFAULTS,...(input&&typeof input==="object"?input:{})};return {theme:["system","light","dark"].includes(s.theme)?s.theme:"system",density:["comfortable","compact"].includes(s.density)?s.density:"comfortable",saveHistory:s.saveHistory!==false};}
export function exportWorkspace(conversations,projects=[]){const data={schemaVersion:1,exportedAt:new Date().toISOString(),conversations:(Array.isArray(conversations)?conversations:[]).filter(isConversation),projects:(Array.isArray(projects)?projects:[]).filter(p=>p&&typeof p.id==="string"&&typeof p.name==="string")};const json=JSON.stringify(data);if(new TextEncoder().encode(json).length>MAX_EXPORT_BYTES)throw Error("Export exceeds 1 MB");return json;}
export function importWorkspace(serialized){if(typeof serialized!=="string"||new TextEncoder().encode(serialized).length>MAX_EXPORT_BYTES)throw Error("Import exceeds 1 MB or is invalid");const d=JSON.parse(serialized);if(!d||d.schemaVersion!==1||!Array.isArray(d.conversations)||!Array.isArray(d.projects)||!d.conversations.every(isConversation)||!d.projects.every(p=>p&&typeof p.id==="string"&&typeof p.name==="string"))throw Error("Unsupported workspace file");return {conversations:d.conversations,projects:d.projects};}
export function deleteConversation(items,id){if(!Array.isArray(items))return [];return items.filter(c=>c?.id!==id);}
export function filePreviewMetadata(file){if(!file||typeof file.name!=="string"||!Number.isFinite(file.size)||file.size<0)return {ok:false,reason:"INVALID_METADATA"};if(file.size>10*1024*1024)return {ok:false,reason:"FILE_TOO_LARGE"};const type=typeof file.type==="string"?file.type:"";const supported=["application/pdf","text/plain","image/png","image/jpeg","image/webp"].includes(type);return {ok:supported,kind:supported?(type==="application/pdf"?"pdf":type==="text/plain"?"text":"image"):"unsupported",name:safeText(file.name,180),size:file.size};}
export function storageEnvelope(value){return {version:1,savedAt:Date.now(),data:value};}
export function readStorageEnvelope(raw){try{const v=JSON.parse(raw);return v&&v.version===1&&"data" in v?v.data:null;}catch{return null;}}

/** Update one conversation by its stable id, never whichever thread is currently selected. */
export function updateConversationById(items,id,updater){
  if(!Array.isArray(items)||typeof id!=="string"||!id||typeof updater!=="function")throw Error("Invalid conversation update");
  const index=items.findIndex(item=>isConversation(item)&&item.id===id);
  if(index<0)throw Error("Conversation not found");
  const next=updater(items[index]);
  if(!isConversation(next)||next.id!==id)throw Error("Updated conversation is invalid");
  return items.map((item,i)=>i===index?next:item);
}

/** History is restored only when the user's saved preference explicitly allows it. */
export function shouldRestoreWorkspaceHistory(settings){return validateSettings(settings).saveHistory;}
