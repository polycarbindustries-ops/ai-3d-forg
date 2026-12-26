import test from "node:test";
import assert from "node:assert/strict";
import { fetchOfficialMetadata, listLiveMetadataAdapters } from "../../server/agent/liveOfficialMetadataConnector.js";

function mockResponse(body, { status=200, contentType="application/json", contentLength }={}) {
  const bytes = new TextEncoder().encode(body);
  return {
    ok:status >= 200 && status < 300, status, redirected:false,
    headers:{ get(name) { if (name === "content-type") return contentType; if (name === "content-length") return contentLength ?? String(bytes.byteLength); return null; } },
    async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); }
  };
}

test("only explicit official JSON metadata adapters are listed and remain disabled", () => {
  const adapters = listLiveMetadataAdapters();
  assert.ok(adapters.some(item => item.sourceId === "github"));
  assert.ok(adapters.every(item => item.enabledByDefault === false && item.codeFetch === false && item.codeExecution === false && item.modelTraining === false));
});

test("fetches bounded metadata from a constructed official endpoint without credentials", async () => {
  let requestedUrl;
  let requestOptions;
  const result = await fetchOfficialMetadata({
    sourceId:"github", resource:"octocat/hello-world",
    fetchImpl:async (url, options) => { requestedUrl=url; requestOptions=options; return mockResponse('{"full_name":"octocat/hello-world"}'); },
    now:() => new Date("2026-12-26T00:00:00.000Z")
  });
  assert.equal(requestedUrl, "https://api.github.com/repos/octocat/hello-world");
  assert.equal(requestOptions.method, "GET");
  assert.equal(requestOptions.redirect, "error");
  assert.equal(requestOptions.headers.Authorization, undefined);
  assert.equal(result.metadata.full_name, "octocat/hello-world");
  assert.equal(result.metadataOnly, true);
  assert.equal(result.trainingEligible, false);
  assert.equal(result.executable, false);
  assert.match(result.contentHash, /^[a-f0-9]{64}$/);
});

test("rejects unknown sources, unsafe resources and unsupported resource shapes", async () => {
  await assert.rejects(fetchOfficialMetadata({sourceId:"unknown",resource:"x",fetchImpl:async()=>mockResponse("{}")}), /no supported JSON metadata adapter/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"../private",fetchImpl:async()=>mockResponse("{}")}), /unsafe path segment/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"huggingface",resource:"spaces/private",fetchImpl:async()=>mockResponse("{}")}), /must start with/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",fetchImpl:async()=>mockResponse("<html/>",{contentType:"text/html"})}), /Only JSON/);
});

test("enforces response byte cap, HTTP status and valid JSON", async () => {
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",maxBytes:1024,fetchImpl:async()=>mockResponse(JSON.stringify({data:"x".repeat(1200)}))}), /byte limit/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",fetchImpl:async()=>mockResponse("{}",{status:503})}), /unsuccessful response/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",fetchImpl:async()=>mockResponse("{")}), /valid JSON/);
});

test("validates timeout and size configuration", async () => {
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",timeoutMs:50,fetchImpl:async()=>mockResponse("{}")}), /timeoutMs/);
  await assert.rejects(fetchOfficialMetadata({sourceId:"github",resource:"a/b",maxBytes:999999,fetchImpl:async()=>mockResponse("{}")}), /maxBytes/);
});
