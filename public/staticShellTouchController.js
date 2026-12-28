(function(){
"use strict";
if(window.__titanStaticShellControllerInstalled)return;
window.__titanStaticShellControllerInstalled=true;
const main=document.querySelector(".main-content"),nav=document.getElementById("titanWorkspaceNav");
if(!main||!nav)return;
const routes=["dashboard","chat","studio","agents","files"];
const labels={dashboard:"Dashboard",chat:"AI Chat",studio:"3D Studio",agents:"AI Agents",files:"Files"};
let isRouting=false,active=true,routeFrame=0;
function panel(){let node=document.getElementById("titanStaticRouteFallback");if(!node){node=document.createElement("section");node.id="titanStaticRouteFallback";node.className="card titan-workspace-card hidden";node.setAttribute("aria-live","polite");main.append(node);}return node;}
function show(route){
 if(!active||isRouting||!routes.includes(route))return;
 isRouting=true;
 if(routeFrame)cancelAnimationFrame(routeFrame);
 routeFrame=requestAnimationFrame(()=>{
  routeFrame=0;
  try{
   nav.querySelectorAll("[data-route]").forEach(b=>{const on=b.dataset.route===route;b.classList.toggle("active",on);b.setAttribute("aria-current",on?"page":"false");});
   const dash=document.getElementById("titanDashboard");if(dash)dash.classList.toggle("hidden",route!=="dashboard");
   main.querySelectorAll("#textTo3DPanel,#imageTo3DPanel,.mode-actions,.upload-card,.viewer-section,#titanStudioWorkspace").forEach(n=>n.classList.toggle("hidden",route!=="studio"));
   const hero=main.querySelector(".hero");if(hero)hero.classList.toggle("hidden",route!=="dashboard"&&route!=="studio");
   const existing={chat:document.getElementById("titanChat"),agents:document.getElementById("titanAgentWorkspace")||document.getElementById("agentPanel"),files:document.getElementById("titanFiles")}[route];
   if(existing)existing.classList.remove("hidden");
   const fb=panel(),needs=route!=="dashboard"&&route!=="studio"&&!existing;fb.classList.toggle("hidden",!needs);
   if(needs){fb.replaceChildren();const h=document.createElement("h2");h.textContent=labels[route];const p=document.createElement("p");p.textContent=labels[route]+" module did not finish loading. Basic navigation is active in local fallback mode; no external AI or paid calls are made.";const b=document.createElement("button");b.type="button";b.className="pill-btn";b.textContent="Back to Dashboard";b.addEventListener("click",()=>show("dashboard"));fb.append(h,p,b);}
  }finally{isRouting=false;}
 });
}
function onClick(event){
 if(!active||isRouting)return;
 const target=event.target instanceof Element?event.target:null;
 const button=target?.closest("#titanWorkspaceNav [data-route], [data-open-route]");
 const route=button?.getAttribute("data-route")||button?.getAttribute("data-open-route");
 if(!route)return;
 event.preventDefault();event.stopImmediatePropagation();show(route);
}
function detach(){if(!active)return;active=false;document.removeEventListener("click",onClick,true);if(routeFrame)cancelAnimationFrame(routeFrame);routeFrame=0;}
document.addEventListener("click",onClick,true);
window.addEventListener("titan:workspace-ready",()=>{window.__titanWorkspaceReady=true;detach();document.getElementById("titanStaticRouteFallback")?.classList.add("hidden");},{once:true});
window.addEventListener("error",event=>{if(!window.__titanWorkspaceReady&&event.target?.tagName==="SCRIPT"){const status=document.getElementById("titanFallbackStatus");if(status)status.textContent="A workspace script failed to load. Basic navigation remains available."; }},true);
})();