// src/host/oauth-worker.ts
import { parentPort, workerData } from "node:worker_threads";

// src/host/egress.ts
var gateway = "http://model-egress:8080";
var chat = "https://chatgpt.com/backend-api";
var auth = "https://auth.openai.com";
var catalogVersion = "0.171.0-alpha.13";
var catalogUrl = `${chat}/codex/models?client_version=${catalogVersion}`;
var quotaUrl = chat + "/wham/usage";
var responsesUrl = chat + "/codex/responses";
var searchUrl = chat + "/codex/alpha/search";
var imageUrl = chat + "/codex/images/generations";
var editUrl = chat + "/codex/images/edits";
var oauthPaths = ["/oauth/token", "/api/accounts/deviceauth/usercode", "/api/accounts/deviceauth/token"];
var oauthUrls = new Set(oauthPaths.map((path) => auth + path));
var routes = new Map([
  ["GET " + catalogUrl, "/codex/models"],
  ["GET " + quotaUrl, "/codex/usage"],
  ["POST " + responsesUrl, "/codex/responses"],
  ["POST " + searchUrl, "/codex/alpha/search"],
  ["POST " + imageUrl, "/codex/images/generations"],
  ["POST " + editUrl, "/codex/images/edits"],
  ...oauthPaths.map((path) => ["POST " + auth + path, "/codex-auth" + path])
]);
function createModelEgress(request, undici2) {
  const dispatcher = new undici2.Dispatcher1Wrapper(new undici2.Agent());
  const routedFetch = async (input, options) => {
    const path = typeof input === "string" || input instanceof URL ? routes.get((options?.method ?? "GET") + " " + String(input)) : void 0;
    if (!path) throw new Error("Unexpected Codex gateway route");
    const init = { ...options, redirect: "error", dispatcher };
    return request(gateway + path, init);
  };
  return { fetch: routedFetch, close: () => dispatcher.destroy() };
}

// src/host/oauth-worker.ts
var undici = workerData.undiciUrl && await import(workerData.undiciUrl);
var egress = undici ? createModelEgress(fetch, undici) : void 0;
var outbound = egress?.fetch ?? fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!oauthUrls.has(url.href) || init?.method !== "POST") throw new Error("Unexpected Codex OAuth destination");
  return outbound(url.href, { ...init, redirect: "error" });
};
try {
  const { openaiCodexProvider } = await import(workerData.providerUrl);
  const oauth = openaiCodexProvider().auth.oauth;
  const grant = workerData.operation === "refresh" ? await oauth.refresh(workerData.grant, AbortSignal.timeout(15e3)) : await oauth.login({
    signal: AbortSignal.timeout(10 * 6e4),
    prompt: async (input) => {
      if (input.type === "select" && input.options.some((option) => option.id === "device_code")) return "device_code";
      throw new Error("Expected device-code sign-in");
    },
    notify(event) {
      if (event.type === "device_code" && event.verificationUri === "https://auth.openai.com/codex/device" && /^[A-Z0-9-]{5,24}$/.test(event.userCode)) parentPort.postMessage({ code: event.userCode });
    }
  });
  parentPort.postMessage({ grant });
} catch {
  parentPort.postMessage({ failed: true });
} finally {
  await egress?.close();
}
