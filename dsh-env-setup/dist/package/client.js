window.__ModuleLoader__.load({
  id: "dsh-env-setup",
  factory(require) {
    const module = { exports: {} };
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// client/entry.js
var entry_exports = {};
__export(entry_exports, {
  EnvironmentSection: () => EnvironmentSection,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(entry_exports);

// shared/contract.js
var ENV_ENDPOINTS = Object.freeze({
  list: "dsh-env-setup/list",
  reveal: "dsh-env-setup/reveal",
  save: "dsh-env-setup/save"
});

// client/copy.js
var en = {
  title: "Environment",
  add: "Add",
  remove: "Remove new row",
  save: "Save",
  saving: "Saving\u2026",
  deleteVariable: "Delete variable",
  undoDelete: "Undo",
  pendingRemoval: "Will be deleted on save",
  key: "Key",
  value: "Value",
  show: "Show value",
  hide: "Hide value",
  empty: "No environment variables in the Home file.",
  loading: "Reading environment\u2026",
  unknown: "Unknown",
  age: "Age in days",
  updated: "Last changed in this editor",
  restart: "Restart DSH to apply the changes.",
  launchLoaded: "Loaded from the home .env",
  launchProcess: "Overridden by the launch environment",
  launchProject: "Overridden by .env in the launch directory",
  launchRestart: "Restart required",
  hiddenMultilineDraft: "Multiline draft hidden. Use Show value to edit it.",
  readOnly: "This key cannot be edited in the editor.",
  reload: "Read again",
  reloadWarning: "Reading again discards unsaved edits.",
  cancel: "Cancel",
  unreadable: "Could not read the environment file.",
  "invalid-key": "Enter a valid environment variable name.",
  "duplicate-key": "This key is duplicated.",
  "invalid-value": "This value cannot be saved without changes to its contents.",
  "unsafe-file": "This environment file cannot be edited safely.",
  "write-failed": "Could not write the environment file.",
  busy: "The environment file is busy.",
  "not-found": "The variable was not found.",
  conflict: "The file changed. Read it again before saving.",
  "reveal-failed": "Could not show the value.",
  "save-unconfirmed": "Could not confirm the save.",
  "connection-reset": "The connection changed. Read the environment again.",
  "invalid-request": "The request could not be completed."
};
var ru = {
  title: "\u041E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u0435",
  add: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C",
  remove: "\u0423\u0431\u0440\u0430\u0442\u044C \u043D\u043E\u0432\u0443\u044E \u0441\u0442\u0440\u043E\u043A\u0443",
  save: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C",
  saving: "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u2026",
  deleteVariable: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0443\u044E",
  undoDelete: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C",
  pendingRemoval: "\u0411\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u043F\u0440\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0438",
  key: "\u041A\u043B\u044E\u0447",
  value: "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
  show: "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
  hide: "\u0421\u043A\u0440\u044B\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435",
  empty: "\u0412 \u0434\u043E\u043C\u0430\u0448\u043D\u0435\u043C \u0444\u0430\u0439\u043B\u0435 \u043D\u0435\u0442 \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0445 \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F.",
  loading: "\u0427\u0442\u0435\u043D\u0438\u0435 \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F\u2026",
  unknown: "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E",
  age: "\u0412\u043E\u0437\u0440\u0430\u0441\u0442 \u0432 \u0434\u043D\u044F\u0445",
  updated: "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u0432 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0435",
  restart: "\u041F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u0435 DSH, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F",
  launchLoaded: "\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043E \u0438\u0437 \u0434\u043E\u043C\u0430\u0448\u043D\u0435\u0433\u043E .env",
  launchProcess: "\u041F\u0435\u0440\u0435\u043A\u0440\u044B\u0442\u043E \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u0435\u043C \u0437\u0430\u043F\u0443\u0441\u043A\u0430",
  launchProject: "\u041F\u0435\u0440\u0435\u043A\u0440\u044B\u0442\u043E .env \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430 \u0437\u0430\u043F\u0443\u0441\u043A\u0430",
  launchRestart: "\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u043A",
  hiddenMultilineDraft: "\u041C\u043D\u043E\u0433\u043E\u0441\u0442\u0440\u043E\u0447\u043D\u044B\u0439 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0441\u043A\u0440\u044B\u0442. \u0427\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0433\u043E, \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435\xBB.",
  readOnly: "\u042D\u0442\u043E\u0442 \u043A\u043B\u044E\u0447 \u043D\u0435\u043B\u044C\u0437\u044F \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0432 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0435.",
  reload: "\u041F\u0435\u0440\u0435\u0447\u0438\u0442\u0430\u0442\u044C",
  reloadWarning: "\u041F\u0440\u0438 \u043F\u0435\u0440\u0435\u0447\u0438\u0442\u044B\u0432\u0430\u043D\u0438\u0438 \u043D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u043F\u0440\u0430\u0432\u043A\u0438 \u0431\u0443\u0434\u0443\u0442 \u0441\u0431\u0440\u043E\u0448\u0435\u043D\u044B.",
  cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
  unreadable: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F.",
  "invalid-key": "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0438\u043C\u044F \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u0439 \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F.",
  "duplicate-key": "\u042D\u0442\u043E\u0442 \u043A\u043B\u044E\u0447 \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u0442\u0441\u044F.",
  "invalid-value": "\u042D\u0442\u043E \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043D\u0435\u043B\u044C\u0437\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0431\u0435\u0437 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u0435\u0433\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0433\u043E.",
  "unsafe-file": "\u042D\u0442\u043E\u0442 \u0444\u0430\u0439\u043B \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F \u043D\u0435\u043B\u044C\u0437\u044F \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E.",
  "write-failed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u0444\u0430\u0439\u043B \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F.",
  busy: "\u0424\u0430\u0439\u043B \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u044F \u0437\u0430\u043D\u044F\u0442.",
  "not-found": "\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430.",
  conflict: "\u0424\u0430\u0439\u043B \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u041F\u0435\u0440\u0435\u0447\u0438\u0442\u0430\u0439\u0442\u0435 \u0435\u0433\u043E \u043F\u0435\u0440\u0435\u0434 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u043C.",
  "reveal-failed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435.",
  "save-unconfirmed": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435",
  "connection-reset": "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u043E\u0441\u044C. \u041F\u0435\u0440\u0435\u0447\u0438\u0442\u0430\u0439\u0442\u0435 \u043E\u043A\u0440\u0443\u0436\u0435\u043D\u0438\u0435.",
  "invalid-request": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0440\u043E\u0441."
};
var copy = { en, ru, zh: en };
var errorKey = (code) => Object.hasOwn(en, code) ? code : "invalid-request";

// client/EnvironmentSection.jsx
var import_react = require("react");

// client/editor-state.js
var DAY = 864e5;
function updateAge(iso, nowMs) {
  const time = iso === null ? NaN : Date.parse(iso);
  const days = Number.isFinite(time) ? Math.max(0, Math.floor((nowMs - time) / DAY)) : null;
  return { days, tone: days === null || days >= 91 ? "red" : days >= 61 ? "yellow" : "green" };
}
var initial = () => ({ status: "idle", rows: [], canSave: false, saving: false, restart: false });
function createEditor({ call }) {
  let snapshot = initial();
  let rows = [];
  let revision;
  let nextId = 0;
  let disposed = false;
  let generation = 0;
  let operation;
  const reveals = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  const ready = () => !disposed && snapshot.status === "ready" && !snapshot.saving;
  function cancelReveal(id2) {
    const request = reveals.get(id2);
    reveals.delete(id2);
    request?.abort();
  }
  function invalidate() {
    generation++;
    operation?.abort();
    operation = void 0;
    for (const id2 of reveals.keys()) cancelReveal(id2);
  }
  function staged() {
    const changes = [];
    const errors = /* @__PURE__ */ new Map();
    const counts = /* @__PURE__ */ new Map();
    for (const row of rows) if (row.key) counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
    for (const row of rows) {
      if (row.pendingRemoval) {
        changes.push({ key: row.key, remove: true });
        continue;
      }
      if (row.isNew) {
        if (!row.key && !row.draft) continue;
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(row.key)) errors.set(row.id, "invalid-key");
        else if (counts.get(row.key) > 1) errors.set(row.id, "duplicate-key");
        changes.push({ key: row.key, value: row.draft ?? "" });
      } else if (row.draft !== void 0) changes.push({ key: row.key, value: row.draft });
      if (row.draft !== void 0 && (row.draft.includes("\0") || !row.draft.isWellFormed()) && !errors.has(row.id)) {
        errors.set(row.id, "invalid-value");
      }
    }
    return { changes, errors };
  }
  function publish(patch = {}) {
    const { changes, errors } = staged();
    snapshot = { ...snapshot, ...patch, rows: rows.map((row) => {
      const { id: id2, key, updatedAt, editable, isNew, launchStatus, visible = false, draft, revealed } = row;
      if (row.pendingRemoval) return { id: id2, key, updatedAt, editable, isNew, launchStatus, pendingRemoval: true, value: "", error: row.error };
      const multi = /[\r\n]/.test(draft ?? "");
      return {
        id: id2,
        key,
        updatedAt,
        editable,
        isNew,
        launchStatus,
        visible,
        revealing: reveals.has(id2),
        canReveal: visible || !isNew && draft === void 0 || Boolean(draft),
        value: visible ? draft ?? revealed ?? "" : multi ? "" : draft ?? "",
        hiddenMultilineDraft: !visible && multi,
        masked: !visible && (multi || !isNew && draft === void 0),
        error: errors.get(id2) ?? row.error
      };
    }) };
    snapshot.canSave = ready() && !blockedSave() && changes.length > 0 && errors.size === 0;
    for (const listener of listeners) listener();
  }
  function blockedSave() {
    return snapshot.error === "conflict" || snapshot.error === "save-unconfirmed";
  }
  function accept(value) {
    revision = value.revision;
    rows = value.rows.map(({ key, updatedAt, editable, launchStatus }) => ({ id: ++nextId, key, updatedAt, editable, launchStatus }));
  }
  async function load() {
    if (disposed || snapshot.saving) return;
    invalidate();
    const current = generation;
    const request = operation = new AbortController();
    rows = [];
    revision = void 0;
    publish({ status: "loading", error: void 0 });
    try {
      const result = await call("list", {}, request.signal);
      if (current !== generation) return;
      if (!result.ok) {
        publish({ status: "read-error", error: "unreadable" });
        return;
      }
      accept(result.value);
      publish({ status: "ready" });
    } catch {
      if (current === generation) publish({ status: "read-error", error: "unreadable" });
    } finally {
      if (operation === request) operation = void 0;
    }
  }
  async function toggleReveal(id2) {
    if (!ready()) return;
    const row = rows.find((row2) => row2.id === id2);
    if (!row || row.pendingRemoval) return;
    if (row.visible || reveals.has(id2)) {
      cancelReveal(id2);
      row.visible = false;
      row.revealed = void 0;
      publish();
    } else if (row.draft) {
      row.visible = true;
      publish();
    } else if (!row.isNew && row.draft === void 0) {
      const current = generation;
      const request = new AbortController();
      reveals.set(id2, request);
      row.error = void 0;
      publish();
      const active = () => current === generation && reveals.get(id2) === request;
      try {
        const result = await call("reveal", { key: row.key, revision }, request.signal);
        if (!active()) return;
        if (!result.ok) row.error = result.error.code;
        else {
          row.visible = true;
          row.revealed = result.value.value;
        }
      } catch {
        if (active()) row.error = "reveal-failed";
      } finally {
        if (active()) {
          reveals.delete(id2);
          publish(row.error === "conflict" ? { error: "conflict" } : {});
        }
      }
    }
  }
  async function save() {
    if (!snapshot.canSave) return;
    const { changes } = staged();
    invalidate();
    const current = generation;
    const request = operation = new AbortController();
    for (const row of rows) row.error = void 0;
    publish({ saving: true, error: void 0 });
    try {
      const result = await call("save", { revision, changes }, request.signal);
      if (current !== generation) return;
      if (result.ok) {
        accept(result.value);
        publish({ saving: false, restart: snapshot.restart || result.value.changed === true });
      } else {
        const { code, key } = result.error;
        const row = rows.find((row2) => row2.key === key);
        if (row) row.error = code;
        publish({ saving: false, error: row ? void 0 : code });
      }
    } catch {
      if (current === generation) publish({ saving: false, error: "save-unconfirmed" });
    } finally {
      if (operation === request) operation = void 0;
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    load,
    toggleReveal,
    save,
    add() {
      if (!ready()) return;
      const id2 = ++nextId;
      rows.push({ id: id2, key: "", isNew: true, editable: true, updatedAt: null });
      publish();
      return id2;
    },
    removeNew(id2) {
      if (!ready()) return;
      rows = rows.filter((row) => row.id !== id2 || !row.isNew);
      publish();
    },
    toggleRemove(id2) {
      if (!ready()) return;
      const row = rows.find((row2) => row2.id === id2 && !row2.isNew && row2.editable);
      if (!row) return;
      cancelReveal(id2);
      row.pendingRemoval = !row.pendingRemoval;
      row.visible = false;
      row.revealed = void 0;
      row.error = void 0;
      publish();
    },
    setKey(id2, key) {
      if (!ready()) return;
      const row = rows.find((row2) => row2.id === id2 && row2.isNew);
      if (!row) return;
      row.key = key;
      row.error = void 0;
      publish();
    },
    setValue(id2, value) {
      if (!ready()) return;
      const row = rows.find((row2) => row2.id === id2 && row2.editable && !row2.pendingRemoval);
      if (!row) return;
      cancelReveal(id2);
      row.draft = value;
      row.revealed = void 0;
      row.error = void 0;
      publish();
    },
    reset() {
      if (disposed) return;
      const unconfirmed = snapshot.saving || snapshot.error === "save-unconfirmed";
      invalidate();
      rows = [];
      revision = void 0;
      publish({ ...initial(), status: "reset", error: unconfirmed ? "save-unconfirmed" : "connection-reset" });
    },
    dispose() {
      invalidate();
      disposed = true;
      listeners.clear();
      rows = [];
      revision = void 0;
      snapshot = initial();
    }
  };
}

// client/environment.css
var environment_default = "/* Native ModelsSection dimensions, using DSH theme aliases and local scoping. */\n.dsh-env-editor {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  max-width: 720px;\n  color: var(--dsw-alias-label-primary);\n}\n.dsh-env-editor .env-header,\n.dsh-env-editor .env-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }\n.dsh-env-editor h2 { margin: 0 auto 0 0; font-size: 16px; line-height: 24px; font-weight: 500; }\n.dsh-env-editor .env-rows { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }\n.dsh-env-editor .env-card {\n  border: 0.5px solid var(--dsw-alias-settings-card-stroke);\n  background: var(--dsw-alias-settings-card-fill);\n  border-radius: var(--dsw-radius-xl);\n  padding: 12px 14px;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.dsh-env-editor .env-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto; align-items: start; gap: 10px; }\n.dsh-env-editor .env-name { align-self: center; overflow-wrap: anywhere; font-size: 14px; line-height: 22px; font-weight: 500; }\n.dsh-env-editor .env-input {\n  box-sizing: border-box;\n  width: 100%;\n  height: 32px;\n  padding: 0 10px;\n  border: 0.5px solid var(--dsw-alias-border-l4);\n  border-radius: var(--dsw-radius-md);\n  font: inherit;\n  font-size: 14px;\n  line-height: 22px;\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n}\n.dsh-env-editor textarea.env-input { display: block; min-height: 32px; height: auto; padding-block: 4px; resize: vertical; }\n.dsh-env-editor .env-input:focus { outline: none; border-color: var(--dsw-alias-state-business-primary); }\n.dsh-env-editor .env-input[aria-invalid='true'] { border-color: var(--dsw-alias-state-error-primary); }\n.dsh-env-editor .env-input::placeholder { color: var(--dsw-alias-label-dimmed); }\n.dsh-env-editor .env-value .env-input::placeholder { color: var(--dsw-alias-label-primary); opacity: 1; }\n.dsh-env-editor .env-value { position: relative; }\n.dsh-env-editor .env-eye-padding { padding-right: 40px; }\n.dsh-env-editor .env-eye {\n  position: absolute;\n  inset: 1px 1px auto auto;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 32px;\n  height: 30px;\n  padding: 0;\n  border: none;\n  border-radius: var(--dsw-radius-md);\n  background: none;\n  color: var(--dsw-alias-label-secondary);\n  cursor: pointer;\n}\n.dsh-env-editor .env-eye:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }\n.dsh-env-editor .env-primary,\n.dsh-env-editor .env-secondary {\n  box-sizing: border-box;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 4px;\n  height: 36px;\n  padding: 0 14px;\n  border: none;\n  border-radius: var(--dsw-radius-md);\n  font: inherit;\n  font-size: 14px;\n  line-height: 22px;\n  cursor: pointer;\n}\n.dsh-env-editor .env-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }\n.dsh-env-editor .env-secondary { border: 0.5px solid var(--dsw-alias-border-l3); background: transparent; color: var(--dsw-alias-label-primary); }\n.dsh-env-editor .env-row .env-secondary { height: 32px; padding: 0 10px; }\n.dsh-env-editor .env-primary:focus-visible,\n.dsh-env-editor .env-secondary:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }\n.dsh-env-editor button:disabled { opacity: 0.4; cursor: default; }\n@media (hover: hover) {\n  .dsh-env-editor .env-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }\n  .dsh-env-editor .env-secondary:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }\n  .dsh-env-editor .env-eye:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }\n}\n.dsh-env-editor .env-muted,\n.dsh-env-editor .env-empty,\n.dsh-env-editor .env-error,\n.dsh-env-editor .env-restart,\n.dsh-env-editor .env-age { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }\n.dsh-env-editor .env-empty { padding: 12px; border: 1px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-lg); text-align: center; }\n.dsh-env-editor .env-error { color: var(--dsw-alias-state-error-primary); }\n.dsh-env-editor .env-restart { margin-right: auto; color: var(--dsw-alias-state-success-primary); }\n.dsh-env-editor .env-age { display: flex; align-items: center; gap: 6px; }\n.dsh-env-editor .env-dot { display: inline-block; flex: none; width: 8px; height: 8px; border-radius: 50%; corner-shape: round; }\n.dsh-env-editor .env-dot[data-tone='green'] { background: var(--dsw-alias-state-success-primary); }\n.dsh-env-editor .env-dot[data-tone='yellow'] { background: var(--dsw-alias-state-warn-label); }\n.dsh-env-editor .env-dot[data-tone='red'] { background: var(--dsw-alias-state-error-primary); }\n.dsh-env-editor .env-key-cell { display: flex; min-width: 0; align-self: center; align-items: center; gap: 6px; }\n.dsh-env-editor .env-launch-dot { position: relative; cursor: help; }\n.dsh-env-editor .env-launch-dot:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 3px; }\n.dsh-env-editor .env-launch-dot:is(:hover, :focus)::after {\n  content: attr(data-tooltip);\n  position: absolute;\n  z-index: 1;\n  top: 100%;\n  left: 0;\n  width: max-content;\n  max-width: min(220px, 42vw);\n  padding: 4px 8px;\n  border: 0.5px solid var(--dsw-alias-border-l3);\n  border-radius: var(--dsw-radius-md);\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n  font-size: 12px;\n  line-height: 18px;\n  pointer-events: none;\n}\n.dsh-env-editor .env-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }\n\n.dsh-env-editor .env-trash { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-secondary); background: transparent; cursor: pointer; }\n.dsh-env-editor .env-trash:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }\n.dsh-env-editor .env-removal { align-self: center; }\n@media (hover: hover) {\n  .dsh-env-editor .env-trash:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-interactive-bg-hover); }\n}\n";

// client/EnvironmentSection.jsx
var import_jsx_runtime = require("react/jsx-runtime");
var EYE_CONTOUR = "M1.5 8C2.9 5.25 5.25 3.5 8 3.5C10.75 3.5 13.1 5.25 14.5 8C13.1 10.75 10.75 12.5 8 12.5C5.25 12.5 2.9 10.75 1.5 8Z";
var EYE_PATH = `${EYE_CONTOUR}M10 8C10 9.1 9.1 10 8 10C6.9 10 6 9.1 6 8C6 6.9 6.9 6 8 6C9.1 6 10 6.9 10 8Z`;
var EYE_OFF_PATH = `${EYE_CONTOUR}M2.5 2.5L13.5 13.5`;
var TRASH_PATH = "M1.28149 3.88831H14.7187 M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833 M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831 M6.44946 6.98926V11.1238 M9.55054 6.98926V11.1238";
var initial2 = { status: "idle", rows: [] };
var pending = () => initial2;
var noSubscribe = () => () => {
};
function Age({ iso, t, locale }) {
  const { days, tone } = updateAge(iso, Date.now());
  const label = days === null ? t("unknown") : `${t("age")}: ${new Intl.NumberFormat(locale).format(days)}`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-age", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "env-dot", "data-tone": tone, "aria-hidden": "true" }),
    days === null ? t("unknown") : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { dateTime: iso, title: `${t("updated")} \xB7 ${label}`, children: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "env-sr", children: ` \xB7 ${t("updated")} \xB7 ${label}` })
    ] })
  ] });
}
var launchLabels = {
  loaded: ["green", "launchLoaded"],
  "overridden-process": ["yellow", "launchProcess"],
  "overridden-project": ["yellow", "launchProject"],
  "restart-required": ["red", "launchRestart"]
};
function LaunchDot({ status, t }) {
  if (!Object.hasOwn(launchLabels, status)) return null;
  const [tone, key] = launchLabels[status];
  const label = t(key);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "span",
    {
      className: "env-dot env-launch-dot",
      "data-tone": tone,
      "data-tooltip": label,
      role: "img",
      tabIndex: 0,
      "aria-label": label
    }
  );
}
function EnvironmentRow({ row, editor, t, locale, saving, focusId }) {
  const id2 = (0, import_react.useId)();
  const keyInput = (0, import_react.useRef)(null);
  (0, import_react.useLayoutEffect)(() => {
    if (focusId.current === row.id) {
      keyInput.current?.focus();
      focusId.current = void 0;
    }
  });
  const errorId = `${id2}-error`;
  const draftHintId = `${id2}-draft-hint`;
  const readOnly = !row.editable || row.hiddenMultilineDraft;
  const pressed = row.visible || row.revealing;
  const field = {
    id: `${id2}-value`,
    className: `env-input${row.canReveal ? " env-eye-padding" : ""}`,
    "aria-label": row.key ? `${t("value")}: ${row.key}` : t("value"),
    "aria-invalid": row.error === "invalid-value" || void 0,
    "aria-describedby": [row.hiddenMultilineDraft && draftHintId, row.error && errorId].filter(Boolean).join(" ") || void 0,
    autoComplete: "new-password",
    spellCheck: false,
    disabled: saving,
    readOnly: Boolean(readOnly),
    value: row.value,
    placeholder: row.masked ? "****" : void 0,
    onChange: readOnly ? void 0 : (event) => editor.setValue(row.id, event.currentTarget.value)
  };
  function paste(event) {
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!text.includes("\n")) return;
    const { value, selectionStart, selectionEnd } = event.currentTarget;
    event.preventDefault();
    editor.setValue(row.id, value.slice(0, selectionStart ?? value.length) + text + value.slice(selectionEnd ?? value.length));
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "env-card", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-row", children: [
      row.isNew ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          className: "env-input",
          ref: keyInput,
          "aria-label": t("key"),
          placeholder: t("key"),
          autoComplete: "off",
          spellCheck: false,
          value: row.key,
          disabled: saving,
          "aria-invalid": ["invalid-key", "duplicate-key"].includes(row.error) || void 0,
          "aria-describedby": row.error ? errorId : void 0,
          onChange: (event) => editor.setKey(row.id, event.currentTarget.value)
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-key-cell", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LaunchDot, { status: row.launchStatus, t }),
        row.pendingRemoval ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "env-name", children: row.key }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "env-name", htmlFor: field.id, children: row.key })
      ] }),
      row.pendingRemoval ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "env-muted env-removal", role: "status", children: t("pendingRemoval") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-value", children: [
        row.visible ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { ...field, rows: row.value.includes("\n") ? 3 : 1 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { ...field, type: "password", onPaste: readOnly ? void 0 : paste }),
        row.canReveal && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            className: "env-eye",
            type: "button",
            disabled: saving,
            "aria-label": t(pressed ? "hide" : "show"),
            "aria-pressed": Boolean(pressed),
            onClick: () => editor.toggleReveal(row.id),
            children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: pressed ? EYE_OFF_PATH : EYE_PATH }) })
          }
        )
      ] }),
      !row.isNew && row.editable && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: row.pendingRemoval ? "env-secondary" : "env-trash",
          disabled: saving,
          title: t(row.pendingRemoval ? "undoDelete" : "deleteVariable"),
          "aria-label": `${t(row.pendingRemoval ? "undoDelete" : "deleteVariable")}: ${row.key}`,
          onClick: () => editor.toggleRemove(row.id),
          children: row.pendingRemoval ? t("undoDelete") : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: TRASH_PATH }) })
        }
      ),
      row.isNew && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "env-secondary",
          disabled: saving,
          "aria-label": t("remove"),
          onClick: () => editor.removeNew(row.id),
          children: "\xD7"
        }
      )
    ] }),
    !row.isNew && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Age, { iso: row.updatedAt, t, locale }),
    !row.editable && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-muted", children: t("readOnly") }),
    row.hiddenMultilineDraft && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { id: draftHintId, className: "env-muted", children: t("hiddenMultilineDraft") }),
    row.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { id: errorId, role: "alert", className: "env-error", children: t(errorKey(row.error)) })
  ] });
}
function EnvironmentSection({ call, t, locale, onReset }) {
  const [editor, setEditor] = (0, import_react.useState)(null);
  const [confirmReload, setConfirmReload] = (0, import_react.useState)(false);
  const focusId = (0, import_react.useRef)(void 0);
  (0, import_react.useEffect)(() => {
    const controller = createEditor({ call });
    const unsubscribe = onReset?.(() => {
      setConfirmReload(false);
      controller.reset();
    });
    setEditor(controller);
    void controller.load();
    return () => {
      unsubscribe?.();
      controller.dispose();
    };
  }, [call, onReset]);
  const state = (0, import_react.useSyncExternalStore)(editor?.subscribe ?? noSubscribe, editor?.getSnapshot ?? pending);
  const heading = (0, import_react.useId)();
  const ready = state.status === "ready";
  const mayReload = state.status === "read-error" || state.status === "reset" || state.error === "conflict" || state.error === "save-unconfirmed";
  const reload = () => {
    setConfirmReload(false);
    void editor.load();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-env-editor", "aria-labelledby": heading, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: environment_default }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "env-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { id: heading, children: t("title") }),
      ready && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { className: "env-secondary", type: "button", disabled: state.saving, onClick: () => {
        focusId.current = editor.add();
      }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "+" }),
        " ",
        t("add")
      ] })
    ] }),
    state.status === "loading" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-muted", role: "status", children: t("loading") }),
    state.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-error", role: "alert", children: t(errorKey(state.error)) }),
    mayReload && (confirmReload ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-confirm", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-muted", role: "status", children: t("reloadWarning") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "env-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "env-secondary", type: "button", onClick: () => setConfirmReload(false), children: t("cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "env-secondary", type: "button", onClick: reload, children: t("reload") })
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "env-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        className: "env-secondary",
        type: "button",
        onClick: () => ready ? setConfirmReload(true) : reload(),
        children: t("reload")
      }
    ) })),
    ready && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      state.rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-empty", children: t("empty") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "env-rows", children: state.rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        EnvironmentRow,
        {
          ...{ row, editor, t, locale, saving: state.saving, focusId }
        },
        row.id
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "env-actions", children: [
        state.restart && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "env-restart", role: "status", children: t("restart") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "env-primary", type: "button", disabled: !state.canSave, onClick: () => editor.save(), children: t(state.saving ? "saving" : "save") })
      ] })
    ] })
  ] });
}

