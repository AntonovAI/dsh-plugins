import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createEditor, updateAge } from './editor-state.js';
import { errorKey } from './copy.js';
import css from './environment.css';

const EYE_CONTOUR = 'M1.5 8C2.9 5.25 5.25 3.5 8 3.5C10.75 3.5 13.1 5.25 14.5 8C13.1 10.75 10.75 12.5 8 12.5C5.25 12.5 2.9 10.75 1.5 8Z';
const EYE_PATH = `${EYE_CONTOUR}M10 8C10 9.1 9.1 10 8 10C6.9 10 6 9.1 6 8C6 6.9 6.9 6 8 6C9.1 6 10 6.9 10 8Z`;
const EYE_OFF_PATH = `${EYE_CONTOUR}M2.5 2.5L13.5 13.5`;
// DSH Models → model row, IconTrashOutlineRegular (14 px).
const TRASH_PATH = 'M1.28149 3.88831H14.7187 M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833 M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831 M6.44946 6.98926V11.1238 M9.55054 6.98926V11.1238';
const initial = { status: 'idle', rows: [] };
const pending = () => initial;
const noSubscribe = () => () => {};

function Age({ iso, t, locale }) {
  const { days, tone } = updateAge(iso, Date.now());
  const label = days === null ? t('unknown') : `${t('age')}: ${new Intl.NumberFormat(locale).format(days)}`;
  return <div className="env-age">
    <span className="env-dot" data-tone={tone} aria-hidden="true" />
    {days === null ? t('unknown') : <>
      <time dateTime={iso} title={`${t('updated')} · ${label}`}>
        {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))}
      </time>
      <span className="env-sr">{` · ${t('updated')} · ${label}`}</span>
    </>}
  </div>;
}

const launchLabels = {
  loaded: ['green', 'launchLoaded'],
  'overridden-process': ['yellow', 'launchProcess'],
  'overridden-project': ['yellow', 'launchProject'],
  'restart-required': ['red', 'launchRestart'],
};

function LaunchDot({ status, t }) {
  if (!Object.hasOwn(launchLabels, status)) return null;
  const [tone, key] = launchLabels[status];
  const label = t(key);
  return <span className="env-dot env-launch-dot" data-tone={tone} data-tooltip={label}
    role="img" tabIndex={0} aria-label={label} />;
}

