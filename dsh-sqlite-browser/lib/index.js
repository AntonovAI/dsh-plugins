// src/host/route.ts
import { isIP } from "node:net";

// src/shared/contract.ts
var API_PATH = "/api/sqlite-browser/v1";
var NEW_COLUMN_TYPES = ["TEXT", "INTEGER", "REAL"];
var RECENT_LIMIT = 20;
var isDataWrite = (action) => ["createTable", "dropTable", "insert", "update", "delete"].includes(action);
var isWellFormedText = (v) => typeof v === "string" && v.isWellFormed();
var str = (v, max = 4096) => isWellFormedText(v) && v.length > 0 && v.length <= max;
var absolutePath = (v) => str(v) && v.startsWith("/") && !v.includes("\0");
var isSQLiteCompanionName = (name2) => /-(?:journal|wal|shm)$/i.test(name2);
function databaseFileName(value) {
  if (!str(value, 255) || !value.trim() || /[\/\\\p{Cc}]|[. ]$/u.test(value)) return;
  const name2 = value.lastIndexOf(".") > 0 ? value : `${value}.sqlite`;
  if (!isSQLiteCompanionName(name2) && new TextEncoder().encode(name2).length <= 255) return name2;
}
var isFolderIdentity = (value) => typeof value === "string" && value.length <= 64 && /^\d+:\d+(?![\s\S])/.test(value);
var obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var keys = (v, allowed) => Object.keys(v).every((k) => allowed.includes(k));
function isScalar(v) {
  if (!obj(v)) return false;
  if (v.type === "null") return keys(v, ["type"]);
  if (v.type === "text") return keys(v, ["type", "value"]) && isWellFormedText(v.value);
  if (v.type === "integer") return keys(v, ["type", "value"]) && typeof v.value === "string" && /^-?(0|[1-9][0-9]*)$/.test(v.value) && v.value.length <= 20 && BigInt(v.value) >= -(2n ** 63n) && BigInt(v.value) < 2n ** 63n;
  if (v.type === "real") return keys(v, ["type", "value"]) && typeof v.value === "number" && Number.isFinite(v.value);
  return false;
}
var asciiFold = (name2) => name2.replace(/[A-Z]/g, (c) => c.toLowerCase());
function newName(value) {
  if (!isWellFormedText(value)) return;
  const name2 = value.trim();
  if (name2.length && [...name2].length <= 64 && !new RegExp("\\p{Cc}", "u").test(value)) return name2;
}
function validColumns(columns) {
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 16) return false;
  const names = /* @__PURE__ */ new Set(["id"]);
  for (const column of columns) {
    if (!obj(column) || !keys(column, ["name", "type"]) || !NEW_COLUMN_TYPES.includes(column.type)) return false;
    const name2 = newName(column.name);
    if (!name2 || names.has(asciiFold(name2))) return false;
    names.add(asciiFold(name2));
  }
  return true;
}
function validFields(values) {
  if (!Array.isArray(values) || values.length > 256) return false;
  const names = /* @__PURE__ */ new Set();
  for (const field of values) {
    if (!obj(field) || !keys(field, ["column", "value"]) || !str(field.column) || field.column.includes("\0") || !isScalar(field.value)) return false;
    const name2 = asciiFold(field.column);
    if (names.has(name2)) return false;
    names.add(name2);
  }
  return true;
}
var validKey = (key) => Array.isArray(key) && key.length > 0 && key.length <= 128 && Array.from(key).every(isScalar);
var isSchemaVersion = (v) => typeof v === "string" && v.length <= 11 && /^(?:0|-?[1-9][0-9]*)(?![\s\S])/.test(v) && Number(v) >= -2147483648 && Number(v) <= 2147483647;
var validRevision = (v) => typeof v === "string" && v.length === 64 && /^[0-9a-f]+$/.test(v);
function isRequest(value) {
  if (!obj(value)) return false;
  const v = value;
  if (v.action === "status") return keys(v, ["action"]);
  if (v.action === "open") return keys(v, ["action", "path"]) && str(v.path);
  if (v.action === "listFolders") return keys(v, ["action", "path"]) && (v.path === void 0 || absolutePath(v.path));
  if (v.action === "create") return keys(v, ["action", "directory", "name", "folderIdentity"]) && absolutePath(v.directory) && !!databaseFileName(v.name) && isFolderIdentity(v.folderIdentity);
  if (v.action === "checkRecent") return keys(v, ["action", "paths"]) && Array.isArray(v.paths) && v.paths.length <= RECENT_LIMIT && v.paths.every(absolutePath);
  if (!str(v.dbId, 128)) return false;
  if (["enableWrite", "close", "schema"].includes(v.action)) return keys(v, ["action", "dbId"]);
  if (v.action === "search") return keys(v, ["action", "dbId", "query"]) && str(v.query, 400) && [...v.query].length <= 200;
  if (!str(v.table)) return false;
  if (v.action === "createTable") {
    const name2 = newName(v.table);
    return keys(v, ["action", "dbId", "table", "columns"]) && !!name2 && !asciiFold(name2).startsWith("sqlite_") && validColumns(v.columns);
  }
  if (v.action === "prepareDropTable") return keys(v, ["action", "dbId", "table"]) && !v.table.includes("\0");
  if (v.action === "dropTable") return keys(v, ["action", "dbId", "table", "schemaVersion"]) && !v.table.includes("\0") && isSchemaVersion(v.schemaVersion);
  if (v.action === "insert") return keys(v, ["action", "dbId", "table", "schemaVersion", "values"]) && !v.table.includes("\0") && isSchemaVersion(v.schemaVersion) && validFields(v.values);
  if (v.action === "update" || v.action === "delete") {
    if (v.table.includes("\0") || !validRevision(v.revision) || !validKey(v.key) || v.key.some((k) => k.type === "null")) return false;
    return v.action === "delete" ? keys(v, ["action", "dbId", "table", "key", "revision"]) : keys(v, ["action", "dbId", "table", "key", "revision", "values"]) && validFields(v.values) && v.values.length > 0;
  }
  if (v.action === "row") return keys(v, ["action", "dbId", "table", "key"]) && validKey(v.key);
  if (v.action === "page") return keys(v, ["action", "dbId", "table", "page", "sort", "filter"]) && Number.isSafeInteger(v.page) && v.page >= 1 && v.page <= 1e7 && (v.sort === void 0 || obj(v.sort) && keys(v.sort, ["column", "direction"]) && str(v.sort.column) && ["asc", "desc"].includes(v.sort.direction)) && (v.filter === void 0 || obj(v.filter) && keys(v.filter, ["column", "query"]) && str(v.filter.column) && isWellFormedText(v.filter.query) && v.filter.query.length <= 4096);
  return false;
}

