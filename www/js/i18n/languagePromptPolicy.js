// Task 160: language-aware-prompt-policy. Pure policy foundation; no provider calls or training.
function buildLanguageInstruction({locale="en",userRequested=true}={}){const safe=String(locale).slice(0,35).replace(/[^a-zA-Z0-9-]/g,"");return {instruction:`Respond in ${safe||"en"} unless the user requests another language. Preserve meaning, names, numbers, and uncertainty.`,userRequested:!!userRequested};}
module.exports = { buildLanguageInstruction };
