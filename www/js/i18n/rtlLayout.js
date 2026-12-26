// Task 162: right-to-left-layout-policy. Pure policy foundation; no provider calls or training.
function resolveTextDirection(locale){const rtl=new Set(["ar","he","fa","ur","ps","sd"]);return rtl.has(String(locale||"").split("-")[0].toLowerCase())?"rtl":"ltr";}
module.exports = { resolveTextDirection };
