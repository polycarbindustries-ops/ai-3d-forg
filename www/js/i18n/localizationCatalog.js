// Task 163: localization-catalog. Pure policy foundation; no provider calls or training.
function resolveLocalizedMessage(catalog,key,locale="en"){const base=String(locale).split("-")[0];return catalog?.[base]?.[key]??catalog?.en?.[key]??key;}
module.exports = { resolveLocalizedMessage };
