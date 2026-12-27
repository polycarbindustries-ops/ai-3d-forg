const TRUSTED_CDN_SUFFIXES = Object.freeze([
  "cdn-lfs.huggingface.co",
  "cdn-lfs.hf.co",
  "huggingfaceusercontent.com",
  "xethub.hf.co"
]);

export function isAllowedHuggingFaceHost(hostname, baseUrl) {
  const host = String(hostname || "").toLowerCase().replace(/\\.$/, "");
  let baseHost = "";
  try { baseHost = baseUrl ? new URL(baseUrl).hostname.toLowerCase() : ""; } catch {}
  if (baseHost && host === baseHost) return true;
  if (host === "huggingface.co" || host === "hf.co") return true;
  return TRUSTED_CDN_SUFFIXES.some(
    suffix => host === suffix || host.endsWith("." + suffix)
  );
}

export function validateHuggingFaceFileUrl(value, baseUrl) {
  let url;
  try {
    url = new URL(value, baseUrl);
  } catch {
    const error = new Error("Hugging Face returned an invalid file URL.");
    error.code = "HF_FILE_URL_INVALID";
    error.status = 502;
    throw error;
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !isAllowedHuggingFaceHost(url.hostname, baseUrl)
  ) {
    const error = new Error("Hugging Face returned a file URL outside the approved HTTPS host allowlist.");
    error.code = "HF_FILE_URL_BLOCKED";
    error.status = 502;
    throw error;
  }
  return url;
}

export async function fetchHuggingFaceFile(value, options = {}) {
  const {
    baseUrl,
    headers = {},
    fetchImpl = fetch,
    maxRedirects = 5
  } = options;
  let current = validateHuggingFaceFileUrl(value, baseUrl);
  let baseOrigin = "";
  try { baseOrigin = new URL(baseUrl).origin; } catch {}

  for (let redirect = 0; redirect <= maxRedirects; redirect += 1) {
    const requestHeaders = new Headers(headers);
    // Never forward the private HF bearer token to a different origin, including CDNs.
    if (current.origin !== baseOrigin) requestHeaders.delete("authorization");

    const response = await fetchImpl(current, {
      method: "GET",
      headers: requestHeaders,
      redirect: "manual"
    });
    const location = response.headers?.get?.("location");
    const isRedirect = [301, 302, 303, 307, 308].includes(response.status);

    if (!isRedirect) return response;
    if (!location || redirect === maxRedirects) {
      const error = new Error("Hugging Face file download exceeded the redirect limit.");
      error.code = "HF_FILE_REDIRECT_LIMIT";
      error.status = 502;
      throw error;
    }

    current = validateHuggingFaceFileUrl(location, current);
  }

  throw new Error("Hugging Face file download failed.");
}
