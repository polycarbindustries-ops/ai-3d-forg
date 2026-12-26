export function validateCitation(input = {}) {
 let validUrl = false;
 try { const u = new URL(input.url); validUrl = u.protocol === "https:" && Boolean(u.hostname); } catch {}
 const ok = typeof input.title === "string" && input.title.trim().length>0 && validUrl && typeof input.publisher === "string" && input.publisher.trim().length>0 && Number.isFinite(input.accessedAt) && input.accessedAt>0;
 return { ok, requiresHumanVerification:ok, reason:ok ? null : "citation-metadata-invalid" };
}