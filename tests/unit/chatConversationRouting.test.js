import test from "node:test";
import assert from "node:assert/strict";
import {createConversation,appendMessage} from "../../www/js/prototype/workspaceCore.js";
import {updateConversationById,isConversation} from "../../www/js/prototype/chatWorkspaceCore.js";

test("updates only the requested conversation when another thread is active",()=>{
  const first=appendMessage(createConversation("first"),"user","first prompt",1);
  const second=appendMessage(createConversation("second"),"user","second prompt",2);
  const result=updateConversationById([first,second],"first",c=>appendMessage(c,"assistant","first reply",3));
  assert.equal(result[0].messages.at(-1).content,"first reply");
  assert.equal(result[1],second);
});
test("preserves conversation ordering and unrelated object identity",()=>{
  const a=createConversation("a"),b=createConversation("b"),c=createConversation("c");
  const result=updateConversationById([a,b,c],"b",current=>({...current,title:"Updated"}));
  assert.deepEqual(result.map(item=>item.id),["a","b","c"]);
  assert.equal(result[0],a);assert.equal(result[2],c);
});
test("rejects missing or mismatched conversation IDs",()=>{
  const a=createConversation("a");
  assert.throws(()=>updateConversationById([a],"missing",x=>x),/Conversation not found/);
  assert.throws(()=>updateConversationById([a],"a",x=>({...x,id:"other"})),/Updated conversation is invalid/);
});
test("rejects malformed update requests",()=>{
  assert.throws(()=>updateConversationById(null,"a",x=>x),/Invalid conversation update/);
  assert.throws(()=>updateConversationById([createConversation("a")],"a",null),/Invalid conversation update/);
});
test("accepts only a valid conversation result",()=>{
  const a=createConversation("a");
  const result=updateConversationById([a],"a",x=>appendMessage(x,"assistant","reply",4));
  assert.equal(isConversation(result[0]),true);
});
