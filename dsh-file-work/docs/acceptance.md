# Acceptance status — File work 0.1.11

Create is a sixth independently switchable component. It creates empty files or directories without replacement in a selected writable location, including outside the workspace. Its selected folder is rechecked and opened without following links; the descriptor prevents redirection to a substituted directory, but cannot prevent that directory being renamed after the final identity check. If a result is unknown, inspect the destination before retrying. Automated extracted-package tests do not establish GUI or live-profile acceptance; no installation was performed for this release.

Upload is a fifth, independently switchable component in the stock Files header. The destination is the directory named in that header, not an expanded subfolder. Files are streamed verbatim, without a plugin size/count cap, into a private staging directory on the destination volume and published without replacing existing entries. Existing names are reported as skipped. A lost response after transmission may require checking the directory before retrying. Disk, OS and proxy limits still apply. The selected folder must be a local writable directory, not a symlink or DSH service path. As for Move, POSIX does not atomically bind the last path-identity check to publication; hard process loss can leave hidden staging.

macOS Desktop runtime automation exercises a synthetic extracted package with the shipped Connection, an authenticated byte stream over 50 MiB, digest verification, and component toggles. This is not a GUI click test. Live Upload on Ubuntu DSH Web, macOS appearance, the system picker, keyboard focus and the stock tree's visual refresh are separate acceptance checks. The notes below are historical for 0.1.9 and earlier.

Compatibility fix for DSH 0.2.2-rc.5: the old `rpc.handle()` custom channel accessed `webServer` in Connection's Cordis definition context rather than the component's. The shipped Connection and carrier in separate Cordis fibers reproduce `cannot get property "webServer" without inject` with the 0.1.0 artifact even when the component injects it. The 0.1.1 operations register exact owner-only POST Fetch routes under `/api/file-work/`, use the existing Connection RPC envelope and client, and coexist with the Gateway on `/api`.

0.1.2 keeps editor message dictionaries inside the compiled Client and exposes only `en.json` and `ru.json` as package locales. The archive test checks this boundary.

0.1.3 fixes the CodeMirror startup error and restyles the rename and trash dialogs. The stock trash tree now keeps a compact details action on each row; exact path, retention and restore/purge actions are presented in the detail dialog.

0.1.4 updates the browser dialog shell, Save As folder tree, trash inventory and file/folder menu metadata; Host and RPC implementation remain unchanged from `9944129`.

No browser controls were available for this release. The four dialogs, empty and populated trash, and file/folder menus have not been compared with references in light or dark themes or normal, narrow, or short windows. Physical Tab, Escape, close-button and focus-return behavior has not been verified. Automated client fixtures are not visual or physical-keyboard verification.

0.1.5 replaces Save As breadcrumbs with Up, shows unregistered project directories while protecting DSH service directories, and checks Edit availability before showing the toolbar action. A rejected edit open is reported in a separate dialog. Eligibility is a metadata check; opening repeats the parent write-access check and validates whole-file encoding and line endings. On a folder navigation error the last successful folder can be requested again without reusing its old listing as authorization.

0.1.6 changes only editor presentation: stock-inspired Save split with floppy icon, icon-only Edit with its accessible name, Exit, and the two-action dirty-close dialog with focus on its close button.

0.1.7 uses one Save As dialog, including explicit confirmation for the current file. The editor follows the current path for file updates; the status is advisory and does not authorize writes. Read again preserves a dirty draft. The trash inventory presents top-level counts and actions; folder contents are read-only. Move-to-trash confirmation describes the 30-day retention; background cleanup need not run at the exact expiration minute.

The existing Save As name restrictions still apply, including when overwriting the original. If the context expires and the file can no longer be reopened, the draft remains copyable but cannot grant write authority. Live themes, constrained-window layout, and physical keyboard behavior of 0.1.7 have not been verified.

