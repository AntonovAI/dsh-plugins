window.__ModuleLoader__.load({
  id: '@local/dsh-harness-authelia',
  factory(require) {
    const checkPath = '/__harness_auth/check';

    async function checkGateway({ fetch, origin, signal }) {
      if (signal.aborted) return 'unknown';
      const attempt = new AbortController();
      const abort = () => attempt.abort();
      signal.addEventListener('abort', abort, { once: true });
      const timer = setTimeout(abort, 5000);
      try {
        const url = new URL(checkPath, origin);
        const response = await fetch(url.href, {
          method: 'GET', headers: { Accept: 'application/json' },
          credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: attempt.signal,
        });
        if (attempt.signal.aborted) return 'unknown';
        if (response.status === 200 && response.headers.get('X-Harness-Gateway') === 'ok') return 'ok';
        if (response.status === 401) {
          const location = response.headers.get('Location');
          if (location) {
            const portal = new URL(location, url);
            if (portal.origin === origin && portal.pathname === '/authelia/') return 'reauth';
          }
        }
        return 'unknown';
      } catch {
        return 'unknown';
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        // Fetch resolves at the headers; release the unused body without consuming it.
        abort();
      }
    }

    function createReauthController({ check, connection }) {
      const listeners = new Set();
      let needsLogin = false;
      let active;
      let followUp = false;
      let disposed = false;

      async function run(attempt) {
        try {
          const result = await check(attempt.signal);
          if (disposed || result === 'unknown') return;
          const next = result === 'reauth';
          if (next === needsLogin) return;
          needsLogin = next;
          for (const listener of listeners) listener();
          if (!disposed && !next && connection.state.getSnapshot() !== 'connected') connection.reconnect();
        } finally {
          active = undefined;
          if (!disposed && followUp) {
            followUp = false;
            request('follow-up');
          }
        }
      }

      function request(reason) {
        if (disposed) return;
        if (active) {
          if (reason !== 'mount') followUp = true;
          return;
        }
        active = new AbortController();
        void run(active);
      }

      return {
        request,
        needsLogin: () => needsLogin,
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        dispose() {
          disposed = true;
          followUp = false;
          active?.abort();
          listeners.clear();
        },
      };
    }

    function apply(ctx) {
      const React = require('react');
      const { createElement: h, useEffect, useRef, useSyncExternalStore } = React;
      const { connection, locale, slots } = ctx;
      const controller = createReauthController({ connection, check: signal => checkGateway({
        fetch: window.fetch.bind(window), origin: window.location.origin, signal,
      }) });
      const namespace = 'harness-authelia';
      ctx.effect(() => locale.register(namespace, 'en', { expired: 'Your sign-in session has expired.', signIn: 'Sign in again' }));
      ctx.effect(() => locale.register(namespace, 'ru', { expired: 'Сессия входа истекла.', signIn: 'Войти снова' }));

      ctx.effect(() => {
        let previous = connection.state.getSnapshot();
        const unsubscribe = connection.state.subscribe(() => {
          const next = connection.state.getSnapshot();
          const lost = previous === 'connected' && next !== 'connected';
          previous = next;
          if (lost) controller.request('connection-lost');
        });
        let away = document.visibilityState !== 'visible' || !document.hasFocus();
        const onBlur = () => { away = true; };
        const onReturn = () => {
          // Visibility and focus may both report the same return.
          if (!away || document.visibilityState !== 'visible') return;
          away = false;
          controller.request('return');
        };
        const onVisibility = () => {
          if (document.visibilityState === 'visible') onReturn();
          else away = true;
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', onReturn);
        window.addEventListener('blur', onBlur);
        return () => {
          controller.dispose();
          unsubscribe();
          document.removeEventListener('visibilitychange', onVisibility);
          window.removeEventListener('focus', onReturn);
          window.removeEventListener('blur', onBlur);
        };
      });

      function Banner({ t }) {
        const visible = useSyncExternalStore(controller.subscribe, controller.needsLogin);
        useEffect(() => { controller.request('mount'); }, []);
        return h(React.Fragment, null,
          h('style', null, bannerStyle),
          h('span', { role: 'status', className: 'dsh-harness-authelia-status' }, visible ? t('expired') : null),
          visible ? h('div', { className: 'dsh-harness-authelia-banner', style: { pointerEvents: 'none' } },
            h('span', { 'aria-hidden': true, className: 'dsh-harness-authelia-icon' },
              h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' },
                h('path', { d: 'M10.3 4.9a2 2 0 0 1 3.4 0l7.2 12.4a2 2 0 0 1-1.7 3H4.8a2 2 0 0 1-1.7-3Z M12 9v4.5 M12 16.7h.01' }))),
            h('span', { 'aria-hidden': true }, t('expired')),
            h('a', { href: checkPath, target: '_blank', rel: 'noopener noreferrer', style: { pointerEvents: 'auto' } }, t('signIn')),
          ) : null,
        );
      }

      function WatchPromptError({ useSession, sessionId, useSessionRetainInfo }) {
        const error = useSession(snapshot => snapshot.promptError);
        const main = useSessionRetainInfo(sessionId, info => (info?.retainedBy.mainView ?? 0) > 0);
        const previous = useRef();
        useEffect(() => {
          const prior = previous.current;
          previous.current = { sessionId, error, main };
          if (main && prior?.main && prior.sessionId === sessionId && prior.error !== error
              && (error?.op === 'send' || error?.op === 'stop')) {
            controller.request('prompt-error');
          }
        }, [sessionId, error, main]);
        return null;
      }

      slots.inject('shell.overlay', () => slots.register({
        name: 'shell.overlay', id: 'harness-authelia.banner', locale: namespace,
      }, Banner));
      slots.inject('conversation.input.dock', () => slots.register({
        name: 'conversation.input.dock', id: 'harness-authelia.prompt-error',
      }, WatchPromptError));
    }

    const bannerStyle = `
      .dsh-harness-authelia-banner {
        position: absolute;
        /* Clear Web chat/header actions while staying well above the composer. */
        inset-block-start: max(84px, calc(env(safe-area-inset-top) + 76px));
        inset-inline: 16px;
        margin-inline: auto;
        inline-size: max-content;
        max-inline-size: calc(100% - 32px);
        box-sizing: border-box;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px 8px;
        padding: 8px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        background: var(--dsw-alias-bg-overlay);
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 20px;
      }
      .dsh-harness-authelia-status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        pointer-events: none;
      }
      .dsh-harness-authelia-icon { display: inline-flex; color: var(--dsw-alias-state-warn-primary); }
      .dsh-harness-authelia-banner a {
        color: var(--dsw-alias-label-primary);
        font-weight: 600;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .dsh-harness-authelia-banner a:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 3px;
        border-radius: 2px;
      }`;

    return { inject: ['slots', 'locale', 'connection'], apply, checkGateway, createReauthController };
  },
});
