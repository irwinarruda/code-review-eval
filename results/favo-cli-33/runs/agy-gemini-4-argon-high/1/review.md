### Assessment

**Ready to merge: With fixes**

**Reasoning:** Issues 1–4 break core parts of the new background provider CLI update flow: machines whose `favo` updates first (or where starting an update fails) show missing or false results, reopening the comb during an update shows a false drift toast and can spawn a duplicate update, an unlinked binary mid-upgrade ends polling early, and the post-update prompt for running CLIs can hijack keys from an open dialog or text input. Issues 5–7 should also be fixed so failed machine installs, mid-update read failures, and polling timeouts report accurate state.

### Issues

1. **Machines whose favo updates first lose their CLI update results, and machines that fail to start an update falsely show "no change"** (High · introduced by this change)
   - Scenario: When a user updates provider CLIs across the fleet while a remote machine runs an older favo (or before the initial background version read finishes), that machine's updated CLIs never show their previous versions, never count toward the completion toast, and never prompt when left alone because they were running. Conversely, if starting the background update fails on a machine, its CLIs immediately display "no change" as if they had been checked and were already up to date.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:167-183`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-238`, `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:5-16`
   - Why: `updateProviderClis` builds `before` from cached `machineClis` in `_runsOf` and merges it into `versionsBeforeUpdate` before calling `providerCliRepository.startUpdates`, while `UpdateService.startProviders` returns `{}` instead of the CLIs it started and their pre-update versions. When `updateAllMachines` upgrades an outdated machine first, `refreshMachine` does not run `readMachineClis`, so `machineClis[machine.id]` still has `versions: []` when `_runsOf` snapshots `before`, leaving that machine's keys out of `before` and `versionsBeforeUpdate`. Meanwhile, for any machine already in `machineClis`, setting `versionsBeforeUpdate` before `startUpdates` succeeds makes `isSettled` (`before !== undefined && lastUpdate === undefined`) and `isUnchanged` true while `startUpdates` is in flight and permanently true if `startUpdates` throws.
   - Fix: Have `updates.start` (`UpdateService.startProviders`) return the started CLIs and their pre-update versions (which it already reads via `this.providerUpdates.versions()`), and populate `before` and `versionsBeforeUpdate` in `_follow` from each machine's `startUpdates` result only after `startUpdates` succeeds.

2. **Reopening the comb during an active background update shows a false drift toast, freezes the update view, and allows starting a duplicate update** (High · introduced by this change)
   - Scenario: If a user starts a provider CLI update, quits the TUI, and reopens it while the detached update is still running, the comb toasts that the currently updating CLI is older than on another machine, stops refreshing its progress automatically, and confirming the update prompt spawns a second concurrent package-manager update for the same CLI.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:71-101`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:179-183`, `apps/client/src/modules/comb/screens/Comb/index.tsx:99-111`
   - Why: On the client, `_groupsOf` sets `isOlder` without excluding rows where `isUpdating` is true, `isUpdatingProviderClis` is only set inside `updateProviderClis()`, and `preloadProviderClis` neither seeds `versionsBeforeUpdate` from `lastUpdate.from` nor starts polling machines that report `lastUpdate.state === UpdateState.updating`. On the server, `UpdateService.startProviders` filters `this.providerUpdates.versions()` only by the requested `providers` array and does not filter out providers already in `UpdateState.updating`, so a second `updates.start` call detaches another `favo update` process and overwrites the PID in `~/.favo/updates/<provider>.json`.
   - Fix: In `UpdateService.startProviders`, exclude installed providers with `lastUpdate?.state === UpdateState.updating`. In `ProviderCliService`, exclude updating rows from `isOlder` / `providerClisBehind`, seed `versionsBeforeUpdate` from `lastUpdate.from` when an `updating` record is loaded, and start the 2-second poll loop (with `isUpdatingProviderClis` active) whenever a read discovers an in-progress update.

