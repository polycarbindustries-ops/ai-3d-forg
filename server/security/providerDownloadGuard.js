import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";

const ALLOWED_HOSTS = ["hf.space", "huggingface.co", "hf.co"];
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const [a, b] = address.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0) return false;
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
    if (a === 203 && b === 0) return false;
    return true;
  }
  if (family === 6) {
    const value = address.toLowerCase().split("%")[0];
    if (value.startsWith("::ffff:")) return isPublicAddress(value.slice(7));
    if (value === "::" || value === "::1") return false;
    if (/^(fc|fd|fe[89ab])/.test(value)) return false;
    if (value.startsWith("2001:db8:")) return false;
    return true;
  }
  return false;
}

function validateProviderUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw new Error("Provider returned an invalid download URL."); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") {
    throw new Error("Provider download URL must use standard HTTPS without credentials.");
  }
  if (net.isIP(host)) throw new Error("Provider download URL cannot use an IP address.");
  const allowed = ALLOWED_HOSTS.some((suffix) => host === suffix || host.endsWith("." + suffix));
  if (!allowed) throw new Error("Provider download host is not allowlisted.");
  url.hash = "";
  return url;
}

async function resolvePublicProviderAddress(hostname, lookup = dns.lookup) {
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (!Array.isArray(records) || records.length === 0 || records.some((record) => !isPublicAddress(record.address))) {
    throw new Error("Provider download host resolved to a non-public or invalid address.");
  }
  return records[0];
}

function requestPinned(url, address, { signal, headers, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: "GET",
      headers,
      agent: false,
      signal,
      timeout: timeoutMs,
      lookup: (_hostname, _options, callback) => callback(null, address.address, net.isIP(address.address))
    }, (response) => {
      const chunks = [];
      let size = 0;
      const declared = Number(response.headers["content-length"] || 0);
      if (Number.isFinite(declared) && declared > 0 && declared > 100 * 1024 * 1024) {
        response.destroy(new Error("Generated model exceeds the 100 MB limit."));
        return;
      }
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > 100 * 1024 * 1024) {
          response.destroy(new Error("Generated model exceeds the 100 MB limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => resolve({ statusCode: response.statusCode || 0, headers: response.headers, body: Buffer.concat(chunks, size) }));
      response.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("Provider download timed out.")));
    request.on("error", reject);
    request.end();
  });
}

export async function downloadProviderFile(input, { signal, token, maxBytes = 100 * 1024 * 1024, lookup = dns.lookup, transport = requestPinned, maxRedirects = 3, timeoutMs = 20000 } = {}) {
  let url = validateProviderUrl(input);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (signal?.aborted) throw new Error("Provider download was cancelled.");
    const address = await resolvePublicProviderAddress(url.hostname, lookup);
    const headers = { Accept: "model/gltf-binary, application/octet-stream" };
    if (token && hop === 0) headers.Authorization = `Bearer ${token}`;
    const response = await transport(url, address, { signal, headers, timeoutMs });
    if (REDIRECT_CODES.has(response.statusCode)) {
      if (hop === maxRedirects) throw new Error("Provider download exceeded the redirect limit.");
      const location = response.headers?.location;
      if (!location) throw new Error("Provider redirect omitted its destination.");
      url = validateProviderUrl(new URL(location, url).toString());
      continue;
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`Provider download failed with HTTP ${response.statusCode}.`);
    }
    const body = Buffer.isBuffer(response.body) ? response.body : Buffer.from(response.body || []);
    if (!body.length) throw new Error("Provider returned an empty model.");
    if (body.length > maxBytes) throw new Error("Generated model exceeds the configured size limit.");
    return body;
  }
  throw new Error("Provider download could not be completed.");
}

export { isPublicAddress, validateProviderUrl, resolvePublicProviderAddress };
