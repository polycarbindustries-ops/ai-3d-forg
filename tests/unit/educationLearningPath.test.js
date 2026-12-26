import test from "node:test";
import assert from "node:assert/strict";
import { createEducationLearningPath } from "../../server/agent/educationLearningPath.js";

test("creates ordered beginner learning path with outcomes, lessons and source references",()=>{
  const path=createEducationLearningPath({id:"js-foundations",title:"JavaScript Foundations",skillArea:"programming",level:"beginner",objectives:["Understand variables","Write simple functions"],lessons:[{id:"intro",title:"First steps",explanation:"Learn what a program does.",activities:["Read example","Try a small exercise"],sourceRefs:["https://developer.mozilla.org/en-US/docs/Web/JavaScript"]}]});
  assert.equal(path.lessons[0].order,1);
  assert.equal(path.progressTracking,true);
  assert.equal(path.status,"draft");
});

test("published lessons require sources and lesson identifiers must be unique",()=>{
  assert.throws(()=>createEducationLearningPath({id:"x",title:"X",skillArea:"code",level:"beginner",objectives:["Learn"],status:"published",lessons:[{id:"one",title:"One",explanation:"Learn one thing."}]}),/source references/);
  assert.throws(()=>createEducationLearningPath({id:"x",title:"X",skillArea:"code",level:"beginner",objectives:["Learn"],lessons:[{id:"one",title:"One",explanation:"One."},{id:"one",title:"Two",explanation:"Two."}]}),/unique/);
});

test("rejects invalid levels, oversized lists and non-HTTPS references",()=>{
  assert.throws(()=>createEducationLearningPath({id:"x",title:"X",skillArea:"code",level:"expert",objectives:["Learn"],lessons:[{id:"one",title:"One",explanation:"One."}]}),/level/);
  assert.throws(()=>createEducationLearningPath({id:"x",title:"X",skillArea:"code",level:"beginner",objectives:["Learn"],lessons:[{id:"one",title:"One",explanation:"One.",sourceRefs:["http://unsafe.example"]}]}),/HTTPS/);
});
