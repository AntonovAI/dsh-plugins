# File work for DeepSeek Harness

Six independently switchable components: **Trash** moves files and folders to profile-local storage for restore or explicit purge; **Rename** changes a name in place without replacing an existing entry; **Edit** opens supported UTF‑8 text from the built-in preview, rereads from disk and offers guarded Save As for both copies and confirmed replacement of the current file; **Move** moves a file to another folder eligible for Save As, including outside the workspace and on another volume, with explicit confirmation before overwriting; **Upload** copies files into the folder shown in the Files header without changing the chat or replacing an existing entry; **Create** makes an empty file or folder in a chosen writable location, including outside the workspace, without replacing an existing entry. These are owner actions, not agent tools or changes to agent permissions.

## Build and audit

Use Node 24, pnpm 11.28.12 and `tar` on macOS or Linux. From a clean checkout:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm run pack:bundle
pnpm test
```

The archive is `dist/dsh-file-work-0.1.11.tgz`. `pack:bundle` rebuilds staging, then packs with scripts disabled. The build downloads missing Koffi 3.1.1 prebuild archives from public npm and verifies SHA‑512 pins before extraction, including cached downloads. To build offline after lockfile dependencies are cached, prefill `.pack/prebuilds/koromix-koffi-<platform>-3.1.1.tgz` from `https://registry.npmjs.org/@koromix/koffi-<platform>/-/koffi-<platform>-3.1.1.tgz` for `darwin-arm64`, `darwin-x64`, `linux-arm64` and `linux-x64`. The Linux archives each include glibc and musl binaries. No native compiler or dependency build approval is needed.

## Install on DSH 0.2.2-rc.5

Only after authorizing installation on the **intended** profile, use Plugin Manager’s package spec field with the **absolute path on the Host** to the `.tgz`, not the source directory. Alternatively, the shipped CLI forwards `add` to pnpm in the selected profile:

```sh
dsh plugin --profile <intended-profile> add /absolute/host/path/dsh-file-work-0.1.11.tgz --ignore-scripts
```

Use a disposable profile and synthetic files for evaluation. Check all six rows separately; disabling Trash does not empty it. Do not approve native builds for this archive. Review [acceptance and limits](docs/acceptance.md) before deploying; check the acceptance record for the exact version and runtime.

Trash requires an atomic same-volume move and may reject unsupported filesystems. It is not a backup; expiry and explicit purge can permanently remove trash content. Rename refuses collisions and may reject case-only changes. Edit does not handle arbitrary binary or mixed-line-ending files. If a write result is unknown, check the affected paths before retrying.

Cross-volume Move verifies a staged copy before removing the source. It may keep the original if metadata cannot be transferred safely or removal fails; the dialog identifies the copy. Cross-volume Move is not an atomic transaction.
