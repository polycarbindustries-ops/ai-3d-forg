import test from "node:test";
import assert from "node:assert/strict";
// Task 116: streaming-response-reducer. Draft-only deterministic policy foundation.
export function reduceStream(state,event){if(!state||!event||typeof event.type!=='string')throw new TypeError('invalid event');if(event.type==='start')return {text:'',status:'streaming'};if(event.type==='delta'&&state.status==='streaming'&&typeof event.text==='string')return {...state,text:state.text+event.text};if(event.type==='done')return {...state,status:'complete'};if(event.type==='error')return {...state,status:'error'};return state}
test("Task 116 contract",()=>{let s=reduceStream({text:'',status:'idle'},{type:'start'});s=reduceStream(s,{type:'delta',text:'hello'});assert.equal(s.text,'hello');assert.equal(reduceStream(s,{type:'done'}).status,'complete');});