// src/host/worker-client.ts
import { Worker } from "node:worker_threads";
var WorkerError = class extends Error {
  code;
  constructor(code) {
    super(code);
    this.code = code;
  }
};
function createWorkerClient(policy, getWorkspaces = () => []) {
  let worker, closed = false, next = 0;
  const pending = /* @__PURE__ */ new Map();
  const usesPublicationGate = (action) => action === "create" || isDataWrite(action);
  function uncertainty(p) {
    if (!p.mutation) return "unavailable";
    if (usesPublicationGate(p.action)) return Atomics.load(p.gate, 0) === 2 ? "outcome-unknown" : "unavailable";
    return Atomics.load(p.gate, 1) === 1 ? "outcome-unknown" : "unavailable";
  }
  function fail() {
    for (const p of pending.values()) {
      Atomics.compareExchange(p.gate, 1, 0, 2);
      if (usesPublicationGate(p.action)) Atomics.compareExchange(p.gate, 0, 0, 1);
      p.cleanup();
      p.reject(new WorkerError(uncertainty(p)));
    }
    pending.clear();
    worker = void 0;
  }
  function start() {
    if (worker) return worker;
    const w = new Worker(new URL("./worker.js", import.meta.url), { workerData: { policy } });
    worker = w;
    w.on("message", ({ id, value, error }) => {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      p.cleanup();
      error ? p.reject(new WorkerError(error)) : p.resolve(value);
    });
    w.on("error", () => {
      if (worker === w) fail();
    });
    w.on("exit", () => {
      if (worker === w) fail();
    });
    return w;
  }
  function dispatch(request, signal) {
    const mutation = !["status", "schema", "page", "row", "search", "checkRecent", "listFolders", "prepareDropTable"].includes(request.action);
    if (closed || signal?.aborted) return Promise.reject(new WorkerError(!closed && !mutation ? "cancelled" : "unavailable"));
    return new Promise((resolve, reject) => {
      const id = ++next, gate = new Int32Array(new SharedArrayBuffer(12));
      const p = { resolve, reject, cleanup: () => signal?.removeEventListener("abort", abort), gate, mutation, action: request.action };
      const abort = () => {
        Atomics.store(gate, 2, 1);
        Atomics.compareExchange(gate, 1, 0, 2);
        if (usesPublicationGate(request.action)) Atomics.compareExchange(gate, 0, 0, 1);
        worker?.postMessage({ id, cancel: true });
        pending.delete(id);
        p.cleanup();
        reject(new WorkerError(mutation ? uncertainty(p) : "cancelled"));
      };
      signal?.addEventListener("abort", abort, { once: true });
      pending.set(id, p);
      try {
        start().postMessage({ id, request, workspaces: getWorkspaces(), gate: gate.buffer });
      } catch {
        pending.delete(id);
        p.cleanup();
        reject(new WorkerError("unavailable"));
      }
    });
  }
  async function dispose() {
    if (closed) return;
    closed = true;
    const w = worker;
    fail();
    if (w) await w.terminate();
  }
  return { dispatch, dispose };
}

