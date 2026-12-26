// Task 164: language-fallback-policy. Pure policy foundation; no provider calls or training.
function resolveLanguageFallback({requested,available=[],defaultLocale="en"}={}){if(requested&&available.includes(requested))return {locale:requested,fallback:false};const base=String(requested||"").split("-")[0];const match=available.find(x=>x===base);if(match)return {locale:match,fallback:true};return {locale:available.includes(defaultLocale)?defaultLocale:(available[0]||"en"),fallback:true};}
module.exports = { resolveLanguageFallback };
