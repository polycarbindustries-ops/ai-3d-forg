const LEVELS = new Set(["beginner","intermediate","advanced"]);
const STATUS = new Set(["draft","reviewed","published"]);

function text(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(label + " must be a non-empty bounded string.");
  return value.trim();
}
function stringList(value, maxItems, maxLength, label) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxItems) throw new TypeError(label + " must contain a bounded list.");
  const normalized=value.map(item=>text(item,maxLength,label));
  if (new Set(normalized).size !== normalized.length) throw new TypeError(label + " must not contain duplicates.");
  return Object.freeze(normalized);
}

export function createEducationLearningPath(input = {}) {
  const id=text(input.id,80,"id");
  const title=text(input.title,160,"title");
  const skillArea=text(input.skillArea,80,"skillArea");
  if (!LEVELS.has(input.level)) throw new TypeError("level must be beginner, intermediate or advanced.");
  const objectives=stringList(input.objectives,8,180,"objectives");
  if (!Array.isArray(input.lessons) || input.lessons.length < 1 || input.lessons.length > 20) throw new TypeError("lessons must contain 1 to 20 items.");
  const lessonIds=new Set();
  const lessons=input.lessons.map((lesson,index)=>{
    const lessonId=text(lesson.id,80,"lesson.id");
    if (lessonIds.has(lessonId)) throw new TypeError("Lesson IDs must be unique.");
    lessonIds.add(lessonId);
    const sources=Array.isArray(lesson.sourceRefs) ? lesson.sourceRefs : [];
    if (sources.length > 12 || sources.some(ref=>typeof ref!=="string" || !/^https:\/\//.test(ref) || ref.length>2048)) throw new TypeError("Lesson sourceRefs must be bounded HTTPS references.");
    const activities=lesson.activities === undefined ? [] : stringList(lesson.activities,6,180,"lesson.activities");
    return Object.freeze({
      id:lessonId,
      order:index+1,
      title:text(lesson.title,160,"lesson.title"),
      explanation:text(lesson.explanation,1200,"lesson.explanation"),
      activities,
      sourceRefs:Object.freeze([...new Set(sources)]),
      assessmentRequired:lesson.assessmentRequired !== false
    });
  });
  const prerequisites=input.prerequisites === undefined ? [] : stringList(input.prerequisites,8,120,"prerequisites");
  const status=input.status ?? "draft";
  if (!STATUS.has(status)) throw new TypeError("status is invalid.");
  if (status === "published" && lessons.some(lesson=>lesson.sourceRefs.length===0)) throw new TypeError("Published lessons require source references.");
  return Object.freeze({
    schemaVersion:1,
    id,title,skillArea,level:input.level,
    objectives,prerequisites,
    lessons:Object.freeze(lessons),
    status,
    selfStudyFriendly:true,
    progressTracking:true,
    requiresHumanReview:status!=="published"
  });
}