0.1.8 adds standalone Move to the file context menu, reuses the Save As folder picker, and adds version-aware rereading and same-path Save As. Move retains the file name and bytes; it refuses cross-volume and unsafe paths. The destination is rechecked just before the native move, but the filesystem does not atomically compare the destination version with replacement. An unknown outcome requires inspecting both paths before retrying.

0.1.9 compares current editor text with freshly read disk text before replacing it. The shared Up control follows the displayed tree root. Move uses Save As destination rules and supports another volume by verifying a private staged binary copy before publication and safe source removal. Definite refusal to remove the source and unsupported metadata keep the original and report the copied path. POSIX does not atomically bind the last identity check to rename/unlink; counterpart changes in that final interval cannot be excluded. Mac tests inject EXDEV and execute real staging/rename/unlink in synthetic directories on one device; physical removable media and Linux were not tested.

The archive and synthetic tests do not establish deployment or visual acceptance. They do not install into the active DSH profile, start a server, exercise a live GUI, or use real files.

| Scenario | Automated observations | Live GUI |
| --- | --- | --- |
| Trash file/folder, browse, restore, purge | Synthetic moves and restore check bytes, collisions, missing parent, scope, private tree and restart; client fixture checks confirmation, original absolute path and type, nested tree and separate purge confirmation. Recovery and expiry are exercised offline. | Not tested |
| Rename file/folder | Synthetic tests exercise collision, stale targets, case-only refusal where necessary, and captured target plus uncertain-transport UI. | Not tested |
| Edit and Save | Mock and shipped rc.5 filesystem fixtures cover UTF‑8 constraints, dirty content, version/missing conflicts, guarded publication and clean staging. Bundled Client fixtures cover preview entry, draft and tab lifetime, and unresolved write outcomes. | Not tested |
| Save As inside/outside workspace | Synthetic directories and guarded stock filesystem: policy is per call; originals remain intact; collisions require a new explicit confirmation; staging cleans up. Not a test of authorization on a live profile. | Not tested |
| Move with Edit disabled | Extracted package uses the shipped rc.5 connection carrier to move synthetic binary bytes after an explicit collision confirmation. Bundled Client tests cover captured targets, same-folder refusal, stale confirmation and disconnect without retry. | Not tested |
| Create outside workspace, collisions, refresh | Synthetic filesystem and extracted-package tests cover empty entries, collision protection and independent routes; Client fixtures cover captured tab and refresh behavior. Live external-create requery, search retention, cancellation, keyboard and themes remain unverified. | Not tested |
| Independent disable / re-enable | Synthetic Host and Client lifecycle fixture removes only the selected component’s registrations; trash inventory survives disable/re-enable; all direct guest RPCs fail closed. DSH’s shipped patch composer recognizes independent overrides from the archive. | Not tested |
| Two windows, theme switching, narrow screen, file search, captured target | Token/draft and target guards tested synthetically where applicable. No live multi-window, visual, responsive, search, or end-to-end captured-target check. | Not tested |
| Manager UI, localized metadata, icon | Exports and bytes verified in the extracted artifact; no rendered fallback, icon or detail check. | Not tested |

On macOS 26.3 arm64 (APFS), the extracted archive performed a real exclusive rename of synthetic bytes with the bundled Darwin arm64 prebuild. Automated results also cover independent trash rows with duplicate basenames, cross-device refusal, manual purge and simulated expiry, conflict rechecks, and preservation of the draft when the source is missing. Search is a stock snapshot; repeat the search or use the stock refresh rather than assuming it updates from the workspace watcher. A preparation dialog captures the then-current object; it cannot detect replacements that already happened before it opened.

## Ubuntu — NOT tested

No Ubuntu/VPS or offline Linux runtime was available in this task. Ubuntu version, DSH/Node versions, filesystem/volume type, CLI Web profile, and Save As without GUI remain unverified. Archive inclusion of Linux arm64/x64 glibc and musl binaries does not demonstrate Linux execution or compatibility. A follow-up should record those versions and volume types, use a separately authorized disposable profile with synthetic files, and verify guarded Save As as well as native no-clobber moves.
