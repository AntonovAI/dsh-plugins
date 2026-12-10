const DAY = 86_400_000;

export function updateAge(iso, nowMs) {
  const time = iso === null ? NaN : Date.parse(iso);
  const days = Number.isFinite(time) ? Math.max(0, Math.floor((nowMs - time) / DAY)) : null;
  return { days, tone: days === null || days >= 91 ? 'red' : days >= 61 ? 'yellow' : 'green' };
}

const initial = () => ({ status: 'idle', rows: [], canSave: false, saving: false, restart: false });

export function createEditor({ call }) {
  let snapshot = initial();
  let rows = [];
  let revision;
  let nextId = 0;
  let disposed = false;
  let generation = 0;
  let operation;
  const reveals = new Map();
  const listeners = new Set();
  const ready = () => !disposed && snapshot.status === 'ready' && !snapshot.saving;

  function cancelReveal(id) {
    const request = reveals.get(id);
    reveals.delete(id);
    request?.abort();
  }

  function invalidate() {
    generation++;
    operation?.abort();
    operation = undefined;
    for (const id of reveals.keys()) cancelReveal(id);
  }

  function staged() {
    const changes = [];
    const errors = new Map();
    const counts = new Map();
    for (const row of rows) if (row.key) counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
    for (const row of rows) {
      if (row.pendingRemoval) {
        changes.push({ key: row.key, remove: true });
        continue;
      }
      if (row.isNew) {
        if (!row.key && !row.draft) continue;
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(row.key)) errors.set(row.id, 'invalid-key');
        else if (counts.get(row.key) > 1) errors.set(row.id, 'duplicate-key');
        changes.push({ key: row.key, value: row.draft ?? '' });
      } else if (row.draft !== undefined) changes.push({ key: row.key, value: row.draft });
      if (row.draft !== undefined && (row.draft.includes('\0') || !row.draft.isWellFormed()) && !errors.has(row.id)) {
        errors.set(row.id, 'invalid-value');
      }
    }
    return { changes, errors };
  }

  function publish(patch = {}) {
    const { changes, errors } = staged();
    snapshot = { ...snapshot, ...patch, rows: rows.map(row => {
      const { id, key, updatedAt, editable, isNew, launchStatus, visible = false, draft, revealed } = row;
      if (row.pendingRemoval) return { id, key, updatedAt, editable, isNew, launchStatus, pendingRemoval: true, value: '', error: row.error };
      const multi = /[\r\n]/.test(draft ?? '');
      return { id, key, updatedAt, editable, isNew, launchStatus, visible,
        revealing: reveals.has(id), canReveal: visible || (!isNew && draft === undefined) || Boolean(draft),
        value: visible ? draft ?? revealed ?? '' : multi ? '' : draft ?? '',
        hiddenMultilineDraft: !visible && multi,
        masked: !visible && (multi || (!isNew && draft === undefined)),
        error: errors.get(id) ?? row.error,
      };
    }) };
    snapshot.canSave = ready() && !blockedSave() && changes.length > 0 && errors.size === 0;
    for (const listener of listeners) listener();
  }

  function blockedSave() {
    return snapshot.error === 'conflict' || snapshot.error === 'save-unconfirmed';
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
    revision = undefined;
    publish({ status: 'loading', error: undefined });
    try {
      const result = await call('list', {}, request.signal);
      if (current !== generation) return;
      if (!result.ok) { publish({ status: 'read-error', error: 'unreadable' }); return; }
      accept(result.value);
      publish({ status: 'ready' });
    } catch {
      if (current === generation) publish({ status: 'read-error', error: 'unreadable' });
    } finally {
      if (operation === request) operation = undefined;
    }
  }

  async function toggleReveal(id) {
    if (!ready()) return;
    const row = rows.find(row => row.id === id);
    if (!row || row.pendingRemoval) return;
    if (row.visible || reveals.has(id)) {
      cancelReveal(id);
      row.visible = false;
      row.revealed = undefined;
      publish();
    } else if (row.draft) {
      row.visible = true;
      publish();
    } else if (!row.isNew && row.draft === undefined) {
      const current = generation;
      const request = new AbortController();
      reveals.set(id, request);
      row.error = undefined;
      publish();
      const active = () => current === generation && reveals.get(id) === request;
      try {
        const result = await call('reveal', { key: row.key, revision }, request.signal);
        if (!active()) return;
        if (!result.ok) row.error = result.error.code;
        else {
          row.visible = true;
          row.revealed = result.value.value;
        }
      } catch {
        if (active()) row.error = 'reveal-failed';
      } finally {
        if (active()) {
          reveals.delete(id);
          publish(row.error === 'conflict' ? { error: 'conflict' } : {});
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
    for (const row of rows) row.error = undefined;
    publish({ saving: true, error: undefined });
    try {
      const result = await call('save', { revision, changes }, request.signal);
      if (current !== generation) return;
      if (result.ok) {
        accept(result.value);
        publish({ saving: false, restart: snapshot.restart || result.value.changed === true });
      } else {
        const { code, key } = result.error;
        const row = rows.find(row => row.key === key);
        if (row) row.error = code;
        publish({ saving: false, error: row ? undefined : code });
      }
    } catch {
      if (current === generation) publish({ saving: false, error: 'save-unconfirmed' });
    } finally {
      if (operation === request) operation = undefined;
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    load, toggleReveal, save,
    add() {
      if (!ready()) return;
      const id = ++nextId;
      rows.push({ id, key: '', isNew: true, editable: true, updatedAt: null });
      publish();
      return id;
    },
    removeNew(id) {
      if (!ready()) return;
      rows = rows.filter(row => row.id !== id || !row.isNew);
      publish();
    },
    toggleRemove(id) {
      if (!ready()) return;
      const row = rows.find(row => row.id === id && !row.isNew && row.editable);
      if (!row) return;
      cancelReveal(id);
      row.pendingRemoval = !row.pendingRemoval;
      row.visible = false;
      row.revealed = undefined;
      row.error = undefined;
      publish();
    },
    setKey(id, key) {
      if (!ready()) return;
      const row = rows.find(row => row.id === id && row.isNew);
      if (!row) return;
      row.key = key;
      row.error = undefined;
      publish();
    },
    setValue(id, value) {
      if (!ready()) return;
      const row = rows.find(row => row.id === id && row.editable && !row.pendingRemoval);
      if (!row) return;
      cancelReveal(id);
      row.draft = value;
      row.revealed = undefined;
      row.error = undefined;
      publish();
    },
    reset() {
      if (disposed) return;
      const unconfirmed = snapshot.saving || snapshot.error === 'save-unconfirmed';
      invalidate();
      rows = [];
      revision = undefined;
      publish({ ...initial(), status: 'reset', error: unconfirmed ? 'save-unconfirmed' : 'connection-reset' });
    },
    dispose() {
      invalidate();
      disposed = true;
      listeners.clear();
      rows = [];
      revision = undefined;
      snapshot = initial();
    },
  };
}
