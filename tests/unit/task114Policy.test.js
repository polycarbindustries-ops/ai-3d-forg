import test from "node:test";
import assert from "node:assert/strict";
// Task 114: ai-chat-conversation-state. Draft-only deterministic policy foundation.
export function createConversation(id, now=Date.now()){if(typeof id!=='string'||!id.trim())throw new TypeError('id required');return {id:id.trim(),messages:[],createdAt:now,updatedAt:now,status:'idle'}}
export function appendMessage(c,m,now=Date.now()){if(!c||!Array.isArray(c.messages)||!m||!['user','assistant','system'].includes(m.role)||typeof m.content!=='string')throw new TypeError('invalid message');return {...c,messages:[...c.messages,{id:m.id??`m-${c.messages.length+1}`,role:m.role,content:m.content}],updatedAt:now}}
test("Task 114 contract",()=>{assert.deepEqual(createConversation('x',10),{id:'x',messages:[],createdAt:10,updatedAt:10,status:'idle'});assert.equal(appendMessage(createConversation('x'),{role:'user',content:'hi'},20).messages.length,1);assert.throws(()=>appendMessage(createConversation('x'),{role:'root',content:'x'}));});
