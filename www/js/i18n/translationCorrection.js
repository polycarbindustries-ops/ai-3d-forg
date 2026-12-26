// Task 170: user-translation-correction. Pure policy foundation; no provider calls or training.
function validateTranslationCorrection({original,corrected,locale,submittedByUser=false}={}){const valid=typeof original==="string"&&!!original.trim()&&typeof corrected==="string"&&!!corrected.trim()&&!!locale&&submittedByUser;return {valid,requiresReview:valid,trainingEligible:false};}
module.exports = { validateTranslationCorrection };
