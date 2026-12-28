(function(){
  const panel=document.getElementById("titanStartupFallback");
  if(!panel)return;
  let timer=null,started=false;
  const status=document.getElementById("titanFallbackStatus");
  function show(reason){if(started||document.getElementById("titanChat")||document.getElementById("titanAgentWorkspace")||document.getElementById("titanFileVault")){ready();return;}started=true;panel.hidden=false;panel.classList.remove("hidden");document.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section,.hero").forEach(node=>node.classList.add("hidden"));status.textContent=reason||"Main workspace did not finish starting. Lightweight fallback is ready.";
  }
  function ready(){if(timer)clearTimeout(timer);panel.hidden=true;panel.classList.add("hidden");}
  window.addEventListener("titan:workspace-ready",ready,{once:true});
  window.addEventListener("titan:route-changed",ready);
  window.addEventListener("error",event=>{if(!started&&status)status.textContent="Startup issue: "+String(event.message||"JavaScript error").slice(0,180);});
  window.addEventListener("unhandledrejection",event=>{if(!started&&status)status.textContent="Startup issue: "+String(event.reason?.message||event.reason||"Module error").slice(0,180);});
  document.getElementById("titanFallbackForm").addEventListener("submit",event=>{event.preventDefault();const input=document.getElementById("titanFallbackInput");const value=input.value.trim();if(!value)return;const root=document.getElementById("titanFallbackMessages");const user=document.createElement("article");user.className="titan-message user";const label=document.createElement("strong");label.textContent="You";const body=document.createElement("p");body.textContent=value;user.append(label,body);root.append(user);const answer=document.createElement("article");answer.className="titan-message assistant";const title=document.createElement("strong");title.textContent="TITAN · OFFLINE DEMO";const reply=document.createElement("p");reply.textContent="I received your message in fallback mode. The main AI workspace has not started, so this is not a live Gemini answer. Please reload after the startup repair is deployed.";answer.append(title,reply);root.append(answer);input.value="";root.scrollTop=root.scrollHeight;});
  document.getElementById("titanFallbackStudio").addEventListener("click",()=>{panel.classList.add("hidden");document.querySelectorAll("#textTo3DPanel,.mode-actions,.upload-card,.viewer-section").forEach(node=>node.classList.remove("hidden"));document.querySelector(".hero")?.classList.remove("hidden");});
  timer=setTimeout(()=>show(),3500);
})();
