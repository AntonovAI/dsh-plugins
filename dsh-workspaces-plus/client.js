window.__ModuleLoader__.load({
  id: 'dsh-workspaces-plus',
  factory(require) {
    const React = require('react');
    const { createElement: h, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } = React;
    const ID = 'dsh-workspaces-plus';
    const API = '/workspaces-plus/api';
    const REQUEST_TIMEOUT_MS = 15_000;
    const DIRECTORY_FLOWS = [
      'sidebar.workspaces.directoryFlow',
      'conversation.hero.workspace.directoryFlow',
      'workspace.picker.directoryFlow',
    ];
    const en = {
      newWorkspace: 'New workspace', name: 'Workspace name', parent: 'Create in',
      topLevel: 'Top level — shared folder', create: 'Create', cancel: 'Cancel',
      creating: 'Creating the workspace…', registering: 'Registering the workspace…',
      useFolder: 'Use this folder', changeTitle: 'Change name', retryRegistration: 'Retry registration',
      directory: 'Shared workspace folder', absolutePath: 'Absolute folder path', currentFolder: 'Current folder:',
      directoryHelp: 'Changing this folder only affects new top-level workspaces. Existing folders and sessions are not moved.',
      chooseFolder: 'Choose folder…', save: 'Save', saving: 'Saving…', saved: 'Folder saved.',
      loading: 'Loading…', retry: 'Try again', closeBrowser: 'Close folder browser',
      browserTitle: 'Browse folders on the Harness host', browseHome: 'Home folder',
      useCurrentFolder: 'Select this folder', emptyFolder: 'No visible subfolders.', showHidden: 'Show hidden folders',
      truncated: 'Only the first folders are shown. You can enter an absolute path instead.',
      pickerError: 'The folder picker could not open. You can enter an absolute path instead.',
      browseError: 'Could not list this folder. Go to the home folder or enter an absolute path instead.',
      'error.invalid-title': 'Enter a valid workspace name.',
      'error.invalid-directory': 'Enter an absolute path to an accessible, writable folder on the Harness host.',
      'error.parent-not-found': 'The selected parent is no longer registered. Choose another location.',
      'error.directory-unavailable': 'The folder is unavailable. Check that it exists and that Harness can write to it.',
      'error.directory-changed': 'The folder changed while the operation was running. Check the path before trying again.',
      'error.directory-exists': 'A folder with this name already exists. Use it as the workspace or change the name.',
      'error.path-occupied': 'A file or a link occupies this path. Change the workspace name.',
      'error.registration-failed': 'Harness could not register the workspace.',
      'error.registration-retry': 'The folder exists but is not registered. Retrying uses the same folder.',
      'error.timeout': 'Harness took too long to respond. Try again.',
      'error.result-unknown': 'Harness did not confirm the result. Check the current setting or workspace list before trying again.',
      'error.settings-conflict': 'The folder was changed in another window. Review the current setting before saving again.',
      'error.recovery-expired': 'This recovery request has expired. Check the folder and try again.',
      'error.invalid-request': 'The request could not be processed. Check the information entered.',
      'error.access-denied': 'This action is only available to the Harness owner.',
      'error.unavailable': 'Could not complete the action. Check your connection to Harness and try again.',
    };
    const ru = {
      newWorkspace: 'Новое рабочее пространство', name: 'Название пространства', parent: 'Создать в',
      topLevel: 'Верхний уровень — общая папка', create: 'Создать', cancel: 'Отмена',
      creating: 'Создаём рабочее пространство…', registering: 'Регистрируем рабочее пространство…',
      useFolder: 'Использовать эту папку', changeTitle: 'Изменить название', retryRegistration: 'Повторить регистрацию',
      directory: 'Общая папка рабочих пространств', absolutePath: 'Абсолютный путь к папке', currentFolder: 'Текущая папка:',
      directoryHelp: 'Смена папки влияет только на новые пространства верхнего уровня. Существующие папки и сессии не перемещаются.',
      chooseFolder: 'Выбрать папку…', save: 'Сохранить', saving: 'Сохраняем…', saved: 'Папка сохранена.',
      loading: 'Загрузка…', retry: 'Повторить', closeBrowser: 'Закрыть выбор папки',
      browserTitle: 'Папки на компьютере, где запущен Harness', browseHome: 'Домашняя папка',
      useCurrentFolder: 'Выбрать эту папку', emptyFolder: 'Нет видимых вложенных папок.', showHidden: 'Показать скрытые папки',
      truncated: 'Показаны только первые папки. Можно ввести абсолютный путь вручную.',
      pickerError: 'Не удалось открыть выбор папки. Можно ввести абсолютный путь вручную.',
      browseError: 'Не удалось показать содержимое папки. Перейдите в домашнюю папку или введите абсолютный путь вручную.',
      'error.invalid-title': 'Введите допустимое название пространства.',
      'error.invalid-directory': 'Введите абсолютный путь к папке, доступной для записи на компьютере, где запущен Harness.',
      'error.parent-not-found': 'Выбранный родитель больше не зарегистрирован. Выберите другое место.',
      'error.directory-unavailable': 'Папка недоступна. Проверьте, что она существует и Harness может в неё записывать.',
      'error.directory-changed': 'Папка изменилась во время операции. Проверьте путь перед повторной попыткой.',
      'error.directory-exists': 'Папка с таким именем уже существует. Используйте её или измените название.',
      'error.path-occupied': 'Этот путь занят файлом или ссылкой. Измените название пространства.',
      'error.registration-failed': 'Harness не смог зарегистрировать рабочее пространство.',
      'error.registration-retry': 'Папка существует, но не зарегистрирована. При повторе используется та же папка.',
      'error.timeout': 'Harness не ответил вовремя. Попробуйте ещё раз.',
      'error.result-unknown': 'Harness не подтвердил результат. Перед повтором проверьте текущую настройку или список рабочих пространств.',
      'error.settings-conflict': 'Папку изменили в другом окне. Проверьте текущую настройку и сохраните снова.',
      'error.recovery-expired': 'Срок восстановления истёк. Проверьте папку и попробуйте ещё раз.',
      'error.invalid-request': 'Не удалось обработать запрос. Проверьте введённые данные.',
      'error.access-denied': 'Это действие доступно только владельцу Harness.',
      'error.unavailable': 'Не удалось выполнить действие. Проверьте подключение к Harness и попробуйте снова.',
    };
    const styles = `
      .dsh-wsp-dialog { box-sizing: border-box; inline-size: min(460px, calc(100vw - 32px));
        max-block-size: calc(100dvh - 32px); padding: 22px; margin: auto; overflow: auto;
        border: 1px solid var(--dsw-alias-border-l3); border-radius: 14px;
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; }
      .dsh-wsp-dialog::backdrop { background: var(--dsw-alias-bg-mask-3); }
      .dsh-wsp h2, .dsh-wsp h3, .dsh-wsp p { margin: 0; }
      .dsh-wsp h2 { font-size: 1.16em; font-weight: 600; }
      .dsh-wsp h3 { font-size: 1.04em; font-weight: 600; }
      .dsh-wsp .wsp-grid { display: grid; min-inline-size: 0; gap: 10px; }
      .dsh-wsp .wsp-heading { margin-block-end: 14px; }
      .dsh-wsp .wsp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .dsh-wsp .wsp-footer { justify-content: flex-end; margin-block-start: 4px; }
      .dsh-wsp .wsp-input, .dsh-wsp .wsp-button { box-sizing: border-box; min-block-size: 34px;
        padding: 6px 10px; border: 1px solid var(--dsw-alias-border-l3); border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; }
      .dsh-wsp .wsp-input { inline-size: 100%; }
      .dsh-wsp .wsp-button { cursor: pointer; }
      .dsh-wsp .wsp-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-solid); }
      .dsh-wsp .wsp-primary { background: var(--dsw-alias-button-primary-fill);
        color: var(--dsw-alias-label-primary-inverted); }
      .dsh-wsp .wsp-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
      .dsh-wsp .wsp-button:disabled { opacity: .58; cursor: default; }
      .dsh-wsp :is(button,input):focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
      .dsh-wsp :is(input[type='radio'],input[type='checkbox']) { accent-color: var(--dsw-alias-state-business-primary); }
      .dsh-wsp fieldset { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
      .dsh-wsp legend { padding: 0; margin-block-end: 6px; }
      .dsh-wsp .wsp-list { max-block-size: min(240px, 30dvh); overflow: auto; padding: 4px;
        background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; }
      .dsh-wsp ul, .dsh-wsp ol { list-style: none; margin: 0; padding: 0; }
      .dsh-wsp .wsp-row { display: flex; align-items: center; min-block-size: 32px;
        padding: 4px 8px; gap: 7px; border-radius: 6px; overflow-wrap: anywhere; }
      .dsh-wsp .wsp-row:hover, .dsh-wsp .wsp-row:has(:checked) { background: var(--dsw-alias-interactive-bg-hover); }
      .dsh-wsp .wsp-row input { flex: none; margin: 0; }
      .dsh-wsp .wsp-path, .dsh-wsp .wsp-note { color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
      .dsh-wsp .wsp-row .wsp-path { display: block; font-size: .87em; }
      .dsh-wsp .wsp-error { color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
      .dsh-wsp .wsp-browser { border: 1px solid var(--dsw-alias-border-l3); border-radius: 8px; padding: 10px; }
      .dsh-wsp .wsp-browser .wsp-list button { width: 100%; text-align: start; white-space: normal; }
    `;

    class RequestError extends Error {
      constructor(code, body) {
        super(code);
        this.code = code;
        this.path = typeof body?.path === 'string' ? body.path : undefined;
        this.ticket = typeof body?.ticket === 'string' && body.ticket ? body.ticket : undefined;
      }
    }

    const isAbsolutePath = (path) => typeof path === 'string' && path.startsWith('/') && !path.includes('\0');
    const isWorkspace = (value) => typeof value?.workspaceId === 'string' && isAbsolutePath(value.path)
      && typeof value.title === 'string';
    const isSettings = (value) => isAbsolutePath(value?.directory) && Number.isSafeInteger(value.revision) && value.revision >= 0;

    async function request(url, method, signal, validate, data) {
      const deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const combined = AbortSignal.any([signal, deadline]);
      let response, body;
      try {
        response = await fetch(API + url, {
          method, signal: combined, credentials: 'same-origin', cache: 'no-store',
          ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
        });
        body = await response.json();
      } catch (reason) {
        if (signal.aborted) throw reason;
        if (response && !response.ok && !deadline.aborted) body = undefined;
        else if (method !== 'GET') throw new RequestError('result-unknown');
        else throw new RequestError(deadline.aborted ? 'timeout' : 'unavailable');
      }
      if (!response.ok) {
        const code = typeof body?.error === 'string' ? body.error
          : (response.status === 401 || response.status === 403 ? 'access-denied' : 'unavailable');
        throw new RequestError(code, body);
      }
      if (!validate(body)) throw new RequestError(method === 'GET' ? 'unavailable' : 'result-unknown');
      return body;
    }

    const api = {
      settings: (signal) => request('/settings', 'GET', signal, isSettings),
      save: (directory, revision, signal) => request('/settings', 'PUT', signal, isSettings, { directory, revision }),
      create: (title, parentWorkspaceId, signal) => request('/create', 'POST', signal, isWorkspace,
        parentWorkspaceId ? { title, parentWorkspaceId } : { title }),
      recover: (ticket, signal) => request('/recover', 'POST', signal, isWorkspace, { ticket }),
    };

    function normalizeError(error) {
      return error instanceof RequestError && Object.hasOwn(en, `error.${error.code}`)
        ? error : new RequestError('unavailable');
    }

    function ErrorNotice({ error, t, retryCreatedFolder, noticeRef }) {
      if (!error) return null;
      const key = retryCreatedFolder && error.code === 'registration-failed' ? 'registration-retry' : error.code;
      return h('div', { className: 'wsp-error', role: 'alert', ref: noticeRef, tabIndex: noticeRef ? -1 : undefined },
        h('p', null, t(`error.${key}`)),
        error.path && h('code', { className: 'wsp-path' }, error.path));
    }

    function Button({ primary, type = 'button', buttonRef, ...props }) {
      return h('button', { type, ref: buttonRef, className: primary ? 'wsp-button wsp-primary' : 'wsp-button', ...props });
    }

    // Native modal top layer stays declaratively owned by the DSH slot without a body portal.
    function Modal({ title, children, focusRef, canDismiss, onCancel }) {
      const ref = useRef(null);
      const titleId = useId();
      useLayoutEffect(() => {
        const dialog = ref.current;
        const previous = dialog.ownerDocument.activeElement;
        dialog.showModal();
        focusRef.current?.focus();
        return () => {
          if (dialog.open) dialog.close();
          const active = dialog.ownerDocument.activeElement;
          if ((!active || active === dialog.ownerDocument.body || dialog.contains(active)) && previous?.isConnected) {
            previous.focus?.({ preventScroll: true });
          }
        };
      }, [focusRef]);
      return h('dialog', {
        ref, className: 'dsh-wsp dsh-wsp-dialog', 'aria-labelledby': titleId, 'aria-modal': true,
        onCancel(event) {
          event.preventDefault();
          event.stopPropagation();
          if (canDismiss()) onCancel();
        },
        onKeyDown(event) {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            if (canDismiss()) onCancel();
          }
        },
      }, h('style', null, styles), h('h2', { id: titleId, className: 'wsp-heading' }, title), children);
    }

    const selectItems = (snapshot) => snapshot.items;

    // Build the hierarchy from actual paths; only registered spaces are selectable.
    function workspaceTree(workspaces) {
      const byPath = new Map();
      const nodes = workspaces.map((workspace) => ({ workspace, children: [] }));
      for (const node of nodes) byPath.set(node.workspace.path, node);
      const roots = [];
      for (const node of nodes) {
        let path = node.workspace.path;
        let parent;
        while (path !== '/') {
          path = path.slice(0, path.lastIndexOf('/')) || '/';
          parent = byPath.get(path);
          if (parent) break;
        }
        (parent ? parent.children : roots).push(node);
      }
      return roots;
    }

    function ParentTree({ t, workspaces, selected, disabled, onSelect, sharedPath }) {
      const radioName = useId();
      const roots = useMemo(() => workspaceTree(workspaces), [workspaces]);
      const item = (id, label, path, depth) => h('label', {
        className: 'wsp-row', style: { paddingInlineStart: 8 + Math.min(depth, 12) * 12 }, title: path,
      }, h('input', { type: 'radio', name: radioName, value: id, checked: selected === id, onChange: () => onSelect(id) }),
      h('span', null, label, path && h('span', { className: 'wsp-path' }, path)));
      const branches = (nodes, depth) => h('ul', { role: 'list' }, nodes.map(({ workspace, children }) =>
        h('li', { key: workspace.workspaceId }, item(workspace.workspaceId, workspace.title, workspace.path, depth),
          children.length > 0 && branches(children, depth + 1))));
      return h('fieldset', { disabled }, h('legend', null, t('parent')),
        h('div', { className: 'wsp-list' }, item('', t('topLevel'), sharedPath, 0), roots.length > 0 && branches(roots, 1)));
    }

    function CreateWorkspace({ open, ...props }) {
      return open ? h(CreateForm, props) : null;
    }

    function CreateForm({ t, busy, onCancel, onPicked, onError, useWorkspaces }) {
      const workspaces = useWorkspaces(selectItems);
      const [title, setTitle] = useState('');
      const [parent, setParent] = useState('');
      const [sharedPath, setSharedPath] = useState(undefined);
      const [error, setError] = useState(null);
      const [recovery, setRecovery] = useState(null);
      const [pending, setPending] = useState(null);
      const requestRef = useRef(null);
      const reported = useRef(false);
      const owner = useRef({ onPicked, onError });
      owner.current = { onPicked, onError };
      const notice = useRef(null);
      const recoveryButton = useRef(null);
      const input = useRef(null);
      const inputId = useId();
      const parentAvailable = parent === '' || workspaces.some((workspace) => workspace.workspaceId === parent);
      const locked = Boolean(pending) || busy;
      useEffect(() => () => requestRef.current?.abort(), []);
      useEffect(() => {
        const controller = new AbortController();
        api.settings(controller.signal).then(
          (value) => { if (!controller.signal.aborted) setSharedPath(value.directory); },
          () => { /* The folder label can still be shown when reading settings fails. */ },
        );
        return () => controller.abort();
      }, []);
      useLayoutEffect(() => {
        if (error && !locked) (recovery ? recoveryButton.current : notice.current)?.focus();
      }, [error, recovery, locked]);

      async function submit(event, previousRecovery) {
        event.preventDefault();
        if (busy || requestRef.current || reported.current) return;
        if (previousRecovery ? recovery !== previousRecovery : recovery || !title.trim() || !parentAvailable) return;
        const controller = new AbortController();
        requestRef.current = controller;
        setPending(previousRecovery ? 'registering' : 'creating');
        setError(null);
        try {
          const workspace = previousRecovery ? await api.recover(previousRecovery.ticket, controller.signal)
            : await api.create(title.trim(), parent, controller.signal);
          if (!controller.signal.aborted) {
            reported.current = true;
            // The owner handles navigation and its own adoption feedback.
            owner.current.onPicked(workspace.path);
          }
        } catch (reason) {
          if (controller.signal.aborted) return;
          if (reported.current) {
            owner.current.onError(t('error.unavailable'));
            return;
          }
          const failure = normalizeError(reason);
          const { code, path, ticket } = failure;
          if (ticket && ((code === 'directory-exists' && path) || code === 'registration-failed')) {
            setRecovery({ kind: code, ticket, path: path ?? previousRecovery?.path });
          } else if (previousRecovery && ['registration-failed', 'unavailable', 'result-unknown'].includes(code)) {
            setRecovery(previousRecovery);
          } else {
            setRecovery(null);
          }
          setError(failure);
        } finally {
          if (!controller.signal.aborted && !reported.current) {
            requestRef.current = null;
            setPending(null);
          }
        }
      }

      function changeTitle() {
        setRecovery(null);
        setError(null);
        input.current?.focus();
        input.current?.select();
      }

      const recoveryPathIsVisible = recovery?.path && recovery.path !== error?.path;
      return h(Modal, {
        title: t('newWorkspace'), focusRef: input, onCancel,
        canDismiss: () => !busy && !requestRef.current && !reported.current,
      }, h('form', { className: 'wsp-grid', onSubmit: (event) => void submit(event), 'aria-busy': locked },
        h('label', { htmlFor: inputId }, t('name')),
        h('input', { autoComplete: 'off', className: 'wsp-input', id: inputId, ref: input, readOnly: locked,
          value: title, onChange: (event) => { setTitle(event.target.value); setError(null); setRecovery(null); } }),
        h(ParentTree, { t, workspaces, selected: parent, disabled: locked, sharedPath,
          onSelect: (id) => { setParent(id); setError(null); setRecovery(null); } }),
        h(ErrorNotice, {
          t, error: error ?? (!parentAvailable ? new RequestError('parent-not-found') : null),
          retryCreatedFolder: recovery?.kind === 'registration-failed', noticeRef: notice,
        }),
        recoveryPathIsVisible && h('code', { className: 'wsp-path' }, recovery.path),
        pending && h('p', { className: 'wsp-note', role: 'status' }, t(pending)),
        h('div', { className: 'wsp-actions wsp-footer' },
          h(Button, { disabled: locked, onClick: onCancel }, t('cancel')),
          recovery && h(Button, { disabled: locked, onClick: changeTitle }, t('changeTitle')),
          recovery
            ? h(Button, { primary: true, disabled: locked, buttonRef: recoveryButton, onClick: (event) => void submit(event, recovery) },
              t(recovery.kind === 'directory-exists' ? 'useFolder' : 'retryRegistration'))
            : h(Button, { primary: true, type: 'submit', disabled: locked || !title.trim() || !parentAvailable }, t('create')))));
    }

    function DirectoryBrowser({ t, service, startPath, onPicked, onClose, onNative }) {
      const [target, setTarget] = useState({ path: startPath });
      const [listing, setListing] = useState(null);
      const [failed, setFailed] = useState(false);
      const [showHidden, setShowHidden] = useState(false);
      const heading = useRef(null);
      const id = useId();
      const navigate = (path) => {
        heading.current?.focus();
        setFailed(false);
        setListing(null);
        setTarget({ path });
      };
      useLayoutEffect(() => { heading.current?.focus(); }, []);
      useEffect(() => {
        const controller = new AbortController();
        void (async () => {
          try {
            const value = await service.listDirectory(target.path, controller.signal);
            if (!controller.signal.aborted) setListing(value);
          } catch (error) {
            if (controller.signal.aborted) return;
            const rpcError = error?.rpcError;
            if (rpcError?.code === 'directory-picker/unavailable' && rpcError.details?.capability === 'native') {
              onNative();
            } else {
              setFailed(true);
            }
          }
        })();
        return () => controller.abort();
      }, [service, target, onNative]);
      const entries = listing?.entries.filter((entry) => showHidden || !entry.hidden);
      return h('section', { className: 'wsp-grid wsp-browser', 'aria-labelledby': id },
        h('h3', { id, ref: heading, tabIndex: -1 }, t('browserTitle')),
        h('div', { className: 'wsp-actions' },
          h(Button, { onClick: () => navigate(undefined) }, t('browseHome')),
          h(Button, { onClick: onClose }, t('closeBrowser'))),
        failed && h('p', { role: 'alert', className: 'wsp-error' }, t('browseError')),
        !failed && !listing && h('p', { role: 'status' }, t('loading')),
        listing && h(React.Fragment, null,
          h('code', { className: 'wsp-path' }, listing.path),
          h('div', { className: 'wsp-actions' },
            ...listing.crumbs.filter((entry) => entry.path !== listing.path).map((entry) =>
              h(Button, { key: entry.path, title: entry.path, onClick: () => navigate(entry.path) }, entry.name))),
          h('div', { className: 'wsp-list' }, entries.length > 0
            ? h('ul', { role: 'list' }, entries.map((entry) => h('li', { key: entry.path },
              h(Button, { onClick: () => navigate(entry.path) }, entry.name))))
            : h('p', { className: 'wsp-note' }, t('emptyFolder'))),
          h('label', null, h('input', { type: 'checkbox', checked: showHidden,
            onChange: (event) => setShowHidden(event.target.checked) }), ' ', t('showHidden')),
          listing.truncated && h('p', { className: 'wsp-note' }, t('truncated')),
          h('div', { className: 'wsp-actions' },
            h(Button, { primary: true, onClick: () => onPicked(listing.path) }, t('useCurrentFolder')))));
    }

    function WorkspaceSettings({ t, service }) {
      const [settings, setSettings] = useState(null);
      const [draft, setDraft] = useState(null);
      const [error, setError] = useState(null);
      const [saved, setSaved] = useState(false);
      const [loading, setLoading] = useState(true);
      const [saving, setSaving] = useState(false);
      const [reload, setReload] = useState(0);
      const [picking, setPicking] = useState(false);
      const [pickerError, setPickerError] = useState(false);
      const [browserPath, setBrowserPath] = useState(null);
      const requestRef = useRef(null);
      const alive = useRef(false);
      const nativeBusy = useRef(false);
      const input = useRef(null);
      const id = useId();
      const settingsNotice = useRef(null);
      const installedPath = settings?.directory;
      const path = draft ?? installedPath ?? '';
      const valid = isAbsolutePath(path);
      const dirty = Boolean(settings && installedPath !== path);
      useLayoutEffect(() => {
        if (error && !loading && !saving) settingsNotice.current?.focus();
      }, [error, loading, saving]);
      useEffect(() => {
        alive.current = true;
        return () => {
          alive.current = false;
          requestRef.current?.abort();
        };
      }, []);
      useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        api.settings(controller.signal).then(
          (value) => { if (!controller.signal.aborted) setSettings(value); },
          (reason) => { if (!controller.signal.aborted) setError(normalizeError(reason)); },
        ).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
      }, [reload]);

      async function save(event) {
        event.preventDefault();
        if (!settings || !valid || !dirty || requestRef.current || nativeBusy.current || browserPath !== null) return;
        const controller = new AbortController();
        requestRef.current = controller;
        setSaving(true);
        setSaved(false);
        setError(null);
        try {
          const updated = await api.save(path, settings.revision, controller.signal);
          if (!controller.signal.aborted) {
            setSettings(updated);
            setDraft(null);
            setSaved(true);
          }
        } catch (reason) {
          if (controller.signal.aborted) return;
          const failure = normalizeError(reason);
          setError(failure);
          if (failure.code === 'settings-conflict' || failure.code === 'result-unknown') {
            try {
              const current = await api.settings(controller.signal);
              if (!controller.signal.aborted) setSettings(current);
            } catch (refreshError) {
              if (!controller.signal.aborted) {
                setSettings(null);
                setError(normalizeError(refreshError));
              }
            }
          }
        } finally {
          if (!controller.signal.aborted) {
            requestRef.current = null;
            setSaving(false);
          }
        }
      }

      function acceptPath(next) {
        setDraft(next);
        setPickerError(false);
        setError(null);
        setSaved(false);
        setBrowserPath(null);
        // The folder chooser can remove the focused element on selection.
        input.current?.focus();
      }

      async function pickNative(pick) {
        if (requestRef.current || nativeBusy.current) return;
        nativeBusy.current = true;
        setPicking(true);
        setPickerError(false);
        setBrowserPath(null);
        try {
          const chosen = await pick();
          if (!alive.current || chosen === null) return;
          if (isAbsolutePath(chosen)) acceptPath(chosen);
          else setPickerError(true);
        } catch {
          if (alive.current) setPickerError(true);
        } finally {
          nativeBusy.current = false;
          if (alive.current) {
            setPicking(false);
            input.current?.focus();
          }
        }
      }

      const onNative = React.useCallback(() => void pickNative(() => service.pickDirectory()), [service]);
      function chooseFolder() {
        if (requestRef.current || nativeBusy.current || browserPath !== null) return;
        setPickerError(false);
        const desktop = globalThis.__DSH_DIRECTORY_PICKER__;
        // Match the built-in native flow: use Desktop's bridge before a Host chooser.
        if (typeof desktop?.pick === 'function') void pickNative(() => desktop.pick());
        else setBrowserPath({ start: valid ? path : undefined });
      }

      return h('section', { className: 'dsh-wsp wsp-grid', 'aria-labelledby': `${id}-heading` },
        h('style', null, styles), h('h3', { id: `${id}-heading` }, t('directory')),
        h('p', { className: 'wsp-note', id: `${id}-help` }, t('directoryHelp')),
        h(ErrorNotice, { error, t, noticeRef: settingsNotice }),
        (error?.code === 'settings-conflict' || error?.code === 'result-unknown') && installedPath
          && h('p', { className: 'wsp-note' },
          `${t('currentFolder')} `, h('code', { className: 'wsp-path' }, installedPath)),
        loading && h('p', { role: 'status' }, t('loading')),
        !loading && !settings && h('div', { className: 'wsp-actions' },
          h(Button, { onClick: () => setReload((count) => count + 1) }, t('retry'))),
        settings && h(React.Fragment, null,
          h('form', { className: 'wsp-grid', onSubmit: save, 'aria-busy': saving || picking },
            h('label', { htmlFor: id }, t('absolutePath')),
            h('input', { id, ref: input, className: 'wsp-input', value: path, autoComplete: 'off', spellCheck: false,
              'aria-describedby': `${id}-help`, 'aria-invalid': !valid || undefined, readOnly: saving || picking,
              onChange: (event) => { setDraft(event.target.value); setSaved(false); setError(null); } }),
            h('div', { className: 'wsp-actions' },
              h(Button, { disabled: saving || picking || browserPath !== null, onClick: chooseFolder }, t('chooseFolder')),
              h(Button, { primary: true, type: 'submit', disabled: saving || picking || !valid || !dirty || browserPath !== null }, t('save')))),
          pickerError && h('p', { role: 'alert', className: 'wsp-error' }, t('pickerError')),
          saving && h('p', { role: 'status' }, t('saving')),
          saved && h('p', { role: 'status' }, t('saved')),
          browserPath !== null && h(DirectoryBrowser, { t, service, startPath: browserPath.start,
            onPicked: acceptPath, onNative,
            onClose: () => { setBrowserPath(null); input.current?.focus(); } })));
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ID, { en, ru }), `${ID}: dictionaries`);
        // Single slots sort by ascending priority: stock pickers use 0.
        for (const name of DIRECTORY_FLOWS) {
          ctx.slots.inject(name, () => ctx.slots.register({ name, priority: -10, locale: ID }, CreateWorkspace));
        }
        const service = ctx.uiWorkspace;
        const settingsSlot = 'plugins.bundle.config';
        ctx.slots.inject(settingsSlot, () => ctx.slots.register({ name: settingsSlot, key: ID, locale: ID },
          ({ view, t }) => view === 'page' ? h(WorkspaceSettings, { t, service }) : null));
      },
    };
  },
});
