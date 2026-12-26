// Task 159: translation-provider-contract. Pure policy foundation; no provider calls or training.
function validateTranslationRequest(x={}){const errors=[];if(typeof x.text!=="string"||!x.text.trim())errors.push("text_required");if(typeof x.sourceLocale!=="string"||!x.sourceLocale)errors.push("source_locale_required");if(typeof x.targetLocale!=="string"||!x.targetLocale)errors.push("target_locale_required");if(x.text?.length>12000)errors.push("text_too_long");return {valid:errors.length===0,errors,requiresConsent:!!x.personalData};}
module.exports = { validateTranslationRequest };
