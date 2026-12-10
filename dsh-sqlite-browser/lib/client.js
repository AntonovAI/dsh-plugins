window.__ModuleLoader__.load({id:'dsh-sqlite-browser',factory:require=>{var module={exports:{}};var exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react3 = require("react");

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
  if (name2.length && [...name2].length <= 64 && !/\p{Cc}/u.test(value)) return name2;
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
var validKey = (key2) => Array.isArray(key2) && key2.length > 0 && key2.length <= 128 && Array.from(key2).every(isScalar);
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

// src/client/recent.ts
var key = "dsh.sqlite-browser.recent.v1";
var recentStorage = {
  load: () => JSON.parse(localStorage.getItem(key) ?? "[]"),
  save: (paths) => localStorage.setItem(key, JSON.stringify(paths))
};
function recentPaths(value) {
  return Array.isArray(value) ? [...new Set(value.filter(absolutePath))].slice(0, RECENT_LIMIT) : [];
}

// src/client/api.ts
var ApiError = class extends Error {
  code;
  constructor(code, message2 = code) {
    super(message2);
    this.code = code;
  }
};
async function call(request, signal) {
  if (!isRequest(request)) throw new ApiError("bad-request");
  const base = new URL(document.baseURI);
  if (!(base.protocol === "dsh-app:" && base.hostname === "app") && base.protocol !== "http:" && base.protocol !== "https:") throw new ApiError("unsupported");
  const response = await fetch(new URL(API_PATH, base), { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal });
  if (response.status === 401 || response.status === 403) throw new ApiError("denied");
  if (!response.headers.get("content-type")?.includes("application/json")) throw new ApiError("unavailable");
  const data = await response.json();
  if (data?.ok === false && typeof data.error?.code === "string") throw new ApiError(data.error.code);
  if (!response.ok || data?.ok !== true || !Object.hasOwn(data, "value")) throw new ApiError("unavailable");
  return data.value;
}

// src/client/fields.ts
function isBlobColumn(column) {
  return asciiFold(column.declaredType.trim()) === "blob";
}
function draftFields(columns, cells) {
  return columns.map((col, i) => {
    const original = cells?.[i];
    const locked = col.generated || isBlobColumn(col) || !!cells && (!!col.pkOrder || !original || !isScalar(original));
    const mode = locked ? "locked" : original && isScalar(original) ? original.type : "default";
    return { column: col.name, mode, input: original && "value" in original ? String(original.value) : "", ...original ? { original } : {} };
  });
}
function fieldValues(fields) {
  const values = [];
  for (const field of fields) {
    const { mode, input, original, column } = field;
    if (mode === "locked" || mode === "default") continue;
    const value = mode === "null" ? { type: mode } : mode === "real" ? { type: mode, value: /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(input) ? Number(input) : NaN } : { type: mode, value: input };
    if (!isScalar(value)) return;
    if (original && isScalar(original) && JSON.stringify(original) === JSON.stringify(value)) continue;
    values.push({ column, value });
  }
  return values;
}

// src/client/state.ts
var codeOf = (e) => e instanceof ApiError ? e.code : "unavailable";
var confirmDatabase = (value) => !!value && typeof value === "object" && "id" in value && typeof value.id === "string" && "path" in value && typeof value.path === "string" && "mode" in value && (value.mode === "ro" || value.mode === "rw") && "canEnableWrite" in value && typeof value.canEnableWrite === "boolean";
var knownFailure = /* @__PURE__ */ new Set(["bad-request", "too-large", "denied", "not-found", "not-sqlite", "exists", "file-changed", "read-only", "stale-db", "unsupported", "conflict", "busy", "constraint", "cancelled", "table-referenced"]);
var matchingTable = (table, name2) => table?.name === name2 && Array.isArray(table.columns);
var validPage = (value, name2) => matchingTable(value?.table, name2) && isSchemaVersion(value.schemaVersion) && Array.isArray(value.rows) && typeof value.hasNext === "boolean" && value.rows.every((row) => row.cells?.length === value.table.columns.length);
var rowWritable = (row) => !!row.key?.length && row.key.every((k) => k.type !== "null") && !!row.revision;
function createPageState(call2, recentStorage2) {
  let paths = [];
  try {
    paths = recentPaths(recentStorage2?.load());
  } catch {
  }
  let s = { db: null, tables: null, table: null, tab: "data", page: 1, pageData: null, phase: "initial", catalogLoading: false, pageLoading: false, rowLoading: false, refreshing: false, problem: null, pageError: null, rowError: null, search: null, query: "", dialog: null, dialogError: null, busy: false, uncertain: null, success: null, uncertainPath: null, abandonedPath: null, recoveryAvailable: false, emptyAction: null, recent: paths.map((path) => ({ path, available: null })), recentLoading: false, recentError: null };
  const listeners = /* @__PURE__ */ new Set();
  const reads = /* @__PURE__ */ new Map();
  let disposed = false;
  let recoveryDraft = null;
  function set(patch) {
    if (disposed) return;
    s = { ...s, ...patch };
    s.emptyAction = s.tables?.length === 0 && s.db && s.db.dataSupported !== false ? s.db.mode === "rw" ? "addTable" : "enableWrite" : null;
    listeners.forEach((fn) => fn());
  }
  function abort(...keys2) {
    for (const key2 of keys2) {
      reads.get(key2)?.abort();
      reads.delete(key2);
    }
  }
  function read(key2) {
    abort(key2);
    const ac = new AbortController();
    reads.set(key2, ac);
    return {
      signal: ac.signal,
      current: () => !disposed && reads.get(key2) === ac && !ac.signal.aborted,
      end: () => {
        if (reads.get(key2) === ac) reads.delete(key2);
      }
    };
  }
  function saveRecent(paths2, available) {
    abort("recent");
    const next = recentPaths(paths2);
    const statuses = new Map(s.recent.map((entry) => [entry.path, entry.available]));
    set({ recent: next.map((path) => ({ path, available: path === available ? true : statuses.get(path) ?? null })), recentLoading: false });
    try {
      recentStorage2?.save(next);
    } catch {
    }
  }
  function removeRecent(path) {
    if (!disposed && !s.db) saveRecent(s.recent.filter((entry) => entry.path !== path).map((entry) => entry.path));
  }
  async function refreshRecent() {
    if (disposed || s.db) return;
    const paths2 = s.recent.map((entry) => entry.path), req = read("recent");
    set({ recentLoading: paths2.length > 0, recentError: null });
    try {
      if (!paths2.length) return;
      const entries = await call2({ action: "checkRecent", paths: paths2 }, req.signal);
      if (!req.current()) return;
      if (!Array.isArray(entries) || entries.length !== paths2.length || !entries.every((entry, i) => entry?.path === paths2[i] && typeof entry.available === "boolean")) throw new ApiError("unavailable");
      set({ recent: entries });
    } catch (e) {
      if (req.current()) set({ recentError: codeOf(e) });
    } finally {
      if (req.current()) set({ recentLoading: false });
      req.end();
    }
  }
  async function browseFolder(path) {
    if (blocked() || s.dialog?.kind !== "create" || s.uncertain) return;
    const req = read("folder");
    set({ dialog: { ...s.dialog, loading: true, error: null }, dialogError: null });
    try {
      const folder = await call2({ action: "listFolders", ...path === void 0 ? {} : { path } }, req.signal);
      if (!req.current() || s.dialog?.kind !== "create") return;
      if (!absolutePath(folder?.path) || folder.parent !== null && !absolutePath(folder.parent) || !Array.isArray(folder.folders) || !folder.folders.every((x) => absolutePath(x?.path) && typeof x.name === "string") || folder.folderIdentity !== null && !isFolderIdentity(folder.folderIdentity)) throw new ApiError("unavailable");
      set({ dialog: { ...s.dialog, folder, loading: false } });
    } catch (e) {
      if (req.current() && s.dialog?.kind === "create") set({ dialog: { ...s.dialog, loading: false, error: codeOf(e) } });
    } finally {
      req.end();
    }
  }
  function startCreate() {
    if (blocked() || s.dialog || s.uncertain) return;
    const source = s.db?.path ?? s.recent.find((entry) => entry.available === true)?.path;
    show({ kind: "create", name: "", folder: null, loading: false, error: null });
    void browseFolder(source ? source.slice(0, source.lastIndexOf("/")) || "/" : void 0);
  }
  async function loadPage() {
    const { db, table, page, sort, filter, tab } = s;
    abort("page", "row");
    set({ pageData: null, pageError: null, pageLoading: false, rowLoading: false, rowError: null });
    if (!db || !table || tab !== "data" || db.dataSupported === false) return true;
    const req = read("page");
    set({ pageLoading: true });
    try {
      const pageData = await call2({ action: "page", dbId: db.id, table, page, ...sort ? { sort } : {}, ...filter ? { filter } : {} }, req.signal);
      if (!req.current()) return false;
      if (!validPage(pageData, table)) throw new ApiError("unavailable");
      set({ pageData, pageLoading: false });
      return true;
    } catch (e) {
      if (req.current()) set({ pageLoading: false, pageError: codeOf(e) });
      return false;
    } finally {
      req.end();
    }
  }
  async function loadCatalog(prefer, neighbors = []) {
    const db = s.db;
    if (!db) return true;
    const req = read("catalog");
    set({ catalogLoading: true, problem: null, pageData: null });
    try {
      const tables = await call2({ action: "schema", dbId: db.id }, req.signal);
      if (!req.current()) return false;
      if (!Array.isArray(tables)) throw new ApiError("unavailable");
      const table = [prefer, ...neighbors, s.table, tables[0]?.name].find((name2) => tables.some((t) => t.name === name2)) ?? null;
      const columns = tables.find((t) => t.name === table)?.columns;
      const sort = s.sort && columns?.some((c) => c.name === s.sort?.column) ? s.sort : void 0;
      const filter = s.filter && columns?.some((c) => c.name === s.filter?.column) ? s.filter : void 0;
      const tab = db.dataSupported === false ? "schema" : prefer ? "data" : s.tab;
      const resets = table !== s.table || prefer !== void 0;
      set({ tables, table, tab, catalogLoading: false, ...resets ? { page: 1, sort: void 0, filter: void 0 } : { sort, filter } });
      return await loadPage();
    } catch (e) {
      if (req.current()) set({ catalogLoading: false, problem: codeOf(e) });
      return false;
    } finally {
      req.end();
    }
  }
  function adopt(db) {
    if (s.db?.id === db?.id) {
      set({ db });
      return;
    }
    abort("catalog", "page", "row", "search", "recent", "folder");
    set({ recentLoading: false, db, tables: null, table: null, tab: db?.dataSupported === false ? "schema" : "data", sort: void 0, filter: void 0, page: 1, pageData: null, search: null, query: "", pageError: null, rowError: null, problem: null, catalogLoading: false, pageLoading: false, rowLoading: false, ...s.uncertain ? {} : { dialog: null, dialogError: null } });
  }
  async function start() {
    if (disposed || s.phase === "loading" || s.phase === "ready") return;
    const req = read("refresh");
    set({ phase: "loading", problem: null });
    try {
      const db = await call2({ action: "status" }, req.signal);
      if (db !== null && !confirmDatabase(db)) throw new ApiError("unavailable");
      if (!req.current()) return;
      adopt(db);
      set({ phase: "ready" });
      if (db) await loadCatalog();
      else await refreshRecent();
    } catch (e) {
      if (req.current()) set({ phase: "error", problem: codeOf(e) });
    } finally {
      req.end();
    }
  }
  function stopSearch() {
    abort("search", "row");
    set({ search: null, rowLoading: false, rowError: null });
  }
  const blocked = () => disposed || s.busy || s.refreshing;
  async function select(table) {
    if (blocked() || !s.tables?.some((t) => t.name === table)) return;
    stopSearch();
    if (s.table !== table) set({ table, page: 1, sort: void 0, filter: void 0, pageData: null });
    await loadPage();
  }
  async function browse(patch) {
    if (blocked() || !s.table) return;
    set({ ...patch, pageData: null });
    await loadPage();
  }
  async function search(query) {
    if (blocked() || !s.db || s.db.dataSupported === false) return;
    abort("row");
    const req = read("search");
    set({ query, search: { kind: "loading" }, rowError: null, rowLoading: false });
    try {
      const input = { action: "search", dbId: s.db.id, query };
      if (!isRequest(input)) throw new ApiError("invalid-search");
      const result = await call2(input, req.signal);
      if (req.current()) set({ search: { kind: "ready", ...result } });
    } catch (e) {
      if (req.current()) set({ search: codeOf(e) === "cancelled" ? null : { kind: "error", code: codeOf(e) } });
    } finally {
      req.end();
    }
  }
  const canInsert = () => !blocked() && !s.uncertain && !s.dialog && s.db?.mode === "rw" && s.db.dataSupported !== false && s.tab === "data" && !s.search && !s.catalogLoading && !s.pageLoading && !!s.pageData && s.pageData.table.name === s.table && s.pageData.table.kind === "table" && isSchemaVersion(s.pageData.schemaVersion);
  function startInsert() {
    const page = s.pageData;
    if (!page || !canInsert()) return;
    const { table: info, schemaVersion } = page;
    show({ kind: "insert", table: info.name, info, schemaVersion, fields: draftFields(info.columns) });
  }
  function show(dialog) {
    if (!blocked() && !s.dialog) {
      abort("row");
      set({ dialog, dialogError: null, rowError: null, rowLoading: false });
    }
  }
  function change(dialog) {
    if (!blocked() && s.dialog?.kind === dialog.kind) set({ dialog, dialogError: s.dialogError === "conflict" || s.dialogError === "outcome-unknown" ? s.dialogError : null });
  }
  function dismiss() {
    if (blocked()) return;
    if (s.dialog?.kind === "recover" && recoveryDraft) {
      set(recoveryDraft);
      recoveryDraft = null;
    } else {
      abort("folder");
      set({ dialog: null, dialogError: null });
    }
  }
  async function inspect(table, key2, kind) {
    if (blocked() || s.dialog || !s.db || s.db.dataSupported === false) return;
    const req = read("row");
    set({ rowLoading: true, rowError: null });
    try {
      const row = await call2({ action: "row", dbId: s.db.id, table, key: key2 }, req.signal);
      if (!req.current()) return;
      const info = row?.table;
      if (!matchingTable(info, table) || row.cells?.length !== info.columns.length) throw new ApiError("unavailable");
      if (kind !== "detail" && (info.kind !== "table" || !rowWritable(row) || row.key?.length !== info.columns.filter((c) => c.pkOrder > 0).length)) {
        set({ rowLoading: false, rowError: "unsafe-row" });
        return;
      }
      set({ rowLoading: false, dialog: kind === "edit" ? { kind, table, info, row, fields: draftFields(info.columns, row.cells) } : { kind, table, info, row }, dialogError: null });
    } catch (e) {
      if (req.current()) set({ rowLoading: false, rowError: codeOf(e) === "cancelled" ? null : codeOf(e) === "too-large" ? "row-too-large" : codeOf(e) });
    } finally {
      req.end();
    }
  }
  async function startDropTable(table) {
    const db = s.db;
    if (blocked() || s.dialog || s.uncertain || db?.mode !== "rw" || db.dataSupported === false || s.table !== table || !s.tables?.some((t) => t.name === table && t.kind === "table")) return;
    const req = read("row");
    set({ rowLoading: true, rowError: null });
    try {
      const value = await call2({ action: "prepareDropTable", dbId: db.id, table }, req.signal);
      if (!req.current()) return;
      if (!matchingTable(value?.table, table) || value.table.kind !== "table" || !isSchemaVersion(value.schemaVersion)) throw new ApiError("unavailable");
      set({ rowLoading: false, dialog: { kind: "dropTable", dbId: db.id, path: db.path, table, schemaVersion: value.schemaVersion }, dialogError: null });
    } catch (e) {
      if (req.current()) set({ rowLoading: false, rowError: codeOf(e) });
    } finally {
      req.end();
    }
  }
  function dropNeighbors(table) {
    const names = s.tables?.map((t) => t.name) ?? [], i = names.indexOf(table);
    return i < 0 ? [] : [...names.slice(i + 1), ...names.slice(0, i).reverse()];
  }
  async function openHit(hit) {
    if (hit.key) await inspect(hit.table, hit.key, "detail");
    else await select(hit.table);
  }
  async function refresh() {
    if (blocked()) return;
    const req = read("refresh");
    abort("catalog", "page", "row", "search");
    const uncertain = s.uncertain;
    const neighbors = uncertain?.action === "dropTable" ? dropNeighbors(uncertain.table) : [];
    set({ refreshing: true, pageData: null, problem: null, search: null, rowError: null, rowLoading: false, pageLoading: false, catalogLoading: false });
    try {
      const db = await call2({ action: "status" }, req.signal);
      if (db !== null && !confirmDatabase(db)) throw new ApiError("unavailable");
      if (!req.current()) return;
      adopt(db);
      set({ phase: "ready" });
      if (uncertain && isDataWrite(uncertain.action)) {
        if (!db || !("dbId" in uncertain) || db.id !== uncertain.dbId) throw new ApiError("readback-reopen");
        const tables = await call2({ action: "schema", dbId: db.id }, req.signal);
        if (!req.current()) return;
        if (!Array.isArray(tables)) throw new ApiError("unavailable");
        if (uncertain.action === "insert" || uncertain.action === "update" || uncertain.action === "delete") {
          const page = await call2({ action: "page", dbId: db.id, table: uncertain.table, page: 1 }, req.signal);
          if (!validPage(page, uncertain.table)) throw new ApiError("unavailable");
          if (!req.current()) return;
          if (uncertain.action !== "insert") {
            try {
              await call2({ action: "row", dbId: db.id, table: uncertain.table, key: uncertain.key }, req.signal);
            } catch (e) {
              if (codeOf(e) !== "not-found") throw e;
            }
          }
        }
        if (!req.current()) return;
        set({ tables });
      }
      if (!await loadCatalog(void 0, uncertain?.action === "dropTable" && !s.tables?.some((t) => t.name === uncertain.table) ? neighbors : []) || !req.current()) return;
      set({ uncertain: null, uncertainPath: null, recoveryAvailable: false });
      if (!db) await refreshRecent();
    } catch (e) {
      if (req.current()) set({ problem: codeOf(e) });
    } finally {
      if (req.current()) set({ refreshing: false, recoveryAvailable: !!s.uncertain });
      req.end();
    }
  }
  async function mutate(request, fromDialog) {
    if (blocked() || s.uncertain) return;
    if (!isRequest(request)) {
      set(fromDialog ? { dialogError: "bad-request" } : { problem: "bad-request" });
      return;
    }
    if (isDataWrite(request.action) && (!s.db || s.db.mode !== "rw" || s.db.dataSupported === false)) return;
    if (request.action === "enableWrite" && (!s.db?.canEnableWrite || s.db.dataSupported === false)) return;
    const neighbors = request.action === "dropTable" ? dropNeighbors(request.table) : [];
    const originalPath = request.action === "create" ? `${request.directory === "/" ? "" : request.directory}/${databaseFileName(request.name)}` : "path" in request ? request.path : s.db?.path ?? null;
    set({ busy: true, dialogError: null, problem: null, success: null });
    abort("row");
    set({ rowLoading: false });
    try {
      const value = await call2(request);
      if (disposed || "dbId" in request && s.db?.id !== request.dbId) return;
      if (request.action === "open" || request.action === "create" || request.action === "enableWrite") {
        if (!confirmDatabase(value)) throw new ApiError("unavailable");
        adopt(value);
        if (request.action === "open" || request.action === "create") saveRecent([value.path, ...s.recent.map((entry) => entry.path)], value.path);
      } else if (request.action === "createTable") {
        if (!value || typeof value.name !== "string") throw new ApiError("unavailable");
      } else if (value !== null) throw new ApiError("unavailable");
      if (request.action === "close") adopt(null);
      set({ dialog: null, dialogError: null, phase: "ready", success: `success_${request.action}` });
      if (request.action === "createTable") {
        stopSearch();
        await loadCatalog(value.name);
      } else if (request.action === "dropTable") {
        stopSearch();
        set({ tables: null, table: null, pageData: null, filter: void 0, sort: void 0, page: 1 });
        await loadCatalog(void 0, neighbors);
      } else if (isDataWrite(request.action)) {
        stopSearch();
        await loadPage();
      } else if (request.action === "close") await refreshRecent();
      else await loadCatalog();
    } catch (e) {
      if (disposed || "dbId" in request && s.db?.id !== request.dbId) return;
      const code = codeOf(e);
      const report = knownFailure.has(code) ? code : "outcome-unknown";
      set({ ...!knownFailure.has(code) ? { uncertain: request, uncertainPath: originalPath, recoveryAvailable: false } : {}, ...fromDialog ? { dialogError: report } : { problem: report } });
    } finally {
      set({ busy: false });
    }
  }
  async function openRecent(path) {
    if (!s.db && !s.dialog && s.recent.some((entry) => entry.path === path)) await mutate({ action: "open", path }, false);
  }
  async function submit() {
    const { dialog: d, dialogError, db } = s;
    if (d?.kind === "recover") {
      abandonUncertain();
      return;
    }
    if (!d || blocked() || s.uncertain || dialogError === "outcome-unknown" || dialogError === "conflict") return;
    if (d.kind === "file") {
      if (!d.path.startsWith("/") || d.path.includes("\0")) {
        set({ dialogError: "absolute-path" });
        return;
      }
      return mutate({ action: d.action, path: d.path }, true);
    }
    if (d.kind === "create") {
      if (!d.loading && !d.error && d.folder?.folderIdentity && databaseFileName(d.name))
        return mutate({ action: "create", directory: d.folder.path, name: d.name, folderIdentity: d.folder.folderIdentity }, true);
      return;
    }
    if (!db) return;
    const dbId = db.id;
    if (d.kind === "enableWrite") return mutate({ action: "enableWrite", dbId }, true);
    if (d.kind === "dropTable") {
      if (d.dbId === dbId) return mutate({ action: "dropTable", dbId, table: d.table, schemaVersion: d.schemaVersion }, true);
      return;
    }
    if (d.kind === "table") return mutate({ action: "createTable", dbId, table: d.name, columns: d.columns }, true);
    if (d.kind === "detail") return;
    const { table } = d;
    if (d.kind === "delete") return mutate({ action: "delete", dbId, table, key: d.row.key, revision: d.row.revision }, true);
    if (d.kind !== "insert" && d.kind !== "edit") return;
    const values = fieldValues(d.fields);
    if (!values) {
      set({ dialogError: "invalid-value" });
      return;
    }
    if (d.kind === "insert") return mutate({ action: "insert", dbId, table, schemaVersion: d.schemaVersion, values }, true);
    if (!values.length) {
      set({ dialogError: "no-changes" });
      return;
    }
    return mutate({ action: "update", dbId, table, key: d.row.key, revision: d.row.revision, values }, true);
  }
  function abandonUncertain() {
    if (blocked() || !s.uncertain || !s.recoveryAvailable) return;
    recoveryDraft = null;
    set({ abandonedPath: s.uncertainPath, uncertain: null, uncertainPath: null, recoveryAvailable: false, dialog: null, dialogError: null });
    if (s.db) void loadCatalog();
  }
  function confirmRecovery() {
    if (blocked() || !s.uncertain || !s.recoveryAvailable || s.dialog?.kind === "recover") return;
    recoveryDraft = { dialog: s.dialog, dialogError: s.dialogError };
    set({ dialog: { kind: "recover" }, dialogError: null });
  }
  return {
    getSnapshot: () => s,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    start,
    select,
    browse,
    canInsert,
    startInsert,
    search,
    stopSearch,
    setQuery: (query) => set({ query }),
    show,
    change,
    dismiss,
    submit,
    inspect,
    openHit,
    refresh,
    confirmRecovery,
    openRecent,
    removeRecent,
    refreshRecent,
    startCreate,
    browseFolder,
    startDropTable,
    close: async () => {
      if (s.db) await mutate({ action: "close", dbId: s.db.id }, false);
    },
    dispose: () => {
      disposed = true;
      abort("catalog", "page", "row", "search", "refresh", "recent", "folder");
      listeners.clear();
    }
  };
}

// src/client/page.tsx
var import_react2 = require("react");

// src/client/dialogs.tsx
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var message = (t, code) => t(`error_${errorCodes.has(code) ? code : "unavailable"}`);
var errorCodes = new Set("bad-request too-large denied not-found not-sqlite exists file-changed read-only stale-db unsupported conflict busy constraint table-referenced outcome-unknown unavailable cancelled unsafe-row absolute-path invalid-value invalid-search no-changes readback-reopen required-unsupported row-too-large copy".split(" "));
function showCell(cell, t) {
  switch (cell.type) {
    case "null":
      return "NULL";
    case "blob":
      return `BLOB \xB7 ${cell.bytes} ${t("bytes")}`;
    case "truncated-text":
      return `${cell.preview}\u2026 (${t("truncated")})`;
    case "unsupported":
      return t("unsupportedValue");
    case "text":
    case "real":
    case "integer":
      return String(cell.value);
  }
}
function Modal({ title, dismiss, busy, children, t, origin, variant }) {
  const ref = (0, import_react.useRef)(null), id2 = (0, import_react.useId)();
  (0, import_react.useLayoutEffect)(() => {
    const el = ref.current;
    const previous = origin ?? document.activeElement;
    el.showModal();
    el.querySelector("[data-first]")?.focus();
    const root = el.closest(".sqlite-page");
    return () => {
      el.close();
      queueMicrotask(() => {
        if (!root?.isConnected || root.querySelector("dialog[open]")) return;
        if (previous instanceof HTMLElement && previous.isConnected && !previous.matches(":disabled")) previous.focus();
        else root.querySelector(".sqlite-heading h1")?.focus();
      });
    };
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dialog", { ref, className: `sqlite-modal${variant ? ` sqlite-modal-${variant}` : ""}`, "aria-labelledby": id2, onCancel: (e) => {
    e.preventDefault();
    if (!busy) dismiss();
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { id: id2, children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "sqlite-cross", disabled: busy, onClick: dismiss, "aria-label": t("dismiss"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { "aria-hidden": "true", width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.5 2.5 13.5 13.5m0-11-11 11" }) }) })
    ] }),
    children
  ] });
}
function FolderIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2 12.5V4a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" }) });
}
function DialogView({ state, d, t, origin }) {
  const s = state.getSnapshot(), changing = s.busy || s.refreshing;
  const update = state.change;
  const { kind } = d;
  const title = kind === "file" || kind === "create" ? kind === "file" ? "open" : "create" : kind === "table" ? "addTable" : kind === "recover" ? "recover" : kind === "enableWrite" ? "enableWrite" : kind === "insert" ? "addRow" : kind === "edit" ? "editRow" : kind === "delete" ? "deleteRow" : kind === "dropTable" ? "dropTableMenu" : "details";
  const commit = kind === "file" || kind === "create" ? kind === "file" ? "open" : "createDatabase" : kind === "table" ? "createTable" : kind === "recover" ? "recover" : kind === "enableWrite" ? "enableWrite" : kind === "delete" ? "deleteRow" : kind === "dropTable" ? "dropTable" : "save";
  const trouble = kind === "insert" && d.info.columns.some((c) => isBlobColumn(c) && !c.generated && c.notNull && !c.hasDefault) ? "required-unsupported" : null;
  const blocked = kind !== "recover" && (!!s.uncertain || s.dialogError === "conflict" || s.dialogError === "outcome-unknown" || !!trouble || kind === "create" && (d.loading || !!d.error || !d.folder?.folderIdentity || !databaseFileName(d.name)));
  function submit(e) {
    e.preventDefault();
    if (!blocked && !changing) void state.submit();
  }
  let content;
  if (kind === "file") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
    t("path"),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "data-first": true, required: true, spellCheck: false, value: d.path, onChange: (e) => update({ ...d, path: e.target.value }), placeholder: "/\u2026/database.sqlite" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: t("openHint") })
  ] });
  else if (kind === "create") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      t("databaseName"),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "data-first": true, required: true, spellCheck: false, value: d.name, onChange: (e) => update({ ...d, name: e.target.value }) })
    ] }),
    d.name && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: databaseFileName(d.name) ?? t("invalidDatabaseName") }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sqlite-destination", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("destination") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "sqlite-home", disabled: d.loading || !!s.uncertain, onClick: () => void state.browseFolder(), children: t("homeFolder") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "sqlite-folder-path", title: d.folder?.path, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("bdi", { children: d.folder?.path ?? "\u2014" }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sqlite-folders", role: "group", "aria-label": t("folders"), "aria-busy": d.loading, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", disabled: d.loading || !d.folder?.parent || !!s.uncertain, onClick: () => void state.browseFolder(d.folder?.parent ?? void 0), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\u2191" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("parentFolder") })
      ] }),
      d.folder && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-current": "location", disabled: d.loading || !!s.uncertain, onClick: () => void state.browseFolder(d.folder.path), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderIcon, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: d.folder.path.split("/").at(-1) || "/" })
      ] }),
      d.folder?.folders.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { className: "sqlite-folder-child", type: "button", disabled: d.loading || !!s.uncertain, onClick: () => void state.browseFolder(f.path), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderIcon, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: f.name })
      ] }, f.path))
    ] }),
    d.loading && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", children: t("loadingFolders") }),
    d.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, d.error) }),
    d.folder && !d.folder.folderIdentity && !d.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: t("folderNotWritable") }),
    d.folder?.partial && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", children: t("partialFolders") })
  ] });
  else if (kind === "recover") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("recoverHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "sqlite-raw", children: s.uncertainPath })
  ] });
  else if (kind === "enableWrite") content = /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("enableHint") });
  else if (kind === "table") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      t("tableName"),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "data-first": true, required: true, value: d.name, onChange: (e) => update({ ...d, name: e.target.value }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
      t("tableHint"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "id INTEGER PRIMARY KEY" })
    ] }),
    d.columns.map((col, i) => {
      const changeColumn = (v) => update({ ...d, columns: d.columns.map((old, j) => j === i ? v : old) });
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sqlite-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          t("fieldName"),
          " ",
          i + 1,
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { required: true, value: col.name, onChange: (e) => changeColumn({ ...col, name: e.target.value }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          t("type"),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: col.type, onChange: (e) => changeColumn({ ...col, type: e.target.value }), children: NEW_COLUMN_TYPES.map((type) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { children: type }, type)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: d.columns.length === 1, onClick: () => update({ ...d, columns: d.columns.filter((_c, j) => i !== j) }), "aria-label": `${t("removeField")} ${i + 1}`, children: "\u2212" })
      ] }, i);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: d.columns.length >= 16, onClick: () => update({ ...d, columns: [...d.columns, { name: "", type: "TEXT" }] }), children: t("addField") })
  ] });
  else if (kind === "dropTable") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: t("databaseName") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { className: "sqlite-raw", children: d.path }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: t("tableName") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { className: "sqlite-raw", children: d.table })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("dropTableHint") })
  ] });
  else if (kind === "delete") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("deleteHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: t("tableName") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: d.table }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: t("key") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", { children: d.info.columns.filter((c) => c.pkOrder > 0).sort((a, b) => a.pkOrder - b.pkOrder).map((col, i) => {
        const part = d.row.key[i];
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: col.name }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { className: "sqlite-raw", children: [
            part.type.toUpperCase(),
            " ",
            part.type === "text" ? JSON.stringify(part.value) : showCell(part, t)
          ] })
        ] }, col.name);
      }) }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("rules") })
  ] });
  else if (kind === "detail") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: d.table }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", { className: "sqlite-record", children: d.row.cells.map((cell, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: d.info.columns[i].name }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { className: "sqlite-raw", children: showCell(cell, t) })
    ] }, i)) })
  ] });
  else if (kind === "edit" || kind === "insert") content = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
      d.table,
      " \xB7 ",
      t("rules")
    ] }),
    d.fields.map((field, i) => {
      const col = d.info.columns.find((c) => c.name === field.column);
      const setField = (mode, input) => update({ ...d, fields: d.fields.map((f, j) => i === j ? { ...f, mode, input } : f) });
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sqlite-rowfield", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          field.column,
          col?.declaredType ? ` \xB7 ${col.declaredType}` : "",
          field.mode === "locked" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "sqlite-raw", children: [
            field.original ? showCell(field.original, t) : t("unsupportedValue"),
            " \xB7 ",
            t("locked")
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: field.mode, onChange: (e) => setField(e.target.value, field.input), children: [
            kind === "insert" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "default", children: t("defaultValue") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "null", children: "NULL" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "text", children: "TEXT" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "integer", children: "INTEGER" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "real", children: "REAL" })
          ] })
        ] }),
        field.mode === "text" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { "aria-label": field.column, spellCheck: false, value: field.input, onChange: (e) => setField(field.mode, e.target.value) }) : (field.mode === "integer" || field.mode === "real") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "aria-label": field.column, inputMode: field.mode === "real" ? "decimal" : "numeric", value: field.input, onChange: (e) => setField(field.mode, e.target.value) })
      ] }, field.column);
    })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Modal, { title: t(title), dismiss: state.dismiss, busy: changing, t, origin, variant: kind === "create" ? "compact" : kind === "detail" ? "detail" : void 0, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { onSubmit: submit, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sqlite-modal-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("fieldset", { disabled: changing, children: content }),
      (s.dialogError || trouble) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, s.dialogError || trouble) }),
      s.problem && !s.refreshing && (s.uncertain || s.dialogError === "conflict") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", children: message(t, s.problem) }),
      changing && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", children: t(s.busy ? "submitting" : "loading") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "data-first": kind !== "file" && kind !== "table" && kind !== "create" ? true : void 0, disabled: changing, onClick: state.dismiss, children: t(kind === "detail" ? "dismiss" : "cancel") }),
      kind !== "recover" && (s.uncertain || s.dialogError === "conflict") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: changing, onClick: () => void state.refresh(), children: t("refresh") }),
      kind !== "recover" && s.recoveryAvailable && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: changing, onClick: state.confirmRecovery, children: t("recover") }),
      kind !== "detail" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "sqlite-primary", disabled: changing || blocked, children: t(commit) })
    ] })
  ] }) });
}