function EnvironmentRow({ row, editor, t, locale, saving, focusId }) {
  const id = useId();
  const keyInput = useRef(null);
  useLayoutEffect(() => {
    if (focusId.current === row.id) {
      keyInput.current?.focus();
      focusId.current = undefined;
    }
  });
  const errorId = `${id}-error`;
  const draftHintId = `${id}-draft-hint`;
  const readOnly = !row.editable || row.hiddenMultilineDraft;
  const pressed = row.visible || row.revealing;
  const field = {
    id: `${id}-value`, className: `env-input${row.canReveal ? ' env-eye-padding' : ''}`,
    'aria-label': row.key ? `${t('value')}: ${row.key}` : t('value'),
    'aria-invalid': row.error === 'invalid-value' || undefined,
    'aria-describedby': [row.hiddenMultilineDraft && draftHintId, row.error && errorId].filter(Boolean).join(' ') || undefined,
    autoComplete: 'new-password', spellCheck: false, disabled: saving,
    readOnly: Boolean(readOnly), value: row.value, placeholder: row.masked ? '****' : undefined,
    onChange: readOnly ? undefined : event => editor.setValue(row.id, event.currentTarget.value),
  };
  function paste(event) {
    // Password inputs strip line breaks before React's change event.
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (!text.includes('\n')) return;
    const { value, selectionStart, selectionEnd } = event.currentTarget;
    event.preventDefault();
    editor.setValue(row.id, value.slice(0, selectionStart ?? value.length) + text + value.slice(selectionEnd ?? value.length));
  }
  return <li className="env-card">
    <div className="env-row">
      {row.isNew ? <input className="env-input" ref={keyInput} aria-label={t('key')}
        placeholder={t('key')} autoComplete="off" spellCheck={false} value={row.key} disabled={saving}
        aria-invalid={['invalid-key', 'duplicate-key'].includes(row.error) || undefined}
        aria-describedby={row.error ? errorId : undefined}
        onChange={event => editor.setKey(row.id, event.currentTarget.value)} /> :
        <div className="env-key-cell">
          <LaunchDot status={row.launchStatus} t={t} />
          {row.pendingRemoval ? <span className="env-name">{row.key}</span> : <label className="env-name" htmlFor={field.id}>{row.key}</label>}
        </div>}
      {row.pendingRemoval ? <span className="env-muted env-removal" role="status">{t('pendingRemoval')}</span> : <div className="env-value">
        {row.visible ? <textarea {...field} rows={row.value.includes('\n') ? 3 : 1} /> :
          <input {...field} type="password" onPaste={readOnly ? undefined : paste} />}
        {row.canReveal && <button className="env-eye" type="button" disabled={saving}
          aria-label={t(pressed ? 'hide' : 'show')} aria-pressed={Boolean(pressed)}
          onClick={() => editor.toggleReveal(row.id)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden="true">
            <path d={pressed ? EYE_OFF_PATH : EYE_PATH} />
          </svg>
        </button>}
      </div>}
      {!row.isNew && row.editable && <button type="button"
        className={row.pendingRemoval ? 'env-secondary' : 'env-trash'} disabled={saving}
        title={t(row.pendingRemoval ? 'undoDelete' : 'deleteVariable')}
        aria-label={`${t(row.pendingRemoval ? 'undoDelete' : 'deleteVariable')}: ${row.key}`}
        onClick={() => editor.toggleRemove(row.id)}>
        {row.pendingRemoval ? t('undoDelete') : <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d={TRASH_PATH} /></svg>}
      </button>}
      {row.isNew && <button type="button" className="env-secondary" disabled={saving}
        aria-label={t('remove')} onClick={() => editor.removeNew(row.id)}>×</button>}
    </div>
    {!row.isNew && <Age iso={row.updatedAt} t={t} locale={locale} />}
    {!row.editable && <p className="env-muted">{t('readOnly')}</p>}
    {row.hiddenMultilineDraft && <p id={draftHintId} className="env-muted">{t('hiddenMultilineDraft')}</p>}
    {row.error && <p id={errorId} role="alert" className="env-error">{t(errorKey(row.error))}</p>}
  </li>;
}

export function EnvironmentSection({ call, t, locale, onReset }) {
  const [editor, setEditor] = useState(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const focusId = useRef(undefined);
  useEffect(() => {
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
  const state = useSyncExternalStore(editor?.subscribe ?? noSubscribe, editor?.getSnapshot ?? pending);
  const heading = useId();
  const ready = state.status === 'ready';
  const mayReload = state.status === 'read-error' || state.status === 'reset'
    || state.error === 'conflict' || state.error === 'save-unconfirmed';
  const reload = () => {
    setConfirmReload(false);
    void editor.load();
  };
  return <section className="dsh-env-editor" aria-labelledby={heading}>
    <style>{css}</style>
    <header className="env-header">
      <h2 id={heading}>{t('title')}</h2>
      {ready && <button className="env-secondary" type="button" disabled={state.saving} onClick={() => { focusId.current = editor.add(); }}>
        <span aria-hidden="true">+</span> {t('add')}
      </button>}
    </header>
    {state.status === 'loading' && <p className="env-muted" role="status">{t('loading')}</p>}
    {state.error && <p className="env-error" role="alert">{t(errorKey(state.error))}</p>}
    {mayReload && (confirmReload ? <div className="env-confirm">
      <p className="env-muted" role="status">{t('reloadWarning')}</p>
      <div className="env-actions">
        <button className="env-secondary" type="button" onClick={() => setConfirmReload(false)}>{t('cancel')}</button>
        <button className="env-secondary" type="button" onClick={reload}>{t('reload')}</button>
      </div>
    </div> : <div className="env-actions"><button className="env-secondary" type="button"
      onClick={() => ready ? setConfirmReload(true) : reload()}>{t('reload')}</button></div>)}
    {ready && <>
      {state.rows.length === 0 ? <p className="env-empty">{t('empty')}</p> :
        <ul className="env-rows">{state.rows.map(row => <EnvironmentRow key={row.id}
          {...{ row, editor, t, locale, saving: state.saving, focusId }} />)}</ul>}
      <footer className="env-actions">
        {state.restart && <p className="env-restart" role="status">{t('restart')}</p>}
        <button className="env-primary" type="button" disabled={!state.canSave} onClick={() => editor.save()}>
          {t(state.saving ? 'saving' : 'save')}
        </button>
      </footer>
    </>}
  </section>;
}