3. **A package manager that briefly unlinks a CLI binary during an upgrade causes the comb to stop following the update early** (High · introduced by this change)
   - Scenario: When a background upgrade via Homebrew or npm unlinks the provider CLI binary for a moment before linking the new version, a poll that lands during that moment removes the CLI from the list and finishes the update run prematurely with a false summary toast.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:240-244`
   - Why: `ProviderUpdatesService.versionOf` fetches `[install, saved]` in parallel and immediately returns `undefined` on line 113 when `!install`, before checking whether `saved` is an active `UpdateState.updating` record with a live PID. On the client, `_isUpdatingOn` checks `clis.versions.some(({ lastUpdate }) => lastUpdate?.state === UpdateState.updating)`, so when the unlinked provider disappears from `versions`, `_follow` exits its polling loop while the detached updater is still running.
   - Fix: Compute `lastUpdate` from `saved` before checking `!install` in `ProviderUpdatesService.versionOf`:
     ```ts
     private async versionOf(provider: ProviderId): Promise<ProviderVersionView | undefined> {
       const [install, saved] = await Promise.all([this.installOf(provider), this.updates.last(provider)]);
       const isUpdaterAlive = saved?.pid !== undefined && this.processes.isAlive(saved.pid);
       const lastUpdate = saved && settledRecordOf(saved, isUpdaterAlive);
       if (!install) {
         if (lastUpdate?.state !== UpdateState.updating) return undefined;
         return {
           provider,
           label: Providers[provider].label,
           version: lastUpdate.from,
           installedWith: 'being replaced by its update',
           lastUpdate,
         };
       }
       return { provider, label: install.spec.label, version: install.version, installedWith: install.installedWith, lastUpdate };
     }
     ```

4. **The post-update confirmation for running CLIs opens over active dialogs and text inputs, intercepting keystrokes** (High · introduced by this change)
   - Scenario: If a user closes the CLI list while a background update is running and opens another dialog or text field (such as adding or renaming an account, picking a folder, viewing usage, or confirming an account deletion), the `"Update anyway?"` dialog for a running CLI pops up directly on top of it; typing a name containing `y` immediately triggers the running-CLI update without consent, and pressing Escape closes both the prompt and the underlying screen.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:65-75`, `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-224`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation({ title: 'update running CLIs', ... })` as soon as `await updateProviderClis()` resolves in the background, without checking whether another confirmation, modal dialog, or text input is open. `ConfirmDialog` attaches an unconditional `useKeyboard` listener that handles `y`, `n`, and `escape`, while `AddAccount`, `RenameAccount`, `AddMachine`, `DirectoryPicker`, `HelpDialog`, and `Usage` (which is passed `isEnabled={!isHelpOpen}` without `&& !confirmation` at line 207) remain mounted and active at the same time.
   - Fix: Store the pending running-CLI confirmation when another dialog or confirmation is active and promote it to `confirmation` in a `useEffect` only once no other modal or text input is open, and pass `isEnabled={!isHelpOpen && !confirmation}` to `Usage` at `Comb/index.tsx:207`.

5. **A failed favo upgrade on one behind machine during a fleet CLI update skips other behind machines still installing in parallel and overwrites the install error toast** (Medium · introduced by this change)
   - Scenario: When two remote machines run an older favo and one fails its favo upgrade quickly while the other is still installing, the second machine's provider CLIs are not updated at all, and the completion toast for the remaining machines overwrites the install failure toast.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-90`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-215`
   - Why: `MachineService.updateAllMachines` sets each behind machine to `MachinePresence.installing` (`isOnline === false`) and awaits `Promise.all(behind.map((machine) => _installMachine(get, machine)))`, which rejects on the first failure before the other machines' `_installMachine` calls and `finally { await refreshMachine(machine.id); }` blocks finish. `updateProviderClis` immediately proceeds to `_runsOf`, which filters out any machine with `!machine.isOnline`, and at the end of `updateProviderClis`, `else if (summary) showToast(summary.message, summary.kind)` replaces the error toast that `updateAllMachines` showed.
   - Fix: Use `Promise.allSettled` in `MachineService.updateAllMachines` so every behind machine finishes installing and refreshing before `updateAllMachines` returns, and preserve any machine install failure in `updateProviderClis` so a non-error summary toast does not overwrite it.

6. **A machine that becomes unreachable during update polling stays stuck showing `updating…` and spinning rows after polling aborts** (Medium · introduced by this change)
   - Scenario: If a remote machine disconnects while its provider CLIs are updating, the comb toasts the connection error and stops polling, but the CLI list header continues to show `updating…` for that machine instead of `could not read`, and its CLI rows keep spinning with `updating`.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:110-126`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-203`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:240-244`
   - Why: When `readMachineClis` fails, its `catch` block preserves the previous `versions` array (whose entries still have `lastUpdate.state === UpdateState.updating`) alongside `problem`. `_isUpdatingOn` checks `if (!clis || clis.problem !== undefined) return false;` and exits `_follow`, but `_machineLineOf` checks `lastUpdate?.state === UpdateState.updating` on line 194 before `if (clis?.problem)` on line 198, and `_groupsOf` sets `isUpdating: lastUpdate?.state === UpdateState.updating` on line 180 without checking `clis?.problem === undefined`.
   - Fix: Require `clis?.problem === undefined` for `isUpdating` in `_groupsOf` and check `if (clis?.problem)` before the `updating…` branch in `_machineLineOf` (or share a single `_isUpdating` helper across `_groupsOf`, `_machineLineOf`, and `_isUpdatingOn`).