// src/client/grid-scroll.ts
function inlineScrollDelta(cell, visible) {
  const width = visible.right - visible.left;
  if (width <= 0) return 0;
  if (cell.right - cell.left > width || cell.left < visible.left) return cell.left - visible.left;
  return Math.max(0, cell.right - visible.right);
}

// src/client/styles.css
var styles_default = ".sqlite-page { width:100%; height:100%; min-width:0; min-height:0; overflow:auto; scrollbar-gutter:stable; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); font-size:14px; line-height:1.6; container-type:inline-size; }\n.sqlite-content { box-sizing:content-box; max-width:960px; margin:0 auto; padding:0 clamp(24px, 4vw, 48px) 48px; }\n.sqlite-content.sqlite-wide { max-width:none; }\n.sqlite-heading { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px; padding-top:28px; margin-bottom:24px; }\n/* Structural clearance from the shell, not a visual theme token. */\n[data-platform='darwin'] .sqlite-heading { padding-top:calc(28px + var(--dsh-frame-top-clearance, 0px)); }\n.sqlite-heading h1 { flex:0 1 auto; min-width:0; max-width:100%; margin:0; font-size:20px; line-height:28px; font-weight:500; }\n.sqlite-headeractions { display:flex; align-items:center; flex-wrap:wrap; gap:16px; }\n.sqlite-page button,.sqlite-page input,.sqlite-page select,.sqlite-page textarea { font:inherit; font-size:13px; line-height:20px; min-width:0; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); border:1px solid var(--dsw-alias-border-l3); border-radius:8px; padding:5px 10px; }\n.sqlite-page input::placeholder,.sqlite-page textarea::placeholder { color:var(--dsw-alias-label-tertiary); }\n.sqlite-page button { cursor:pointer; }\n.sqlite-page button:hover:not(:disabled),.sqlite-page button[aria-pressed='true'],.sqlite-page button[aria-current='true'] { background:var(--dsw-alias-interactive-bg-hover); }\n.sqlite-page button:disabled,.sqlite-page input:disabled,.sqlite-page select:disabled { opacity:.5; cursor:default; }\n.sqlite-page :focus-visible { outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:2px; }\n.sqlite-page button.sqlite-primary { color:var(--dsw-alias-label-primary-foreground); background:var(--dsw-alias-button-primary-fill); border-color:transparent; }\n.sqlite-page button.sqlite-primary:hover:not(:disabled) { background:var(--dsw-alias-button-primary-hover); }\n.sqlite-page .sqlite-headeractions button { height:32px; font-size:13px; line-height:20px; padding:0 12px; border-radius:16px; white-space:nowrap; }\n.sqlite-page h2 { font-size:15px; line-height:22px; font-weight:500; margin:0; overflow-wrap:anywhere; }\n.sqlite-page p { margin:8px 0; overflow-wrap:anywhere; }\n.sqlite-muted,.sqlite-page small,.sqlite-path { color:var(--dsw-alias-label-secondary); }\n.sqlite-page .sqlite-error { color:var(--dsw-alias-state-error-primary); }\n.sqlite-empty { display:flex; flex-direction:column; align-items:center; gap:12px; text-align:center; color:var(--dsw-alias-label-secondary); padding:60px 12px 24px; }\n.sqlite-empty > span { display:grid; place-items:center; background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-tertiary); border-radius:24px; width:102px; height:94px; margin-bottom:6px; }\n.sqlite-empty p { margin:0; }\n.sqlite-tools { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }\n.sqlite-tools input { flex:1 1 160px; }\n.sqlite-tools select { max-width:min(100%, 220px); }\n.sqlite-filebar,.sqlite-search { margin-bottom:12px; }\n.sqlite-filebar { padding-bottom:12px; border-bottom:1px solid var(--dsw-alias-border-l3); }\n.sqlite-filename { flex:1 1 240px; overflow-wrap:anywhere; }\n.sqlite-filename span,.sqlite-pagecontrols { color:var(--dsw-alias-label-secondary); }\n.sqlite-path { margin:-5px 0 12px; }\n.sqlite-path summary { cursor:pointer; width:fit-content; }\n.sqlite-workspace { display:grid; grid-template-columns:minmax(0, 1fr) minmax(168px, 210px); gap:16px; margin-top:16px; }\n.sqlite-tables { display:flex; flex-direction:column; gap:8px; min-width:0; border-inline-start:1px solid var(--dsw-alias-border-l3); padding-inline-start:12px; }\n.sqlite-rail-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; }\n.sqlite-table-list { display:flex; flex-direction:column; gap:3px; max-height:56vh; overflow:auto; }\n.sqlite-page .sqlite-table-list button { border:0; text-align:start; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; }\n.sqlite-selecttable { display:none; }\n.sqlite-tablepane { min-width:0; }\n.sqlite-tablepane > *+* { margin-top:8px; }\n.sqlite-tablehead { justify-content:space-between; }\n.sqlite-pagecontrols { justify-content:flex-end; }\n.sqlite-pagecontrols span { margin-right:auto; }\n.sqlite-scroll { max-height:52vh; overflow:auto; border:1px solid var(--dsw-alias-border-l3); border-radius:8px; }\n.sqlite-scroll table { border-collapse:separate; border-spacing:0; font-size:13px; min-width:100%; text-align:start; }\n.sqlite-scroll th,.sqlite-scroll td { border-bottom:1px solid var(--dsw-alias-border-l3); border-right:1px solid var(--dsw-alias-border-l3); padding:4px 8px; text-align:start; }\n.sqlite-scroll thead { position:sticky; top:0; z-index:2; }\n.sqlite-scroll thead th,.sqlite-scroll tbody th { background:var(--dsw-alias-bg-layer-1); white-space:nowrap; font-weight:500; }\n.sqlite-scroll tr > :first-child { position:sticky; left:0; z-index:1; }\n.sqlite-scroll td:last-child,.sqlite-scroll th:last-child { border-right:0; }\n.sqlite-scroll tbody tr:last-child > * { border-bottom:0; }\n.sqlite-page .sqlite-sort { border:0; border-radius:4px; background:transparent; padding:1px 3px; white-space:nowrap; }\n.sqlite-gridcell { min-width:64px; max-width:240px; white-space:pre; text-overflow:ellipsis; overflow:hidden; cursor:cell; }\n.sqlite-gridcell[data-selected='true'] { background:var(--dsw-alias-interactive-bg-hover); outline:1px solid var(--dsw-alias-state-business-primary); outline-offset:-1px; }\n.sqlite-scroll .sqlite-actions-cell { position:sticky; inset-inline-end:0; z-index:1; width:1%; background:var(--dsw-alias-bg-base); border-inline-start:1px solid var(--dsw-alias-border-l3); }\n.sqlite-scroll thead .sqlite-actions-cell { background:var(--dsw-alias-bg-layer-1); }\n.sqlite-rowactions { display:flex; justify-content:flex-end; align-items:center; gap:3px; white-space:nowrap; }\n.sqlite-page .sqlite-rowactions button { display:grid; place-items:center; width:28px; height:28px; padding:0; border:0; }\n.sqlite-row-unavailable { min-width:28px; text-align:center; color:var(--dsw-alias-label-secondary); }\n@media (hover:hover) {\n  .sqlite-rowactions { opacity:0; }\n  tr:hover .sqlite-rowactions, tr:focus-within .sqlite-rowactions { opacity:1; }\n}\n.sqlite-results ul { list-style:none; padding:0; }\n.sqlite-results li { margin-bottom:8px; }\n.sqlite-page .sqlite-results li button { width:100%; display:grid; gap:4px; text-align:start; overflow-wrap:anywhere; }\n.sqlite-raw { white-space:pre-wrap; overflow-wrap:anywhere; user-select:text; }\n.sqlite-modal { box-sizing:border-box; width:min(var(--sqlite-modal-width, 440px), calc(100vw - 48px)); max-height:calc(100dvh - 48px); padding:0 0 24px; overflow:hidden; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); border:0; border-radius:var(--dsw-radius-panel,24px); box-shadow:var(--dsw-elevation-prominent); font-size:14px; line-height:22px; }\n.sqlite-modal-compact { --sqlite-modal-width:380px; }\n.sqlite-modal-detail { --sqlite-modal-width:800px; }\n.sqlite-modal[open] { display:flex; flex-direction:column; gap:20px; }\n.sqlite-modal::backdrop { inset:var(--dsh-frame-chrome-top,0px) 0 0; background:var(--dsw-alias-bg-mask-1); backdrop-filter:var(--dsw-mask-blur); }\n.sqlite-modal > header { display:flex; flex:none; align-items:center; justify-content:space-between; gap:8px; padding:22px 14px 0 24px; }\n.sqlite-modal h2 { font-size:16px; line-height:24px; }\n.sqlite-page .sqlite-cross { display:grid; place-items:center; flex:none; width:28px; height:28px; border:0; padding:0; border-radius:var(--dsw-radius-sm,6px); background:transparent; color:var(--dsw-alias-label-secondary); }\n.sqlite-modal form { display:flex; flex-direction:column; gap:20px; min-height:0; }\n.sqlite-modal-body { padding:0 24px; overflow:auto; min-width:0; min-height:0; }\n.sqlite-modal label,.sqlite-modal fieldset,.sqlite-rowfield { display:grid; gap:6px; min-width:0; }\n.sqlite-modal fieldset { border:0; padding:0; margin:0; gap:12px; }\n.sqlite-modal input,.sqlite-modal select,.sqlite-modal textarea { box-sizing:border-box; max-width:100%; }\n.sqlite-modal-compact input { height:44px; padding:7px 14px; border-radius:var(--dsw-radius-lg,12px); }\n.sqlite-modal textarea { resize:vertical; min-height:64px; }\n.sqlite-modal footer { display:flex; flex:none; flex-wrap:wrap; gap:8px; justify-content:flex-end; padding:0 24px; }\n.sqlite-page .sqlite-modal footer button { min-height:36px; padding:0 14px; border-radius:var(--dsw-radius-md,8px); font-size:14px; }\n.sqlite-modal dl { margin:0; }\n.sqlite-modal dt { color:var(--dsw-alias-label-secondary); }\n.sqlite-modal dd { margin:0 0 6px; }\n.sqlite-field { display:grid; gap:6px; grid-template-columns:minmax(0, 1fr) minmax(0, 100px) auto; align-items:end; }\n@media (max-width:767px) { .sqlite-content { padding-inline:20px; } }\n@container (max-width:640px) {\n  .sqlite-content { padding-inline:20px; }\n  .sqlite-workspace { grid-template-columns:minmax(0, 1fr); }\n  .sqlite-tables { order:-1; border:0; padding:0; flex-direction:row; align-items:center; flex-wrap:wrap; }\n  .sqlite-table-list { display:none; }\n  .sqlite-selecttable { display:grid; flex:1 1 120px; min-width:0; }\n}\n\n.sqlite-searchhint { flex-basis:100%; }\n\n.sqlite-page .sqlite-crumb { border:0; padding:0; font:inherit; background:transparent; color:var(--dsw-alias-label-secondary); }\n.sqlite-page .sqlite-crumb:hover:not(:disabled) { background:transparent; text-decoration:underline; }\n.sqlite-recent { list-style:none; padding:0; }\n.sqlite-recent li { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid var(--dsw-alias-border-l3); }\n.sqlite-page .sqlite-recent-open { display:grid; flex:1 1 200px; border:0; text-align:start; overflow-wrap:anywhere; }\n\n.sqlite-destination { display:flex; gap:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; }\n.sqlite-page .sqlite-home { border:0; padding:2px 6px; background:transparent; color:var(--dsw-alias-label-secondary); }\n.sqlite-folder-path { min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; direction:rtl; text-align:left; font-size:12px; color:var(--dsw-alias-label-secondary); }\n.sqlite-folders { box-sizing:border-box; height:162px; overflow:auto; border:1px solid var(--dsw-alias-border-l3); border-radius:var(--dsw-radius-md,8px); }\n.sqlite-page .sqlite-folders button { display:flex; align-items:center; gap:6px; height:32px; width:100%; padding:0 10px; text-align:start; border:0; background:transparent; }\n.sqlite-page .sqlite-folders button span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }\n.sqlite-page .sqlite-folders button svg { flex:none; color:var(--dsw-alias-label-secondary); }\n.sqlite-page .sqlite-folders button.sqlite-folder-child { padding-inline-start:26px; }\n.sqlite-page .sqlite-folders button[aria-current='location'] { background:var(--dsw-alias-interactive-bg-hover); }\n.sqlite-page .sqlite-folders button[aria-current='location'] svg { color:var(--dsw-alias-state-business-primary); }\n.sqlite-page .sqlite-folders button:focus-visible { outline-offset:-2px; }\n.sqlite-view-tabs { gap:16px; border-bottom:0.5px solid var(--dsw-alias-border-l3); }\n.sqlite-page .sqlite-view-tabs button { border:0; border-radius:0; border-bottom:2px solid transparent; background:transparent; padding:3px 0 6px; color:var(--dsw-alias-label-secondary); }\n.sqlite-page .sqlite-view-tabs button:hover:not(:disabled) { background:transparent; color:var(--dsw-alias-label-primary); }\n.sqlite-page .sqlite-view-tabs button[aria-pressed='true'] { color:var(--dsw-alias-state-business-primary); border-bottom-color:currentColor; }\n\n.sqlite-table-entry { display:flex; align-items:flex-start; gap:4px; min-width:0; }\n.sqlite-table-entry > button { flex:1; }\n.sqlite-table-menu { flex:none; }\n.sqlite-table-menu summary { list-style:none; cursor:pointer; padding:2px 6px; border-radius:4px; }\n.sqlite-table-menu summary::-webkit-details-marker { display:none; }\n.sqlite-table-menu summary:hover { background:var(--dsw-alias-interactive-bg-hover); }\n.sqlite-table-list .sqlite-table-menu[open] { max-width:110px; }\n.sqlite-table-list .sqlite-table-menu button { white-space:normal; font-size:12px; }\n.sqlite-compact-menu { display:none; }\n@container (max-width:640px) { .sqlite-compact-menu { display:block; } }\n";

