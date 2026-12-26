export function authorizeLearningData(input = {}) {
 const { consent, purpose, dataMinimized, retentionDays } = input;
 const ok = consent === true && purpose === "education-progress" && dataMinimized === true && Number.isInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 90;
 return { ok, reason:ok ? null : "consent-purpose-minimization-or-retention-invalid" };
}