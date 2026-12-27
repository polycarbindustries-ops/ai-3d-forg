import {initStudioWorkspace} from "./studioIntegration.js";
import {initAgentResearchWorkspace} from "./agentResearchIntegration.js";
import {initFileWorkspace} from "./fileWorkspaceIntegration.js";
import {initPremiumShell} from "./premiumShell.js";
import {getAccessCode,setAccessCode,apiFetch,streamChat} from "../apiClient.js";
import {WORKSPACE_ROUTES,createConversation,appendMessage,createMockReply,validateWorkspaceRoute,validateFileMetadata} from "./workspaceCore.js";
import {searchConversations,updateConversationTitle,editMessage,regenerateLastAssistant,assignProject,groupByProject,createProject,validateSettings,exportWorkspace,importWorkspace,deleteConversation,filePreviewMetadata,storageEnvelope,readStorageEnvelope} from "./chatWorkspaceCore.js";
const main=document.querySelector(".main-content");
if(main&&!document.getElementById("titanWorkspaceNav")){
  const nav=document.createElement("nav");nav.id="titanWorkspaceNav";nav.className="titan-workspace-nav";nav.setAttribute("aria-label","TITAN workspaces");
  const labels={dashboard:"Home",chat:"AI Chat",studio:"3D Studio",agents:"AI Agents",files:"Files"};
  ["chat","dashboard","studio","agents","files"].forEach(route=>{const b=document.createElement("button");b.type="button";b.textContent=labels[route];b.dataset.route=route;b.addEventListener("click",()=>showRoute(route));nav.append(b);});
  main.prepend(nav);
  const home=document.createElement("section");home.id="titanDashboard";home.className="card titan-workspace-card";
  home.innerHTML='<h2>TITAN BRAIN V50</h2><p>Your unified AI creation workspace.</p><div class="titan-status-grid"><div><strong>AI Chat</strong><span>Local workspace and history</span></div><div><strong>3D Studio</strong><span>Existing viewer and upload tools</span></div><div><strong>AI Agents</strong><span>Bounded local mock tasks and public-source review</span></div><div><strong>Files</strong><span>Local file preview</span></div></div><p class="titan-demo-note">Local demo mode.</p>';
  const chat=document.createElement("section");chat.id="titanChat";chat.className="card titan-workspace-card hidden";
  chat.innerHTML='<div class="titan-chat-heading"><div><span class="titan-dashboard-kicker">YOUR AI WORKSPACE</span><h2>AI Chat</h2><p>Local chat history and offline demo mode. Live provider calls are locked by the zero-spend policy.</p></div><button id="titanNewChat" type="button" class="pill-btn">＋ New chat</button></div><div class="titan-chat-layout"><aside class="titan-chat-sidebar"><input id="titanChatSearch" type="search" placeholder="Search conversations" aria-label="Search chat history"><div id="titanConversationList" class="titan-conversation-list" aria-label="Conversation history"></div><button id="titanCreateProject" type="button" class="pill-btn">＋ New project</button><select id="titanProjectSelect" aria-label="Assign project"><option value="">No project</option></select><button id="titanRenameChat" type="button" class="pill-btn">Rename chat</button><button id="titanDeleteChat" type="button" class="pill-btn">Delete chat</button><button id="titanExport" type="button" class="pill-btn">Export workspace</button><label class="pill-btn titan-import-label">Import workspace<input id="titanImport" type="file" accept="application/json" hidden></label></aside><div class="titan-chat-main"><div id="titanChatHistory" class="titan-chat-history" aria-live="polite" aria-relevant="additions text"></div><form id="titanChatForm" class="titan-chat-form"><textarea id="titanChatInput" rows="3" maxlength="4000" placeholder="Message TITAN... (Enter to send, Shift+Enter for new line)" required></textarea><div class="titan-composer-footer"><span>Live AI is locked (zero-spend policy)</span><button type="submit" class="primary-action-btn">Send ↑</button></div></form><p id="titanWorkspaceStatus" class="titan-demo-note" role="status" aria-live="polite">Checking AI provider connection…</p></div></div>';
  const files=document.createElement("section");files.id="titanFiles";files.className="card titan-workspace-card hidden";
  files.innerHTML='<h2>Files workspace</h2><p>Select a supported file for a local metadata preview. Files are not uploaded.</p><input id="titanLocalFile" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,.glb,.gltf"><p id="titanFileStatus" class="status-text" aria-live="polite">No file selected.</p>';
  nav.after(home,chat,files);
  initPremiumShell({nav,home,routes:WORKSPACE_ROUTES});
  // Added after the premium shell, which replaces the dashboard markup.
  home.insertAdjacentHTML("beforeend",'<p class="titan-demo-note">Chat and Image-to-3D use your server. Agents and Files are local demos.</p><div class="titan-access"><label for="titanAccessCode">Access code</label><input id="titanAccessCode" type="password" autocomplete="off" placeholder="Server access code"><button id="titanSaveCode" type="button" class="pill-btn">Save</button><button id="titanStop" type="button" class="pill-btn titan-stop">Emergency Stop</button><button id="titanResume" type="button" class="pill-btn">Resume</button></div><p id="titanAccessStatus" class="titan-demo-note" aria-live="polite"></p>');
  initStudioWorkspace(main);
  initAgentResearchWorkspace(main);
  initFileWorkspace(main);
  const storeKey="titan-chat-workspace-v1";let conversations=[],projects=[],activeId=null;let settings=validateSettings({});
  const active=()=>conversations.find(c=>c.id===activeId);
  const status=t=>{document.getElementById("titanWorkspaceStatus").textContent=t;};
  if(window.TITAN_API_BASE_URL){
    fetch(window.TITAN_API_BASE_URL+"/api/providers").then(r=>r.json()).then(data=>{
      const provider=data.providers?.find(p=>p.id==="gemini");
      status(provider?.configured?"Gemini credential detected ("+provider.model+"), but live calls are disabled by the zero-spend policy.":"Gemini key not configured. Chat will use labelled offline demo replies.");
    }).catch(()=>status("AI backend unavailable. Chat will use labelled offline demo replies."));
  }
  function persist(){if(!settings.saveHistory)return;try{localStorage.setItem(storeKey,JSON.stringify(storageEnvelope({conversations,projects,activeId,settings})));}catch{status("Local storage is full or unavailable. Export your workspace to keep a copy.");}}
  function renderList(){const root=document.getElementById("titanConversationList");root.replaceChildren();const q=document.getElementById("titanChatSearch").value;const visible=searchConversations(conversations,q);visible.forEach(c=>{const b=document.createElement("button");b.type="button";b.textContent=c.title||"New conversation";b.className="titan-history-item"+(c.id===activeId?" active":"");b.addEventListener("click",()=>{activeId=c.id;render();persist();});root.append(b);});if(!visible.length){const p=document.createElement("p");p.className="titan-demo-note";p.textContent="No matching conversations.";root.append(p);}}
  function renderProjects(){const select=document.getElementById("titanProjectSelect");select.replaceChildren();const none=document.createElement("option");none.value="";none.textContent="No project";select.append(none);projects.forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.name;select.append(o);});select.value=active()?.projectId||"";}
  function renderMessages(){const root=document.getElementById("titanChatHistory");root.replaceChildren();const c=active();if(!c)return;c.messages.forEach(m=>{const item=document.createElement("article");item.className="titan-message "+m.role;const label=document.createElement("strong");label.textContent=m.role==="user"?"You":m.content.startsWith("[OFFLINE DEMO")?"TITAN Demo":"TITAN";const body=document.createElement("p");body.textContent=m.content;item.append(label,body);if(m.role==="user"){const edit=document.createElement("button");edit.type="button";edit.className="titan-inline-action";edit.textContent="Edit";edit.addEventListener("click",()=>{const value=window.prompt("Edit your message",m.content);if(value===null)return;try{const updated=editMessage(active(),m.id,value);conversations=conversations.map(x=>x.id===activeId?updated:x);render();persist();}catch(e){status(e.message);}});item.append(edit); }if(m.role==="assistant"){if(m!==c.messages[c.messages.length-1]){root.append(item);return;}const regen=document.createElement("button");regen.type="button";regen.className="titan-inline-action";regen.textContent="Regenerate";regen.addEventListener("click",()=>{if(busy)return;const now=active();conversations=conversations.map(x=>x.id===now.id?{...now,messages:now.messages.slice(0,-1)}:x);render();reply(now.id);});item.append(regen);}root.append(item);});root.scrollTop=root.scrollHeight;}
  function render(){renderList();renderProjects();renderMessages();}
  function newChat(){const c=createConversation("local-"+Date.now()+"-"+Math.random().toString(36).slice(2,7));conversations.unshift(c);activeId=c.id;render();persist();}
  document.getElementById("titanChatInput").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();document.getElementById("titanChatForm").requestSubmit();}});
  let busy=false;
  async function reply(id){
    const find=()=>conversations.find(c=>c.id===id);
    const save=content=>{const c=find();if(!c)return;const updated=appendMessage(c,"assistant",content.slice(0,8000));conversations=conversations.map(x=>x.id===id?updated:x);render();persist();};
    const history=find().messages.filter(m=>!m.content.startsWith("[OFFLINE DEMO")).slice(-20).map(m=>({role:m.role,content:m.content.slice(0,8000)}));
    const question=history[history.length-1]?.content||"";
    const apiBase=window.TITAN_API_BASE_URL;
    let partial="";
    busy=true;
    status("TITAN is replying...");
    const live=document.createElement("article");live.className="titan-message assistant";
    const who=document.createElement("strong");who.textContent="TITAN";const text=document.createElement("p");text.textContent="…";live.append(who,text);
    const root=document.getElementById("titanChatHistory");root.append(live);root.scrollTop=root.scrollHeight;
    try{
      if(!apiBase)throw new Error("No AI backend configured.");
      const result=await streamChat(apiBase,history,t=>{partial=t;if(id!==activeId)return;if(!live.isConnected)root.append(live);text.textContent=t;root.scrollTop=root.scrollHeight;});
      live.remove();save(result.text);status("Live AI response · "+result.model);
    }catch(error){
      live.remove();
      if(partial){save(partial+"\n\n[Reply interrupted]");status(error.message);}
      else if([400,401,429].includes(error.status)||["EMERGENCY_STOP","ACCESS_CODE_NOT_CONFIGURED"].includes(error.code)){render();status(error.message);}
      else{status("Live AI unavailable ("+error.message+"). Showing labelled offline demo reply.");save("[OFFLINE DEMO — not a live AI response]\n"+createMockReply(question));}
    }finally{busy=false;}
  }
  document.getElementById("titanChatForm").addEventListener("submit",event=>{
    event.preventDefault();
    const input=document.getElementById("titanChatInput");
    const value=input.value.trim();
    if(!value||busy)return;
    if(!active())newChat();
    const c=appendMessage(active(),"user",value);
    conversations=conversations.map(x=>x.id===activeId?c:x);
    input.value="";
    render();persist();
    reply(c.id);
  });
  const accessStatus=t=>{document.getElementById("titanAccessStatus").textContent=t;};
  if(getAccessCode())accessStatus("Access code is saved on this device.");
  document.getElementById("titanSaveCode").addEventListener("click",()=>{const input=document.getElementById("titanAccessCode");setAccessCode(input.value.trim());input.value="";accessStatus(getAccessCode()?"Access code saved on this device.":"Access code removed.");});
  async function setStop(stopped){try{const r=await apiFetch(window.TITAN_API_BASE_URL+"/api/stop",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({stopped})});const d=await r.json();accessStatus(r.ok?(d.stopped?"Emergency Stop is ON.":"AI calls are on."):d.error);}catch{accessStatus("Server not reachable.");}}
  document.getElementById("titanStop").addEventListener("click",()=>setStop(true));
  document.getElementById("titanResume").addEventListener("click",()=>setStop(false));
  document.getElementById("titanDeleteChat").addEventListener("click",()=>{if(!active()||busy||!window.confirm("Delete this conversation?"))return;conversations=conversations.filter(x=>x.id!==activeId);activeId=conversations[0]?.id||null;if(!activeId)newChat();else{render();persist();}});
  document.getElementById("titanNewChat").addEventListener("click",newChat);
  document.getElementById("titanChatSearch").addEventListener("input",renderList);
  document.getElementById("titanProjectSelect").addEventListener("change",e=>{try{const c=assignProject(active(),e.target.value||null);conversations=conversations.map(x=>x.id===activeId?c:x);persist();renderList();}catch(err){status(err.message);}});
  document.getElementById("titanRenameChat").addEventListener("click",()=>{if(!active())return;const name=window.prompt("Conversation title",active().title);if(name===null)return;try{const c=updateConversationTitle(active(),name);conversations=conversations.map(x=>x.id===activeId?c:x);render();persist();}catch(e){status(e.message);}});
  document.getElementById("titanCreateProject").addEventListener("click",()=>{const name=window.prompt("Project name");if(name===null)return;try{const p=createProject("project-"+Date.now(),name);projects.push(p);renderProjects();document.getElementById("titanProjectSelect").value=p.id;if(active()){const c=assignProject(active(),p.id);conversations=conversations.map(x=>x.id===activeId?c:x);}persist();}catch(e){status(e.message);}});
  document.getElementById("titanExport").addEventListener("click",()=>{try{const blob=new Blob([exportWorkspace(conversations,projects)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="titan-workspace.json";a.click();URL.revokeObjectURL(url);status("Workspace exported locally.");}catch(e){status(e.message);}});
  document.getElementById("titanImport").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=importWorkspace(await file.text());conversations=data.conversations;projects=data.projects;activeId=conversations[0]?.id||null;render();persist();status("Workspace imported locally.");}catch(err){status("Import rejected: "+err.message);}e.target.value="";});
  document.getElementById("titanLocalFile").addEventListener("change",event=>{const file=event.target.files?.[0];const statusNode=document.getElementById("titanFileStatus");if(!file){statusNode.textContent="No file selected.";return;}const base=validateFileMetadata(file),preview=filePreviewMetadata(file);statusNode.textContent=base.ok&&preview.ok?"Selected locally: "+file.name+" ("+preview.kind+")": "File rejected: "+[...base.issues,preview.reason||"UNSUPPORTED_PREVIEW"].filter(Boolean).join(", ");});
  try{const raw=localStorage.getItem(storeKey);const saved=readStorageEnvelope(raw);if(saved&&Array.isArray(saved.conversations)&&Array.isArray(saved.projects)){conversations=saved.conversations.filter(c=>c&&typeof c.id==="string"&&Array.isArray(c.messages));projects=saved.projects;activeId=saved.activeId;settings=validateSettings(saved.settings);}}catch{}
  if(!conversations.length)newChat();else if(!active())activeId=conversations[0].id;render();
  function showRoute(route){const selected=validateWorkspaceRoute(route);home.classList.toggle("hidden",selected!=="dashboard");chat.classList.toggle("hidden",selected!=="chat");files.classList.toggle("hidden",selected!=="files");const studio=main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section");studio.forEach(el=>el.classList.toggle("hidden",selected!=="studio"));const hero=main.querySelector(".hero");if(hero)hero.classList.toggle("hidden",selected!=="dashboard");const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");const agentWorkspace=document.getElementById("titanAgentWorkspace");if(agentWorkspace)agentWorkspace.classList.toggle("hidden",selected!=="agents");nav.querySelectorAll("button").forEach(b=>{b.classList.toggle("active",b.dataset.route===selected);b.setAttribute("aria-current",b.dataset.route===selected?"page":"false");});}
  const observer=new MutationObserver(()=>{const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");});observer.observe(main,{childList:true});showRoute("chat");
  window.dispatchEvent(new Event("titan:workspace-ready"));
}
