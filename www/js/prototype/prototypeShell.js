import {WORKSPACE_ROUTES,createConversation,appendMessage,createMockReply,validateWorkspaceRoute,validateFileMetadata} from "./workspaceCore.js";
const main=document.querySelector(".main-content");
if(main&&!document.getElementById("titanWorkspaceNav")){
  const nav=document.createElement("nav");nav.id="titanWorkspaceNav";nav.className="titan-workspace-nav";nav.setAttribute("aria-label","TITAN workspaces");
  const labels={dashboard:"Home",chat:"AI Chat",studio:"3D Studio",agents:"AI Agents",files:"Files"};
  WORKSPACE_ROUTES.forEach(route=>{const b=document.createElement("button");b.type="button";b.textContent=labels[route];b.dataset.route=route;b.addEventListener("click",()=>showRoute(route));nav.append(b);});
  main.prepend(nav);
  const home=document.createElement("section");home.id="titanDashboard";home.className="card titan-workspace-card";
  home.innerHTML='<h2>TITAN BRAIN V50</h2><p>Your unified AI creation workspace.</p><div class="titan-status-grid"><div><strong>AI Chat</strong><span>Offline demo ready</span></div><div><strong>3D Studio</strong><span>Existing viewer and upload tools</span></div><div><strong>AI Agents</strong><span>Provider connection required for live execution</span></div><div><strong>Files</strong><span>Local file preview</span></div></div><p class="titan-demo-note">Local demo mode: no paid API, no cloud AI calls, and no automatic external actions.</p>';
  const chat=document.createElement("section");chat.id="titanChat";chat.className="card titan-workspace-card hidden";
  chat.innerHTML='<div class="panel-header"><h2>AI Chat</h2><button id="titanNewChat" type="button" class="pill-btn">New chat</button></div><div id="titanChatHistory" class="titan-chat-history" aria-live="polite"></div><form id="titanChatForm" class="titan-chat-form"><textarea id="titanChatInput" rows="3" maxlength="4000" placeholder="Ask TITAN something..." required></textarea><button type="submit" class="primary-action-btn">Send</button></form><p class="titan-demo-note">Offline deterministic demo. Real AI responses are not enabled.</p>';
  const files=document.createElement("section");files.id="titanFiles";files.className="card titan-workspace-card hidden";
  files.innerHTML='<h2>Files workspace</h2><p>Select a supported file for a local preview. Files are not uploaded.</p><input id="titanLocalFile" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg,.webp,.glb,.gltf"><p id="titanFileStatus" class="status-text" aria-live="polite">No file selected.</p>';
  nav.after(home,chat,files);
  let conversation=createConversation("local-"+Date.now());
  const history=document.getElementById("titanChatHistory");
  function render(){history.replaceChildren();conversation.messages.forEach(m=>{const item=document.createElement("article");item.className="titan-message "+m.role;const label=document.createElement("strong");label.textContent=m.role==="user"?"You":"TITAN Demo";const body=document.createElement("p");body.textContent=m.content;item.append(label,body);history.append(item);});history.scrollTop=history.scrollHeight;}
  document.getElementById("titanChatForm").addEventListener("submit",event=>{event.preventDefault();const input=document.getElementById("titanChatInput");const value=input.value.trim();if(!value)return;conversation=appendMessage(conversation,"user",value);conversation=appendMessage(conversation,"assistant",createMockReply(value));try{localStorage.setItem("titan-local-chat",JSON.stringify(conversation));}catch{}input.value="";render();});
  document.getElementById("titanNewChat").addEventListener("click",()=>{conversation=createConversation("local-"+Date.now());try{localStorage.removeItem("titan-local-chat");}catch{}render();});
  document.getElementById("titanLocalFile").addEventListener("change",event=>{const file=event.target.files?.[0];const status=document.getElementById("titanFileStatus");if(!file){status.textContent="No file selected.";return;}const check=validateFileMetadata(file);status.textContent=check.ok?"Selected locally: "+file.name:"File rejected: "+check.issues.join(", ");});
  try{const saved=localStorage.getItem("titan-local-chat");if(saved){const parsed=JSON.parse(saved);if(parsed&&Array.isArray(parsed.messages))conversation=parsed;}}catch{}
  render();
  function showRoute(route){const selected=validateWorkspaceRoute(route);home.classList.toggle("hidden",selected!=="dashboard");chat.classList.toggle("hidden",selected!=="chat");files.classList.toggle("hidden",selected!=="files");const studio=main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section");studio.forEach(el=>el.classList.toggle("hidden",selected!=="studio"));const agent=document.getElementById("agentPanel");if(agent)agent.classList.toggle("hidden",selected!=="agents");nav.querySelectorAll("button").forEach(b=>{b.classList.toggle("active",b.dataset.route===selected);b.setAttribute("aria-current",b.dataset.route===selected?"page":"false");});}
  const observer=new MutationObserver(()=>{const agent=document.getElementById("agentPanel");if(agent)agent.classList.add("hidden");});observer.observe(main,{childList:true});
  showRoute("dashboard");
}
