// src/host/worker.ts
import { parentPort, workerData } from "node:worker_threads";

// src/host/database.ts
import { randomUUID } from "node:crypto";
import { lstatSync, realpathSync, mkdtempSync, linkSync, unlinkSync, rmSync, statSync as statSync2, accessSync, constants, openSync, closeSync, readFileSync, writeFileSync, fstatSync } from "node:fs";
import { isAbsolute, dirname, basename, join as join2, relative, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

// src/shared/contract.ts
var NEW_COLUMN_TYPES = ["TEXT", "INTEGER", "REAL"];
var RECENT_LIMIT = 20;
var isWellFormedText = (v) => typeof v === "string" && v.isWellFormed();
var str = (v, max = 4096) => isWellFormedText(v) && v.length > 0 && v.length <= max;
var absolutePath = (v) => str(v) && v.startsWith("/") && !v.includes("\0");
var isSQLiteCompanionName = (name) => /-(?:journal|wal|shm)$/i.test(name);
function databaseFileName(value) {
  if (!str(value, 255) || !value.trim() || /[\/\\\p{Cc}]|[. ]$/u.test(value)) return;
  const name = value.lastIndexOf(".") > 0 ? value : `${value}.sqlite`;
  if (!isSQLiteCompanionName(name) && new TextEncoder().encode(name).length <= 255) return name;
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
var asciiFold = (name) => name.replace(/[A-Z]/g, (c) => c.toLowerCase());
function newName(value) {
  if (!isWellFormedText(value)) return;
  const name = value.trim();
  if (name.length && [...name].length <= 64 && !new RegExp("\\p{Cc}", "u").test(value)) return name;
}
function validColumns(columns) {
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 16) return false;
  const names = /* @__PURE__ */ new Set(["id"]);
  for (const column of columns) {
    if (!obj(column) || !keys(column, ["name", "type"]) || !NEW_COLUMN_TYPES.includes(column.type)) return false;
    const name = newName(column.name);
    if (!name || names.has(asciiFold(name))) return false;
    names.add(asciiFold(name));
  }
  return true;
}
function validFields(values) {
  if (!Array.isArray(values) || values.length > 256) return false;
  const names = /* @__PURE__ */ new Set();
  for (const field of values) {
    if (!obj(field) || !keys(field, ["column", "value"]) || !str(field.column) || field.column.includes("\0") || !isScalar(field.value)) return false;
    const name = asciiFold(field.column);
    if (names.has(name)) return false;
    names.add(name);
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
    const name = newName(v.table);
    return keys(v, ["action", "dbId", "table", "columns"]) && !!name && !asciiFold(name).startsWith("sqlite_") && validColumns(v.columns);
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

// src/host/files.ts
import { opendirSync, statSync } from "node:fs";
import { join } from "node:path";
function listChildFolders(path, cancelled) {
  const dir = opendirSync(path);
  const folders = [];
  let partial = false, examined = 0, bytes2 = 0;
  try {
    for (; ; ) {
      if (cancelled()) break;
      const entry = dir.readSync();
      if (!entry) break;
      if (++examined > 5e3) {
        partial = true;
        break;
      }
      if (!entry.name.isWellFormed() || entry.name.includes("\uFFFD")) continue;
      const child = join(path, entry.name);
      if (!absolutePath(child)) continue;
      if (!entry.isDirectory()) {
        if (!entry.isSymbolicLink()) continue;
        try {
          if (!statSync(child).isDirectory()) continue;
        } catch {
          continue;
        }
      }
      const item = { path: child, name: entry.name };
      bytes2 += Buffer.byteLength(JSON.stringify(item)) + 1;
      if (folders.length === 500 || bytes2 > 900 * 1024) {
        partial = true;
        break;
      }
      folders.push(item);
    }
  } finally {
    dir.closeSync();
  }
  folders.sort((a, b) => a.name.localeCompare(b.name));
  return { folders, partial };
}

// src/host/database.ts
var StoreError = class extends Error {
  code;
  constructor(code) {
    super(code);
    this.code = code;
  }
};
function contained(path, root) {
  const r = relative(root, path);
  return r === "" || r !== ".." && !r.startsWith("../") && !isAbsolute(r);
}
function lexicalUnder(path, root) {
  return contained(path.normalize("NFD").toLowerCase(), root.normalize("NFD").toLowerCase());
}
function fail(code) {
  throw new StoreError(code);
}
function canonical(path) {
  try {
    return realpathSync.native(path);
  } catch {
    return fail("denied");
  }
}
function canonicalIfPresent(path) {
  try {
    return realpathSync.native(path);
  } catch (e) {
    if (e.code === "ENOENT") return path;
    return fail(classifyCreateError(e));
  }
}
function ident(path, kind) {
  try {
    const s = lstatSync(path, { bigint: true });
    if (s.isSymbolicLink() || !(kind === "file" ? s.isFile() && s.nlink === 1n : s.isDirectory())) return fail("file-changed");
    return { dev: s.dev, ino: s.ino };
  } catch (e) {
    if (e instanceof StoreError) throw e;
    return fail("file-changed");
  }
}
function identityKey(i) {
  return `${i.dev}:${i.ino}`;
}
function same(a, b) {
  return a.dev === b.dev && a.ino === b.ino;
}
function refuseSidecars(path) {
  for (const suffix of ["-journal", "-wal", "-shm"]) {
    try {
      lstatSync(path + suffix);
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    fail("exists");
  }
}
function quietClose(db) {
  try {
    db?.close();
  } catch {
  }
}
function classifyCreateError(e) {
  const n = typeof e?.errcode === "number" ? e.errcode & 255 : -1;
  if (n === 26 || n === 11) return "not-sqlite";
  if (n === 5 || n === 6 || e?.code === "EBUSY" || e?.code === "EAGAIN") return "busy";
  if (n === 3 || n === 8 || n === 23 || ["EACCES", "EPERM", "EROFS"].includes(e?.code)) return "denied";
  if (e?.code === "ENOENT" || e?.code === "ENOTDIR") return "file-changed";
  if (e?.code === "EEXIST") return "exists";
  return "unavailable";
}
function sqliteError(e) {
  return fail(classifyCreateError(e));
}
var DatabaseStore = class {
  current;
  policy;
  publishLink;
  constructor(policy, publishLink = linkSync) {
    this.policy = policy;
    this.publishLink = publishLink;
  }
  boundaries() {
    const home = canonical(this.policy.home), profile = canonical(this.policy.dir), install = canonical(this.policy.installAnchor);
    const profiles = join2(home, "profiles");
    return { home, workspaces: join2(home, "workspaces"), denied: [profile, install, this.policy.appRoot ? canonical(this.policy.appRoot) : install, profiles, canonicalIfPresent(profiles)] };
  }
  allowedWorkspaces(root) {
    return this.policy.workspaces.filter((w) => {
      try {
        return isAbsolute(w) && contained(w, root) && canonical(w) === resolve(w) && statSync2(w).isDirectory();
      } catch {
        return false;
      }
    });
  }
  path(input) {
    if (!absolutePath(input) || basename(input) === "." || basename(input) === "..") return fail("bad-request");
    const candidate = join2(canonical(dirname(input)), basename(input));
    try {
      if (lstatSync(candidate).isSymbolicLink()) return candidate;
      return canonical(candidate);
    } catch (e) {
      if (e.code === "ENOENT") return candidate;
      if (e instanceof StoreError) throw e;
      return sqliteError(e);
    }
  }
  writableExisting(input, path) {
    try {
      const lexical = resolve(input), { home, workspaces, denied } = this.boundaries();
      if (denied.some((root) => lexicalUnder(path, root) || lexicalUnder(lexical, root))) return false;
      if (lexicalUnder(lexical, home) && !contained(path, home)) return false;
      return !contained(path, home) || this.allowedWorkspaces(workspaces).some((w) => contained(path, w));
    } catch {
      return false;
    }
  }
  listFolders(input = homedir(), cancelled = () => false) {
    if (!absolutePath(input)) return fail("bad-request");
    if (cancelled()) return fail("cancelled");
    const path = canonical(input), before = ident(path, "dir"), parent = dirname(path);
    try {
      const result = listChildFolders(path, cancelled);
      if (cancelled()) return fail("cancelled");
      if (canonical(input) !== path || !same(before, ident(path, "dir"))) return fail("file-changed");
      let folderIdentity = null;
      try {
        accessSync(path, constants.W_OK | constants.X_OK);
        folderIdentity = identityKey(before);
      } catch {
      }
      return { path, parent: parent !== path ? parent : null, folderIdentity, ...result };
    } catch (e) {
      if (e instanceof StoreError) throw e;
      return sqliteError(e);
    }
  }
  async createIn(directory, name, folderIdentity, signal, gate) {
    const filename = databaseFileName(name);
    if (!filename || !absolutePath(directory) || resolve(directory) !== directory) return fail("bad-request");
    return this.create(join2(directory, filename), signal, gate, { directory, folderIdentity });
  }
  checkParent(input, path, parent) {
    try {
      if (this.path(input) !== path || !same(ident(dirname(path), "dir"), parent)) fail("file-changed");
    } catch (e) {
      if (e instanceof StoreError && e.code === "denied") fail("file-changed");
      throw e;
    }
  }
  checkTarget(t) {
    this.checkParent(t.input, t.path, t.parent);
    if (!same(ident(t.path, "file"), t.file)) fail("file-changed");
  }
  connect(path, mode) {
    let db;
    try {
      const url = pathToFileURL(path);
      url.searchParams.set("mode", mode);
      db = new DatabaseSync(url.href, { readOnly: mode === "ro", allowExtension: false, enableDoubleQuotedStringLiterals: false });
      db.enableDefensive(true);
      db.exec("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=500");
      db.prepare("SELECT count(*) FROM sqlite_schema").get();
      return db;
    } catch (e) {
      quietClose(db);
      return sqliteError(e);
    }
  }
  publish(target, mode) {
    this.checkTarget(target);
    const db = this.connect(target.path, mode);
    let dataSupported;
    try {
      dataSupported = db.prepare("PRAGMA main.encoding").get()?.encoding === "UTF-8";
      this.checkTarget(target);
    } catch (e) {
      quietClose(db);
      if (e instanceof StoreError) throw e;
      return sqliteError(e);
    }
    const fresh = mode === "rw";
    const info = { id: randomUUID(), path: target.path, mode, dataSupported, canEnableWrite: !fresh && dataSupported && this.writableExisting(target.input, target.path) };
    const old = this.current;
    this.current = { info, db, target, fresh };
    quietClose(old?.db);
    return { ...info };
  }
  setWorkspaces(workspaces) {
    this.policy.workspaces = workspaces;
  }
  status() {
    return this.current ? { ...this.current.info } : null;
  }
  async open(input) {
    const path = this.path(input), parent = ident(dirname(path), "dir");
    let file;
    try {
      const s = lstatSync(path, { bigint: true });
      if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1n) return fail("denied");
      file = { dev: s.dev, ino: s.ino };
    } catch (e) {
      if (e instanceof StoreError) throw e;
      return fail(e.code === "ENOENT" ? "not-found" : e.code === "EACCES" || e.code === "EPERM" ? "denied" : "unavailable");
    }
    return this.publish({ path, input, parent, file }, "ro");
  }
  checkRecent(paths, cancelled = () => false) {
    return paths.map((input) => {
      if (cancelled()) return fail("cancelled");
      try {
        const path = this.path(input), parent = ident(dirname(path), "dir"), file = ident(path, "file");
        const target = { path, input, parent, file };
        accessSync(path, constants.R_OK);
        this.checkTarget(target);
        return { path: input, available: true };
      } catch {
        return { path: input, available: false };
      }
    });
  }
  async create(input, signal, gate, expected) {
    const path = this.path(input), parent = ident(dirname(path), "dir");
    if (isSQLiteCompanionName(basename(path))) return fail("bad-request");
    if (expected && (dirname(path) !== expected.directory || identityKey(parent) !== expected.folderIdentity)) return fail("file-changed");
    signal?.throwIfAborted();
    let tmp, published = false;
    try {
      tmp = mkdtempSync(join2(dirname(path), ".sqlite-browser-"));
      const staged = join2(tmp, "database");
      const db = new DatabaseSync(staged, { allowExtension: false, enableDoubleQuotedStringLiterals: false });
      try {
        db.enableDefensive(true);
        db.exec("PRAGMA journal_mode=DELETE; PRAGMA trusted_schema=OFF; PRAGMA user_version=0");
      } finally {
        quietClose(db);
      }
      let file = ident(staged, "file");
      signal?.throwIfAborted();
      this.checkParent(input, path, parent);
      refuseSidecars(path);
      if (gate && Atomics.compareExchange(gate, 0, 0, 2) !== 0) fail("cancelled");
      try {
        this.publishLink(staged, path);
        published = true;
      } catch (e) {
        const code = e.code;
        if (code !== "ENOTSUP" && code !== "EOPNOTSUPP") throw e;
        const bytes2 = readFileSync(staged);
        this.checkParent(input, path, parent);
        refuseSidecars(path);
        const fd = openSync(path, "wx", 384);
        published = true;
        try {
          const st = fstatSync(fd, { bigint: true });
          file = { dev: st.dev, ino: st.ino };
          this.checkTarget({ path, input, parent, file });
          writeFileSync(fd, bytes2);
        } finally {
          closeSync(fd);
        }
      }
      unlinkSync(staged);
      refuseSidecars(path);
      return this.publish({ path, input, parent, file }, "rw");
    } catch (e) {
      if (published) return fail("outcome-unknown");
      if (e instanceof StoreError || e instanceof Error && e.name === "AbortError") throw e;
      return fail(classifyCreateError(e));
    } finally {
      if (tmp) try {
        rmSync(tmp, { recursive: true, force: true });
      } catch {
      }
    }
  }
  async enableWrite(id) {
    const c = this.require(id);
    this.checkTarget(c.target);
    if (c.info.mode === "rw") return { ...c.info };
    if (!c.info.dataSupported || !this.writableExisting(c.target.input, c.info.path)) return fail("read-only");
    let db;
    try {
      db = this.connect(c.info.path, "rw");
    } catch (e) {
      this.checkTarget(c.target);
      throw e;
    }
    try {
      this.checkTarget(c.target);
      if (!this.writableExisting(c.target.input, c.info.path)) return fail("read-only");
    } catch (e) {
      quietClose(db);
      throw e;
    }
    const old = c.db;
    c.db = db;
    c.info = { ...c.info, mode: "rw", canEnableWrite: false };
    quietClose(old);
    return { ...c.info };
  }
  require(id) {
    if (!this.current || this.current.info.id !== id) return fail("stale-db");
    return this.current;
  }
  withDb(id, callback) {
    const c = this.require(id);
    this.checkTarget(c.target);
    return callback(c.db);
  }
  writeTransaction(id, callback) {
    const c = this.require(id);
    const checkIdentity = () => {
      this.checkTarget(c.target);
      if (!c.fresh && !this.writableExisting(c.target.input, c.info.path)) return fail("read-only");
    };
    if (c.info.mode !== "rw") return fail("read-only");
    checkIdentity();
    const db = c.db;
    try {
      db.exec("BEGIN IMMEDIATE");
      checkIdentity();
      const result = callback(db, checkIdentity);
      checkIdentity();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      if (db.isTransaction) {
        try {
          db.exec("ROLLBACK");
        } catch {
          this.dispose();
          return fail("outcome-unknown");
        }
      }
      if (e instanceof StoreError) throw e;
      if (typeof e?.errcode === "number" && (e.errcode & 255) === 19) return fail("constraint");
      return sqliteError(e);
    }
  }
  close(id) {
    const c = this.require(id);
    c.db.close();
    this.current = void 0;
    return null;
  }
  dispose() {
    quietClose(this.current?.db);
    this.current = void 0;
  }
};

// src/host/read.ts
import { createHash } from "node:crypto";
var MAX = 1024 * 1024;
var MAX_TABLES = 1024;
var MAX_COLUMNS = 256;
var MAX_NAME_BYTES = 4096;
var KEY_TEXT_BYTES = 4096;
var GRID_CHARS = 256;
var SEARCH_CHARS = 120;
var BEFORE_BYTES = 240;
var WINDOW_BYTES = BEFORE_BYTES + 4 * SEARCH_CHARS;
var quoteIdentifier = (s) => '"' + s.replaceAll('"', '""') + '"';
var q = quoteIdentifier;
var mainObject = (name) => `main.${q(name)}`;
var from = mainObject;
var bytes = (x) => `CAST(${x} AS BLOB)`;
var jsonSize = (v) => Buffer.byteLength(JSON.stringify(v));
var envelopeSize = (v) => jsonSize({ ok: true, value: v });
var stmt = (db, sql) => {
  const s = db.prepare(sql);
  s.setReadBigInts(true);
  return s;
};
var decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function requireUtf8(db) {
  if (stmt(db, "PRAGMA main.encoding").get()?.encoding !== "UTF-8") throw new StoreError("unsupported");
}
var tableList = `SELECT name,type,wr FROM pragma_table_list
  WHERE schema='main' AND type IN ('table','view','virtual') AND lower(substr(name,1,7)) <> 'sqlite_'`;
function inspect(db, row) {
  const name = String(row.name);
  if (Buffer.byteLength(name) > MAX_NAME_BYTES) throw new StoreError("too-large");
  const columns = [];
  const raw = stmt(db, `SELECT name,type,pk,"notnull",dflt_value IS NOT NULL AS has_default,hidden
      FROM pragma_table_xinfo(?, 'main') WHERE hidden <> 1 ORDER BY cid LIMIT ${MAX_COLUMNS + 1}`);
  for (const c of raw.iterate(name)) {
    if (columns.length >= MAX_COLUMNS || Buffer.byteLength(String(c.name)) > MAX_NAME_BYTES || Buffer.byteLength(String(c.type)) > MAX_NAME_BYTES) throw new StoreError("too-large");
    columns.push({
      name: String(c.name),
      declaredType: String(c.type),
      pkOrder: Number(c.pk),
      notNull: !!c.notnull,
      hasDefault: !!c.has_default,
      generated: Number(c.hidden) >= 2
    });
  }
  const info = { name, kind: row.type, columns };
  const keyIndexes = info.kind === "table" ? columns.map((_, i) => i).filter((i) => columns[i].pkOrder > 0).sort((a, b) => columns[a].pkOrder - columns[b].pkOrder) : [];
  const names = new Set(columns.map((c) => asciiFold(c.name)));
  const rowid = info.kind === "table" && !row.wr && ["rowid", "_rowid_", "oid"].find((id) => !names.has(id));
  let order = rowid ? [q(rowid)] : [];
  if (keyIndexes.length) {
    const index = stmt(db, `SELECT name FROM pragma_index_list(?,'main') WHERE origin='pk'`).get(name)?.name;
    if (typeof index === "string") {
      order = stmt(db, `SELECT name,coll,"desc" FROM pragma_index_xinfo(?,'main') WHERE "key"=1 ORDER BY seqno`).all(index).map((c) => `${q(String(c.name))} COLLATE ${q(String(c.coll))} ${c.desc ? "DESC" : "ASC"}`);
    } else order = keyIndexes.map((i) => q(columns[i].name));
  }
  return { info, order, keyIndexes };
}
function readSchema(db) {
  const tables = [];
  let size = envelopeSize(tables);
  for (const raw of stmt(db, `${tableList} ORDER BY name COLLATE BINARY LIMIT ${MAX_TABLES + 1}`).iterate()) {
    const { info } = inspect(db, raw);
    size += jsonSize(info) + (tables.length ? 1 : 0);
    if (size > MAX || tables.length >= MAX_TABLES) throw new StoreError("too-large");
    tables.push(info);
  }
  return tables;
}
function table(db, name) {
  if (!isWellFormedText(name)) throw new StoreError("bad-request");
  const raw = stmt(db, `${tableList} AND name=? COLLATE BINARY`).get(name);
  if (!raw) throw new StoreError("not-found");
  return inspect(db, raw);
}
function scalar(v) {
  if (v === null) return { type: "null" };
  if (typeof v === "string") return { type: "text", value: v };
  if (typeof v === "bigint") return { type: "integer", value: String(v) };
  if (typeof v === "number" && Number.isFinite(v)) return { type: "real", value: v };
}
function bindScalar(v) {
  return v.type === "null" ? null : v.type === "integer" ? BigInt(v.value) : v.value;
}
function readTableInfo(db, name) {
  return table(db, name).info;
}
function primaryKeyPredicate(info, key, offset = 0) {
  if (info.kind !== "table") throw new StoreError("unsupported");
  const pk = info.columns.filter((c) => c.pkOrder > 0).sort((a, b) => a.pkOrder - b.pkOrder);
  if (!pk.length) throw new StoreError("unsupported");
  if (key.length !== pk.length || key.length > 128 || Array.from(key).some((k) => !isScalar(k) || k.type === "null")) throw new StoreError("bad-request");
  return { where: pk.map((c, j) => {
    const col = q(c.name), param = `?${offset + j + 1}`;
    return `(${col} IS ${param} COLLATE BINARY AND typeof(${col})=typeof(${param}))`;
  }).join(" AND "), args: key.map(bindScalar) };
}
function utf8(v, clippedStart = false, clippedEnd = false) {
  const b = v;
  const continuation = (i) => (b[i] & 192) === 128;
  let start = 0, end = b.length;
  if (clippedStart) while (start < Math.min(end, 3) && continuation(start)) start++;
  if (clippedEnd && end > start) {
    let lead = end - 1;
    while (lead > start && end - lead < 4 && continuation(lead)) lead--;
    const ch = b[lead];
    const expected = ch >= 240 && ch <= 244 ? 4 : ch >= 224 && ch <= 239 ? 3 : ch >= 194 && ch <= 223 ? 2 : 1;
    if (end - lead < expected) end = lead;
  }
  try {
    return decoder.decode(b.subarray(start, end));
  } catch {
    return void 0;
  }
}
function cellProjection(c, i, preview) {
  const x = q(c.name), b = bytes(x);
  return `typeof(${x}) AS t${i}, CASE typeof(${x}) WHEN 'text' THEN ${preview ? `substr(${b},1,${4 * GRID_CHARS})` : b}
    WHEN 'blob' THEN ${preview ? "NULL" : x} ELSE ${x} END AS v${i},
    CASE typeof(${x}) WHEN 'text' THEN length(${b}) WHEN 'blob' THEN length(${x}) ELSE 0 END AS n${i}`;
}
function keyProjection(t) {
  if (t.keyIndexes.length > 128) return [];
  return t.keyIndexes.map((i) => {
    const x = q(t.info.columns[i].name), b = bytes(x);
    return `CASE typeof(${x}) WHEN 'text' THEN CASE WHEN length(${b})<=${KEY_TEXT_BYTES} THEN ${b} END
       WHEN 'integer' THEN ${x} WHEN 'real' THEN ${x} END AS k${i}`;
  });
}
function rowKey(values) {
  if (!values.length || values.length > 128) return;
  const key = values.map(scalar);
  if (key.every((k) => k && k.type !== "null") && jsonSize(key) < MAX - 32768) return key;
}
function projectedKey(t, r) {
  return rowKey(t.keyIndexes.map((i) => {
    const v = r[`k${i}`];
    return v instanceof Uint8Array ? utf8(v) : v;
  }));
}
function decode(t, r, preview) {
  const values = [];
  const cells = t.info.columns.map((_, i) => {
    const v = r[`v${i}`], n = Number(r[`n${i}`]);
    if (r[`t${i}`] === "blob") {
      values.push(preview ? void 0 : v);
      return { type: "blob", bytes: n };
    }
    if (r[`t${i}`] === "text") {
      if (n === 0) {
        values.push("");
        return { type: "text", value: "" };
      }
      if (!(v instanceof Uint8Array)) {
        values.push(void 0);
        return { type: "unsupported" };
      }
      const clipped = n > v.byteLength;
      const text = utf8(v, false, clipped);
      values.push(clipped ? void 0 : text);
      if (text === void 0) return { type: "unsupported" };
      if (preview && (clipped || [...text].length > GRID_CHARS)) {
        return { type: "truncated-text", preview: [...text].slice(0, GRID_CHARS).join("") };
      }
      return { type: "text", value: text };
    }
    const s = scalar(v);
    values.push(s ? v : void 0);
    return s ?? { type: "unsupported" };
  });
  const key = preview ? projectedKey(t, r) : rowKey(t.keyIndexes.map((i) => values[i]));
  return { row: key ? { cells, key } : { cells }, values };
}
function rowRevision(table2, values, definition, schemaVersion) {
  return createHash("sha256").update(JSON.stringify([table2, definition, schemaVersion.toString(), values.map((v) => typeof v === "bigint" ? ["integer", String(v)] : v === null ? ["null"] : v instanceof Uint8Array ? ["blob", Buffer.from(v).toString("base64")] : typeof v === "number" ? ["real", Object.is(v, -0) ? "-0" : String(v)] : ["text", v])])).digest("hex");
}
function orderBy(t, sort, page = false) {
  const cols = t.order.length ? [...t.order] : page ? t.info.columns.filter((c) => c.name !== sort?.column).map((c) => q(c.name)) : [];
  if (sort) {
    if (!t.info.columns.some((c) => c.name === sort.column)) throw new StoreError("bad-request");
    const x = q(sort.column);
    cols.unshift(`${x} ${sort.direction === "desc" ? "DESC" : "ASC"}`);
  }
  return cols.length ? `ORDER BY ${cols.join(", ")}` : "";
}
function readSchemaVersion(db) {
  const version = stmt(db, "PRAGMA main.schema_version").get()?.schema_version;
  if (typeof version !== "bigint") throw new StoreError("unavailable");
  return version;
}
function readPage(db, name, page, sort, filter) {
  return inReadSnapshot(db, () => {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1e7) throw new StoreError("bad-request");
    requireUtf8(db);
    const t = table(db, name);
    const schemaVersion = readSchemaVersion(db).toString();
    if (filter && (!isWellFormedText(filter.query) || !t.info.columns.some((c) => c.name === filter.column))) throw new StoreError("bad-request");
    const x = filter ? q(filter.column) : "";
    const where = filter ? `WHERE typeof(${x})='text' AND instr(${bytes(x)},${bytes("?")})>0` : "";
    const projections = [...t.info.columns.map((c, i) => cellProjection(c, i, true)), ...keyProjection(t)].join(",");
    const s = stmt(db, `SELECT ${projections} FROM ${from(name)} ${where} ${orderBy(t, sort, true)} LIMIT 101 OFFSET ?`);
    const rows = [];
    let hasNext = false, size = envelopeSize({ rows, hasNext: false, table: t.info, schemaVersion });
    for (const r of s.iterate(...filter ? [filter.query] : [], (page - 1) * 100)) {
      if (rows.length === 100) {
        hasNext = true;
        break;
      }
      const { row } = decode(t, r, true);
      size += jsonSize(row) + (rows.length ? 1 : 0);
      if (size > MAX) throw new StoreError("too-large");
      rows.push(row);
    }
    return { rows, hasNext, table: t.info, schemaVersion };
  });
}
function inReadSnapshot(db, fn) {
  if (db.isTransaction) return fn();
  db.exec("BEGIN");
  try {
    return fn();
  } finally {
    db.exec("ROLLBACK");
  }
}
function prepareDropTable(db, name) {
  return inReadSnapshot(db, () => {
    requireUtf8(db);
    const info = readTableInfo(db, name);
    if (info.kind !== "table") throw new StoreError("unsupported");
    const result = { table: info, schemaVersion: readSchemaVersion(db).toString() };
    if (envelopeSize(result) > MAX) throw new StoreError("too-large");
    return result;
  });
}
function readRow(db, name, key) {
  return inReadSnapshot(db, () => {
    requireUtf8(db);
    const t = table(db, name);
    if (!t.keyIndexes.length) throw new StoreError("bad-request");
    const cols = t.info.columns.map((c) => q(c.name));
    const { where, args } = primaryKeyPredicate(t.info, key);
    const sum = cols.map((x) => `CASE typeof(${x}) WHEN 'text' THEN length(${bytes(x)}) WHEN 'blob' THEN length(${x}) ELSE 8 END`).join("+");
    const source = `FROM ${from(name)} WHERE ${where}`;
    const sizes = stmt(db, `SELECT ${sum} AS size ${source} LIMIT 2`).all(...args);
    if (sizes.length !== 1) throw new StoreError(sizes.length ? "unsupported" : "not-found");
    if (Number(sizes[0].size) > MAX) throw new StoreError("too-large");
    const r = stmt(db, `SELECT ${t.info.columns.map((c, i) => cellProjection(c, i, false)).join(",")} ${source} LIMIT 1`).get(...args);
    if (!r) throw new StoreError("not-found");
    const { row, values } = decode(t, r, false);
    const ddl = stmt(db, `SELECT CASE WHEN length(CAST(sql AS BLOB))<=? THEN sql END AS sql FROM main.sqlite_schema WHERE name=? COLLATE BINARY AND type='table'`).get(MAX, name)?.sql;
    if (row.key && typeof ddl === "string" && values.every((v) => v !== void 0)) {
      row.revision = rowRevision(t.info, values, ddl, readSchemaVersion(db));
    }
    const result = { ...row, table: t.info };
    if (envelopeSize(result) > MAX) throw new StoreError("too-large");
    return result;
  });
}
function searchDatabase(db, query, control) {
  if (!isWellFormedText(query) || !query || [...query].length > 200) throw new StoreError("bad-request");
  requireUtf8(db);
  const hits = [];
  const partial = { hits, partial: true };
  let incomplete = false;
  let count = 0, tables = 0, size = envelopeSize({ hits, partial: false });
  function stopped() {
    if (control.cancelled()) throw new StoreError("cancelled");
    return control.now() >= control.deadlineMs;
  }
  if (stopped()) return partial;
  for (const raw of stmt(db, `${tableList} AND type='table' ORDER BY name COLLATE BINARY LIMIT ${MAX_TABLES + 1}`).iterate()) {
    if (stopped() || ++tables > MAX_TABLES) return partial;
    const t = inspect(db, raw);
    if (stopped()) return partial;
    const projections = t.info.columns.flatMap((c, i) => {
      const x = q(c.name), b = bytes(x);
      const position = `CASE WHEN typeof(${x})='text' THEN instr(${b},${bytes("?1")}) ELSE 0 END`;
      return [`${position} AS m${i}`, `CASE WHEN (${position})>0 THEN substr(${b},max(1,(${position})-${BEFORE_BYTES}),${WINDOW_BYTES}) END AS e${i}`];
    });
    const s = stmt(db, `SELECT ${[...projections, ...keyProjection(t)].join(",")} FROM ${from(t.info.name)} ${orderBy(t)} LIMIT ?2`);
    for (const r of s.iterate(query, 1e4 - count)) {
      count++;
      if (stopped()) return partial;
      const i = t.info.columns.findIndex((_, j) => Number(r[`m${j}`]) > 0);
      if (i >= 0) {
        const v = r[`e${i}`];
        const pos = Number(r[`m${i}`]);
        const prefix = Math.min(BEFORE_BYTES, pos - 1);
        const before = utf8(v.subarray(0, prefix), pos > BEFORE_BYTES + 1);
        const after = utf8(v.subarray(prefix), false, v.byteLength === WINDOW_BYTES);
        if (before === void 0 || after === void 0) {
          incomplete = true;
          if (count >= 1e4) return partial;
          continue;
        }
        const contextLength = Math.min(60, SEARCH_CHARS - Math.min(SEARCH_CHARS, [...query].length));
        const context = contextLength ? [...before].slice(-contextLength) : [];
        const excerpt = [...context, ...[...after].slice(0, SEARCH_CHARS - context.length)].join("");
        const key = projectedKey(t, r);
        const hit = { table: t.info.name, column: t.info.columns[i].name, excerpt, ...key ? { key } : {} };
        size += jsonSize(hit) + (hits.length ? 1 : 0);
        if (size > MAX) return partial;
        hits.push(hit);
        if (hits.length >= 100) return partial;
      }
      if (count >= 1e4) return partial;
    }
  }
  return { hits, partial: incomplete };
}

// src/host/write.ts
function write(store2, request, gate, action) {
  if (!isRequest(request)) throw new StoreError("bad-request");
  return store2.writeTransaction(request.dbId, (db, checkIdentity) => {
    requireUtf8(db);
    return action(db, () => {
      checkIdentity();
      if (gate && Atomics.compareExchange(gate, 0, 0, 2) !== 0) throw new StoreError("cancelled");
    });
  });
}
function createTable(store2, request, gate) {
  return write(store2, request, gate, (db, beforeMutation) => {
    const name = newName(request.table);
    if (db.prepare("SELECT 1 FROM main.sqlite_schema WHERE name=? COLLATE NOCASE LIMIT 1").get(name)) throw new StoreError("exists");
    const columns = request.columns.map((c) => `${quoteIdentifier(newName(c.name))} ${c.type}`);
    beforeMutation();
    db.exec(`CREATE TABLE ${mainObject(name)} (id INTEGER PRIMARY KEY, ${columns.join(", ")})`);
    const table2 = readSchema(db).find((t) => t.name === name);
    if (!table2) throw new StoreError("unavailable");
    return table2;
  });
}
function ordinaryTable(db, name) {
  const table2 = readTableInfo(db, name);
  if (table2.kind !== "table") throw new StoreError("unsupported");
  return table2;
}
function dropTable(store2, request, gate) {
  return write(store2, request, gate, (db, beforeMutation) => {
    if (readSchemaVersion(db).toString() !== request.schemaVersion) throw new StoreError("conflict");
    const target = ordinaryTable(db, request.table);
    const reference = db.prepare(`SELECT 1 FROM pragma_table_list AS t
      JOIN pragma_foreign_key_list(t.name, 'main') AS fk
      WHERE t.schema='main' AND t.type IN ('table','shadow')
        AND t.name<>? COLLATE BINARY AND fk."table"=? COLLATE NOCASE LIMIT 1`).get(target.name, target.name);
    if (reference) throw new StoreError("table-referenced");
    beforeMutation();
    db.exec(`DROP TABLE ${mainObject(target.name)}`);
    return null;
  });
}
function fields(table2, values, original) {
  return values.map(({ column, value }) => {
    const index = table2.columns.findIndex((c) => c.name === column);
    const meta = table2.columns[index];
    if (!meta || meta.generated || original && meta.pkOrder > 0 || asciiFold(meta.declaredType.trim()) === "blob" || original?.cells[index]?.type === "blob") throw new StoreError("bad-request");
    return { col: quoteIdentifier(meta.name), arg: bindScalar(value) };
  });
}
function insertRow(store2, request, gate) {
  return write(store2, request, gate, (db, beforeMutation) => {
    if (readSchemaVersion(db).toString() !== request.schemaVersion) throw new StoreError("conflict");
    const table2 = ordinaryTable(db, request.table);
    const data = fields(table2, request.values);
    const target = mainObject(table2.name);
    const sql = data.length ? `INSERT OR ABORT INTO ${target} (${data.map((f) => f.col).join(", ")}) VALUES (${data.map(() => "?").join(", ")})` : `INSERT OR ABORT INTO ${target} DEFAULT VALUES`;
    const statement = db.prepare(sql);
    beforeMutation();
    const { changes } = statement.run(...data.map((f) => f.arg));
    if (Number(changes) !== 1) throw new StoreError("constraint");
    return null;
  });
}
function modify(store2, request, gate) {
  return write(store2, request, gate, (db, beforeMutation) => {
    let table2, original;
    try {
      table2 = ordinaryTable(db, request.table);
      if (!table2.columns.some((c) => c.pkOrder > 0)) throw new StoreError("unsupported");
      original = readRow(db, table2.name, request.key);
    } catch (e) {
      if (e instanceof StoreError && e.code === "not-found") throw new StoreError("conflict");
      throw e;
    }
    if (!original.revision) throw new StoreError("unsupported");
    if (original.revision !== request.revision) throw new StoreError("conflict");
    const data = request.action === "update" ? fields(table2, request.values, original) : [];
    const { where, args } = primaryKeyPredicate(table2, request.key, data.length);
    const target = mainObject(table2.name);
    const sql = request.action === "update" ? `UPDATE OR ABORT ${target} SET ${data.map((f) => `${f.col}=?`).join(", ")} WHERE ${where}` : `DELETE FROM ${target} WHERE ${where}`;
    const statement = db.prepare(sql);
    beforeMutation();
    if (Number(statement.run(...data.map((f) => f.arg), ...args).changes) !== 1) throw new StoreError("conflict");
    return null;
  });
}
function updateRow(store2, request, gate) {
  return modify(store2, request, gate);
}
function deleteRow(store2, request, gate) {
  return modify(store2, request, gate);
}

// src/host/worker.ts
if (!parentPort) throw new Error("Worker port unavailable");
var store = new DatabaseStore(workerData.policy);
var cancellations = /* @__PURE__ */ new Map();
var queue = Promise.resolve();
parentPort.on("message", (message) => {
  if (message.cancel) {
    cancellations.get(message.id)?.abort();
    return;
  }
  const { id, request, workspaces, gate } = message;
  const controller = new AbortController();
  cancellations.set(id, controller);
  queue = queue.then(async () => {
    try {
      controller.signal.throwIfAborted();
      if (Atomics.compareExchange(new Int32Array(gate), 1, 0, 1) !== 0) throw new Error("cancelled");
      store.setWorkspaces(workspaces);
      let value;
      switch (request.action) {
        case "prepareDropTable":
          value = store.withDb(request.dbId, (db) => prepareDropTable(db, request.table));
          break;
        case "dropTable":
          value = dropTable(store, request, new Int32Array(gate));
          break;
        case "createTable":
          value = createTable(store, request, new Int32Array(gate));
          break;
        case "insert":
          value = insertRow(store, request, new Int32Array(gate));
          break;
        case "update":
          value = updateRow(store, request, new Int32Array(gate));
          break;
        case "delete":
          value = deleteRow(store, request, new Int32Array(gate));
          break;
        case "status":
          value = store.status();
          break;
        case "open":
          value = await store.open(request.path);
          break;
        case "checkRecent":
          value = store.checkRecent(request.paths, () => Atomics.load(new Int32Array(gate), 2) === 1);
          break;
        case "listFolders":
          value = store.listFolders(request.path, () => Atomics.load(new Int32Array(gate), 2) === 1);
          break;
        case "create":
          value = await store.createIn(request.directory, request.name, request.folderIdentity, controller.signal, new Int32Array(gate));
          break;
        case "enableWrite":
          value = await store.enableWrite(request.dbId);
          break;
        case "close":
          value = store.close(request.dbId);
          break;
        case "schema":
          value = store.withDb(request.dbId, readSchema);
          break;
        case "page":
          value = store.withDb(request.dbId, (db) => readPage(db, request.table, request.page, request.sort, request.filter));
          break;
        case "row":
          value = store.withDb(request.dbId, (db) => readRow(db, request.table, request.key));
          break;
        case "search":
          value = store.withDb(request.dbId, (db) => searchDatabase(db, request.query, { deadlineMs: performance.now() + 3e3, now: () => performance.now(), cancelled: () => Atomics.load(new Int32Array(gate), 2) === 1 }));
          break;
      }
      parentPort.postMessage({ id, value });
    } catch (e) {
      parentPort.postMessage({ id, error: e instanceof StoreError ? e.code : classifyCreateError(e) });
    } finally {
      cancellations.delete(id);
    }
  });
});
