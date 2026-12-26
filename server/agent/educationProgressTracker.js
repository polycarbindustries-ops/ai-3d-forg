function bounded(value,max,label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(label + " must be a non-empty bounded string.");
  return value.trim();
}
function safeTimestamp(value,label) {
  const date=new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now()+300000) throw new TypeError(label + " must be a valid non-future timestamp.");
  return date.toISOString();
}
export function createEducationProgress({ learnerRef, learningPath, startedAt = new Date().toISOString() } = {}) {
  const learner=bounded(learnerRef,96,"learnerRef");
  if (!learningPath || learningPath.status !== "published" || !Array.isArray(learningPath.lessons) || !learningPath.lessons.length) {
    throw new TypeError("A published learning path is required.");
  }
  return Object.freeze({
    schemaVersion:1,
    learnerRef:learner,
    learningPathId:bounded(learningPath.id,80,"learningPath.id"),
    lessonIds:Object.freeze(learningPath.lessons.map(lesson=>bounded(lesson.id,80,"lesson.id"))),
    totalLessons:learningPath.lessons.length,
    startedAt:safeTimestamp(startedAt,"startedAt"),
    updatedAt:safeTimestamp(startedAt,"startedAt"),
    completedLessonIds:Object.freeze([]),
    bestScores:Object.freeze({}),
    completionPercent:0,
    status:"in_progress"
  });
}
export function recordEducationAssessment(progress,{lessonId,score,assessedAt=new Date().toISOString()}={}) {
  if (!progress || progress.schemaVersion!==1 || progress.status==="completed") throw new TypeError("An active education progress record is required.");
  const id=bounded(lessonId,80,"lessonId");
  if (!Number.isFinite(score) || score<0 || score>100) throw new TypeError("score must be between 0 and 100.");
  if (!progress.lessonIds?.includes(id)) throw new TypeError("lessonId is not part of this learning path.");
  const at=safeTimestamp(assessedAt,"assessedAt");
  const completed=new Set(progress.completedLessonIds);
  const prior=progress.bestScores[id];
  const best=Math.max(prior ?? 0,Math.round(score));
  if (score>=70) completed.add(id);
  const totalLessons=progress.totalLessons;
  const bestScores=Object.freeze({...progress.bestScores,[id]:best});
  const completionPercent=Math.round((completed.size/totalLessons)*100);
  return Object.freeze({
    ...progress,
    totalLessons,
    updatedAt:at,
    completedLessonIds:Object.freeze([...completed]),
    bestScores,
    completionPercent:Math.min(100,completionPercent),
    status:completed.size>=totalLessons ? "completed" : "in_progress"
  });
}
