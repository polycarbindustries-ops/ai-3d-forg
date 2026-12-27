import {initStudioWorkspace} from "./studioIntegration.js";
import {initAgentResearchWorkspace} from "./agentResearchIntegration.js";
import {initFileWorkspace} from "./fileWorkspaceIntegration.js";
import {initPremiumShell} from "./premiumShell.js";
import {WORKSPACE_ROUTES,createConversation,appendMessage,createMockReply,validateWorkspaceRoute,validateFileMetadata} from "./workspaceCore.js";
import {searchConversations,updateConversationTitle,editMessage,regenerateLastAssistant,assignProject,groupByProject,createProject,validateSettings,exportWorkspace,importWorkspace,deleteConversation,filePreviewMetadata,storageEnvelope,readStorageEnvelope} from "./chatWorkspaceCore.js";
const main=document.querySelector(".main-content");
if(main&&!document.getElementById("titanWorkspaceNav")){
  const nav=document.createElement("nav");nav.id="titanWorkspaceNav";nav.className="titan-workspace-nav";nav.setAttribute("aria-label","TITAN workspaces");
  const labels={dashboard:"Home",chat:"AI Chat",council:"AI Council",studio:"3D Studio",agents:"AI Agents",files:"Files"};
  ["chat","council","dashboard","studio","agents","files"].forEach(route=>{const b=document.createElement("button");b.type="button";b.textContent=labels[route];b.dataset.route=route;b.addEventListener("click",()=>showRoute(route));nav.append(b);});
  main.prepend(nav);
  const home=document.createElement("section");home.id="titanDashboard";home.className="card titan-workspace-card";
  home.innerHTML='<h2>TITAN BRAIN V50</h2><p>Your unified AI creation workspace.</p><div class="titan-status-grid"><div><strong>AI Chat</strong><span>Local workspace and history</span></div><div><strong>3D Studio</strong><span>Existing viewer and upload tools</span></div><div><strong>AI Agents</strong><span>Bounded local mock tasks and public-source review</span></div><div><strong>Files</strong><span>Local file preview</span></div></div><p class="titan-demo-note">Local demo mode: no paid API, no cloud AI calls, and no automatic external actions.</p>';
  const chat=document.createElement("section");chat.id="titanChat";chat.className="card titan-workspace-card hidden";
  chat.innerHTML='<div class="titan-chat-heading"><div><span class="titan-dashboard-kicker">YOUR AI WORKSPACE</span><h2>AI Chat</h2><p>Talk to TITAN using your connected Gemini provider.</p></div><button id="titanNewChat" type="button" class="pill-btn">＋ New chat</button></div><div class="titan-chat-layout"><aside class="titan-chat-sidebar"><input id="titanChatSearch" type="search" placeholder="Search conversations" aria-label="Search chat history"><div id="titanConversationList" class="titan-conversation-list" aria-label="Conversation history"></div><button id="titanCreateProject" type="button" class="pill-btn">＋ New project</button><select id="titanProjectSelect" aria-label="Assign project"><option value="">No project</option></select><button id="titanRenameChat" type="button" class="pill-btn">Rename chat</button><button id="titanExport" type="button" class="pill-btn">Export workspace</button><label class="pill-btn titan-import-label">Import workspace<input id="titanImport" type="file" accept="application/json" hidden></label></aside><div class="titan-chat-main"><div id="titanChatHistory" class="titan-chat-history" aria-live="polite" aria-relevant="additions text"></div><form id="titanChatForm" class="titan-chat-form"><textarea id="titanChatInput" rows="3" maxlength="4000" placeholder="Message TITAN... (Enter to send, Shift+Enter for new line)" required></textarea><div class="titan-composer-footer"><span>Gemini connected through secure backend</span><button type="submit" class="primary-action-btn">Send ↑</button></div></form><p id="titanWorkspaceStatus" class="titan-demo-note" role="status" aria-live="polite">Checking AI provider connection…</p></div></div>';
  const council=document.createElement("section");council.id="titanCouncil";council.className="card titan-workspace-card hidden";
  council.innerHTML='<div class="titan-chat-heading"><div><span class="titan-dashboard-kicker">MULTI-MODEL COLLABORATION</span><h2>TITAN AI Council</h2><p>ChatGPT, Claude and Gemini analyze independently, then a configured chair reviews their shared findings.</p></div></div><div id="titanCouncilProviders" class="titan-council-providers">Checking provider connections…</div><label class="titan-agent-field">Council task<textarea id="titanCouncilPrompt" rows="4" maxlength="4000" placeholder="Describe the task for all available AI models…"></textarea></label><button id="titanCouncilRun" type="button" class="primary-action-btn">Run AI Council</button><p id="titanCouncilStatus" class="titan-demo-note" role="status">No council session has run.</p><div id="titanCouncilResults" class="titan-council-results" aria-live="polite"></div><p class="titan-demo-note">Live provider calls require server-side API keys and may incur provider charges. No repository edits or external actions are performed by this council.</p>';
  const files=document.createElement("section");files.id="titanFiles";files.className="card titan-workspace-card hidden";
  files.innerHTML='<h2>Files workspace</h2><p>Select a supported file for a local metadata preview. Files are not uploaded.</p><input id="titanLocalFile" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,.glb,.gltf"><p id="titanFileStatus" class="status-text" aria-live="polite">No file selected.</p>';
  nav.after(home,chat,council,files);
  initPremiumShell({nav,home,routes:WORKSPACE_ROUTES});
  initStudioWorkspace(main);
  initAgentResearchWorkspace(main);
  initFileWorkspace(main);
  const storeKey="titan-chat-workspace-v1";let conversations=[],projects=[],activeId=null;let settings=validateSettings({});
  const active=()=>conversations.find(c=>c.id===activeId);
  const status=t=>{document.getElementById("titanWorkspaceStatus").textContent=t;};
  if(window.TITAN_API_BASE_URL){
    fetch(window.TITAN_API_BASE_URL+"/api/providers").then(r=>r.json()).then(data=>{
      const provider=data.providers?.find(p=>p.id==="gemini");
      status(provider?.configured?"Live Gemini provider configured ("+provider.model+").":"Gemini key not configured on backend. Chat will use labelled offline demo replies.");
    }).catch(()=>status("AI backend unavailable. Chat will use labelled offline demo replies."));
  }
  function persist(){if(!settings.saveHistory)return;try{localStorage.setItem(storeKey,JSON.stringify(storageEnvelope({conversations,projects,activeId,settings})));}catch{status("Local storage is full or unavailable. Export your workspace to keep a copy.");}}
  function renderList(){const root=document.getElementById("titanConversationList");root.replaceChildren();const q=document.getElementById("titanChatSearch").value;const visible=searchConversations(conversations,q);visible.forEach(c=>{const b=document.createElement("button");b.type="button";b.textContent=c.title||"New conversation";b.className="titan-history-item"+(c.id===activeId?" active":"");b.addEventListener("click",()=>{activeId=c.id;render();persist();});root.append(b);});if(!visible.length){const p=document.createElement("p");p.className="titan-demo-note";p.textContent="No matching conversations.";root.append(p);}}
  function renderProjects(){const select=document.getElementById("titanProjectSelect");select.replaceChildren();const none=document.createElement("option");none.value="";none.textContent="No project";select.append(none);projects.forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.name;select.append(o);});select.value=active()?.projectId||"";}
  function renderMessages(){const root=document.getElementById("titanChatHistory");root.replaceChildren();const c=active();if(!c)return;c.messages.forEach(m=>{const item=document.createElement("article");item.className="titan-message "+m.role;const label=document.createElement("strong");label.textContent=m.role==="user"?"You":"TITAN";const body=document.createElement("p");body.textContent=m.content;item.append(label,body);if(m.role==="user"){const edit=document.createElement("button");edit.type="button";edit.className="titan-inline-action";edit.textContent="Edit";edit.addEventListener("click",()=>{const value=window.prompt("Edit your message",m.content);if(value===null)return;try{const updated=editMessage(active(),m.id,value);conversations=conversations.map(x=>x.id===activeId?updated:x);render();persist();}catch(e){status(e.message);}});item.append(edit); }if(m.role==="assistant"){const regen=document.createElement("button");regen.type="button";regen.className="titan-inline-action";regen.textContent="Regenerate";regen.addEventListener("click",()=>{try{const updated=regenerateLastAssistant(active(),createMockReply);conversations=conversations.map(x=>x.id===activeId?updated:x);render();persist();}catch(e){status(e.message);}});item.append(regen);}root.append(item);});root.scrollTop=root.scrollHeight;}
  function render(){renderList();renderProjects();renderMessages();}
  function newChat(){const c=createConversation("local-"+Date.now()+"-"+Math.random().toString(36).slice(2,7));conversations.unshift(c);activeId=c.id;render();persist();}
  document.getElementById("titanChatInput").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();document.getElementById("titanChatForm").requestSubmit();}});
  document.getElementById("titanChatForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const input=document.getElementById("titanChatInput");
    const value=input.value.trim();
    if(!value)return;
    let c=active();
    if(!c){newChat();c=active();}
    c=appendMessage(c,"user",value);
    conversations=conversations.map(x=>x.id===activeId?c:x);
    input.value="";
    render();persist();
    status("Connecting to configured AI provider...");
    const apiBase=window.TITAN_API_BASE_URL;
    if(apiBase){
      try{
        const response=await fetch(apiBase+"/api/chat",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({messages:c.messages.filter(m=>!m.content.startsWith("[OFFLINE DEMO")).slice(-20).map(m=>({role:m.role,content:m.content}))})
        });
        const result=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(result.error||"AI provider unavailable");
        c=appendMessage(active(),"assistant",result.text);
        conversations=conversations.map(x=>x.id===activeId?c:x);
        status("Live AI response · "+(result.provider||"provider")+" / "+(result.model||"configured model"));
        render();persist();
        return;
      }catch(error){
        status("Live AI unavailable ("+error.message+"). Showing clearly labelled offline demo reply.");
      }
    }else{
      status("No AI backend configured. Showing offline demo reply.");
    }
    c=appendMessage(active(),"assistant","[OFFLINE DEMO — not a live AI response]\n"+createMockReply(value));
    conversations=conversations.map(x=>x.id===activeId?c:x);
    render();persist();
  });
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
  function showRoute(route){const selected=validateWorkspaceRoute(route);home.classList.toggle("hidden",selected!=="dashboard");chat.classList.toggle("hidden",selected!=="chat");council.classList.toggle("hidden",selected!=="council");files.classList.toggle("hidden",selected!=="files");const studio=main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section");studio.forEach(el=>el.classList.toggle("hidden",selected!=="studio"));const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");const agentWorkspace=document.getElementById("titanAgentWorkspace");if(agentWorkspace)agentWorkspace.classList.toggle("hidden",selected!=="agents");nav.querySelectorAll("button").forEach(b=>{b.classList.toggle("active",b.dataset.route===selected);b.setAttribute("aria-current",b.dataset.route===selected?"page":"false");});}
  const observer=new MutationObserver(()=>{const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");});observer.observe(main,{childList:true});showRoute("chat");
  const councilProviders=document.getElementById("titanCouncilProviders");
  const councilStatus=document.getElementById("titanCouncilStatus");
  const councilResults=document.getElementById("titanCouncilResults");
  const councilApi=window.TITAN_API_BASE_URL;
  if(councilApi){
    fetch(councilApi+"/api/providers").then(r=>r.json()).then(data=>{
      const providers=data.council||[];
      councilProviders.replaceChildren();
      providers.forEach(provider=>{const item=document.createElement("div");item.className="titan-council-provider";const name=document.createElement("strong");name.textContent=provider.label;const state=document.createElement("span");state.textContent=provider.configured?"Connected · "+provider.model:"API key not configured";item.append(name,state);councilProviders.append(item);});
    }).catch(()=>{councilProviders.textContent="Backend unavailable. Provider status cannot be checked.";});
  }else{councilProviders.textContent="Backend URL not configured.";}
  document.getElementById("titanCouncilRun").addEventListener("click",async()=>{
    const prompt=document.getElementById("titanCouncilPrompt").value.trim();
    if(!prompt){councilStatus.textContent="Enter a task before starting the Council.";return;}
    if(!councilApi){councilStatus.textContent="AI backend is unavailable.";return;}
    const button=document.getElementById("titanCouncilRun");button.disabled=true;councilStatus.textContent="Running independent model analyses and cross-review…";councilResults.replaceChildren();
    try{
      const response=await fetch(councilApi+"/api/council",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Council request failed.");
      data.contributions.forEach(result=>{const card=document.createElement("article");card.className="titan-council-result";const heading=document.createElement("strong");heading.textContent=(result.provider||"Provider")+" · "+result.status;const body=document.createElement("p");body.textContent=result.status==="success"?result.text:result.error;card.append(heading,body);councilResults.append(card);});
      const finalCard=document.createElement("article");finalCard.className="titan-council-result titan-council-final";const finalHeading=document.createElement("strong");finalHeading.textContent="Council synthesis · "+(data.synthesis.provider||"Chair");const finalBody=document.createElement("p");finalBody.textContent=data.synthesis.text;finalCard.append(finalHeading,finalBody);councilResults.append(finalCard);
      councilStatus.textContent="Council completed · "+data.contributions.filter(x=>x.status==="success").length+" successful model contributions. Review the recommendation before acting.";
    }catch(error){councilStatus.textContent=error.message;}
    finally{button.disabled=false;}
  });
  window.dispatchEvent(new Event("titan:workspace-ready"));
}