// src/client/page.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function DatabaseIcon({ size }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.5", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ellipse", { cx: "12", cy: "5", rx: "8", ry: "3" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" })
  ] });
}
function Empty({ label, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "sqlite-empty", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(DatabaseIcon, { size: 64 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: label }),
    children
  ] });
}
var rowIcons = {
  detail: "M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4Z M9.6 8a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0Z",
  edit: "m3 10-.7 3.7L6 13l7-7-3-3-7 7Z M9 4l3 3",
  delete: "M2.5 4.5h11 M6 4.5V3h4v1.5 M4 4.5l.5 8.5h7l.5-8.5 M6.5 6.5v4.5 M9.5 6.5v4.5"
};
function RowGrid({ state, table, t, canWrite, inspect }) {
  const s = state.getSnapshot(), rows = s.pageData?.rows ?? [];
  const [selected, setSelected] = (0, import_react2.useState)([0, 0]);
  const [copy, setCopy] = (0, import_react2.useState)(null);
  const grid = (0, import_react2.useRef)(null);
  const r = Math.min(selected[0], Math.max(0, rows.length - 1));
  const c = Math.min(selected[1], Math.max(0, (rows[r]?.cells.length ?? 0) - 1));
  const cell = rows[r]?.cells[c];
  const raw = (value) => value.type === "truncated-text" ? value.preview : showCell(value, t);
  async function copyCell(value) {
    try {
      await navigator.clipboard.writeText(raw(value));
      setCopy("ready");
    } catch {
      setCopy("error");
    }
  }
  function keyboard(e, row, column, value) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
      e.preventDefault();
      void copyCell(value);
      return;
    }
    const offset = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const d = offset[e.key];
    if (!d) return;
    e.preventDefault();
    const i = row + d[0], j = column + d[1];
    grid.current?.querySelector(`[data-cell="${i}:${j}"]`)?.focus();
  }
  function actions(row) {
    const safe = row.key?.length && row.key.every((c2) => c2.type !== "null");
    const button = (kind, label, disabled) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", title: t(label), "aria-label": t(label), disabled, onClick: (e) => inspect(e, table.name, row.key, kind), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.3", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: rowIcons[kind] }) }) });
    const busy = s.busy || s.refreshing;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-rowactions", children: [
      row.key && button("detail", "details", busy),
      canWrite && (safe ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        button("edit", "editRow", busy || !!s.uncertain),
        button("delete", "deleteRow", busy || !!s.uncertain)
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sqlite-row-unavailable", role: "img", title: t("error_unsafe-row"), "aria-label": t("error_unsafe-row"), children: "\u2014" }))
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-cellbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { "aria-label": t("selectedCell"), readOnly: true, value: cell ? showCell(cell, t) : "" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: !cell, onClick: () => cell && void copyCell(cell), children: t("copyCell") }),
      copy && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { role: "status", children: t(copy === "ready" ? "copied" : "error_copy") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sqlite-scroll", role: "region", "aria-label": table.name, tabIndex: 0, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { ref: grid, onFocus: (e) => {
      const target = e.target.closest("td[data-cell],th:not(:first-child):not(:last-child)");
      const row = target?.closest("tr"), scroll = e.currentTarget.parentElement;
      if (!target || !row?.firstElementChild || !row.lastElementChild || !scroll) return;
      const bounds = scroll.getBoundingClientRect(), left = bounds.left + scroll.clientLeft;
      const delta = inlineScrollDelta(target.getBoundingClientRect(), {
        left: Math.max(left, row.firstElementChild.getBoundingClientRect().right),
        right: Math.min(left + scroll.clientWidth, row.lastElementChild.getBoundingClientRect().left)
      });
      if (delta) scroll.scrollLeft += delta;
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "col", children: "#" }),
        table.columns.map((col) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "col", "aria-sort": s.sort?.column === col.name ? s.sort.direction === "asc" ? "ascending" : "descending" : "none", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { className: "sqlite-sort", type: "button", disabled: s.busy || s.refreshing, onClick: () => void state.browse({ page: 1, sort: { column: col.name, direction: s.sort?.column === col.name && s.sort.direction === "asc" ? "desc" : "asc" } }), children: [
          col.name,
          s.sort?.column === col.name ? s.sort.direction === "asc" ? " \u2191" : " \u2193" : ""
        ] }) }, col.name)),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "col", className: "sqlite-actions-cell", "aria-label": t("actions") })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: rows.map((row, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "row", children: (s.page - 1) * 100 + i + 1 }),
        row.cells.map((value, j) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "td",
          {
            className: "sqlite-gridcell",
            "data-cell": `${i}:${j}`,
            "data-selected": i === r && j === c,
            tabIndex: i === r && j === c ? 0 : -1,
            onClick: (e) => e.currentTarget.focus(),
            onFocus: () => {
              setSelected([i, j]);
              setCopy(null);
            },
            onKeyDown: (e) => keyboard(e, i, j, value),
            title: showCell(value, t),
            children: [
              showCell(value, t),
              value.type === "text" && value.value === "" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sqlite-muted", children: t("emptyText") })
            ]
          },
          j
        )),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { className: "sqlite-actions-cell", children: actions(row) })
      ] }, i)) })
    ] }) })
  ] });
}
function TableView({ state, table, t, canWrite, inspect }) {
  const s = state.getSnapshot();
  const [column, setColumn] = (0, import_react2.useState)(s.filter?.column ?? table.columns[0]?.name ?? "");
  const [filter, setFilter] = (0, import_react2.useState)(s.filter?.query ?? "");
  const disabled = s.busy || s.refreshing;
  const dataTable = s.pageData?.table ?? table;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "sqlite-tablepane", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-tablehead", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: table.name }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-view-tabs", "aria-label": t("view"), role: "group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", "aria-pressed": s.tab === "data", disabled: disabled || s.db?.dataSupported === false, onClick: () => void state.browse({ tab: "data" }), children: t("data") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", "aria-pressed": s.tab === "schema", disabled, onClick: () => void state.browse({ tab: "schema" }), children: t("schema") })
      ] })
    ] }),
    s.tab === "schema" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sqlite-scroll", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tr", { children: ["fieldName", "type", "key", "attributes"].map((k) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "col", children: t(k) }, k)) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: table.columns.map((c) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { scope: "row", children: c.name }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: c.declaredType || "\u2014" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: c.pkOrder ? `PK ${c.pkOrder}` : "\u2014" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: [c.notNull ? "NOT NULL" : "", c.hasDefault ? t("hasDefault") : "", c.generated ? t("generated") : ""].filter(Boolean).join(" \xB7 ") || "\u2014" })
      ] }, c.name)) })
    ] }) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: "sqlite-tools", onSubmit: (e) => {
        e.preventDefault();
        void state.browse({ page: 1, filter: filter ? { column, query: filter } : void 0 });
      }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("select", { "aria-label": t("fieldName"), disabled, value: column, onChange: (e) => setColumn(e.target.value), children: dataTable.columns.map((col) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { children: col.name }, col.name)) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { "aria-label": t("filter"), placeholder: t("filter"), maxLength: 4096, value: filter, onChange: (e) => setFilter(e.target.value) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { disabled: disabled || !column, children: t("applyFilter") }),
        s.filter && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, onClick: () => {
          setFilter("");
          void state.browse({ page: 1, filter: void 0 });
        }, children: t("clearFilter") })
      ] }),
      s.db?.mode === "rw" && dataTable.kind !== "table" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: t("kindReadOnly") }),
      s.pageLoading && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("loading") }),
      s.pageError && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, s.pageError) }),
      s.pageData && (!s.pageData.rows.length ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("noRows") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(RowGrid, { state, table: s.pageData.table, t, canWrite: canWrite && s.pageData.table.kind === "table", inspect }, `${table.name}:${s.page}`)),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-pagecontrols", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
          t("page"),
          " ",
          s.page
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: disabled || s.page <= 1, onClick: () => void state.browse({ page: s.page - 1 }), "aria-label": t("previous"), children: "\u2039" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: disabled || !s.pageData?.hasNext, onClick: () => void state.browse({ page: s.page + 1 }), "aria-label": t("next"), children: "\u203A" }),
        canWrite && dataTable.kind === "table" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: !state.canInsert(), onClick: state.startInsert, children: t("addRow") })
      ] })
    ] })
  ] });
}
function DatabasePage({ state, t }) {
  const s = (0, import_react2.useSyncExternalStore)(state.subscribe, state.getSnapshot);
  const [wide, setWide] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    void state.start();
  }, [state]);
  const { db, tables, search } = s;
  const table = tables?.find((x) => x.name === s.table);
  const trigger = (0, import_react2.useRef)(null);
  const inspect = (e, name2, key2, kind) => {
    trigger.current = e.currentTarget;
    void state.inspect(name2, key2, kind);
  };
  const disabled = s.busy || s.refreshing || s.phase === "loading";
  const rw = db?.mode === "rw" && db.dataSupported !== false;
  const mutationDisabled = disabled || !!s.uncertain;
  const add = () => {
    trigger.current = null;
    state.show({ kind: "table", name: "", columns: [{ name: "", type: "TEXT" }] });
  };
  const enable = () => {
    trigger.current = null;
    state.show({ kind: "enableWrite" });
  };
  const showFile = () => {
    trigger.current = null;
    state.show({ kind: "file", action: "open", path: "" });
  };
  const tableMenu = table?.kind === "table" && rw && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("details", { className: "sqlite-table-menu", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("summary", { "aria-label": t("tableActions"), title: t("tableActions"), children: "\u22EF" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled || s.rowLoading, onClick: (e) => {
      trigger.current = e.currentTarget.closest("details")?.querySelector("summary") ?? null;
      e.currentTarget.closest("details")?.removeAttribute("open");
      void state.startDropTable(table.name);
    }, children: t("dropTableMenu") })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("style", { children: styles_default }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("main", { className: "sqlite-page", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: db && wide ? "sqlite-content sqlite-wide" : "sqlite-content", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "sqlite-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { tabIndex: -1, children: db ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { className: "sqlite-crumb", type: "button", disabled: mutationDisabled, onClick: () => void state.close(), children: t("title") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true", children: " / " }),
            db.path.split("/").at(-1)
          ] }) : t("title") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-headeractions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled, onClick: showFile, children: t("open") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled, onClick: state.startCreate, className: "sqlite-primary", children: t("create") })
          ] })
        ] }),
        s.problem && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, s.problem) }),
        s.uncertain && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, "outcome-unknown") }),
        s.abandonedPath && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { role: "alert", className: "sqlite-error", children: [
          t("abandonedNotice"),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sqlite-raw", children: s.abandonedPath })
        ] }),
        s.recoveryAvailable && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, onClick: state.confirmRecovery, children: t("recover") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { role: "status", children: s.success ? t(s.success) : null }),
        (s.phase === "initial" || s.phase === "loading" || s.refreshing) && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("loading") }),
        !db && (s.problem || s.uncertain) && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, onClick: () => void state.refresh(), children: t("refresh") }),
        !db && s.phase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { "aria-label": t("recent"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-tablehead", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: t("recent") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: disabled || s.recentLoading || !s.recent.length, onClick: () => void state.refreshRecent(), children: t("refreshRecent") })
          ] }),
          s.recentLoading && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("checkingRecent") }),
          s.recentError && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, s.recentError) }),
          s.recent.length ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { className: "sqlite-recent", children: s.recent.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("li", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "sqlite-recent-open", disabled: mutationDisabled, onClick: () => void state.openRecent(entry.path), children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: entry.path.split("/").at(-1) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: entry.path })
            ] }),
            entry.available === false && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: t("recentUnavailable") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, onClick: () => state.removeRecent(entry.path), children: t("removeRecent") })
          ] }, entry.path)) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Empty, { label: t("noRecent"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: t("emptyHint") }) })
        ] }),
        db && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools sqlite-filebar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-filename", title: db.path, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: db.path.split("/").at(-1) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                " \xB7 ",
                t(db.mode)
              ] })
            ] }),
            db.dataSupported !== false && !rw && (db.canEnableWrite ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled, onClick: enable, children: t("enableWrite") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: t("cannotEnableWrite") })),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", "aria-pressed": wide, onClick: () => setWide((v) => !v), children: t(wide ? "collapseWidth" : "expandWidth") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, onClick: () => void state.refresh(), children: t("refresh") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled, onClick: () => void state.close(), children: t("closeFile") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("details", { className: "sqlite-path", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("summary", { children: t("fullPath") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sqlite-raw", children: db.path })
          ] }),
          db.dataSupported === false ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("encoding") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: "sqlite-tools sqlite-search", role: "search", onSubmit: (e) => {
            e.preventDefault();
            void state.search(s.query);
          }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { "aria-label": t("search"), "aria-describedby": "sqlite-search-hint", placeholder: t("search"), value: s.query, maxLength: 400, onChange: (e) => state.setQuery(e.target.value) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { disabled: disabled || !s.query, children: t("find") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { id: "sqlite-search-hint", className: "sqlite-searchhint", children: t("searchHint") })
          ] }),
          s.rowLoading && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("loadingRow") }),
          s.rowError && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, s.rowError) }),
          search ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "sqlite-results", "aria-label": t("results"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-tools", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: t("results") }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", onClick: state.stopSearch, children: t(search.kind === "loading" ? "cancelSearch" : "back") })
            ] }),
            search.kind === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("searching") }),
            search.kind === "error" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "alert", className: "sqlite-error", children: message(t, search.code) }),
            search.kind === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
              search.partial && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("partial") }),
              !search.hits.length && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: t(search.partial ? "noHitsYet" : "noHits") }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { children: search.hits.map((hit, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { disabled, type: "button", onClick: (e) => {
                trigger.current = e.currentTarget;
                void state.openHit(hit);
              }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                  hit.table,
                  " \xB7 ",
                  hit.column
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sqlite-raw", children: hit.excerpt }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: t(hit.key ? "details" : "showTable") })
              ] }) }, i)) })
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
            s.catalogLoading && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { role: "status", children: t("loading") }),
            tables && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-workspace", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sqlite-tablepane", children: table ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(TableView, { table, state, t, canWrite: rw, inspect }, `${db.id}:${table.name}`) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Empty, { label: t("noTables") }) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "sqlite-tables", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-rail-heading", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: t("tables") }),
                  rw && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled: mutationDisabled, onClick: add, children: t("addTable") })
                ] }),
                !!tables.length && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("nav", { className: "sqlite-table-list", "aria-label": t("tables"), children: tables.map((tb) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sqlite-table-entry", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", disabled, "aria-current": tb.name === table?.name ? "true" : void 0, title: tb.name, onClick: () => void state.select(tb.name), children: tb.name }),
                    tb.name === table?.name && tableMenu
                  ] }, tb.name)) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: "sqlite-selecttable", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("select", { "aria-label": t("tables"), disabled, value: table?.name ?? "", onChange: (e) => void state.select(e.target.value), children: tables.map((tb) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { children: tb.name }, tb.name)) }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sqlite-compact-menu", children: tableMenu })
                ] })
              ] })
            ] })
          ] })
        ] })
      ] }),
      s.dialog && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(DialogView, { d: s.dialog, state, t, origin: "row" in s.dialog || s.dialog.kind === "dropTable" ? trigger.current : null }, s.dialog.kind)
    ] })
  ] });
}

