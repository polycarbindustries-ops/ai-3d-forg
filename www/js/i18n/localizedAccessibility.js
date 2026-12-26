// Task 171: localized-accessibility-policy. Pure policy foundation; no provider calls or training.
function resolveLocalizedAccessibility({locale="en",fontScale=1,screenReader=false}={}){return {locale,direction:["ar","he","fa","ur"].includes(locale.split("-")[0])?"rtl":"ltr",fontScale:Math.max(1,Math.min(Number(fontScale)||1,2)),announceChanges:!!screenReader};}
module.exports = { resolveLocalizedAccessibility };
