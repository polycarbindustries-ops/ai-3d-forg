import {apiFetch,setAccessCode,getAccessCode} from "../apiClient.js";
import {enqueueChat,listQueuedChats,removeQueuedChat,updateQueuedChat,queueRetryDelayMs,createQueuedChat} from "../localFirstStore.js";
import {initAgentResearchWorkspace} from "./agentResearchIntegration.js";
import {initFileWorkspace} from "./fileWorkspaceIntegration.js";
import {initPremiumShell} from "./premiumShell.js";
import {WORKSPACE_ROUTES,createConversation,appendMessage,createMockReply,validateWorkspaceRoute,validateFileMetadata,shouldFetchPrivateAdvisoryHistory} from "./workspaceCore.js";
import {searchConversations,updateConversationTitle,editMessage,regenerateLastAssistant,assignProject,groupByProject,createProject,validateSettings,exportWorkspace,importWorkspace,deleteConversation,filePreviewMetadata,storageEnvelope,readStorageEnvelope,updateConversationById,shouldRestoreWorkspaceHistory} from "./chatWorkspaceCore.js";
const main=document.querySelector(".main-content");
if(main){
  const existingNav=document.getElementById("titanWorkspaceNav");
  const nav=existingNav||document.createElement("nav");
  if(!existingNav){nav.id="titanWorkspaceNav";nav.className="titan-workspace-nav";nav.setAttribute("aria-label","TITAN workspaces");}
  const labels={dashboard:"Home",chat:"AI Chat",studio:"3D Studio",agents:"AI Agents",files:"Files"};
  if(!nav.querySelector("button[data-route]"))["dashboard","chat","studio","agents","files"].forEach(route=>{const b=document.createElement("button");b.type="button";b.textContent=labels[route];b.dataset.route=route;nav.append(b);});
  nav.addEventListener("click",event=>{const button=event.target.closest("button[data-route]");if(button&&nav.contains(button))showRoute(button.dataset.route);});
  if(!existingNav)main.prepend(nav);
  const home=document.getElementById("titanDashboard")||document.createElement("section");home.id="titanDashboard";home.className="card titan-workspace-card";
  home.innerHTML='<h2>TITAN BRAIN V50</h2><p>Your unified AI creation workspace.</p><div class="titan-status-grid"><div><strong>AI Chat</strong><span>Local workspace and history</span></div><div><strong>3D Studio</strong><span>Existing viewer and upload tools</span></div><div><strong>AI Agents</strong><span>Bounded local mock tasks and public-source review</span></div><div><strong>Files</strong><span>Local file preview</span></div></div><p class="titan-demo-note">Local demo mode: no paid API, no cloud AI calls, and no automatic external actions.</p>';
  const chat=document.createElement("section");chat.id="titanChat";chat.className="card titan-workspace-card hidden";
  chat.innerHTML='<div class="titan-chat-heading"><div><span class="titan-dashboard-kicker">YOUR AI WORKSPACE</span><h2>AI Chat</h2><p>Local chat history and offline demo mode. Live provider calls are locked by the zero-spend policy.</p></div><button id="titanNewChat" type="button" class="pill-btn">＋ New chat</button></div><div class="titan-chat-layout"><aside class="titan-chat-sidebar"><input id="titanChatSearch" type="search" placeholder="Search conversations" aria-label="Search chat history"><label class="titan-history-toggle"><input id="titanSaveHistory" type="checkbox" checked> Save history on this device</label><div id="titanConversationList" class="titan-conversation-list" aria-label="Conversation history"></div><button id="titanCreateProject" type="button" class="pill-btn">＋ New project</button><select id="titanProjectSelect" aria-label="Assign project"><option value="">No project</option></select><button id="titanRenameChat" type="button" class="pill-btn">Rename chat</button><button id="titanExport" type="button" class="pill-btn">Export workspace</button><label class="pill-btn titan-import-label">Import workspace<input id="titanImport" type="file" accept="application/json" hidden></label></aside><div class="titan-chat-main"><div id="titanChatHistory" class="titan-chat-history" aria-live="polite" aria-relevant="additions text"></div><form id="titanChatForm" class="titan-chat-form"><textarea id="titanChatInput" rows="3" maxlength="4000" placeholder="Message TITAN... (Enter to send, Shift+Enter for new line)" required></textarea><div class="titan-composer-footer"><span>Provider diagnostics · live calls remain locked by zero-spend policy</span><button type="submit" class="primary-action-btn">Send ↑</button></div></form><p id="titanWorkspaceStatus" class="titan-demo-note" role="status" aria-live="polite">Checking provider advisories…</p></div></div>';
  const accessForm=document.createElement("form");
  accessForm.className="titan-access";
  accessForm.innerHTML='<label for="titanAccessCode">Private owner access code</label><input id="titanAccessCode" type="password" minlength="16" maxlength="256" autocomplete="current-password" placeholder="Enter server access code" required><button type="submit" class="pill-btn">Save access code</button><button id="titanClearAccessCode" type="button" class="pill-btn">Clear</button><span id="titanAccessStatus" role="status" aria-live="polite"></span>';
  chat.querySelector(".titan-chat-heading").after(accessForm);
  const advisoryPanel=document.createElement("section");
  advisoryPanel.id="titanAdvisoryPanel";
  advisoryPanel.className="titan-advisory-panel";
  advisoryPanel.innerHTML='<div class="titan-advisory-heading"><h3>Advisory / Suggestions</h3><span>Review only · never auto-applied</span></div><div id="titanAdvisoryList" aria-live="polite"><p class="titan-demo-note">Loading provider review status…</p></div>';
  accessForm.after(advisoryPanel);
  const accessInput=accessForm.querySelector("#titanAccessCode");
  accessInput.value=getAccessCode();
  accessForm.addEventListener("submit",event=>{
    event.preventDefault();
    const value=accessInput.value.trim();
    if(value.length<16){document.getElementById("titanAccessStatus").textContent="Access code must be at least 16 characters.";return;}
    setAccessCode(value);
    document.getElementById("titanAccessStatus").textContent="Saved on this device. The server will validate it on the next protected request.";
    if(window.TITAN_API_BASE_URL){
      apiFetch(window.TITAN_API_BASE_URL+"/api/advisories").then(async response=>{
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||"Could not load advisory history.");
        renderAdvisories(data.advisories||[]);
      }).catch(error=>{document.getElementById("titanAccessStatus").textContent="Saved locally; advisory history: "+error.message;});
    }
  });
  accessForm.querySelector("#titanClearAccessCode").addEventListener("click",()=>{
    setAccessCode("");
    accessInput.value="";
    document.getElementById("titanAccessStatus").textContent="Access code cleared from this device.";
  });
  const files=document.createElement("section");files.id="titanFiles";files.className="card titan-workspace-card hidden";
  files.innerHTML='<h2>Files workspace</h2><p>Select a supported file for a local metadata preview. Files are not uploaded.</p><input id="titanLocalFile" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,.glb,.gltf"><p id="titanFileStatus" class="status-text" aria-live="polite">No file selected.</p>';
  if(!document.getElementById("titanChat"))nav.after(home,chat,files);else{document.getElementById("titanChat").replaceWith(chat);document.getElementById("titanFiles")?.replaceWith(files);}
  initPremiumShell({nav,home,routes:WORKSPACE_ROUTES});
  initAgentResearchWorkspace(main);
  initFileWorkspace(main);
  const storeKey="titan-chat-workspace-v1";let conversations=[],projects=[],activeId=null;let settings=validateSettings({});const pendingChatIds=new Set();let retryingQueuedChats=false;const chatForm=document.getElementById("titanChatForm");const chatSendButton=chatForm.querySelector('button[type="submit"]');
  const active=()=>conversations.find(c=>c.id===activeId);
  const status=t=>{document.getElementById("titanWorkspaceStatus").textContent=t;};
  function renderAdvisories(items){
    const root=document.getElementById("titanAdvisoryList");
    if(!root)return;
    root.replaceChildren();
    const list=Array.isArray(items)?items.slice(0,30):[];
    if(!list.length){const empty=document.createElement("p");empty.className="titan-demo-note";empty.textContent="No advisory records available.";root.append(empty);return;}
    list.forEach(item=>{
      const card=document.createElement("article");card.className="titan-advisory-item";
      const heading=document.createElement("strong");heading.textContent=String(item.title||"Advisory / Suggestion");
      const meta=document.createElement("small");meta.textContent=[item.source||"system",item.severity||"info",item.code||"ADVISORY"].join(" · ");
      const message=document.createElement("p");message.textContent=String(item.message||"");
      const suggestion=document.createElement("p");suggestion.textContent="Suggestion: "+String(item.suggestion||"Review manually.");
      const decision=document.createElement("small");decision.textContent="Decision: advisory-only · Applied: no";
      card.append(heading,meta,message,suggestion,decision);root.append(card);
    });
  }
  if(window.TITAN_API_BASE_URL){
    fetch(window.TITAN_API_BASE_URL+"/api/providers").then(r=>r.json()).then(data=>{
      const providerItems=(data.providers||[]).map(provider=>({
        source:provider.id,
        severity:provider.configured?"info":"warning",
        code:provider.configured?"CREDENTIAL_PRESENT_NOT_VERIFIED":"PROVIDER_NOT_CONFIGURED",
        title:provider.label+" · provider status",
        message:provider.advisory?.note||"Provider status is not available.",
        suggestion:"Review provider eligibility and quota manually; this status never enables a provider."
      }));
      renderAdvisories(providerItems);
      const provider=data.providers?.find(p=>p.id==="gemini");
      status(provider?.configured?"Gemini server credential detected; authentication/free quota are unverified. No live call is made.":"Gemini is not configured. Chat remains in labelled offline demo mode.");
      if(shouldFetchPrivateAdvisoryHistory(getAccessCode())){
        apiFetch(window.TITAN_API_BASE_URL+"/api/advisories").then(async response=>{
          const result=await response.json().catch(()=>({}));
          if(!response.ok)throw new Error(result.error||"Owner access required to view advisory history.");
          renderAdvisories(result.advisories||[]);
        }).catch(error=>status("Advisory history unavailable: "+error.message));
      }
    }).catch(()=>status("AI backend unavailable. Advisory status could not be loaded; offline demo mode remains available."));
  }
  function persist(){if(!settings.saveHistory){try{localStorage.removeItem(storeKey);}catch{}return;}try{localStorage.setItem(storeKey,JSON.stringify(storageEnvelope({conversations,projects,activeId,settings})));}catch{status("Local storage is full or unavailable. Export your workspace to keep a copy.");}}
  async function retryQueuedChats(){
    if(retryingQueuedChats||navigator.onLine===false||!window.TITAN_API_BASE_URL)return;
    const execute=async()=>{
      if(retryingQueuedChats)return;
      retryingQueuedChats=true;
      try{
        const queued=await listQueuedChats();
        for(const item of queued){
          if(Number(item.nextAttemptAt||0)>Date.now())continue;
          try{
            const response=await apiFetch(window.TITAN_API_BASE_URL+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json","X-Titan-Queue-Id":item.id},body:JSON.stringify({messages:item.messages})});
            const result=await response.json().catch(()=>({}));
            if(!response.ok){
              if([401].includes(response.status))break;
              if([408,425,429,500,502,503,504].includes(response.status)){
                const attempts=(Number(item.attempts)||0)+1,delay=queueRetryDelayMs(attempts);
                await updateQueuedChat(item.id,{attempts,lastAttemptAt:Date.now(),nextAttemptAt:Date.now()+delay});
                status("Offline queue retry delayed "+Math.ceil(delay/1000)+"s · "+item.id.slice(0,8));
                break;
              }
              await removeQueuedChat(item.id);
              status("A queued request was rejected permanently (HTTP "+response.status+").");
              continue;
            }
            await removeQueuedChat(item.id);
            if(typeof result.text==="string"&&result.text.trim()&&conversations.some(c=>c.id===item.conversationId)){
              conversations=updateConversationById(conversations,item.conversationId,current=>appendMessage({...current,messages:current.messages.filter(m=>!m.content.startsWith("[PENDING SYNC —"))},"assistant",result.text));
              if(activeId===item.conversationId)render();persist();
            }
          }catch{
            const attempts=(Number(item.attempts)||0)+1,delay=queueRetryDelayMs(attempts);
            await updateQueuedChat(item.id,{attempts,lastAttemptAt:Date.now(),nextAttemptAt:Date.now()+delay});
            status("Network unavailable · queued request will retry in "+Math.ceil(delay/1000)+"s.");
            break;
          }
        }
        const remaining=await listQueuedChats();
        if(remaining.length)status("Offline queue: "+remaining.length+" request(s) waiting for secure backend sync.");
        else status("Local queue synced. Provider availability remains subject to zero-spend and server policy.");
      }finally{retryingQueuedChats=false;}
    };
    if(navigator.locks?.request){
      try{await navigator.locks.request("titan-offline-queue-sync",{mode:"exclusive",ifAvailable:true},lock=>lock?execute():undefined);}
      catch(error){status("Queue sync lock unavailable: "+error.message);}
    }else await execute();
  }
  window.addEventListener("titan:network-online",retryQueuedChats);
  window.addEventListener("online",retryQueuedChats);
  function renderList(){const root=document.getElementById("titanConversationList");root.replaceChildren();const q=document.getElementById("titanChatSearch").value;const visible=searchConversations(conversations,q);visible.forEach(c=>{const b=document.createElement("button");b.type="button";b.textContent=c.title||"New conversation";b.className="titan-history-item"+(c.id===activeId?" active":"");b.addEventListener("click",()=>{activeId=c.id;render();persist();});root.append(b);});if(!visible.length){const p=document.createElement("p");p.className="titan-demo-note";p.textContent="No matching conversations.";root.append(p);}}
  function renderProjects(){const select=document.getElementById("titanProjectSelect");select.replaceChildren();const none=document.createElement("option");none.value="";none.textContent="No project";select.append(none);projects.forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.name;select.append(o);});select.value=active()?.projectId||"";}
  function renderMessages(){const root=document.getElementById("titanChatHistory");root.replaceChildren();const c=active();if(!c)return;c.messages.forEach(m=>{const item=document.createElement("article");item.className="titan-message "+m.role;const label=document.createElement("strong");label.textContent=m.role==="user"?"You":"TITAN";const body=document.createElement("p");body.textContent=m.content;item.append(label,body);if(m.role==="user"){const edit=document.createElement("button");edit.type="button";edit.className="titan-inline-action";edit.textContent="Edit";edit.addEventListener("click",()=>{const value=window.prompt("Edit your message",m.content);if(value===null)return;try{const updated=editMessage(active(),m.id,value);conversations=conversations.map(x=>x.id===activeId?updated:x);render();persist();}catch(e){status(e.message);}});item.append(edit); }if(m.role==="assistant"){const regen=document.createElement("button");regen.type="button";regen.className="titan-inline-action";regen.textContent="Regenerate";regen.addEventListener("click",()=>{try{const updated=regenerateLastAssistant(active(),createMockReply);conversations=conversations.map(x=>x.id===activeId?updated:x);render();persist();}catch(e){status(e.message);}});item.append(regen);}root.append(item);});root.scrollTop=root.scrollHeight;}
  function render(){renderList();renderProjects();renderMessages();chatSendButton.disabled=Boolean(activeId&&pendingChatIds.has(activeId));}
  function newChat(){const c=createConversation("local-"+Date.now()+"-"+Math.random().toString(36).slice(2,7));conversations.unshift(c);activeId=c.id;render();persist();}
  document.getElementById("titanChatInput").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();document.getElementById("titanChatForm").requestSubmit();}});
  chatForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const input=document.getElementById("titanChatInput");
    const value=input.value.trim();
    if(!value)return;
    let conversation=active();
    if(!conversation){newChat();conversation=active();}
    const conversationId=conversation.id;
    const conversationStillExists=()=>conversations.some(item=>item?.id===conversationId);
    if(pendingChatIds.has(conversationId)){status("A reply is already being prepared for this conversation.");return;}
    pendingChatIds.add(conversationId);
    chatSendButton.disabled=true;
    conversation=appendMessage(conversation,"user",value);
    conversations=updateConversationById(conversations,conversationId,()=>conversation);
    input.value="";
    render();persist();
    status("Preparing a response…");
    const apiBase=window.TITAN_API_BASE_URL;
    const queuedRequest=createQueuedChat(conversationId,conversation.messages.filter(m=>!m.content.startsWith("[OFFLINE DEMO")&&!m.content.startsWith("[PENDING SYNC —")));
    let queuedStored=false,queuedPosition=0,queuedStorage="";
    if(settings.saveHistory){
      try{
        const saved=await enqueueChat(queuedRequest);
        queuedStored=true;queuedPosition=saved.position;queuedStorage=saved.storage;
      }catch(queueError){status("Local retry backup unavailable: "+queueError.message);}
    }
    try{
      if(apiBase&&navigator.onLine!==false){
        const response=await apiFetch(apiBase+"/api/chat",{
          method:"POST",
          headers:{"Content-Type":"application/json","X-Titan-Queue-Id":queuedRequest.id},
          body:JSON.stringify({messages:queuedRequest.messages})
        });
        const result=await response.json().catch(()=>({}));
        if(result.advisories||result.advisory)renderAdvisories(result.advisories||[result.advisory]);
        if(!response.ok){const requestError=new Error(result.error||"AI provider unavailable");requestError.status=response.status;throw requestError;}
        if(typeof result.text!=="string"||!result.text.trim())throw new Error("The chat service returned an empty response.");
        if(queuedStored){await removeQueuedChat(queuedRequest.id);queuedStored=false;}
        if(!conversationStillExists()){if(activeId===conversationId)status("This conversation was removed before its reply arrived.");return;}
        conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant",result.text));
        if(activeId===conversationId)status("Response received · "+(result.provider||"provider")+" / "+(result.model||"configured model"));
      }else if(queuedStored){
        conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant","[PENDING SYNC — saved locally; waiting for backend availability]"));
        if(activeId===conversationId)status((navigator.onLine===false?"Device offline. ":"No backend configured. ")+"Saved to "+queuedStorage+" queue · position "+queuedPosition+".");
      }else{
        conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant","[OFFLINE DEMO — not a live AI response]\\n"+createMockReply(value)));
        if(activeId===conversationId)status("Offline queue unavailable or history saving is disabled. Showing a labelled local demo.");
      }
    }catch(error){
      const retryable=!error.status||[401,408,425,429,500,502,503,504].includes(error.status);
      if(retryable){
        try{
          if(!settings.saveHistory)throw new Error("Local history is disabled; offline queue storage is off.");
          if(!queuedStored){
            const saved=await enqueueChat(queuedRequest);
            queuedStored=true;queuedPosition=saved.position;queuedStorage=saved.storage;
          }
          conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant","[PENDING SYNC — saved locally; waiting for connectivity and authorization]"));
          if(activeId===conversationId)status("Saved to "+queuedStorage+" offline queue · position "+queuedPosition+". Retry key remains "+queuedRequest.id.slice(0,8)+".");
        }catch(queueError){
          conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant","[OFFLINE DEMO — not a live AI response]\\n"+createMockReply(value)));
          if(activeId===conversationId)status("Backend unavailable and local queue could not save: "+queueError.message);
        }
      }else{
        if(queuedStored)await removeQueuedChat(queuedRequest.id);
        conversations=updateConversationById(conversations,conversationId,current=>appendMessage(current,"assistant","[OFFLINE DEMO — not a live AI response]\\n"+createMockReply(value)));
        if(activeId===conversationId)status("Live AI unavailable ("+error.message+"). Showing clearly labelled offline demo reply.");
      }
    }finally{
      pendingChatIds.delete(conversationId);
      chatSendButton.disabled=Boolean(activeId&&pendingChatIds.has(activeId));
      if(activeId===conversationId)render();
      persist();
    }
  });
  document.getElementById("titanNewChat").addEventListener("click",newChat);
  document.getElementById("titanChatSearch").addEventListener("input",renderList);
  const saveHistoryToggle=document.getElementById("titanSaveHistory");
  saveHistoryToggle.addEventListener("change",()=>{settings=validateSettings({...settings,saveHistory:saveHistoryToggle.checked});persist();status(settings.saveHistory?"Chat history will be saved on this device.":"Chat history saving is off; the saved local history was cleared.");});
  document.getElementById("titanProjectSelect").addEventListener("change",e=>{try{const c=assignProject(active(),e.target.value||null);conversations=conversations.map(x=>x.id===activeId?c:x);persist();renderList();}catch(err){status(err.message);}});
  document.getElementById("titanRenameChat").addEventListener("click",()=>{if(!active())return;const name=window.prompt("Conversation title",active().title);if(name===null)return;try{const c=updateConversationTitle(active(),name);conversations=conversations.map(x=>x.id===activeId?c:x);render();persist();}catch(e){status(e.message);}});
  document.getElementById("titanCreateProject").addEventListener("click",()=>{const name=window.prompt("Project name");if(name===null)return;try{const p=createProject("project-"+Date.now(),name);projects.push(p);renderProjects();document.getElementById("titanProjectSelect").value=p.id;if(active()){const c=assignProject(active(),p.id);conversations=conversations.map(x=>x.id===activeId?c:x);}persist();}catch(e){status(e.message);}});
  document.getElementById("titanExport").addEventListener("click",()=>{try{const blob=new Blob([exportWorkspace(conversations,projects)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="titan-workspace.json";a.click();URL.revokeObjectURL(url);status("Workspace exported locally.");}catch(e){status(e.message);}});
  document.getElementById("titanImport").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=importWorkspace(await file.text());conversations=data.conversations;projects=data.projects;activeId=conversations[0]?.id||null;render();persist();status("Workspace imported locally.");}catch(err){status("Import rejected: "+err.message);}e.target.value="";});
  document.getElementById("titanLocalFile").addEventListener("change",event=>{const file=event.target.files?.[0];const statusNode=document.getElementById("titanFileStatus");if(!file){statusNode.textContent="No file selected.";return;}const base=validateFileMetadata(file),preview=filePreviewMetadata(file);statusNode.textContent=base.ok&&preview.ok?"Selected locally: "+file.name+" ("+preview.kind+")": "File rejected: "+[...base.issues,preview.reason||"UNSUPPORTED_PREVIEW"].filter(Boolean).join(", ");});
  try{const raw=localStorage.getItem(storeKey);const saved=readStorageEnvelope(raw);if(saved&&Array.isArray(saved.conversations)&&Array.isArray(saved.projects)){settings=validateSettings(saved.settings);if(shouldRestoreWorkspaceHistory(settings)){conversations=saved.conversations.filter(c=>c&&typeof c.id==="string"&&Array.isArray(c.messages));projects=saved.projects;activeId=saved.activeId;}else{localStorage.removeItem(storeKey);}}}catch{}
  saveHistoryToggle.checked=settings.saveHistory;
  if(!conversations.length)newChat();else if(!active())activeId=conversations[0].id;render();
  retryQueuedChats();
   let isRouting=false,routeFrame=0,studioInitPromise=null;
   function ensureStudioWorkspace(){
     if(studioInitPromise)return studioInitPromise;
     studioInitPromise=import("./studioIntegration.js").then(({initStudioWorkspace})=>initStudioWorkspace(main)).catch(error=>{studioInitPromise=null;status("3D Studio could not initialize: "+error.message);});
     return studioInitPromise;
   }
   function showRoute(route){
     const selected=validateWorkspaceRoute(route);
     if(isRouting)return;
     isRouting=true;
     if(routeFrame)cancelAnimationFrame(routeFrame);
     routeFrame=requestAnimationFrame(()=>{
       routeFrame=0;
       try{
         home.classList.toggle("hidden",selected!=="dashboard");
         chat.classList.toggle("hidden",selected!=="chat");
         files.classList.toggle("hidden",selected!=="files");
         const studio=main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section,#titanStudioWorkspace");
         studio.forEach(el=>el.classList.toggle("hidden",selected!=="studio"));
         const hero=main.querySelector(".hero");if(hero)hero.classList.toggle("hidden",selected!=="dashboard"&&selected!=="studio");
         const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");
         const agentWorkspace=document.getElementById("titanAgentWorkspace");if(agentWorkspace)agentWorkspace.classList.toggle("hidden",selected!=="agents");
         nav.querySelectorAll("button[data-route]").forEach(b=>{b.classList.toggle("active",b.dataset.route===selected);b.setAttribute("aria-current",b.dataset.route===selected?"page":"false");});
       }finally{isRouting=false;}
       if(selected==="studio")requestAnimationFrame(()=>{void ensureStudioWorkspace();});
     });
   }
  window.addEventListener("titan:route-request",event=>{const route=event.detail?.route;if(route)showRoute(route);});
  const observer=new MutationObserver(()=>{const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");});observer.observe(main,{childList:true});showRoute("dashboard");
  window.__titanWorkspaceReady=true;
  window.dispatchEvent(new Event("titan:workspace-ready"));
}
