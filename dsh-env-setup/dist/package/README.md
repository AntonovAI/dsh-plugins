# dsh-env-setup

One bundle for DeepSeek Harness Desktop and `dsh web` **0.2.2-rc.5**. With the bundle enabled, open **Settings → Environment** using the normal DSH owner login. There are no separate tokens or access modes.

The editor works on `$DSH_HOME/.env` of the **connected Host**, never the workspace's `.env`, the launch configuration, or the running process environment. Values are masked until explicitly revealed. Use **Add** to create a key, edit values in place, then click the shared **Save** button. For an editable saved key, use its trash button to mark it for deletion. Undo is available until Save; clearing a value still saves an empty value. Renaming is not supported. Dates track actual changes made by this editor, not manual changes or file timestamps.

The separate dot by each saved key describes the current launch: green when the saved value matches the home `.env` at launch, yellow when a higher-priority source supplied the key, and red when the saved value needs a restart. Hover or focus the dot for details. The dot by the date still shows only age.

Restart the connected Host manually to apply saved changes. Variables inherited by the process take precedence over `.env`. Disabling the bundle removes the editor and routes without clearing the file.

## Build and verify

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run pack:bundle
pnpm test
```

The first install normally needs network access to populate the pnpm store. Add `--offline` to the install command only if the store already contains all locked dependencies for your platform.

`pnpm run build` stages the installable files under `dist/package/`; `pnpm run pack:bundle` produces `dist/dsh-env-setup-0.1.3.tgz`. Use the same archive for both targets; see `docs/acceptance.md` in the source checkout for the isolated test procedure.

## Stale write lock

If saving persistently reports a busy editor, first retry after any ongoing save completes. If it persists after an interrupted Host, stop **all** Hosts and any other writers using that home. Confirm the exact affected `$DSH_HOME`; inspect `.env.dsh-env-setup.lock` there without following a symlink. If it is the editor's abandoned, empty directory, remove **only that directory** with `rmdir -- "$DSH_HOME/.env.dsh-env-setup.lock"`. Do not recursively remove it, change permissions, or remove or print `.env`. If the lock is not an empty directory or a writer might still be active, leave it in place and investigate. Restart the affected Host and reload the editor before retrying.