// src/host/route.ts
function supported(f) {
  const bound = typeof f.host === "string" && isIP(f.host) === 4 && Number.isInteger(f.port) && f.port > 0 && f.port <= 65535;
  if (!bound) return false;
  if (f.platform === "darwin" && f.profile === "desktop") return f.host.split(".")[0] === "127" && f.allowsRemoteAuthorities === false;
  return f.platform === "linux" && f.profile === "web" && f.host === "127.0.0.1" && typeof f.allowsRemoteAuthorities === "boolean";
}
var json = (value, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store" } });
var TooLarge = class extends Error {
};
async function parse(request) {
  const max = 1024 * 1024;
  const len = request.headers.get("content-length");
  if (len !== null && /^\d+$/.test(len) && Number(len) > max) throw new TooLarge();
  if (!request.body) throw new Error();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (; ; ) {
      request.signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        void reader.cancel().catch(() => {
        });
        throw new TooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
}
function registerRoute(ctx, dispatch, admit) {
  if (!admit()) return async () => {
  };
  return ctx.connection.fetch.register({ path: API_PATH, methods: ["POST"], requestBody: "streaming", async fetch(request) {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return json({ ok: false, error: { code: "bad-request", message: "Expected JSON" } }, 415);
    let input;
    try {
      input = await parse(request);
      if (!isRequest(input)) throw new Error();
    } catch (e) {
      return json({ ok: false, error: { code: e instanceof TooLarge ? "too-large" : "bad-request", message: "Invalid request" } }, e instanceof TooLarge ? 413 : 400);
    }
    try {
      request.signal.throwIfAborted();
      return json({ ok: true, value: await dispatch(input, request.signal) });
    } catch (e) {
      const code = e instanceof WorkerError ? e.code : "unavailable";
      return json({ ok: false, error: { code, message: "Database operation failed" } }, code === "unavailable" ? 503 : 400);
    }
  } });
}

// src/host/index.ts
import { realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
function linuxBoundary(anchor) {
  try {
    const install = realpathSync(anchor);
    const pkg = dirname(install), scope = dirname(pkg), modules = dirname(scope);
    if (install !== join(pkg, "package.json") || pkg !== join(scope, "dsh") || scope !== join(modules, "@deepseek-ai") || !modules.endsWith("/node_modules")) return;
    return modules;
  } catch {
    return;
  }
}
function appBoundary(anchor) {
  try {
    const executable = realpathSync(process.execPath), install = realpathSync(anchor);
    let p = dirname(executable);
    while (p !== dirname(p) && !p.endsWith(".app")) p = dirname(p);
    if (!p.endsWith(".app") || !executable.startsWith(join(p, "Contents", "MacOS") + "/")) return;
    const resources = join(p, "Contents", "Resources"), rel = relative(resources, install);
    if (rel === ".." || rel.startsWith("../") || isAbsolute(rel)) return;
    return p;
  } catch {
    return;
  }
}
var name = "sqlite-browser";
var inject = ["connection", "webServer", "profileContext", "workspaceRegistry"];
function apply(ctx) {
  const profile = ctx.profileContext;
  const appRoot = process.platform === "linux" ? linuxBoundary(profile?.installAnchor) : appBoundary(profile?.installAnchor);
  const factsValid = appRoot && [profile.home, profile.dir, profile.installAnchor].every((v) => typeof v === "string" && isAbsolute(v));
  const worker = createWorkerClient(factsValid ? { home: profile.home, dir: profile.dir, installAnchor: profile.installAnchor, appRoot, workspaces: [] } : void 0, () => ctx.workspaceRegistry.list().map((w) => w.path));
  ctx.effect(() => () => worker.dispose());
  ctx.effect(() => {
    let closed = false;
    let unregister;
    const register = () => {
      if (!closed) unregister = registerRoute(ctx, worker.dispatch, () => Boolean(factsValid) && supported({ platform: process.platform, profile: ctx.profileContext?.name, host: ctx.webServer?.host, port: ctx.webServer?.port, allowsRemoteAuthorities: ctx.connection?.allowsRemoteAuthorities }));
    };
    const ready = ctx.get("appReady");
    const cancel = ready ? ready.onReady(register) : (register(), () => {
    });
    return async () => {
      closed = true;
      cancel();
      await unregister?.();
    };
  });
}
export {
  apply,
  createWorkerClient,
  inject,
  name,
  registerRoute,
  supported
};
