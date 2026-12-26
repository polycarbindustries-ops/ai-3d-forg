// Task 157: unicode-script-normalization. Pure policy foundation; no provider calls or training.
function normalizeTextForMatching(value){if(typeof value!=="string")return "";return value.normalize("NFC").replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\s+/gu," ").trim();}
module.exports = { normalizeTextForMatching };
