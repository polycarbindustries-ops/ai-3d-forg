import {classifyLocalFile,createLocalFileRecord,analyzeTextDocument,createFileSummary,exportTextDocument} from "./fileWorkspaceCore.js";
export function initFileWorkspace(main){
 if(!main||document.getElementById("titanFileVault"))return;
 const panel=document.createElement("section");panel.id="titanFileVault";panel.className="card titan-workspace-card hidden";
 panel.innerHTML='<div class="panel-header"><h2>Local Files & Knowledge</h2><span class="titan-demo-note">On-device only</span></div><p>Preview text, Markdown, CSV, JSON and images locally. PDFs show metadata only. Nothing is uploaded or sent to an AI service.</p><label class="titan-agent-field">Choose files (up to 20)<input id="titanVaultInput" type="file" multiple accept=".txt,.md,.markdown,.csv,.json,.png,.jpg,.jpeg,.webp,.pdf"></label><p id="titanVaultStatus" class="titan-demo-note" aria-live="polite">No files selected.</p><div id="titanVaultList" class="titan-agent-tasks"></div><div id="titanVaultPreview" class="titan-file-preview" aria-live="polite">Select a supported local file to preview.</div><div class="titan-agent-actions"><button id="titanVaultExport" type="button" disabled>Export text preview</button><button id="titanVaultClear" type="button">Clear selection</button></div>';
 const nav=document.getElementById("titanWorkspaceNav");if(nav)nav.after(panel);else main.prepend(panel);
 const el=id=>document.getElementById(id);let selected=null,analysis=null,imageUrl=null;
 const say=t=>{el("titanVaultStatus").textContent=t;};
 function clearPreview(){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=null;el("titanVaultPreview").replaceChildren();el("titanVaultExport").disabled=true;selected=null;analysis=null;}
 function preview(file){
  clearPreview();const check=classifyLocalFile(file);if(!check.ok){say("File rejected: "+check.reason);return;}
  selected=file;const record=createLocalFileRecord(file);const summary=createFileSummary(record);
  const heading=document.createElement("strong");heading.textContent=summary.name+" · "+summary.kind+" · "+summary.size+" bytes";el("titanVaultPreview").append(heading);
  if(check.kind==="text"){
   file.text().then(value=>{if(selected!==file)return;try{analysis=analyzeTextDocument(value);const stats=document.createElement("p");stats.textContent=analysis.words+" words · "+analysis.lines+" lines · "+analysis.characters+" characters";const body=document.createElement("pre");body.textContent=analysis.excerpt||"(Empty document)";el("titanVaultPreview").append(stats,body);el("titanVaultExport").disabled=false;say("Text read locally. No upload performed.");}catch(e){say("Preview rejected: "+e.message);}});
  }else if(check.kind==="image"){imageUrl=URL.createObjectURL(file);const img=document.createElement("img");img.src=imageUrl;img.alt="Local preview of "+record.name;img.className="titan-file-image";el("titanVaultPreview").append(img);say("Image preview created locally.");}
  else {const note=document.createElement("p");note.textContent="PDF preview is metadata-only in this free prototype. PDF contents are not extracted.";el("titanVaultPreview").append(note);say("PDF metadata available; content extraction is not enabled.");}
 }
 el("titanVaultInput").addEventListener("change",e=>{const files=[...e.target.files||[]];const issues=[];if(files.length>20){say("Select no more than 20 files.");return;}const root=el("titanVaultList");root.replaceChildren();files.forEach(file=>{const check=classifyLocalFile(file);const row=document.createElement("div");row.className="titan-agent-task";row.textContent=file.name+" · "+(check.ok?check.kind:check.reason);root.append(row);if(!check.ok)issues.push(file.name+": "+check.reason);});if(files[0])preview(files[0]);say(files.length+" file(s) checked locally. "+issues.length+" rejected.");});
 el("titanVaultExport").addEventListener("click",()=>{if(!selected||!analysis)return;const out=exportTextDocument(selected.name,analysis.excerpt);const url=URL.createObjectURL(new Blob([out.content],{type:"text/plain"}));const a=document.createElement("a");a.href=url;a.download=out.fileName;a.click();URL.revokeObjectURL(url);say("Text preview exported locally.");});
 el("titanVaultClear").addEventListener("click",()=>{clearPreview();el("titanVaultInput").value="";el("titanVaultList").replaceChildren();say("Local selection cleared.");});
 const observer=new MutationObserver(()=>{panel.classList.toggle("hidden",!nav?.querySelector("[data-route='files']")?.classList.contains("active"));});observer.observe(main,{attributes:true,subtree:true,attributeFilter:["class"]});
 window.addEventListener("beforeunload",()=>{if(imageUrl)URL.revokeObjectURL(imageUrl);});
}