// locale/en.json
var en_default = {
  meta: {
    title: "Databases",
    description: "Browse and edit local SQLite files without SQL."
  },
  messages: {
    title: "Databases",
    loading: "Loading database data\u2026",
    empty: "No database open",
    emptyHint: "Open an existing SQLite file or create an empty database.",
    open: "Open file\u2026",
    create: "New database\u2026",
    recent: "Recent databases",
    refreshRecent: "Refresh",
    checkingRecent: "Checking file availability\u2026",
    recentUnavailable: "File unavailable",
    removeRecent: "Remove from list",
    noRecent: "No recent databases",
    expandWidth: "Expand",
    collapseWidth: "Collapse",
    closeFile: "Close database",
    ro: "Read-only",
    rw: "Writing enabled",
    encoding: "This database uses UTF-16. You can inspect its schema, but reading data, searching and writing are not supported.",
    fullPath: "Full path",
    path: "Absolute file path",
    openHint: "Paste the path to an existing SQLite file. It opens read-only.",
    createDatabase: "Create",
    databaseName: "Database name",
    invalidDatabaseName: "Enter a valid filename",
    destination: "Save in",
    loadingFolders: "Loading folders\u2026",
    folderNotWritable: "Choose a different folder to save the database.",
    homeFolder: "Home folder",
    parentFolder: "Up",
    folders: "Subfolders",
    partialFolders: "Some folders are not shown.",
    addTable: "Add table\u2026",
    tableActions: "Table actions",
    dropTableMenu: "Delete table\u2026",
    dropTable: "Delete table",
    dropTableHint: "This permanently deletes every row in the table. Views and triggers that use it may stop working.",
    "error_table-referenced": "Another table references this table with a foreign key. Nothing was deleted.",
    success_dropTable: "Table deleted.",
    createTable: "Create table",
    noTables: "No tables available to view",
    addField: "Add field",
    removeField: "Remove field",
    fieldName: "Column",
    tableName: "Table name",
    tableHint: "Add 1\u201316 distinct fields. SQLite also creates",
    key: "Primary key",
    type: "Type",
    cannotEnableWrite: "Writing is not available for this database.",
    enableWrite: "Enable writing",
    enableHint: "Allow changes to the original file until you close it or switch files. SQLite rules can affect related rows.",
    refresh: "Refresh",
    search: "Search database\u2026",
    find: "Find",
    searching: "Searching text values across the database\u2026",
    results: "Search results",
    partial: "Search was limited: only partial results are shown.",
    noHits: "No matches found.",
    noHitsYet: "No matches before the search limit.",
    showTable: "Open table",
    cancelSearch: "Cancel search",
    back: "Back to tables",
    loadingRow: "Loading row\u2026",
    tables: "Tables",
    view: "Table view",
    data: "Data",
    schema: "Schema",
    attributes: "Attributes",
    hasDefault: "Default defined",
    generated: "Generated",
    noRows: "No rows on this page.",
    kindReadOnly: "Views and virtual tables cannot be edited.",
    filter: "Table filter\u2026",
    applyFilter: "Apply",
    clearFilter: "Clear filter",
    page: "Page",
    previous: "Previous page",
    next: "Next page",
    selectedCell: "Selected cell",
    copyCell: "Copy cell",
    copied: "Cell copied",
    emptyText: "Empty text",
    bytes: "bytes",
    truncated: "truncated",
    unsupportedValue: "Unavailable value",
    actions: "Actions",
    details: "Row details",
    addRow: "Add row",
    editRow: "Edit row",
    deleteRow: "Delete row",
    deleteHint: "Delete this row from the original database?",
    rules: "SQLite constraints, triggers and cascades apply.",
    defaultValue: "Not set / SQLite default",
    locked: "Read-only field",
    save: "Save",
    cancel: "Cancel",
    dismiss: "Close",
    submitting: "Waiting for SQLite\u2026",
    "error_bad-request": "Check the input. Table and field names must have 1\u201364 characters and no control characters; field names must be distinct and cannot be id. The sqlite_ prefix is reserved.",
    "error_too-large": "The request or data exceeds the 1 MiB limit or the supported schema limits.",
    error_denied: "Access denied. Check the file, folder or database permissions.",
    "error_not-found": "The requested file, table or row was not found. Refresh if it changed.",
    "error_not-sqlite": "The file is not a readable SQLite database.",
    error_exists: "That name already exists. Nothing was replaced.",
    "error_file-changed": "The original file has changed or been replaced. Reopen it before trying again.",
    "error_read-only": "Writing is not enabled for this database.",
    "error_stale-db": "The open database changed. Refresh to see the current database.",
    error_unsupported: "SQLite does not support this operation for the selected object or value.",
    error_conflict: "The row or schema changed. Refresh, then open a fresh form. This draft has not been applied.",
    error_busy: "The database is busy or locked. Try again when it is available.",
    error_constraint: "SQLite rejected the values because of a database constraint.",
    "error_outcome-unknown": "Could not confirm the write. Refresh the data before trying again; the operation may already have taken effect.",
    error_unavailable: "The database service is unavailable. Refresh to check again.",
    error_cancelled: "The operation was cancelled.",
    "error_unsafe-row": "Cannot edit or delete: no safe primary key or verifiable row revision within the 1 MiB budget.",
    "error_absolute-path": "Enter an absolute file path beginning with /.",
    "error_invalid-value": "Check the value type. INTEGER requires a signed 64-bit decimal integer; REAL requires a finite number.",
    "error_invalid-search": "Enter 1\u2013200 characters for database search.",
    "error_no-changes": "No editable values changed.",
    "error_readback-reopen": "The original database is no longer open. The write cannot be verified in this view.",
    "error_required-unsupported": "A required BLOB column without a default prevents insertion.",
    error_copy: "Could not copy the cell. Select the text and copy it manually.",
    recover: "Discard pending input and continue\u2026",
    recoverHint: "The write may have happened. Discard this pending input to continue without replaying it. Reopen and check the original file before trying the same change again.",
    abandonedNotice: "Write outcome still unknown. Reopen and check the original file before repeating the change:",
    searchHint: "Case-sensitive literal text in ordinary tables \xB7 up to 10,000 rows, 100 matches or 3 seconds.",
    "error_row-too-large": "Cannot open, edit or delete this row: its full values exceed the 1 MiB verification budget.",
    success_open: "Database opened read-only.",
    success_create: "Empty database created.",
    success_close: "Database closed.",
    success_enableWrite: "Writing enabled for this database.",
    success_createTable: "Table created.",
    success_insert: "Row added.",
    success_update: "Row saved.",
    success_delete: "Row deleted."
  }
};