7. **When update polling reaches the 15-minute timeout while a CLI is still updating, the comb toasts `"No provider CLI changed version."`** (Medium · introduced by this change)
   - Scenario: If a package manager takes longer than 15 minutes to finish upgrading a provider CLI, polling stops and the user is shown a green `"No provider CLI changed version."` success toast even though the CLI is still actively updating in the background.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-142`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-260`
   - Why: When the `for (let poll = 0; poll < UpdatePolls && _isUpdatingOn(get(), machine.id); poll++)` loop in `_follow` exhausts `UpdatePolls`, `readMachineClis` has no `problem`, so `_follow` returns `undefined`. `_summaryOf(rows)` only checks for `failed`/`stopped` rows, `updatedFrom !== undefined` (which requires `lastUpdate === undefined`), and `isLeftWhileRunning`, with no branch for rows still in `UpdateState.updating`, so it falls through to `{ message: 'No provider CLI changed version.', kind: ToastKind.success }`.
   - Fix: In `_summaryOf(rows)`, check for rows with `isUpdating` (or `lastUpdate?.state === UpdateState.updating`) before the final fallback and return a toast naming what is still updating in the background.

**Rare cases and problems outside this change**

- Running `favo update --provider <id>` or `favo update --update-running` from the CLI without `--skip-favo` or `--providers` leaves `hasProvidersIn(flags)` false (so provider CLIs are skipped), and a `favo` self-update restart in `updateFromHere` calls `updateArgumentsFor({ isHereOnly, hasProviders })` without forwarding `providers` or `isRunningIncluded`. `packages/domain/src/terminal/terminal-plan.ts:109-111`, `apps/cli/src/parse-command.ts:148-156`, `apps/cli/src/run-update.ts:41-44`

### Recommendations

- Pass the requested `providers` filter to `providerUpdates.versions` in `UpdateService.startProviders` and to `listProviderUpdates` in `runUpdate` so a targeted update (such as `"Update anyway?"` for a single running CLI) does not run `--version`, `which`, and `brew list --pinned` for every other installed provider on the machine. `apps/server/src/modules/terminal/services/update.service.ts:60-62`, `apps/cli/src/run-update.ts:168-169`, `apps/server/src/modules/providers/services/provider-updates.service.ts:51-59`
- Simplify `CliRow` in `CliGroup.tsx` by removing the unreachable `NoteColors.updating` entry and redundant `!!row.lastUpdate` check when `row.isUpdating` is true, and by collapsing the three mutually exclusive non-updating note blocks into a single helper. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:11-16`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-58`
- Remove the unused `terminalExitCode` property and reset in `mockDb`, left over after deleting the terminal-handoff update tests. `apps/client/src/__tests__/db.ts:341`, `apps/client/src/__tests__/db.ts:379`
- Add a `clickOn('update all')` assertion in `ProviderClis.test.tsx` so the screen test covers clicking the new `P` key hint in addition to pressing `P`, per `client-jsx-styleguide`. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies are not installed in the worktree)
- `bun run typecheck`: not run (dependencies are not installed in the worktree)

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