// client/entry.js
var inject = ["connection", "locale", "slots"];
var id = "dsh-env-setup";
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(id, copy), `${id}: copy`);
  const t = ctx.locale.bind(id);
  const call = async (op, payload, signal) => {
    const result = await ctx.connection.rpc.call("/api", ENV_ENDPOINTS[op], payload, signal);
    if (!result?.ok || typeof result.value?.ok !== "boolean") throw new Error("Transport error");
    return result.value;
  };
  const resets = /* @__PURE__ */ new Set();
  const onReset = (fn) => {
    resets.add(fn);
    return () => resets.delete(fn);
  };
  ctx.effect(() => {
    const generation = ctx.connection.generation;
    let previous = generation.getSnapshot();
    return generation.subscribe(() => {
      const current = generation.getSnapshot();
      const lostOrReplaced = previous !== void 0 && previous !== current;
      previous = current;
      if (lostOrReplaced) for (const reset of resets) reset();
    });
  }, `${id}: connection lifetime`);
  ctx.slots.inject("settings.section", () => ctx.slots.register({
    name: "settings.section",
    id,
    order: 11,
    label: () => t("title"),
    inject: () => ({ call, t, locale: ctx.locale.getLocale().active, onReset })
  }, EnvironmentSection));
}

    return module.exports;
  },
});
