// Task 158: user-language-preferences. Pure policy foundation; no provider calls or training.
function resolveLanguagePreference(profile={},request={}){const explicit=request.locale||request.language;if(explicit)return {locale:explicit,source:"request"};if(profile.preferredLocale)return {locale:profile.preferredLocale,source:"profile"};return {locale:"en",source:"default"};}
module.exports = { resolveLanguagePreference };
