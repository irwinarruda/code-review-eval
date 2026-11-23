### Assessment

**Ready to merge: No**

**Reasoning:** Five high-severity and seven medium-severity correctness issues span the contract, server, and client layers of the new background update flow—including duplicate concurrent CLI upgrades (#1), broken tracking and false drift notices after reopening favo (#2), dropped results and prompts on outdated or unpreloaded machines (#3), a modal confirmation that can accept stray `y` keystrokes from active inputs and leave `Usage` keys enabled (#4), and premature poll termination when a package manager temporarily unlinks a binary (#5)—alongside error-handling, race, and test-isolation bugs (#6–#12) that need to be resolved before merging.

### Issues

1. **Starting an update while a CLI is already updating spawns a duplicate upgrade and overwrites its tracking PID** (High · introduced by this change)
   - Scenario: While a provider CLI is already updating (for example, from another terminal running `favo update --providers` or after quitting and reopening favo), starting a background update launches a second detached updater for the same CLI and overwrites the active PID record, allowing two package managers to race on the same installation and clobber each other's update state.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`
   - Why: `UpdateService.startProviders` filters `this.providerUpdates.versions()` only by the requested `providers` list (`update.service.ts:60-62`) without excluding entries whose `lastUpdate?.state === UpdateState.updating`. It then spawns another detached `favo update` and overwrites each chosen CLI's `updating` record with the new `pid`.
   - Fix: Exclude entries where `lastUpdate?.state === UpdateState.updating` when building `installed` in `UpdateService.startProviders` so already-updating CLIs are neither spawned again nor have their PID overwritten.

2. **Reopening favo during a background update stops following it and still prompts to update the CLI** (High · introduced by this change)
   - Scenario: If a user starts background CLI updates, quits favo, and reopens it before the updates finish, the comb never polls those machines to completion—rows stay stuck on `updating` spinners until manually refreshed, the key bar shows `v versions` instead of `v updating CLIs…`, and the comb still toasts that the CLI is older and offers `P update CLIs`, inviting a duplicate update.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77,87-96`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:27-28,57-65`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:22,56-57`
   - Why: `providerClisBehind` (`ProviderCliService.ts:77`) does not exclude updating rows, so `preloadProviderClis` (`ProviderCliService.ts:87-96`) fires the drift toast for a CLI that is already updating. Neither `preloadProviderClis`, `openProviderClis`, nor `refreshProviderClis` starts polling when `readMachineClis` observes `UpdateState.updating` entries.
   - Fix: Exclude updating rows from `providerClisBehind` (or from the drift notice), and when version reads discover `UpdateState.updating` rows on a machine that is not already being followed, start a follow loop seeded from `lastUpdate.from` with `isUpdatingProviderClis` set until those updates settle.

3. **Outdated or not-yet-preloaded machines lose their update diffs, toast summaries, and "Update anyway?" prompts** (High · introduced by this change)
   - Scenario: When a user presses `P` while a remote machine needs its favo updated first or before startup version preloading finishes over SSH, that machine's CLIs are updated in the background, but its rows never show `updated from ...` or `no change`, its upgrades and failures are omitted from the completion toast, and running CLIs on that machine never trigger the "Update anyway?" prompt.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143,211-222`, `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`
   - Why: `updateAllMachines()` refreshes machine status without reading provider versions, and `_runsOf` (`ProviderCliService.ts:211-222`) builds `before` strictly from already-cached `machineClis[machine.id]?.versions` (which is empty). Because `updates.start` returns `{}` (`start-provider-updates.ts:15`, `update.service.ts:77`), `rows.filter(({ key }) => key in before)` at `ProviderCliService.ts:138` drops every CLI on that machine.
   - Fix: Return the started provider IDs and their pre-update versions from `updates.start` (already loaded into `installed` in `UpdateService.startProviders`), and populate `before` and `versionsBeforeUpdate` from each machine's `startUpdates` response.

4. **The "Update anyway?" confirmation opens over active inputs and screens, letting typed `y` update a running CLI and leaving `Usage` keys active** (High · introduced by this change)
   - Scenario: If a user dismisses the CLI list during a background update and opens another dialog (such as adding or renaming an account, adding a machine, picking a directory, viewing help, or another confirmation) or opens `Usage`, the "Update anyway?" prompt appears immediately on top of it when the run finishes. Typing `y` in a text field immediately accepts the modal and forcibly updates a running CLI, `escape` closes both dialogs together, an existing confirmation is silently overwritten, and `Usage` keeps handling keys (`q` quits through the dialog).
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126,207-224`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` (`Comb/index.tsx:113-126`) calls `setConfirmation(...)` unconditionally when `updateProviderClis()` resolves, mounting `ConfirmDialog` (`ConfirmDialog.tsx:17-20`) while other dialogs and focused `<input>` elements remain active. In addition, `<Usage>` at `Comb/index.tsx:207` passes `isEnabled={!isHelpOpen}` without `&& !confirmation`, violating `client-jsx-styleguide`'s modal key-isolation rule.
   - Fix: Store pending running-CLI targets in component state and promote them to `confirmation` inside a `useEffect` only when no other dialog, input, or confirmation is open; update `Comb/index.tsx:207` to pass `isEnabled={!isHelpOpen && !confirmation}` to `<Usage>`.

5. **Polling terminates early if a package manager temporarily unlinks a CLI binary mid-upgrade** (High · introduced by this change)
   - Scenario: During a background update, if a 2-second poll arrives while a package manager (`npm`, `pnpm`, `brew`) has unlinked the provider binary before placing the replacement, the CLI disappears from the list, polling stops immediately while the upgrade is still running, and the comb reports an inaccurate summary.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232,240-244`
   - Why: `ProviderUpdatesService.versionOf` (`provider-updates.service.ts:111-118`) returns `undefined` as soon as `this.installOf(provider)` finds no binary, without checking whether `saved` is still `UpdateState.updating` with a live `pid`. Once the CLI drops from `updates.listVersions`, `_isUpdatingOn` (`ProviderCliService.ts:243`) returns `false` and exits `_follow`.
   - Fix: Evaluate `isUpdaterAlive` and `lastUpdate` before checking `!install` in `versionOf`; when `!install` and `lastUpdate?.state === UpdateState.updating`, return a `ProviderVersionView` using `Providers[provider].label`, `version: lastUpdate.from`, `installedWith: 'being replaced by its update'`, and `lastUpdate`.

6. **A failed favo install on one outdated machine skips provider CLI updates on other outdated machines** (Medium · introduced by this change)
   - Scenario: When two or more remote machines run an older favo and the user presses `P`, if one machine's favo install fails quickly, the other healthy machine's provider CLIs are skipped even though its favo install succeeds moments later.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-134,214`
   - Why: `updateProviderClis` relies on `await updateAllMachines()` (`ProviderCliService.ts:132`) settling every install before building `runs`, but `updateAllMachines` uses `Promise.all` (`MachineService.ts:65`). When one install rejects, `updateAllMachines` catches the error and resolves while sibling `_installMachine` calls are still in `MachinePresence.installing` (`isOnline === false`), causing `_runsOf` (`ProviderCliService.ts:214`) to drop those machines.
   - Fix: Replace `Promise.all` with `Promise.allSettled` in `MachineService.updateAllMachines` so every install and `refreshMachine` call finishes before returning, and report any failed machine installs without skipping the others.

7. **A failed `updates.start` falsely marks preloaded CLIs as `"no change"` and can trigger `"Update anyway?"` from stale records** (Medium · introduced by this change)
   - Scenario: If starting provider updates fails on a machine whose versions were already loaded (for example, an older favo returning `unknownMethod` or an SSH failure), the CLI list falsely renders `"no change"` under its CLIs, and any stale `leftAlone` (`it is running`) record from an earlier run still triggers the `"Update anyway?"` dialog.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:134-143,168-183,224-238`
   - Why: `updateProviderClis` records every planned CLI into `versionsBeforeUpdate` and `before` (`ProviderCliService.ts:135-136`) before calling `startUpdates`. When `startUpdates` fails, those keys still match `isSettled` (`before !== undefined && lastUpdate === undefined`) as `isUnchanged` and still pass the `key in before` filter for `isLeftWhileRunning` at line 143.
   - Fix: Only write a machine's started CLIs into `versionsBeforeUpdate` and the run's tracked `before` map after `startUpdates` succeeds (using the started CLIs returned per Issue #3).

8. **Mid-update read errors leave machines showing `updating…` and spinning rows after polling has stopped** (Medium · introduced by this change)
   - Scenario: If a remote machine drops offline while a background update is being polled, polling stops and the error toast clears after 4 seconds, yet the machine summary still displays `updating…` instead of `could not read` and its rows keep animating live spinners indefinitely.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:113,122-125,189-199,240-244`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-38`
   - Why: When `readMachineClis` catches an error (`ProviderCliService.ts:124`), it preserves the previous `versions` (which still have `UpdateState.updating`) alongside `problem`. `_isUpdatingOn` halts polling because `problem !== undefined`, but `_machineLineOf` (`ProviderCliService.ts:194-198`) checks `UpdateState.updating` ahead of `clis?.problem`, and `CliRow` spins whenever `row.isUpdating` is true.
   - Fix: Check `if (clis?.problem)` before the `UpdateState.updating` branch in `_machineLineOf`, and stop rendering a live `<Spinner />` in `CliRow` when the machine's read has a `problem`.

9. **Hitting the 15-minute poll cap displays a green `"No provider CLI changed version."` toast while CLIs are still updating** (Medium · introduced by this change)
   - Scenario: When a slow upgrade runs past the 15-minute poll limit, polling stops and `isUpdatingProviderClis` resets to `false`; if no other CLI changed or failed, the comb displays a green `"No provider CLI changed version."` toast even though the update is still running.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14,137-143,229-233,246-260`
   - Why: `_follow` (`ProviderCliService.ts:229-233`) only returns `machineClis[machine.id]?.problem` (which is `undefined` on timeout), and `_summaryOf` (`ProviderCliService.ts:246-260`) has no branch for rows still in `UpdateState.updating`, falling through to the default success toast.
   - Fix: Detect rows still in `UpdateState.updating` after polling finishes (on timeout or read failure) and display a toast naming what is still updating instead of `"No provider CLI changed version."`.

10. **Out-of-order version reads can overwrite active `updating` state with a pre-update snapshot and end polling early** (Medium · introduced by this change)
    - Scenario: If the user presses `P` -> `y` while startup's SSH version preload is still in flight (or presses `r` in the CLI list during an update), the older in-flight read can complete after `_follow`'s first read, overwriting `machineClis` with a pre-update snapshot and stopping the poll loop while the detached updater is still running.
    - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:110-126,227-232`
    - Why: `readMachineClis` (`ProviderCliService.ts:110-126`) has no per-machine sequence token to discard superseded completions, and captures `versions` before awaiting `readMachine`, so a late failure also overwrites newer snapshots and sets `problem`.
    - Fix: Track a monotonic per-machine read sequence ID in `ProviderCliService`, ignore `finish` from superseded reads, and read the latest `versions` inside `set` on error.

11. **New screen tests leak live 2-second polling timers into subsequent tests** (Medium · introduced by this change)
    - Scenario: Two screen tests confirm `P` -> `y` using real timers without settling the mock updates, then return while `_follow`'s 2-second `setTimeout` loops are still pending. Two seconds later, those timers wake up during later tests in the same file, call `readMachineClis` against the reset `mockDb`, and fire `showToast('No provider CLI changed version.')` into the shared `useApp` store.
    - Where: `apps/client/src/__tests__/screens/Comb.test.tsx:639-647`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232`
    - Why: When `mockDb.providerUpdateOutcomes[machineId]` is unset, `TestProviderCliRepository.startUpdates` (`TestProviderCliRepository.ts:21-26`) leaves CLIs in `UpdateState.updating`, so `_follow` suspends on real 2-second timers that neither `dispose()` nor `getApp()` cancels.
    - Fix: Set `mockDb.providerUpdateOutcomes` to `{ local: {}, devbox: {} }` in `Comb.test.tsx:639-647` so updates settle immediately, and settle the mock updates (or drive fake timers to completion) before returning in `ProviderClis.test.tsx:79-88`.

12. **Screen test presses `P` right after mutating the store via `refreshMachine` without flushing first** (Medium · introduced by this change)
    - Scenario: In `'says favo goes first on a machine that runs an older one'`, `press('P')` runs immediately after `await app.state.refreshMachine('devbox')` without flushing React, so `onUpdateProviderClis` can execute against the previous render's `machines` closure where `devbox.canUpdate` is still `false` and fail intermittently.
    - Where: `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`, `apps/client/src/__tests__/utils/renderApp.tsx:26-32`
    - Why: `renderApp`'s `press()` dispatches `mockInput.pressKey('P')` before awaiting `setup.flush()` (`renderApp.tsx:28-29`), violating `client-tests`'s rule to flush after mutating the store (unlike the neighboring `refreshMachine` tests at `Comb.test.tsx:609-636`).
    - Fix: Destructure `flush` from `await open()` and call `await flush()` (and `await renderOnce()` to match neighboring tests) between `await app.state.refreshMachine('devbox')` and `await press('P')`.

**Rare cases and problems outside this change**

- None identified.

### Recommendations

- Delete the exported `ProviderCliUpdate` type and simplify `updateProviderClis(runningTargets?: ProviderCliTarget[])` to derive `isRunningIncluded` from `runningTargets !== undefined`, removing two unused option combinations and making the `targets` / `updateAllMachines()` coupling explicit. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:46,65,127-137`
- Remove the redundant `ProviderCliRow.isUpdating` boolean, narrow `row.lastUpdate` once in `CliGroup.tsx` instead of repeating `!!row.lastUpdate` in two branches, and remove the unreachable `updating` key from `NoteColors`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:35,180`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:11-16,33-44`
- Remove the unused `before` field from `MachineRun` and avoid the redundant `Object.fromEntries` -> `Object.entries` -> `Object.fromEntries` round-trip when building `before`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:48,134-137,211-224`
- Hide and disable the `P` key hint on `ProviderClis` while `isUpdating` is true (matching `KeyBar.tsx:57-59`), rather than keeping an active `P updating…` hint that redundantly calls `openProviderClis()` on an already-open screen. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:33,78`
- Keep `ProviderCliService` messages free of OpenTUI keybindings (`Press P`, `Press U`) so `apps/client/**/app/` remains view-agnostic (`client-architecture`), moving shortcut hints to the view layer. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209,234-237`
- Add a click test (`clickOn('update all')`) in `ProviderClis.test.tsx` to cover both the key and the click for the new action (`client-jsx-styleguide`). `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`
- Guard the running-CLI confirmation block in `updateProvider` with `if (runningAccounts.length > 0 && !isRunningIncluded)` instead of building `question` and short-circuiting `isRunningIncluded || (await ask(question))`. `apps/cli/src/run-update.ts:200-208`
- Inline `_countOf` (only ever passed `'provider CLI'`, with one call site strictly `> 1`) and either reuse `_nameOf` inside `_behindNoticeOf` or inline it consistently. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209,251-258,266-272`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies not installed; `node_modules` is absent)
- `bun run typecheck`: not run (dependencies not installed; `node_modules` is absent)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
