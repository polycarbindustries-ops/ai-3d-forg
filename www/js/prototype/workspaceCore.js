export const WORKSPACE_ROUTES = Object.freeze(["dashboard","chat","studio","agents","files"]);
export const TASK_STATES = Object.freeze(["queued","running","passed","failed","blocked"]);
export function normalizeText(value, maxLength=4000) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000/g,"").trim().slice(0,Math.max(0,maxLength));
}
export function createMockReply(prompt) {
  const text=normalizeText(prompt,4000);
  if (!text) return "Please enter a message so the local demo can respond.";
  return "TITAN local demo received your request: "+text+"\n\nThis is an offline prototype response. Connect an approved AI provider later to enable real model reasoning and generation.";
}
export function createConversation(id, title="New conversation", now=Date.now()) {
  if (typeof id!=="string" || !id.trim()) throw new Error("Conversation id is required");
  return {id:id.trim(),title:normalizeText(title,80)||"New conversation",createdAt:now,updatedAt:now,messages:[]};
}
export function appendMessage(conversation, role, content, now=Date.now()) {
  if (!conversation || !Array.isArray(conversation.messages)) throw new Error("Invalid conversation");
  if (!["user","assistant","system"].includes(role)) throw new Error("Invalid message role");
  const text=normalizeText(content);
  if (!text) throw new Error("Message content is required");
  const messages=[...conversation.messages,{id:String(now)+"-"+conversation.messages.length,role,content:text,createdAt:now}];
  return {...conversation,messages,updatedAt:now,title:conversation.title==="New conversation"&&conversation.messages.length===0&&role==="user"?text.slice(0,80):conversation.title};
}
export function validateWorkspaceRoute(route) { return WORKSPACE_ROUTES.includes(route)?route:"dashboard"; }
export function validateTaskTransition(from,to) {
  const allowed={queued:["running","blocked"],running:["passed","failed","blocked"],failed:["queued","blocked"],passed:[],blocked:["queued"]};
  return Boolean(allowed[from]?.includes(to));
}
export function validateFileMetadata(file={}) {
  const issues=[];
  if(typeof file.name!=="string"||!file.name.trim()) issues.push("INVALID_NAME");
  if(!Number.isFinite(file.size)||file.size<0||file.size>10*1024*1024) issues.push("INVALID_SIZE");
  if(typeof file.type!=="string"||!["application/pdf","text/plain","image/png","image/jpeg","image/webp","model/gltf-binary","model/gltf+json"].includes(file.type)) issues.push("UNSUPPORTED_TYPE");
  return {ok:issues.length===0,issues};
}
export function serializeConversation(conversation) {
  if(!conversation||!Array.isArray(conversation.messages)) throw new Error("Invalid conversation");
  return JSON.stringify(conversation);
}
export function parseConversation(serialized) {
  const data=JSON.parse(serialized);
  if(!data||typeof data.id!=="string"||!Array.isArray(data.messages)) throw new Error("Invalid conversation data");
  return data;
}

/** Only request private advisory history after a valid-length owner code exists. */
export function shouldFetchPrivateAdvisoryHistory(accessCode) {
  return typeof accessCode === "string" && accessCode.trim().length >= 16;
}
