// Task 168: speech-output-locale-policy. Pure policy foundation; no provider calls or training.
function resolveSpeechOutputLocale({requestedLocale,voiceLocales=[]}={}){if(requestedLocale&&voiceLocales.includes(requestedLocale))return {locale:requestedLocale,available:true};const base=String(requestedLocale||"").split("-")[0];const match=voiceLocales.find(x=>x.split("-")[0]===base);return match?{locale:match,available:true}:{locale:null,available:false};}
module.exports = { resolveSpeechOutputLocale };
