// src/shared/contract.ts
var packageName = "dsh-codex-oauth";
var apiPath = `/plugins/${packageName}/account`;
var modelsPath = `/plugins/${packageName}/models`;
var imageFilePath = `/plugins/${packageName}/image-file`;
var quotaPath = `/plugins/${packageName}/quota`;
var fastPath = `/plugins/${packageName}/fast`;
var quotaComponent = "codex-oauth-quota";

// src/host/quota.ts
var name = quotaComponent;
var inject = ["antonovCodex", "connection", "webServer"];
function apply(ctx) {
  const lifecycle = new AbortController();
  const provider = ctx.antonovCodex;
  ctx.effect(() => {
    const unregister = ctx.webServer.register({ kind: "exact", path: quotaPath, async handler(req, res) {
      const admission = ctx.connection.admit(req);
      if ("rejection" in admission) {
        res.writeHead(admission.rejection).end();
        return;
      }
      if (admission.peer.principal.kind !== "owner") {
        res.writeHead(403).end();
        return;
      }
      if (req.method !== "GET") {
        res.writeHead(405, { allow: "GET" }).end();
        return;
      }
      try {
        const result = await provider.readQuota(lifecycle.signal);
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(result));
      } catch {
        res.writeHead(503).end();
      }
    } });
    return () => {
      unregister();
      lifecycle.abort();
      provider.clearQuota();
    };
  });
}
export {
  apply,
  inject,
  name
};
