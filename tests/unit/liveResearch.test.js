import test from "node:test";
import assert from "node:assert/strict";
import { runLiveResearch } from "../../server/research/liveResearch.js";

test("live research uses only fixed public API hosts and bounds results", async () => {
  const seen=[];
  const fakeFetch=async (url,options)=>{
    seen.push({url,options});
    if(url.includes("api.duckduckgo.com")) return {ok:true,text:async()=>JSON.stringify({AbstractText:"A public abstract",AbstractURL:"https://example.org/a",RelatedTopics:[]})};
    if(url.includes("en.wikipedia.org")) return {ok:true,text:async()=>JSON.stringify({query:{pages:{"1":{index:1,title:"Example",extract:"Public summary",fullurl:"https://en.wikipedia.org/wiki/Example"}}}})};
    return {ok:true,text:async()=>JSON.stringify({items:[{full_name:"example/repo",description:"Public project",html_url:"https://github.com/example/repo",stargazers_count:12}]})};
  };
  const result=await runLiveResearch({query:"bounded public research"},fakeFetch);
  assert.equal(result.success,true);
  assert.equal(result.sources.length,3);
  assert.equal(seen.length,3);
  assert.ok(seen.every(x=>x.options.redirect==="error"));
  assert.ok(seen.every(x=>["api.duckduckgo.com","en.wikipedia.org","api.github.com"].includes(new URL(x.url).hostname)));
});

test("live research rejects an empty query without network access", async()=>{
  let called=false;
  await assert.rejects(runLiveResearch({query:" "},async()=>{called=true;}),e=>e.code==="INVALID_RESEARCH_QUERY");
  assert.equal(called,false);
});

test("live research reports source failures without failing the full report", async()=>{
  const result=await runLiveResearch({query:"resilient research"},async()=>({ok:false,status:503,text:async()=>""}));
  assert.equal(result.success,true);
  assert.equal(result.sources.length,0);
  assert.ok(result.sourceStatuses.every(s=>s.status==="unavailable"));
});
