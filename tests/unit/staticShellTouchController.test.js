import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const html=read("../../index.html");
const controller=read("../../public/staticShellTouchController.js");
const fallback=read("../../www/js/startupFallback.js");
const prototypeShell=read("../../www/js/prototype/prototypeShell.js");
const localFirst=read("../../www/js/localFirstBootstrap.js");
const premium=read("../../www/js/prototype/premiumShell.js");
const agent=read("../../www/js/prototype/agentResearchIntegration.js");
const files=read("../../www/js/prototype/fileWorkspaceIntegration.js");
const shellCss=read("../../www/css/titan-premium.css");
const app=read("../../www/js/app.js");

test("classic route controller loads before module scripts",()=>assert.ok(html.indexOf('src="./staticShellTouchController.js?v=nav-clean-2"')<html.indexOf('type="module"')));
test("bare route controller owns clicks and uses synchronous hidden toggles",()=>{
 assert.match(controller,/document\.addEventListener\("click",onClick,true\)/);
 assert.match(controller,/panel\.hidden=true/);assert.match(controller,/panel\.hidden=false/);
 assert.match(controller,/stopImmediatePropagation/);assert.match(controller,/titan:route-changed/);
 assert.doesNotMatch(controller,/requestAnimationFrame|\.click\(\)|history\./);
});
test("temporary diagnostic banner is opt-in only",()=>{
 assert.match(controller,/window\.__TITAN_NAV_DIAGNOSTICS__===true/);
 assert.match(controller,/if\(!DIAGNOSTICS\)return/);
 assert.match(controller,/addEventListener\("error"/);
 assert.match(controller,/addEventListener\("unhandledrejection"/);
});
test("main route handler and studio click import are removed",()=>{
 assert.doesNotMatch(prototypeShell,/nav\.addEventListener\("click"/);
 assert.doesNotMatch(prototypeShell,/function showRoute/);
 assert.doesNotMatch(prototypeShell,/titan:route-request/);
 assert.doesNotMatch(prototypeShell,/studioIntegration\.js/);
});
test("service worker registration is disabled and stale caches are cleared",()=>{
 assert.doesNotMatch(localFirst,/serviceWorker\.register/);
 assert.match(localFirst,/getRegistrations\(\)/);assert.match(localFirst,/caches\.keys\(\)/);
});
test("dashboard cards call route function directly, without synthetic click",()=>{
 assert.match(premium,/onNavigate\(button\.dataset\.openRoute\)/);
 assert.doesNotMatch(premium,/target\?\.click\(\)/);
});
test("agent and files panels no longer use attribute MutationObservers",()=>{
 assert.doesNotMatch(agent,/new MutationObserver/);assert.doesNotMatch(files,/new MutationObserver/);
});
test("startup fallback is hidden after successful workspace startup and route changes",()=>{
 assert.match(fallback,/panel\.hidden=true/);
 assert.match(fallback,/titan:workspace-ready/);assert.match(fallback,/titan:route-changed/);
 assert.match(prototypeShell,/dispatchEvent\(new CustomEvent\("titan:workspace-ready"\)\)/);
 assert.match(controller,/titanStartupFallback/);
});
test("Files route uses only the unified local files picker",()=>{
 assert.match(files,/Local Files & Knowledge/);
 assert.match(prototypeShell,/titanFiles.*remove/);
 assert.doesNotMatch(prototypeShell,/id="titanFiles"/);
 assert.doesNotMatch(prototypeShell,/titanLocalFile/);
 assert.match(controller,/getElementById\("titanFileVault"\)/);
 assert.doesNotMatch(controller,/getElementById\("titanFiles"\)/);
});
test("mobile route content clears the fixed bottom navigation",()=>{
 assert.match(shellCss,/\.main-content\{padding-bottom:calc\(120px \+ env\(safe-area-inset-bottom\)\);\}/);
});
test("Three.js WebGL viewer initializes only when Studio is opened",()=>{
 assert.match(app,/function ensureViewer\(\)[\s\S]*?viewer=initViewer\(viewerContainer\)/);
 assert.match(app,/window\.__titanInitViewer=ensureViewer/);
 assert.doesNotMatch(app,/\nviewer=initViewer\(viewerContainer\)/);
 assert.match(app,/function ensureViewer[\s\S]*setTimeout\(restoreCachedModelPreview,0\)/);
 assert.doesNotMatch(app,/\nsetTimeout\(restoreCachedModelPreview,0\);/);
 assert.match(controller,/route==="studio"\)setTimeout\(/);
});
