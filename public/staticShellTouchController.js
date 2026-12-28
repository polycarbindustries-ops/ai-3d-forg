(function(){
"use strict";
const DIAGNOSTICS=window.__TITAN_NAV_DIAGNOSTICS__===true;
const main=document.querySelector(".main-content"),nav=document.getElementById("titanWorkspaceNav");
if(!main||!nav)return;
let busy=false;
function report(error="none"){
 if(!DIAGNOSTICS)return;
 let banner=document.getElementById("titanDebugBanner");
 if(!banner){banner=document.createElement("aside");banner.id="titanDebugBanner";banner.className="titan-debug-banner";banner.setAttribute("role","status");banner.setAttribute("aria-live","polite");document.body.append(banner);}
 banner.textContent="TITAN NAV DIAGNOSTIC NAV-DIAG-1 | Last Tap: "+(window.__titanLastTap||"none")+" | Step: "+(window.__titanLastStep||0)+"/5 | Error: "+String(error).slice(0,180);
}
function step(route,n,error="none"){window.__titanLastTap=route;window.__titanLastStep=n;report(error);}
function routePanels(route){
 if(route==="dashboard")return [document.getElementById("titanDashboard")].filter(Boolean);
 if(route==="chat")return [document.getElementById("titanChat")].filter(Boolean);
 if(route==="studio")return [...main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section,.hero,#titanStudioWorkspace")];
 if(route==="agents")return [document.getElementById("titanAgentWorkspace")].filter(Boolean);
 if(route==="files")return [document.getElementById("titanFileVault")].filter(Boolean);
 return [];
}
function switchRoute(route){
 if(busy||!["dashboard","chat","studio","agents","files"].includes(route))return;
 busy=true;
 try{
  step(route,2);
  const all=main.querySelectorAll("#titanDashboard,#titanChat,#titanFileVault,#titanAgentWorkspace,#agentPanel,#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section,.hero,#titanStudioWorkspace");
  step(route,3);
  all.forEach(panel=>{panel.classList.remove("hidden");panel.hidden=true;});
  nav.querySelectorAll("[data-route]").forEach(button=>{const active=button.getAttribute("data-route")===route;button.classList.toggle("active",active);button.setAttribute("aria-current",active?"page":"false");});
  step(route,4);
  routePanels(route).forEach(panel=>{panel.hidden=false;});
  step(route,5);
  const fallback=document.getElementById("titanStartupFallback");if(fallback){fallback.hidden=true;fallback.classList.add("hidden");}
  window.dispatchEvent(new CustomEvent("titan:route-changed",{detail:{route}}));
  if(route==="studio")setTimeout(()=>{try{window.__titanInitViewer?.();}catch(error){report(error?.stack||error?.message||String(error));}},0);
 }catch(error){report(error?.stack||error?.message||String(error));}
 finally{busy=false;}
}
function onClick(event){
 const target=event.target instanceof Element?event.target:null;
 const button=target?.closest("#titanWorkspaceNav [data-route], [data-open-route]");
 if(!button)return;
 const route=button.getAttribute("data-route")||button.getAttribute("data-open-route");
 if(!route)return;
 event.preventDefault();event.stopImmediatePropagation();
 step(route,1);switchRoute(route);
}
if(DIAGNOSTICS)report();
document.addEventListener("click",onClick,true);
window.__titanBareRoute=switchRoute;
window.addEventListener("error",event=>report(event.message||event.error?.stack||"window error"));
window.addEventListener("unhandledrejection",event=>report(event.reason?.stack||event.reason?.message||event.reason||"unhandled rejection"));
window.addEventListener("DOMContentLoaded",()=>switchRoute("dashboard"),{once:true});
})();