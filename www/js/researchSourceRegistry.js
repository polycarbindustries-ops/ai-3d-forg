const MAX_SOURCES = 100;
const MAX_PER_DOMAIN = 10;
const APPROVED_LICENSES = new Set(["public_domain", "cc0", "cc_by", "cc_by_sa", "user_owned", "explicit_permission"]);

function reject(reason) {
  return { accepted: false, reason };
}

function isPrivateOrLocalHost(host) {
  const value = host.toLowerCase().replace(/^\\[|\\]$/g, "");
  if (value === "localhost" || value.endsWith(".localhost") || value.endsWith(".local") || value.endsWith(".internal")) return true;
  if (/^(\\d{1,3}\\.){3}\\d{1,3}$/.test(value)) {
    const parts = value.split(".").map(Number);
    if (parts.some(part => part > 255)) return true;
    return parts[0] === 10 || parts[0] === 127 || parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168);
  }
  return value.includes(":") || value === "0.0.0.0";
}

export function validateResearchSource(source, options = {}) {
  if (!source || typeof source !== "object") return reject("missing_source");
  if (typeof source.id !== "string" || !/^[a-zA-Z0-9_-]{3,80}$/.test(source.id)) return reject("invalid_source_id");
  let url;
  try { url = new URL(source.url); } catch { return reject("invalid_source_url"); }
  if (url.protocol !== "https:") return reject("https_required");
  if (url.username || url.password) return reject("url_credentials_prohibited");
  if (url.port && url.port !== "443") return reject("nonstandard_port_prohibited");
  if (isPrivateOrLocalHost(url.hostname)) return reject("private_or_local_host_prohibited");
  const allowedDomains = (options.allowedDomains ?? []).map(domain => String(domain).toLowerCase());
  const host = url.hostname.toLowerCase();
  if (!allowedDomains.some(domain => host === domain || host.endsWith("." + domain))) return reject("domain_not_allowlisted");
  if (typeof source.title !== "string" || !source.title.trim() || source.title.length > 240) return reject("invalid_title");
  if (!APPROVED_LICENSES.has(source.license)) return reject("license_not_approved");
  if (typeof source.rightsEvidence !== "string" || !source.rightsEvidence.trim() || source.rightsEvidence.length > 2000) return reject("rights_evidence_required");
  if (!Number.isFinite(Date.parse(source.checkedAt))) return reject("invalid_checked_at");
  return {
    accepted: true,
    source: {
      id: source.id,
      url: url.href,
      domain: host,
      title: source.title.trim(),
      license: source.license,
      rightsEvidence: source.rightsEvidence.trim(),
      checkedAt: new Date(source.checkedAt).toISOString()
    }
  };
}

export function classifySourceFreshness(checkedAt, now = Date.now(), maxAgeDays = 30) {
  const timestamp = Date.parse(checkedAt);
  if (!Number.isFinite(timestamp) || !Number.isFinite(now) || !Number.isFinite(maxAgeDays) || maxAgeDays <= 0) {
    return { status: "unknown", ageDays: null };
  }
  const ageMs = now - timestamp;
  if (ageMs < 0) return { status: "future_dated", ageDays: null };
  const ageDays = ageMs / 86400000;
  return { status: ageDays <= maxAgeDays ? "fresh" : "stale", ageDays: Math.floor(ageDays) };
}

export function createResearchSourceRegistry(options = {}) {
  const allowedDomains = options.allowedDomains ?? [];
  const maxSources = Math.min(Number.isSafeInteger(options.maxSources) ? options.maxSources : MAX_SOURCES, MAX_SOURCES);
  const maxPerDomain = Math.min(Number.isSafeInteger(options.maxPerDomain) ? options.maxPerDomain : MAX_PER_DOMAIN, MAX_PER_DOMAIN);
  const sources = new Map();

  return Object.freeze({
    add(source) {
      const result = validateResearchSource(source, { allowedDomains });
      if (!result.accepted) return result;
      if (sources.has(result.source.id)) return reject("duplicate_source_id");
      if (sources.size >= maxSources) return reject("registry_capacity_reached");
      const domainCount = [...sources.values()].filter(item => item.domain === result.source.domain).length;
      if (domainCount >= maxPerDomain) return reject("domain_source_limit_reached");
      sources.set(result.source.id, result.source);
      return { accepted: true, source: { ...result.source } };
    },
    list({ now = Date.now(), maxAgeDays = 30 } = {}) {
      return [...sources.values()].map(source => ({
        ...source,
        freshness: classifySourceFreshness(source.checkedAt, now, maxAgeDays),
        requiresHumanReview: true,
        trainingEligible: false
      }));
    },
    get size() { return sources.size; }
  });
}
