// Task 161: mixed-language-conversation. Pure policy foundation; no provider calls or training.
function classifyMixedLanguage(text){if(typeof text!=="string"||!text.trim())return {mixed:false,signals:[]};const signals=[];if(/[\u0900-\u097F]/.test(text))signals.push("Devanagari");if(/[A-Za-z]/.test(text))signals.push("Latin");if(/[\u0600-\u06FF]/.test(text))signals.push("Arabic");return {mixed:signals.length>1,signals};}
module.exports = { classifyMixedLanguage };
