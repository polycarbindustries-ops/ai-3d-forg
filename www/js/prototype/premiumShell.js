import {PREMIUM_FEATURES,buildPremiumNavigation,getPremiumDashboardMetrics} from "./premiumUiCore.js";
export function initPremiumShell({nav,home,routes=[]}={}){
 if(!nav||!home)return false;
 nav.classList.add("titan-premium-nav");
 const items=buildPremiumNavigation(routes);
 nav.querySelectorAll("button[data-route]").forEach(button=>{
  const item=items.find(entry=>entry.route===button.dataset.route);
  if(!item)return;
  button.textContent=item.icon+"  "+item.label;
  button.setAttribute("aria-label",item.label+" workspace");
  button.title=item.description;
 });
 const metrics=getPremiumDashboardMetrics({routeCount:items.length,localFirst:true,viewerReady:!!document.getElementById("viewer")});
 const metricMarkup=metrics.map(metric=>'<div class="titan-metric"><strong>'+metric.value+'</strong><span>'+metric.label+'</span></div>').join("");
 const featureMarkup=PREMIUM_FEATURES.map(feature=>'<button type="button" class="titan-feature-card" data-open-route="'+feature.route+'" aria-label="Open '+feature.title+'"><span class="titan-feature-icon" aria-hidden="true">'+feature.icon+'</span><span class="titan-feature-copy"><strong>'+feature.title+'</strong><span>'+feature.description+'</span></span><span class="titan-feature-arrow" aria-hidden="true">›</span></button>').join("");
 home.classList.add("titan-dashboard-card");
 home.innerHTML='<div class="titan-dashboard-head"><div><div class="titan-dashboard-kicker">TITAN BRAIN V50 · WORKSPACE</div><h2>Your creative command center</h2><p>One place to explore ideas, build 3D scenes and organize your work. Choose a workspace to get started.</p></div><span class="titan-live-pill">Local preview</span></div><div class="titan-metric-grid">'+metricMarkup+'</div><h3 class="titan-section-title">Your workspaces</h3><div class="titan-feature-grid">'+featureMarkup+'</div><div class="titan-dashboard-foot">Privacy-first preview · Your local demo data stays on this device. Live AI providers and cloud sync are not enabled in this build.</div>';
 home.querySelectorAll("[data-open-route]").forEach(button=>button.addEventListener("click",()=>{const target=nav.querySelector('[data-route="'+button.dataset.openRoute+'"]');target?.click();}));
 return true;
}