// locale/ru.json
var ru_default = {
  meta: {
    title: "\u0411\u0430\u0437\u044B \u0434\u0430\u043D\u043D\u044B\u0445",
    description: "\u041F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0438 \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0445 \u0444\u0430\u0439\u043B\u043E\u0432 SQLite \u0431\u0435\u0437 SQL."
  },
  messages: {
    title: "\u0411\u0430\u0437\u044B \u0434\u0430\u043D\u043D\u044B\u0445",
    loading: "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043C \u0434\u0430\u043D\u043D\u044B\u0435 \u0431\u0430\u0437\u044B\u2026",
    empty: "\u0411\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445 \u043D\u0435 \u043E\u0442\u043A\u0440\u044B\u0442\u0430",
    emptyHint: "\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 \u0444\u0430\u0439\u043B SQLite \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043F\u0443\u0441\u0442\u0443\u044E \u0431\u0430\u0437\u0443.",
    open: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B\u2026",
    create: "\u041D\u043E\u0432\u0430\u044F \u0431\u0430\u0437\u0430\u2026",
    recent: "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435 \u0431\u0430\u0437\u044B",
    refreshRecent: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C",
    checkingRecent: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0441\u0442\u044C \u0444\u0430\u0439\u043B\u043E\u0432\u2026",
    recentUnavailable: "\u0424\u0430\u0439\u043B \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D",
    removeRecent: "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0441\u043F\u0438\u0441\u043A\u0430",
    noRecent: "\u041D\u0435\u0442 \u043D\u0435\u0434\u0430\u0432\u043D\u0438\u0445 \u0431\u0430\u0437",
    expandWidth: "\u0420\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
    collapseWidth: "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
    closeFile: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u0431\u0430\u0437\u0443",
    ro: "\u0422\u043E\u043B\u044C\u043A\u043E \u0447\u0442\u0435\u043D\u0438\u0435",
    rw: "\u0417\u0430\u043F\u0438\u0441\u044C \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0430",
    encoding: "\u0411\u0430\u0437\u0430 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442 UTF-16. \u041C\u043E\u0436\u043D\u043E \u043F\u0440\u043E\u0441\u043C\u0430\u0442\u0440\u0438\u0432\u0430\u0442\u044C \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0443; \u0447\u0442\u0435\u043D\u0438\u0435 \u0434\u0430\u043D\u043D\u044B\u0445, \u043F\u043E\u0438\u0441\u043A \u0438 \u0437\u0430\u043F\u0438\u0441\u044C \u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044E\u0442\u0441\u044F.",
    fullPath: "\u041F\u043E\u043B\u043D\u044B\u0439 \u043F\u0443\u0442\u044C",
    path: "\u0410\u0431\u0441\u043E\u043B\u044E\u0442\u043D\u044B\u0439 \u043F\u0443\u0442\u044C \u043A \u0444\u0430\u0439\u043B\u0443",
    openHint: "\u0412\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u0443\u0442\u044C \u043A \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0435\u043C\u0443 \u0444\u0430\u0439\u043B\u0443 SQLite. \u041E\u043D \u043E\u0442\u043A\u0440\u043E\u0435\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0447\u0442\u0435\u043D\u0438\u044F.",
    createDatabase: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C",
    databaseName: "\u0418\u043C\u044F \u0431\u0430\u0437\u044B",
    invalidDatabaseName: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0438\u043C\u044F \u0444\u0430\u0439\u043B\u0430",
    destination: "\u041F\u0430\u043F\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F",
    loadingFolders: "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043C \u043F\u0430\u043F\u043A\u0438\u2026",
    folderNotWritable: "\u0412 \u044D\u0442\u0443 \u043F\u0430\u043F\u043A\u0443 \u043D\u0435\u043B\u044C\u0437\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0431\u0430\u0437\u0443. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u0443\u044E.",
    homeFolder: "\u0414\u043E\u043C\u0430\u0448\u043D\u044F\u044F \u043F\u0430\u043F\u043A\u0430",
    parentFolder: "\u0412\u0432\u0435\u0440\u0445",
    folders: "\u041F\u043E\u0434\u043F\u0430\u043F\u043A\u0438",
    partialFolders: "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u0447\u0430\u0441\u0442\u044C \u043F\u0430\u043F\u043E\u043A.",
    addTable: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443\u2026",
    tableActions: "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0441 \u0442\u0430\u0431\u043B\u0438\u0446\u0435\u0439",
    dropTableMenu: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443\u2026",
    dropTable: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443",
    dropTableHint: "\u0412\u0441\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \u0442\u0430\u0431\u043B\u0438\u0446\u044B \u0431\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B \u0431\u0435\u0437 \u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E\u0441\u0442\u0438 \u043E\u0442\u043C\u0435\u043D\u044B. \u041F\u0440\u0435\u0434\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0438\u044F \u0438 \u0442\u0440\u0438\u0433\u0433\u0435\u0440\u044B, \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0449\u0438\u0435 \u044D\u0442\u0443 \u0442\u0430\u0431\u043B\u0438\u0446\u0443, \u043C\u043E\u0433\u0443\u0442 \u043F\u0435\u0440\u0435\u0441\u0442\u0430\u0442\u044C \u0440\u0430\u0431\u043E\u0442\u0430\u0442\u044C.",
    "error_table-referenced": "\u0414\u0440\u0443\u0433\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430 \u0441\u0441\u044B\u043B\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u0443 \u0442\u0430\u0431\u043B\u0438\u0446\u0443 \u0432\u043D\u0435\u0448\u043D\u0438\u043C \u043A\u043B\u044E\u0447\u043E\u043C. \u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0443\u0434\u0430\u043B\u0435\u043D\u043E.",
    success_dropTable: "\u0422\u0430\u0431\u043B\u0438\u0446\u0430 \u0443\u0434\u0430\u043B\u0435\u043D\u0430.",
    createTable: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443",
    noTables: "\u041D\u0435\u0442 \u0442\u0430\u0431\u043B\u0438\u0446 \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430",
    addField: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u043B\u0435",
    removeField: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u043B\u0435",
    fieldName: "\u041A\u043E\u043B\u043E\u043D\u043A\u0430",
    tableName: "\u0418\u043C\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u044B",
    tableHint: "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 1\u201316 \u043F\u043E\u043B\u0435\u0439 \u0441 \u0440\u0430\u0437\u043D\u044B\u043C\u0438 \u0438\u043C\u0435\u043D\u0430\u043C\u0438. \u0410\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438 \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u0441\u044F",
    key: "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u044B\u0439 \u043A\u043B\u044E\u0447",
    type: "\u0422\u0438\u043F",
    cannotEnableWrite: "\u0414\u043B\u044F \u044D\u0442\u043E\u0439 \u0431\u0430\u0437\u044B \u0437\u0430\u043F\u0438\u0441\u044C \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430.",
    enableWrite: "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C",
    enableHint: "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u0438\u0441\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u0444\u0430\u0439\u043B\u0430 \u0434\u043E \u0437\u0430\u043A\u0440\u044B\u0442\u0438\u044F \u0438\u043B\u0438 \u0441\u043C\u0435\u043D\u044B \u0431\u0430\u0437\u044B. \u041F\u0440\u0430\u0432\u0438\u043B\u0430 SQLite \u043C\u043E\u0433\u0443\u0442 \u0437\u0430\u0442\u0440\u043E\u043D\u0443\u0442\u044C \u0441\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u0441\u0442\u0440\u043E\u043A\u0438.",
    refresh: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435",
    search: "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u0431\u0430\u0437\u0435\u2026",
    find: "\u041D\u0430\u0439\u0442\u0438",
    searching: "\u0418\u0449\u0435\u043C \u043F\u043E \u0442\u0435\u043A\u0441\u0442\u043E\u0432\u044B\u043C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F\u043C \u0432\u043E \u0432\u0441\u0435\u0439 \u0431\u0430\u0437\u0435\u2026",
    results: "\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u043F\u043E\u0438\u0441\u043A\u0430",
    partial: "\u041F\u043E\u0438\u0441\u043A \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D: \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u0447\u0430\u0441\u0442\u044C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u0432.",
    noHits: "\u0421\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442.",
    noHitsYet: "\u0414\u043E \u0434\u043E\u0441\u0442\u0438\u0436\u0435\u043D\u0438\u044F \u043B\u0438\u043C\u0438\u0442\u0430 \u0441\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E.",
    showTable: "\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A \u0442\u0430\u0431\u043B\u0438\u0446\u0435",
    cancelSearch: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0438\u0441\u043A",
    back: "\u041D\u0430\u0437\u0430\u0434 \u043A \u0442\u0430\u0431\u043B\u0438\u0446\u0430\u043C",
    loadingRow: "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043C \u0441\u0442\u0440\u043E\u043A\u0443\u2026",
    tables: "\u0422\u0430\u0431\u043B\u0438\u0446\u044B",
    view: "\u0412\u0438\u0434 \u0442\u0430\u0431\u043B\u0438\u0446\u044B",
    data: "\u0414\u0430\u043D\u043D\u044B\u0435",
    schema: "\u0421\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430",
    attributes: "\u0421\u0432\u043E\u0439\u0441\u0442\u0432\u0430",
    hasDefault: "\u0415\u0441\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    generated: "\u0412\u044B\u0447\u0438\u0441\u043B\u044F\u0435\u043C\u0430\u044F",
    noRows: "\u041D\u0430 \u044D\u0442\u043E\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \u043D\u0435\u0442 \u0441\u0442\u0440\u043E\u043A.",
    kindReadOnly: "\u041F\u0440\u0435\u0434\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0438\u044F \u0438 \u0432\u0438\u0440\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0430\u0431\u043B\u0438\u0446\u044B \u043D\u0435\u043B\u044C\u0437\u044F \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C.",
    filter: "\u0424\u0438\u043B\u044C\u0442\u0440 \u0442\u0430\u0431\u043B\u0438\u0446\u044B\u2026",
    applyFilter: "\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C",
    clearFilter: "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440",
    page: "\u0421\u0442\u0440\u0430\u043D\u0438\u0446\u0430",
    previous: "\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430",
    next: "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430",
    selectedCell: "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u0430\u044F \u044F\u0447\u0435\u0439\u043A\u0430",
    copyCell: "\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u044F\u0447\u0435\u0439\u043A\u0443",
    copied: "\u042F\u0447\u0435\u0439\u043A\u0430 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0430",
    emptyText: "\u041F\u0443\u0441\u0442\u043E\u0439 \u0442\u0435\u043A\u0441\u0442",
    bytes: "\u0431\u0430\u0439\u0442",
    truncated: "\u043E\u0431\u0440\u0435\u0437\u0430\u043D\u043E",
    unsupportedValue: "\u041D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
    actions: "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F",
    details: "\u0414\u0435\u0442\u0430\u043B\u0438 \u0441\u0442\u0440\u043E\u043A\u0438",
    addRow: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443",
    editRow: "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443",
    deleteRow: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443",
    deleteHint: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u044D\u0442\u0443 \u0441\u0442\u0440\u043E\u043A\u0443 \u0438\u0437 \u0438\u0441\u0445\u043E\u0434\u043D\u043E\u0439 \u0431\u0430\u0437\u044B?",
    rules: "\u0414\u0435\u0439\u0441\u0442\u0432\u0443\u044E\u0442 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u044F, \u0442\u0440\u0438\u0433\u0433\u0435\u0440\u044B \u0438 \u043A\u0430\u0441\u043A\u0430\u0434\u044B SQLite.",
    defaultValue: "\u041D\u0435 \u0437\u0430\u0434\u0430\u043D\u043E / \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 SQLite \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E",
    locked: "\u041F\u043E\u043B\u0435 \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0447\u0442\u0435\u043D\u0438\u044F",
    save: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C",
    cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
    dismiss: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C",
    submitting: "\u041E\u0436\u0438\u0434\u0430\u0435\u043C \u043E\u0442\u0432\u0435\u0442\u0430 SQLite\u2026",
    "error_bad-request": "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u0432\u043E\u0434. \u0412 \u0438\u043C\u0435\u043D\u0438 \u0442\u0430\u0431\u043B\u0438\u0446\u044B \u0438\u043B\u0438 \u043F\u043E\u043B\u044F \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C 1\u201364 \u0441\u0438\u043C\u0432\u043E\u043B\u0430 \u0431\u0435\u0437 \u0443\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432. \u0418\u043C\u0435\u043D\u0430 \u043F\u043E\u043B\u0435\u0439 \u0434\u043E\u043B\u0436\u043D\u044B \u0431\u044B\u0442\u044C \u0440\u0430\u0437\u043D\u044B\u043C\u0438; id \u0438 \u043F\u0440\u0435\u0444\u0438\u043A\u0441 sqlite_ \u0434\u043B\u044F \u0442\u0430\u0431\u043B\u0438\u0446 \u0437\u0430\u0440\u0435\u0437\u0435\u0440\u0432\u0438\u0440\u043E\u0432\u0430\u043D\u044B.",
    "error_too-large": "\u0417\u0430\u043F\u0440\u043E\u0441 \u0438\u043B\u0438 \u0434\u0430\u043D\u043D\u044B\u0435 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u044E\u0442 \u043B\u0438\u043C\u0438\u0442 1 \u041C\u0438\u0411 \u043B\u0438\u0431\u043E \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u044F \u043D\u0430 \u0440\u0430\u0437\u043C\u0435\u0440 \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u044B.",
    error_denied: "\u0414\u043E\u0441\u0442\u0443\u043F \u0437\u0430\u043F\u0440\u0435\u0449\u0451\u043D. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0443\u0442\u044C \u0438 \u043F\u0440\u0430\u0432\u0430 \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043A \u0444\u0430\u0439\u043B\u0443 \u0438\u043B\u0438 \u043F\u0430\u043F\u043A\u0435.",
    "error_not-found": "\u0424\u0430\u0439\u043B, \u0442\u0430\u0431\u043B\u0438\u0446\u0430 \u0438\u043B\u0438 \u0441\u0442\u0440\u043E\u043A\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435, \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438\u0441\u044C.",
    "error_not-sqlite": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B \u043A\u0430\u043A \u0431\u0430\u0437\u0443 SQLite.",
    error_exists: "\u0422\u0430\u043A\u043E\u0435 \u0438\u043C\u044F \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442. \u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0438\u0441\u0430\u043D\u043E.",
    "error_file-changed": "\u0418\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u0444\u0430\u0439\u043B \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u0438\u043B\u0438 \u043F\u043E\u0434\u043C\u0435\u043D\u0451\u043D. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0435\u0433\u043E \u0437\u0430\u043D\u043E\u0432\u043E.",
    "error_read-only": "\u0417\u0430\u043F\u0438\u0441\u044C \u0432 \u044D\u0442\u0443 \u0431\u0430\u0437\u0443 \u043D\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0430.",
    "error_stale-db": "\u041E\u0442\u043A\u0440\u044B\u0442\u0430\u044F \u0431\u0430\u0437\u0430 \u0441\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435.",
    error_unsupported: "\u041E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0434\u043B\u044F \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043E\u0431\u044A\u0435\u043A\u0442\u0430 \u0438\u043B\u0438 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F SQLite.",
    error_conflict: "\u0421\u0442\u0440\u043E\u043A\u0430 \u0438\u043B\u0438 \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0438 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043D\u043E\u0432\u0443\u044E \u0444\u043E\u0440\u043C\u0443. \u042D\u0442\u043E\u0442 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D.",
    error_busy: "\u0411\u0430\u0437\u0430 \u0437\u0430\u043D\u044F\u0442\u0430 \u0438\u043B\u0438 \u0437\u0430\u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u0430\u043D\u0430. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u0441\u043B\u0435 \u0441\u043D\u044F\u0442\u0438\u044F \u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u043A\u0438.",
    error_constraint: "SQLite \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B\u0430 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0438\u0437-\u0437\u0430 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u044F \u0431\u0430\u0437\u044B.",
    "error_outcome-unknown": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435: \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u043C\u043E\u0433\u043B\u0430 \u0443\u0436\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C\u0441\u044F.",
    error_unavailable: "\u0421\u043B\u0443\u0436\u0431\u0430 \u0431\u0430\u0437 \u0434\u0430\u043D\u043D\u044B\u0445 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0434\u043B\u044F \u043F\u043E\u0432\u0442\u043E\u0440\u043D\u043E\u0439 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438.",
    error_cancelled: "\u041E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430.",
    "error_unsafe-row": "\u041F\u0440\u0430\u0432\u043A\u0430 \u0438 \u0443\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B: \u043D\u0435\u0442 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0433\u043E \u043F\u0435\u0440\u0432\u0438\u0447\u043D\u043E\u0433\u043E \u043A\u043B\u044E\u0447\u0430 \u0438\u043B\u0438 \u043D\u0435\u043B\u044C\u0437\u044F \u0441\u0432\u0435\u0440\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443 \u0432 \u043F\u0440\u0435\u0434\u0435\u043B\u0430\u0445 1 \u041C\u0438\u0411.",
    "error_absolute-path": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0430\u0431\u0441\u043E\u043B\u044E\u0442\u043D\u044B\u0439 \u043F\u0443\u0442\u044C \u043A \u0444\u0430\u0439\u043B\u0443, \u043D\u0430\u0447\u0438\u043D\u0430\u044F \u0441 /.",
    "error_invalid-value": "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0442\u0438\u043F \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F. \u0414\u043B\u044F INTEGER \u043D\u0443\u0436\u043D\u043E \u0434\u0435\u0441\u044F\u0442\u0438\u0447\u043D\u043E\u0435 \u0446\u0435\u043B\u043E\u0435 \u0432 \u043F\u0440\u0435\u0434\u0435\u043B\u0430\u0445 64 \u0431\u0438\u0442 \u0441\u043E \u0437\u043D\u0430\u043A\u043E\u043C, \u0434\u043B\u044F REAL \u2014 \u043A\u043E\u043D\u0435\u0447\u043D\u043E\u0435 \u0447\u0438\u0441\u043B\u043E.",
    "error_invalid-search": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043E\u0442 1 \u0434\u043E 200 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432 \u0434\u043B\u044F \u043F\u043E\u0438\u0441\u043A\u0430 \u043F\u043E \u0431\u0430\u0437\u0435.",
    "error_no-changes": "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u0443\u0435\u043C\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438\u0441\u044C.",
    "error_readback-reopen": "\u0418\u0441\u0445\u043E\u0434\u043D\u0430\u044F \u0431\u0430\u0437\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u043E\u0442\u043A\u0440\u044B\u0442\u0430. \u041D\u0430 \u044D\u0442\u043E\u043C \u044D\u043A\u0440\u0430\u043D\u0435 \u043D\u0435\u043B\u044C\u0437\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u0437\u0430\u043F\u0438\u0441\u0438.",
    "error_required-unsupported": "\u041D\u0435\u043B\u044C\u0437\u044F \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443: \u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u043A\u043E\u043B\u043E\u043D\u043A\u0430 BLOB \u043D\u0435 \u0438\u043C\u0435\u0435\u0442 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E.",
    error_copy: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u044F\u0447\u0435\u0439\u043A\u0443. \u0412\u044B\u0434\u0435\u043B\u0438\u0442\u0435 \u0442\u0435\u043A\u0441\u0442 \u0438 \u0441\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 \u0432\u0440\u0443\u0447\u043D\u0443\u044E.",
    recover: "\u041E\u0442\u043A\u0430\u0437\u0430\u0442\u044C\u0441\u044F \u043E\u0442 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0430 \u0438 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C\u2026",
    recoverHint: "\u0417\u0430\u043F\u0438\u0441\u044C \u043C\u043E\u0433\u043B\u0430 \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C\u0441\u044F. \u041E\u0442\u043A\u0430\u0436\u0438\u0442\u0435\u0441\u044C \u043E\u0442 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0430, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u0431\u0435\u0437 \u043F\u043E\u0432\u0442\u043E\u0440\u0430. \u041F\u0435\u0440\u0435\u0434 \u043F\u043E\u0432\u0442\u043E\u0440\u043E\u043C \u0442\u043E\u0439 \u0436\u0435 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0438 \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u0444\u0430\u0439\u043B.",
    abandonedNotice: "\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u0437\u0430\u043F\u0438\u0441\u0438 \u0432\u0441\u0451 \u0435\u0449\u0451 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043D. \u041F\u0435\u0440\u0435\u0434 \u043F\u043E\u0432\u0442\u043E\u0440\u043E\u043C \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0438 \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u0444\u0430\u0439\u043B:",
    searchHint: "\u0411\u0443\u043A\u0432\u0430\u043B\u044C\u043D\u044B\u0439 \u043F\u043E\u0438\u0441\u043A \u0441 \u0443\u0447\u0451\u0442\u043E\u043C \u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0430 \u0432 \u043E\u0431\u044B\u0447\u043D\u044B\u0445 \u0442\u0430\u0431\u043B\u0438\u0446\u0430\u0445 \xB7 \u0434\u043E 10 000 \u0441\u0442\u0440\u043E\u043A, 100 \u0441\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u0438\u043B\u0438 3 \u0441\u0435\u043A\u0443\u043D\u0434.",
    "error_row-too-large": "\u0421\u0442\u0440\u043E\u043A\u0443 \u043D\u0435\u043B\u044C\u0437\u044F \u043E\u0442\u043A\u0440\u044B\u0442\u044C, \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0438\u043B\u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C: \u043F\u043E\u043B\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u044E\u0442 \u043F\u0440\u0435\u0434\u0435\u043B \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 1 \u041C\u0438\u0411.",
    success_open: "\u0411\u0430\u0437\u0430 \u043E\u0442\u043A\u0440\u044B\u0442\u0430 \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0447\u0442\u0435\u043D\u0438\u044F.",
    success_create: "\u041F\u0443\u0441\u0442\u0430\u044F \u0431\u0430\u0437\u0430 \u0441\u043E\u0437\u0434\u0430\u043D\u0430.",
    success_close: "\u0411\u0430\u0437\u0430 \u0437\u0430\u043A\u0440\u044B\u0442\u0430.",
    success_enableWrite: "\u0417\u0430\u043F\u0438\u0441\u044C \u0432 \u044D\u0442\u0443 \u0431\u0430\u0437\u0443 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0430.",
    success_createTable: "\u0422\u0430\u0431\u043B\u0438\u0446\u0430 \u0441\u043E\u0437\u0434\u0430\u043D\u0430.",
    success_insert: "\u0421\u0442\u0440\u043E\u043A\u0430 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430.",
    success_update: "\u0421\u0442\u0440\u043E\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430.",
    success_delete: "\u0421\u0442\u0440\u043E\u043A\u0430 \u0443\u0434\u0430\u043B\u0435\u043D\u0430."
  }
};

// src/client/index.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var name = "sqlite-browser";
var inject = ["slots", "locale"];
var id = "sqlite-browser";
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(id, "en", en_default.messages));
  ctx.effect(() => ctx.locale.register(id, "ru", ru_default.messages));
  const t = ctx.locale.bind(id);
  const state = createPageState(call, recentStorage);
  ctx.effect(() => () => state.dispose());
  function Page() {
    (0, import_react3.useSyncExternalStore)((fn) => ctx.locale.subscribe(fn), () => ctx.locale.getSnapshot());
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(DatabasePage, { state, t });
  }
  ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: id, locale: id }, Page)));
  ctx.effect(() => ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({ name: "sidebar.panellist", id, order: 11, locale: id, label: () => t("title") }, DatabaseIcon)));
}

return module.exports}});
