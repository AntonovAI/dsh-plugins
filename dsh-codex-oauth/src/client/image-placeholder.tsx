export function ImagePlaceholder({ children }: { children: string }) {
  return <div className="codex-oauth-image-placeholder" role="status" aria-busy="true">{children}</div>
}

export const composerStyles = `
.codex-oauth-image-placeholder {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: min(100%, 256px);
  aspect-ratio: 1;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
[data-composer-card] button[aria-busy="true"]:has(> img) {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-composer-card] button[aria-busy="true"] > img {
  visibility: hidden;
}
.codex-oauth-fast {
  display: inline-grid;
  place-items: center;
  min-width: 30px;
  min-height: 30px;
  padding: 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.codex-oauth-fast:enabled:hover, .codex-oauth-fast[aria-pressed="true"] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-state-business-primary);
}
.codex-oauth-fast:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
`
