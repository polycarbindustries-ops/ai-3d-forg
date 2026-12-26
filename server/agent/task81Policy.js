export function checkAccessibility(input = {}) {
 const required = ["captions","keyboard","contrastReviewed"];
 const missing = required.filter(k => input[k] !== true);
 const locales = Array.isArray(input.locales) ? input.locales : [];
 if (locales.some(x => typeof x !== "string" || !/^[a-z]{2}(-[A-Z]{2})?$/.test(x))) missing.push("valid-locales");
 return { ok:missing.length===0, missing };
}