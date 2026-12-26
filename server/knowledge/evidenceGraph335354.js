// TITAN Tasks 335-354: deterministic evidence graph primitives.
// This module validates and transforms supplied records; it does not assert that
// externally supplied claims are true or that entity matches are authoritative.
const need=(v,m)=>{if(!v)throw new TypeError(m)};
const text=v=>typeof v==="string"&&v.trim().length>0;
const iso=v=>{const d=new Date(v);need(Number.isFinite(d.getTime()),"valid timestamp required");return d.toISOString()};
const stable=v=>JSON.stringify(v,Object.keys(v??{}).sort());

export function canonicalizeEntity(input){
  need(input&&text(input.name)&&text(input.type),"entity name and type required");
  const name=input.name.normalize("NFKC").trim().replace(/\s+/g," ");
  const type=input.type.trim().toLowerCase();
  const jurisdiction=input.jurisdiction?String(input.jurisdiction).trim().toUpperCase():null;
  const key=[type,name.toLocaleLowerCase("en"),jurisdiction??""].join("|");
  return {id:input.id??key,key,name,type,jurisdiction,description:text(input.description)?input.description.trim():null};
}
export function normalizeEntityAlias(value){
  need(text(value),"alias required");
  return value.normalize("NFKC").toLocaleLowerCase("en").trim().replace(/[’']/g,"").replace(/[^\p{L}\p{N}]+/gu," ").replace(/\s+/g," ").trim();
}
export function buildAliasRegistry(entries){
  need(Array.isArray(entries),"alias entries required");
  const map={};
  for(const e of entries){need(text(e.entityId)&&Array.isArray(e.aliases),"entityId and aliases required");for(const a of e.aliases){const k=normalizeEntityAlias(a);map[k]=[...new Set([...(map[k]??[]),e.entityId])].sort()}}
  return Object.fromEntries(Object.entries(map).sort(([a],[b])=>a.localeCompare(b)));
}
export function scoreEntityResolution(query,candidate){
  const q=normalizeEntityAlias(query), n=normalizeEntityAlias(candidate.name);
  const aliases=(candidate.aliases??[]).map(normalizeEntityAlias);
  const exact=q===n||aliases.includes(q);
  const qTokens=new Set(q.split(" ")),nTokens=new Set(n.split(" "));
  const overlap=[...qTokens].filter(x=>nTokens.has(x)).length/Math.max(1,new Set([...qTokens,...nTokens]).size);
  return {score:exact?1:Number(overlap.toFixed(4)),exact,needsReview:!exact||overlap<0.8};
}
export function validateRelationshipOntology(ontology){
  need(ontology&&Array.isArray(ontology.entityTypes)&&Array.isArray(ontology.relationTypes),"ontology arrays required");
  const types=new Set(ontology.entityTypes);
  need(types.size===ontology.entityTypes.length&&ontology.entityTypes.every(text),"unique entity types required");
  const seen=new Set();
  for(const r of ontology.relationTypes){need(text(r.type)&&types.has(r.from)&&types.has(r.to),"invalid relation definition");need(!seen.has(r.type),"duplicate relation type");seen.add(r.type)}
  return {valid:true,entityTypeCount:types.size,relationTypeCount:seen.size};
}
export function validateTypedEdge(edge,ontology){
  need(edge&&text(edge.type)&&text(edge.from)&&text(edge.to),"edge type and endpoints required");
  const rule=ontology.relationTypes.find(r=>r.type===edge.type);
  need(rule,"unknown edge type");
  need(edge.fromType===rule.from&&edge.toType===rule.to,"edge endpoint types do not match ontology");
  return {...edge,valid:true};
}
export function registerClaim(claim){
  need(claim&&text(claim.id)&&text(claim.text)&&text(claim.subject),"claim identity, text and subject required");
  need(["factual","interpretive","forecast"].includes(claim.kind),"unsupported claim kind");
  return {id:claim.id,text:claim.text.trim(),subject:claim.subject,kind:claim.kind,validFrom:claim.validFrom?iso(claim.validFrom):null,validTo:claim.validTo?iso(claim.validTo):null,context:claim.context??{},status:"unverified"};
}
export function linkEvidenceToClaim(link){
  need(link&&text(link.claimId)&&text(link.evidenceId),"claim and evidence ids required");
  need(["supports","contradicts","mentions","contextualizes"].includes(link.relation),"invalid evidence relation");
  return {...link,relation:link.relation,linked:true};
}
export function classifyEvidenceRelation(items){
  need(Array.isArray(items),"evidence items required");
  const supports=items.filter(x=>x.relation==="supports").length, contradicts=items.filter(x=>x.relation==="contradicts").length;
  return {supports,contradicts,classification:supports&&contradicts?"mixed":supports?"supporting":contradicts?"contradicting":"insufficient",verified:false};
}
export function isClaimTemporallyValid(claim,at){
  const t=new Date(iso(at)).getTime(), from=claim.validFrom?new Date(iso(claim.validFrom)).getTime():-Infinity, to=claim.validTo?new Date(iso(claim.validTo)).getTime():Infinity;
  return {valid:t>=from&&t<=to,asOf:new Date(t).toISOString()};
}
export function attachClaimContext(claim,context){
  need(claim&&context&&typeof context==="object"&&!Array.isArray(context),"claim and context object required");
  const allowed=["jurisdiction","sector","population","currency","language","geographicScope","timeframe"];
  const clean=Object.fromEntries(Object.entries(context).filter(([k,v])=>allowed.includes(k)&&v!==undefined&&v!==null));
  return {...claim,context:{...(claim.context??{}),...clean}};
}
const units={m:1,km:1000,cm:.01,mm:.001,kg:1,g:.001,mg:.000001,l:1,ml:.001};
export function normalizeQuantity(quantity){
  need(quantity&&Number.isFinite(quantity.value)&&text(quantity.unit),"finite quantity and unit required");
  const unit=quantity.unit.toLowerCase();need(Object.hasOwn(units,unit),"unsupported unit");
  return {value:quantity.value,unit,baseValue:quantity.value*units[unit],dimension:["m","km","cm","mm"].includes(unit)?"length":["kg","g","mg"].includes(unit)?"mass":"volume"};
}
export function groupSourcesByIndependence(sources){
  need(Array.isArray(sources),"sources array required");
  return sources.map(s=>{need(text(s.id),"source id required");const group=text(s.independenceGroup)?s.independenceGroup:s.publisher??s.id;return {...s,independenceGroup:group}}).reduce((a,s)=>{(a[s.independenceGroup]??=[]).push(s.id);return a},{});
}
export function triangulateEvidence(items){
  need(Array.isArray(items),"evidence array required");
  const groups=new Set(items.filter(x=>x.relation==="supports").map(x=>x.independenceGroup??x.sourceId).filter(text));
  const contradictions=items.filter(x=>x.relation==="contradicts").length;
  return {supportingIndependentSources:groups.size,contradictionCount:contradictions,triangulated:groups.size>=2&&contradictions===0,requiresReview:contradictions>0||groups.size<2};
}
export function representUncertainty({estimate,lower,upper,confidence=null,method="unspecified"}){
  need(Number.isFinite(estimate)&&Number.isFinite(lower)&&Number.isFinite(upper)&&lower<=estimate&&estimate<=upper,"ordered finite estimate interval required");
  need(confidence===null||(Number.isFinite(confidence)&&confidence>0&&confidence<1),"confidence must be between zero and one");
  return {estimate,interval:{lower,upper},confidence,method,calibrated:false};
}
export function propagateProvenance(record,parents){
  need(record&&Array.isArray(parents),"record and parent provenance required");
  const refs=[...new Set(parents.flatMap(p=>p.provenance??[p.id]).filter(text))].sort();
  return {...record,provenance:refs,provenanceComplete:refs.length>0};
}
export function createGraphVersion({graphId,version,nodes,edges,createdAt=new Date().toISOString()}){
  need(text(graphId)&&Number.isInteger(version)&&version>0&&Array.isArray(nodes)&&Array.isArray(edges),"graph version fields required");
  const nodeIds=new Set(nodes.map(n=>n.id));need(nodeIds.size===nodes.length&&nodes.every(n=>text(n.id)),"unique node ids required");
  need(edges.every(e=>nodeIds.has(e.from)&&nodeIds.has(e.to)),"edge references missing node");
  return {graphId,version,nodes,edges,createdAt:iso(createdAt),nodeCount:nodes.length,edgeCount:edges.length};
}
export function diffGraphs(before,after){
  need(before&&after&&before.graphId===after.graphId,"matching graph snapshots required");
  const keyed=(xs,k)=>new Map(xs.map(x=>[x[k],JSON.stringify(x)]));
  const changes=(a,b)=>({added:[...b.keys()].filter(k=>!a.has(k)).sort(),removed:[...a.keys()].filter(k=>!b.has(k)).sort(),changed:[...b.keys()].filter(k=>a.has(k)&&a.get(k)!==b.get(k)).sort()});
  return {graphId:after.graphId,fromVersion:before.version,toVersion:after.version,nodes:changes(keyed(before.nodes,"id"),keyed(after.nodes,"id")),edges:changes(keyed(before.edges,"id"),keyed(after.edges,"id"))};
}
export function authorizeReviewedGraphUpdate(update){
  need(update&&text(update.reviewer)&&text(update.reason)&&update.changes&&typeof update.changes==="object","reviewer, reason and changes required");
  need(update.approved===true,"graph update requires explicit review approval");
  return {authorized:true,reviewer:update.reviewer,reason:update.reason,approvedAt:iso(update.approvedAt??new Date().toISOString()),changes:update.changes};
}
export function auditGraphIntegrity(graph){
  need(graph&&Array.isArray(graph.nodes)&&Array.isArray(graph.edges),"graph snapshot required");
  const ids=graph.nodes.map(n=>n.id), set=new Set(ids), duplicates=ids.filter((id,i)=>ids.indexOf(id)!==i);
  const dangling=graph.edges.filter(e=>!set.has(e.from)||!set.has(e.to)).map(e=>e.id??e.from+"->"+e.to);
  return {valid:duplicates.length===0&&dangling.length===0,duplicateNodeIds:[...new Set(duplicates)],danglingEdges:dangling,nodeCount:ids.length,edgeCount:graph.edges.length};
}
export function exportKnowledgeSnapshot(graph,{format="json",includeProvenance=true}={}){
  need(graph&&auditGraphIntegrity(graph).valid,"cannot export invalid graph");
  need(format==="json","only JSON snapshot export is supported");
  const clean=xs=>includeProvenance?xs:xs.map(({provenance,...rest})=>rest);
  const snapshot={schemaVersion:1,graphId:graph.graphId,version:graph.version,createdAt:iso(graph.createdAt),nodes:clean(graph.nodes),edges:clean(graph.edges)};
  return {format,content:JSON.stringify(snapshot),bytes:Buffer.byteLength(JSON.stringify(snapshot)),snapshot};
}
