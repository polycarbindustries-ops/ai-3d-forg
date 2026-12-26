// Task 172: documentation-localization-policy. Pure policy foundation; no provider calls or training.
function resolveDocumentationLocales({requested=[],published=["en"]}={}){const unique=[...new Set(requested.filter(x=>typeof x==="string"&&x.trim()))];return {locales:unique.filter(x=>published.includes(x)),missing:unique.filter(x=>!published.includes(x)),sourceLocale:"en"};}
module.exports = { resolveDocumentationLocales };
