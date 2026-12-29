import {readFile,readdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,basename,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const owner='polycarbindustries-ops',repo='ai-3d-forg',logBranchName='automation/auto-3d-sprint-log',logPath='docs/AUTO_SPRINT_LOG.md';
const required=['lion','snake','monkey','turtle','fox','rat','jungle_tree','wooden_dice','pedestal'];
const relevant=[/^www\/js\/app\.js$/,/^www\/js\/procedural\//,/^server\/server\.js$/,/^index\.html$/,/^package(?:-lock)?\.json$/,/^tests\/.*(?:3d|glb|jungle|imageRelief)/i,/^(?:assets|public|www|models)\/.*\.glb$/i];
const iso=()=>new Date().toISOString(),short=(v,n=220)=>String(v||'').replace(/[\r\n\t]+/g,' ').slice(0,n),wait=ms=>new Promise(r=>setTimeout(r,ms));
const check=(name,status,detail='',fatal=false)=>({name,status,detail:short(detail,1400),fatal,at:iso()});
async function readOpt(p){try{return await readFile(resolve(process.cwd(),p),'utf8')}catch{return''}}
function command(args){const t=Date.now(),r=spawnSync('npm',args,{cwd:process.cwd(),encoding:'utf8',timeout:240000,maxBuffer:12e6});return{ok:r.status===0&&!r.error,ms:Date.now()-t,code:r.status,tail:short(((r.stdout||'')+'\n'+(r.stderr||'')).slice(-1400),1400),error:r.error?.message||''}}
function phaseChecks(s){
 const a=s.app,i=s.image,t=s.text,p=s.pawn,v=s.server,o=[];
 const image=/runLocalImageRelief/.test(a)&&/runImageTo3D/.test(a)&&/createImageReliefGlb/.test(a)&&/GLTFExporter/.test(i)&&/validateGlbBinary/.test(i)&&/normalizeGameAsset/.test(i)&&/\/api\/image-to-3d/.test(v);
 o.push(check('Phase 1.1 Image-to-3D',image?'PARTIAL':'FAIL',image?'UI, neural route and local 2.5D GLB fallback wired; no authenticated generation request is made by this monitor.':'Image Studio source contract incomplete.'));
 const video=/extractBestVideoFrame/.test(a)&&/samples=\[\.2,\.5,\.8\]/.test(a)&&/runImageTo3D/.test(a);
 o.push(check('Phase 1.2 Video-to-3D',video?'PARTIAL':'FAIL',video?'One best frame is extracted and sent to Image-to-3D; this is not multi-view video reconstruction.':'Video frame extraction or Image-to-3D handoff missing.'));
 const text=/createProceduralGlb/.test(t)&&/GLTFExporter/.test(t)&&/classifyProceduralPrompt/.test(t)&&/btnTextTo3D/.test(a);
 o.push(check('Phase 1.3 Text-to-3D',text?'PARTIAL':'FAIL',text?'Procedural prompt templates export GLB; LLM blueprint-driven generation is not verified.':'Text Studio or procedural GLB exporter missing.'));
 const six=['lion','snake','monkey','turtle','fox','rat'].every(n=>p.includes('"'+n+'"')||p.includes("'"+n+"'"));
 o.push(check('Jungle Ludo pawn exporter',six&&/createJunglePawnGlb/.test(p)&&/GLTFExporter/.test(p)?'PARTIAL':'FAIL',six?'Six animal pawn presets/exporter exist; nine downloadable GLBs still need binary validation.':'Pawn preset/exporter contract incomplete.'));
 return o;
}
function matmul(a,b){const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function matrix(n){
 if(n.matrix?.length===16)return n.matrix;
 const t=n.translation||[0,0,0],s=n.scale||[1,1,1],q=n.rotation||[0,0,0,1],x=q[0],y=q[1],z=q[2],w=q[3],x2=x+x,y2=y+y,z2=z+z,xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2;
 return[(1-yy-zz)*s[0],(xy+wz)*s[0],(xz-wy)*s[0],0,(xy-wz)*s[1],(1-xx-zz)*s[1],(yz+wx)*s[1],0,(xz+wy)*s[2],(yz-wx)*s[2],(1-xx-yy)*s[2],0,t[0],t[1],t[2],1];
}
function point(m,p){const[x,y,z]=p;return[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];}
export function inspectGlbBuffer(b){
 if(!Buffer.isBuffer(b)||b.length<20)throw Error('GLB truncated');
 if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(0)!==0x46546c67)throw Error('GLB magic 0x46546C67 invalid');
 if(b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('GLB version/declared length invalid');
 const len=b.readUInt32LE(12);if(b.readUInt32LE(16)!==0x4e4f534a||20+len>b.length)throw Error('GLB JSON chunk invalid');
 const g=JSON.parse(b.toString('utf8',20,20+len).replace(/[\u0000\u0020]+$/g,''));if(g.asset?.version!=='2.0')throw Error('glTF asset.version is not 2.0');
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],nodes=g.nodes||[],meshes=g.meshes||[],child=new Set();for(const n of nodes)for(const c of n.children||[])child.add(c);
 const roots=g.scenes?.[g.scene||0]?.nodes||nodes.map((_,i)=>i).filter(i=>!child.has(i));let count=0;
 const visit=(idx,parent,d=0)=>{if(d>80||!nodes[idx])return;const n=nodes[idx],m=matmul(parent,matrix(n));if(Number.isInteger(n.mesh)&&meshes[n.mesh])for(const prim of meshes[n.mesh].primitives||[]){const a=g.accessors?.[prim.attributes?.POSITION];if(!a?.min||!a?.max||a.min.length<3||a.max.length<3)continue;count++;for(const x of [a.min[0],a.max[0]])for(const y of [a.min[1],a.max[1]])for(const z of [a.min[2],a.max[2]]){const q=point(m,[x,y,z]);for(let k=0;k<3;k++){min[k]=Math.min(min[k],q[k]);max[k]=Math.max(max[k],q[k]);}}}for(const c of n.children||[])visit(c,m,d+1);};
 const id=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];for(const r of roots)visit(r,id);
 if(!count||min.some(x=>!Number.isFinite(x)))throw Error('GLB POSITION bounds unavailable');
 const size=max.map((x,i)=>x-min[i]),center=min.map((x,i)=>(x+max[i])/2),centered=Math.abs(center[0])<=.02&&Math.abs(center[2])<=.02,grounded=Math.abs(min[1])<=.02,scaled=size[1]>=.98&&size[1]<=1.52;
 return{valid:true,centered,grounded,scaled,height:size[1],gameReady:centered&&grounded&&scaled};
}
async function walk(p,out,d=0){if(d>5||!existsSync(p))return;let es;try{es=await readdir(p,{withFileTypes:true})}catch{return}for(const e of es){if(['node_modules','.git','android'].includes(e.name))continue;const f=join(p,e.name);if(e.isDirectory())await walk(f,out,d+1);else if(e.isFile()&&e.name.toLowerCase().endsWith('.glb'))out.push(f);}}
async function assetCheck(){
 const files=[];for(const p of ['assets','public','www','models','dist'])await walk(resolve(process.cwd(),p),files);
 const found=new Map();for(const f of files){const n=basename(f).toLowerCase().replace(/[^a-z0-9]+/g,'_');for(const k of required)if(n.includes(k))found.set(k,f);}
 const missing=required.filter(k=>!found.has(k)),bad=[],good=[];
 for(const[k,f]of found)try{const r=inspectGlbBuffer(await readFile(f));if(r.gameReady)good.push(k);else bad.push(k+' center='+r.centered+' baseY0='+r.grounded+' height='+r.height.toFixed(3));}catch(e){bad.push(k+' '+short(e.message));}
 return check('Nine Jungle Ludo game-ready GLBs',bad.length?'FAIL':missing.length?'PARTIAL':'PASS','valid='+good.length+'/9; missing='+(missing.join(',')||'none')+'; invalid='+(bad.join('|')||'none'));
}
async function req(url,options={}){const r=await fetch(url,{...options,signal:AbortSignal.timeout(15000)});return{r,b:await r.json().catch(()=>({}))};}
async function health(base,path){let x;for(let i=0;i<4;i++){try{x=await req(base+path);if(x.r.ok)return x;}catch(e){x={error:e};}if(i<3)await wait(10000);}return x;}
async function renderChecks(){
 const base=(process.env.RENDER_BASE_URL||'https://ai-3d-forg.onrender.com').replace(/\/+$/,''),o=[];let hb={};
 for(const p of ['/health','/api/health']){const x=await health(base,p),ok=!!(x?.r?.ok&&x.b?.success===true);if(p==='/health'&&x?.b)hb=x.b;o.push(check('Render '+p,ok?'PASS':'FAIL',x?.r?'HTTP '+x.r.status:'No response: '+(x?.error?.message||'unknown'),!ok));}
 try{const x=await req(base+'/api/providers');const ok=x.r.ok&&x.b.decisionPolicy==='advisory-only'&&x.b.autoApply===false;o.push(check('Render provider advisory policy',ok?'PASS':'FAIL','HTTP '+x.r.status));}catch(e){o.push(check('Render provider advisory policy','FAIL',e.message));}
 try{const x=await req(base+'/api/config');const ok=[200,503].includes(x.r.status)&&x.b.decisionPolicy==='advisory-only'&&x.b.autoApply===false;o.push(check('Render safe config diagnostics',ok?'PASS':'FAIL','HTTP '+x.r.status));}catch(e){o.push(check('Render safe config diagnostics','FAIL',e.message));}
 try{let x;for(let attempt=0;attempt<3;attempt++){x=await req(base+'/api/advisories');if(x.r.status!==429)break;if(attempt<2)await wait(12000*(attempt+1));}const ok=x.r.status===401,limited=x.r.status===429;o.push(check('Render owner gate fail-closed',ok?'PASS':limited?'PARTIAL':'FAIL','Unauthenticated read HTTP '+x.r.status+(limited?' after bounded rate-limit retries; security result inconclusive.':''),!ok&&!limited));}catch(e){o.push(check('Render owner gate fail-closed','FAIL',e.message,true));}
 for(const p of ['/api/image-to-3d','/api/image-to-3d-textured','/api/agent/generate'])try{const r=await fetch(base+p,{method:'OPTIONS',headers:{Origin:'https://polycarbindustries-ops.github.io','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,authorization'},signal:AbortSignal.timeout(12000)});o.push(check('Render 3D preflight '+p,r.status===204?'PASS':'FAIL','OPTIONS HTTP '+r.status));}catch(e){o.push(check('Render 3D preflight '+p,'FAIL',e.message));}
 const quota=hb.huggingFace3DQuota||{},q=JSON.stringify(quota).toLowerCase(),exhausted=quota.quotaExceeded===true||quota.exhausted===true||quota.limitReached===true||/quota[_ -]?exhausted|free quota exhausted|quota limit reached/.test(q),providerLocked=quota.enabled===false||quota.freeQuotaVerified===false||/locked-unverified-free-quota|locked-independent-verification-required|missing-token/.test(q);o.push(check('Hugging Face free quota guard',exhausted?'FAIL':providerLocked?'PARTIAL':'PASS',exhausted?'An explicit free quota exhaustion/limit signal was reported; no generation attempted.':providerLocked?'Provider remains disabled because free quota is not independently verified; continue with local-only fallback.':'Read-only health inspection; no GPU call.',exhausted));return o;
}
async function recoverRenderIfDown(checks){
 const base=(process.env.RENDER_BASE_URL||"https://ai-3d-forg.onrender.com").replace(/\/+$/,"");
 const failed=checks.filter(c=>["Render /health","Render /api/health"].includes(c.name)&&c.status!=="PASS");
 if(!failed.length)return check("Render recovery hook","PASS","No redeploy needed.");
 const hook=process.env.RENDER_DEPLOY_HOOK_URL;
 if(!hook)return check("Render recovery hook","PARTIAL","Render health retry exhausted; optional RENDER_DEPLOY_HOOK_URL is not configured.");
 try{
  const url=new URL(hook);if(url.protocol!=="https:")throw new Error("Deploy hook must use HTTPS.");
  const response=await fetch(url,{method:"POST",signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error("Deploy hook HTTP "+response.status);
  await wait(15000);
  const x=await health(base,"/health");
  if(x?.r?.ok&&x.b?.success===true){failed.forEach(c=>{c.status="PASS";c.detail="Recovered after optional Render deploy-hook trigger; /health HTTP "+x.r.status;});return check("Render recovery hook","PASS","Optional deploy hook accepted and /health recovered.");}
  return check("Render recovery hook","FAIL","Deploy hook accepted but /health remains unavailable.",false);
 }catch(error){return check("Render recovery hook","FAIL",short(error.message),false);}
}
async function sendRelayHeartbeat(checks,state){
 const secret=process.env.TITAN_RELAY_SECRET;
 if(!secret)return check("Render relay heartbeat","PARTIAL","TITAN_RELAY_SECRET not configured; Node A runs, but authenticated heartbeat is disabled.");
 const base=(process.env.RENDER_BASE_URL||"https://ai-3d-forg.onrender.com").replace(/\/+$/,"");
 try{
  const response=await fetch(base+"/api/sprint/relay",{method:"POST",headers:{"Content-Type":"application/json","x-titan-relay-secret":secret},body:JSON.stringify({runUrl:process.env.GITHUB_RUN_URL||null,pendingJobs:(state.remainingPhase1Tasks||[]).length,failedChecks:checks.filter(c=>c.status==="FAIL").map(c=>c.name)}),signal:AbortSignal.timeout(12000)});
  const body=await response.json().catch(()=>({}));
  if(!response.ok)return check("Render relay heartbeat","PARTIAL","Relay endpoint HTTP "+response.status+" ("+(body.code||"no detail")+").");
  return check("Render relay heartbeat","PASS","Node A heartbeat acknowledged; pendingJobs="+body.pendingJobs+".");
 }catch(error){return check("Render relay heartbeat","PARTIAL",short(error.message));}
}
async function dispatchJungleLudoAssets(paths,sha){
 const glbs=paths.filter(p=>/\.glb$/i.test(p));
 if(!glbs.length)return check("Jungle Ludo relay","PASS","No GLB asset changes to dispatch.");
 const token=process.env.JUNGLE_LUDO_DISPATCH_TOKEN;
 if(!token)return check("Jungle Ludo relay","PARTIAL","GLB changes detected, but JUNGLE_LUDO_DISPATCH_TOKEN is not configured.");
 try{
  const response=await fetch("https://api.github.com/repos/polycarbindustries-ops/jungle-ludo/dispatches",{method:"POST",headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},body:JSON.stringify({event_type:"titan-3d-assets-updated",client_payload:{source_repository:"polycarbindustries-ops/ai-3d-forg",source_commit:sha,changed_assets:glbs,run_url:process.env.GITHUB_RUN_URL||null}}),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error("repository_dispatch HTTP "+response.status);
  return check("Jungle Ludo relay","PASS","Dispatched "+glbs.length+" GLB asset change(s) to Jungle Ludo.");
 }catch(error){return check("Jungle Ludo relay","PARTIAL",short(error.message));}
}
function parseState(s){const m=s.match(/<!-- AUTO_SPRINT_STATE_BEGIN\s*([\s\S]*?)\s*AUTO_SPRINT_STATE_END -->/);if(!m)return null;try{return JSON.parse(m[1])}catch{return null}}
function putState(s,x){const b='<!-- AUTO_SPRINT_STATE_BEGIN\n'+JSON.stringify(x,null,2)+'\nAUTO_SPRINT_STATE_END -->';return/<!-- AUTO_SPRINT_STATE_BEGIN[\s\S]*?AUTO_SPRINT_STATE_END -->/.test(s)?s.replace(/<!-- AUTO_SPRINT_STATE_BEGIN[\s\S]*?AUTO_SPRINT_STATE_END -->/,b):b+'\n\n'+s;}
async function api(url,token,opt={}){const r=await fetch(url,{...opt,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28',...(opt.headers||{})},signal:AbortSignal.timeout(20000)}),b=await r.json().catch(()=>({}));if(!r.ok)throw Error('GitHub API '+r.status+': '+short(b.message));return b;}
async function changed(base,head,token){if(!base||!head||base===head)return[];try{const x=await api('https://api.github.com/repos/'+owner+'/'+repo+'/compare/'+base+'...'+head,token);return(x.files||[]).map(f=>f.filename).filter(p=>relevant.some(r=>r.test(p)));}catch{return[];}}
async function getLogBranch(token,sha){
 const base='https://api.github.com/repos/'+owner+'/'+repo,refUrl=base+'/git/ref/heads/'+logBranchName;let ref;
 try{ref=await api(refUrl,token)}catch(e){if(!String(e.message).includes('404'))throw e;await api(base+'/git/refs',token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref:'refs/heads/'+logBranchName,sha})});ref=await api(refUrl,token);}
 let file=null;try{file=await api(base+'/contents/'+logPath+'?ref='+encodeURIComponent(logBranchName),token)}catch(e){if(!String(e.message).includes('404'))throw e;}
 return{content:file?.content?Buffer.from(file.content,'base64').toString('utf8'):'# TITAN 3D Autonomous Sprint Log\n',sha:file?.sha||null};
}
async function saveLog(token,sha,md){const base='https://api.github.com/repos/'+owner+'/'+repo,x=await getLogBranch(token,sha),body={message:'chore: append TITAN 3D sprint cycle log',content:Buffer.from(md,'utf8').toString('base64'),branch:logBranchName};if(x.sha)body.sha=x.sha;await api(base+'/contents/'+logPath,token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
async function issue(token,checks,state){
 const outstanding=checks.filter(c=>c.status!=='PASS'),title='[AUTO 3D SPRINT] Phase 1 checks need attention',base='https://api.github.com/repos/'+owner+'/'+repo;
 const body=['Automated 3D Sprint monitor outstanding checks.','- Sprint: '+state.status,'- Cycle: '+state.cycleCount,'- Started: '+state.startedAt,'- Commit: '+(process.env.GITHUB_SHA||'unknown'),' - Run: '+(process.env.GITHUB_RUN_URL||'unknown'),'','## Outstanding',...outstanding.map(c=>'- **'+c.status+'** '+c.name+': '+c.detail),'','No provider/GPU generation calls; no owner secret read; no paid billing or settings changes.'].join('\n');
 const list=await api(base+'/issues?state=open&per_page=100',token),old=list.find(i=>!i.pull_request&&i.title===title);
 if(outstanding.length){if(old){await api(base+'/issues/'+old.number,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})});return'updated #'+old.number;}const x=await api(base+'/issues',token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,body})});return'created #'+x.number;}
 if(old){await api(base+'/issues/'+old.number,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:'closed',body:body+'\nAll monitored checks pass.'})});return'closed #'+old.number;}return'none';
}
async function main(){
 const t=Date.now(),token=process.env.GITHUB_TOKEN,sha=process.env.GITHUB_SHA||'unknown',event=process.env.GITHUB_EVENT_NAME||'manual',before=process.env.GITHUB_EVENT_BEFORE||'',checks=[],zero=process.env.TITAN_ZERO_SPEND_CONFIRMED==='true';
 const log=await getLogBranch(token,sha);
 let state=parseState(log.content);
 const restart=process.env.SPRINT_RESTART==='true'||(state?.status==='STOPPED_FATAL'&&state.lastCommitSha!==sha);
 if(!state||restart)state={startedAt:iso(),startMs:Date.now(),cycleCount:0,maxCycles:36,status:'ACTIVE',extensionUsed:false,extensionCycles:0,lastProgressAt:null,lastCommitSha:sha,lastApkCommitSha:sha,history:[]};
 const terminal=['COMPLETED','STOPPED_FATAL','STOPPED_EXTENSION_LIMIT','STOPPED_NO_ACTIVE_PROGRESS'];
 if(terminal.includes(state.status)&&!restart){
  if(process.env.GITHUB_OUTPUT){const fs=await import('node:fs/promises');await fs.appendFile(process.env.GITHUB_OUTPUT,'build_apk=false\n');await fs.appendFile(process.env.GITHUB_OUTPUT,'sprint_status='+state.status+'\n');await fs.appendFile(process.env.GITHUB_OUTPUT,'cycle='+state.cycleCount+'\n');}
  console.log('Sprint already stopped: '+state.status+'. No cycle executed. Set workflow_dispatch input restart=true to begin a new 12-hour window.');
  return;
 }
 checks.push(check('Zero-spend hard guard',zero?'PASS':'FAIL',zero?'TITAN_ZERO_SPEND_CONFIRMED=true; provider calls disabled.':'Zero-spend guard is not true.',!zero));
 const live=await renderChecks();checks.push(...live);checks.push(await recoverRenderIfDown(live));
 const paths={app:'www/js/app.js',image:'www/js/procedural/imageReliefGlb.js',text:'www/js/procedural/textTo3d.js',pawn:'www/js/procedural/jungleLudoPawns.js',server:'server/server.js'},s={};for(const[k,p]of Object.entries(paths))s[k]=await readOpt(p);
 const missing=Object.entries(s).filter(([,v])=>!v);if(missing.length)checks.push(check('3D Studio source files','FAIL','Missing '+missing.map(([k])=>paths[k]).join(',')));else checks.push(...phaseChecks(s));
 checks.push(await assetCheck());
 const tests=command(['run','test:ci']),build=command(['run','build']);
 checks.push(check('Unit/regression tests',tests.ok?'PASS':'FAIL','duration='+tests.ms+'ms exit='+tests.code+' '+tests.tail));
 checks.push(check('Production web build',build.ok?'PASS':'FAIL','duration='+build.ms+'ms exit='+build.code+' '+build.tail));
 checks.push(await sendRelayHeartbeat(checks,state));
 const ownerBad=live.some(c=>c.name==='Render owner gate fail-closed'&&c.status==='FAIL'),healthBad=['Render /health','Render /api/health'].every(n=>live.some(c=>c.name===n&&c.status!=='PASS')),quotaBad=live.some(c=>c.name==='Hugging Face free quota guard'&&c.status==='FAIL');
 const fatal=!zero?'ZERO_SPEND_GUARD_NOT_CONFIRMED':ownerBad?'OWNER_GATE_NOT_FAIL_CLOSED':quotaBad?'FREE_QUOTA_LOCKED_OR_EXHAUSTED':healthBad?'RENDER_HEALTH_UNAVAILABLE':'';

 const recent=await changed(state.lastCommitSha,sha,token);if(recent.length)state.lastProgressAt=iso();checks.push(await dispatchJungleLudoAssets(recent,sha));state.lastCommitSha=sha;state.cycleCount++;
 const phase=checks.filter(c=>/Phase 1\.|Nine Jungle Ludo/.test(c.name)),complete=phase.length>=4&&phase.every(c=>c.status==='PASS');
 const phaseNames=['Image-to-3D authenticated generation and validated GLB','Video-to-3D multi-view reconstruction','Text-to-3D LLM blueprint generation','Nine downloadable Jungle Ludo GLB assets'];
 state.remainingPhase1Tasks=phaseNames.filter((n,i)=>phase[i]?.status!=='PASS');state.phase1Complete=complete;state.lastCycleAt=iso();state.lastCycleStatus=checks.every(c=>c.status==='PASS')?'PASS':'INCOMPLETE';state.lastFatalReason=fatal;
 const now=Date.now(),elapsed=now-Number(state.startMs||Date.parse(state.startedAt)),progress=state.lastProgressAt&&now-Date.parse(state.lastProgressAt)<=3600000;
 if(fatal)state.status='STOPPED_FATAL';else if(complete)state.status='COMPLETED';else if(elapsed>=16*3600000||(state.extensionUsed&&state.extensionCycles>=12))state.status='STOPPED_EXTENSION_LIMIT';else if(elapsed>=12*3600000&&!state.extensionUsed){if(progress&&state.cycleCount<=37){state.extensionUsed=true;state.extensionCycles=1;state.maxCycles=48;state.extensionStartedAt=iso();state.extensionEndsAt=new Date(now+4*3600000).toISOString();state.status='EXTENDED_4H';}else state.status='STOPPED_NO_ACTIVE_PROGRESS';}else if(state.extensionUsed){state.extensionCycles++;state.status=state.extensionCycles>=12?'STOPPED_EXTENSION_LIMIT':'EXTENDED_4H';}else if(state.cycleCount>=36)state.status='WAITING_FOR_12H_DECISION';else state.status='ACTIVE';
 const buildFiles=event==='push'?await changed(before,sha,token):await changed(state.lastApkCommitSha,sha,token),buildApk=buildFiles.length>0&&event!=='pull_request'&&tests.ok&&build.ok;
 const duration=Date.now()-t,failed=checks.filter(c=>c.status==='FAIL'),partial=checks.filter(c=>c.status==='PARTIAL');state.lastIssueAction=await issue(token,checks,state).catch(e=>'issue update error: '+short(e.message));state.history=(state.history||[]).slice(-47);state.history.push({cycle:state.cycleCount,at:iso(),failed:failed.length,partial:partial.length,durationMs:duration});
 let md=log.content;if(!md.includes('# TITAN 3D Autonomous Sprint Log'))md='# TITAN 3D Autonomous Sprint Log\n';md+='\n| '+state.cycleCount+' | '+iso()+' | '+Math.round(duration/1000)+'s | '+state.status+' | '+(checks.length-failed.length)+' pass | '+partial.length+' partial | '+failed.length+' fail | '+short(failed.map(c=>c.name+': '+c.detail).join(' | ')||'none',450)+' |\n';md=putState(md,state);await saveLog(token,sha,md);await writeFile(resolve(process.cwd(),logPath),md,'utf8');
 if(process.env.GITHUB_OUTPUT){const fs=await import('node:fs/promises');await fs.appendFile(process.env.GITHUB_OUTPUT,'build_apk='+(buildApk?'true':'false')+'\n');await fs.appendFile(process.env.GITHUB_OUTPUT,'sprint_status='+state.status+'\n');await fs.appendFile(process.env.GITHUB_OUTPUT,'cycle='+state.cycleCount+'\n');}
 console.log(JSON.stringify({cycle:state.cycleCount,status:state.status,elapsedHours:(elapsed/3600000).toFixed(2),extension:state.extensionUsed?'one +4h/+12-cycle window':'not used',phase1Complete:complete,remaining:state.remainingPhase1Tasks,buildApk,buildFiles,progressFiles:recent,issue:state.lastIssueAction,checks,durationMs:duration,note:'GitHub Actions quota cannot be queried by the standard workflow token. No provider/GPU generation calls.'},null,2));
 if(fatal)process.exitCode=2;
}
async function recordApk(){
 const token=process.env.GITHUB_TOKEN,sha=process.env.GITHUB_SHA,outcome=process.env.SPRINT_APK_OUTCOME||'unknown',log=await getLogBranch(token,sha),state=parseState(log.content)||{};
 let md=log.content+'\n\n### APK build result — '+iso()+'\n- Outcome: **'+outcome+'**\n- Source commit: '+sha+'\n';
 if(outcome!=='success')md+='- Tracking issue: '+await issue(token,[check('Fresh Android Debug APK build','FAIL','Outcome: '+outcome)],state)+'\n';else state.lastApkCommitSha=sha;
 md=putState(md,state);await saveLog(token,sha,md);console.log('APK outcome recorded: '+outcome);
}
if(process.argv.includes('--record-apk'))await recordApk();else await main();
