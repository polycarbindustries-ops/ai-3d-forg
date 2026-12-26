// Task 169: language-memory-privacy. Pure policy foundation; no provider calls or training.
function validateLanguageMemory({store=false,explicitOptIn=false,retentionDays=0,containsSensitive=false}={}){const allowed=!store||explicitOptIn;return {allowed,redact:!!containsSensitive,retentionDays:Math.max(0,Math.min(Number(retentionDays)||0,30)),reason:allowed?"policy_ok":"explicit_opt_in_required"};}
module.exports = { validateLanguageMemory };
