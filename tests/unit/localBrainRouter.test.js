import test from "node:test";
import assert from "node:assert/strict";
import {classifyLocalIntent} from "../../www/js/prototype/learningMemoryCore.js";
test("greeting is locally handled",()=>assert.equal(classifyLocalIntent("hello").handled,true));
test("simple command help is locally handled",()=>assert.equal(classifyLocalIntent("help").handled,true));
test("arithmetic is handled offline",()=>assert.equal(classifyLocalIntent("calculate 9 + 8").response,"17"));
test("complex task routes to online brain",()=>assert.equal(classifyLocalIntent("Research latest AI models").handled,false));
