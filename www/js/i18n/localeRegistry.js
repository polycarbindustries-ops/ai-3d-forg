// Task 156: locale-registry. Pure policy foundation; no provider calls or training.
const SUPPORTED_LOCALES=Object.freeze(["en","hi","es","fr","de","pt","ar","zh","ja","ko","ru","bn","ta","te","mr","ur"]);function resolveLocale(locale){if(typeof locale!=="string")return "en";const base=locale.trim().replace("_","-").split("-")[0].toLowerCase();return SUPPORTED_LOCALES.includes(base)?base:"en";}
module.exports = { resolveLocale, SUPPORTED_LOCALES };
