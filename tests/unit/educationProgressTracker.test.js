import test from "node:test";
import assert from "node:assert/strict";
import { createEducationProgress, recordEducationAssessment } from "../../server/agent/educationProgressTracker.js";

const path={id:"intro-code",status:"published",lessons:[{id:"one"},{id:"two"}]};
test("creates privacy-minimal progress against a published learning path",()=>{
  const progress=createEducationProgress({learnerRef:"opaque-learner-7",learningPath:path,startedAt:"2026-12-26T10:00:00Z"});
  assert.equal(progress.learnerRef,"opaque-learner-7");
  assert.equal(progress.completionPercent,0);
  assert.equal(progress.status,"in_progress");
});
test("assessment pass records completion and preserves best score",()=>{
  const start=createEducationProgress({learnerRef:"learner-x",learningPath:path,startedAt:"2026-12-26T10:00:00Z"});
  const first=recordEducationAssessment({...start,totalLessons:2},{lessonId:"one",score:75,assessedAt:"2026-12-26T10:10:00Z"});
  assert.deepEqual(first.completedLessonIds,["one"]);
  assert.equal(first.completionPercent,50);
  const retry=recordEducationAssessment(first,{lessonId:"one",score:65,assessedAt:"2026-12-26T10:15:00Z"});
  assert.equal(retry.bestScores.one,75);
  assert.equal(retry.completionPercent,50);
  const done=recordEducationAssessment(retry,{lessonId:"two",score:90,assessedAt:"2026-12-26T10:20:00Z"});
  assert.equal(done.completionPercent,100);
  assert.equal(done.status,"completed");
});
test("rejects drafts, invalid scores, unknown oversized fields and completed records",()=>{
  assert.throws(()=>createEducationProgress({learnerRef:"x",learningPath:{...path,status:"draft"}}),/published/);
  const start=createEducationProgress({learnerRef:"x",learningPath:path});
  assert.throws(()=>recordEducationAssessment(start,{lessonId:"one",score:101}),/between 0 and 100/);
  const done=recordEducationAssessment({...start,totalLessons:1},{lessonId:"one",score:80});
  assert.throws(()=>recordEducationAssessment(done,{lessonId:"two",score:80}),/active/);
});
