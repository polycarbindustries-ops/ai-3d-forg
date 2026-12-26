// Task 154: multilingual-language-foundation. Pure policy foundation; no provider calls or training.
function resolveLanguageContext({requested,detected,defaultLocale="en",supported=[]}={}){const valid=x=>typeof x==="string"&&x.trim().length>0;const chosen=[requested,detected,defaultLocale].find(x=>valid(x)&&(!supported.length||supported.includes(x)))||"en";return {locale:chosen,source:chosen===requested?"user":chosen===detected?"detected":"default",supported:supported.length?supported:[chosen]};}
module.exports = { resolveLanguageContext };
