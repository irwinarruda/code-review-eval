### Assessment

**Ready to merge: No**

**Reasoning:** Five high-severity defects across the background-update lifecycle must be fixed before merging: reopening favo mid-update fails to resume tracking and invites duplicate runs (1), the server launches concurrent updates for already-updating CLIs (2), upgraded and unread machines lose update outcomes while failed starts falsely report `no change` (3), transiently unlinked binaries abort polling early (4), and the deferred `"Update anyway?"` dialog collides with open inputs and modals (5), alongside six medium-severity issues (6–11).

### Issues

1. **Reopening favo during a background update stops following it and flags updating CLIs as outdated** (High · introduced by this change)
   - Scenario: A user presses `P` to update an outdated Claude Code on a remote machine, quits favo while the update is still running, and reopens favo. The comb still toasts that Claude Code is older and offers `P update CLIs`, opening the CLI list shows a spinning row that never settles on its own until manually refreshed, and pressing `P` prompts to start a brand-new update.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:69-101,179-180`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-65`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57,78`
   - Why: `isUpdatingProviderClis` starts `false` and is only set inside `updateProviderClis`; neither `preloadProviderClis` nor `openProviderClis` resumes polling when `updates.listVersions` already returns rows with `lastUpdate.state === UpdateState.updating`. In `_groupsOf`, `isOlder` does not exclude `isUpdating` rows, so `providerClisBehind` still includes actively updating CLIs and fires the drift toast.
   - Fix: Exclude rows with `isUpdating` from `providerClisBehind` (or suppress the drift notice when any CLI is updating). When `preloadProviderClis` or `openProviderClis` reads a machine with any `UpdateState.updating` row not already being followed, seed `versionsBeforeUpdate` from `lastUpdate.from`, attach a polling loop for that machine, and reflect active background following in `isUpdatingProviderClis`.

2. **Starting provider updates while another update is running launches conflicting concurrent upgrades** (High · introduced by this change)
   - Scenario: Claude Code is already updating on a machine (from a reopened background run, another TUI window, or `favo update --providers` in a shell) when another background update starts on that machine. favo spawns a second concurrent updater for Claude Code and overwrites the active update record, allowing two package-manager processes to race against the same installation.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`
   - Why: `UpdateService.startProviders` calls `this.providerUpdates.versions()` (which already settles stale PIDs via `settledRecordOf`) and filters only by `providers === undefined || providers.includes(provider)`. It never excludes providers whose `lastUpdate?.state === UpdateState.updating`, so it detaches another `favo update` and overwrites `~/.favo/updates/<provider>.json` with the new PID.
   - Fix: Filter out entries already in `UpdateState.updating` before detaching and recording:
     ```ts
     const installed = (await this.providerUpdates.versions()).filter(
       ({ provider, lastUpdate }) =>
         (providers === undefined || providers.includes(provider)) && lastUpdate?.state !== UpdateState.updating
     );
     ```

3. **Machines upgraded from an older favo or not yet preloaded lose update summaries, failure alerts, and running-CLI prompts, while failed starts falsely show `no change`** (High · introduced by this change)
   - Scenario: A user presses `P` when a remote machine runs an older favo (so favo updates itself there first), before startup version reads finish, or after a previously offline machine reconnects; none of that machine's CLIs show `updated from` or `no change`, its failures are omitted from the summary toast (which can report no version changed), and any running CLI left alone there never triggers the `"Update anyway?"` prompt. Conversely, when starting updates fails on an already-read machine, its untouched CLIs falsely show `no change` and stale running records can trigger a prompt for a machine that never started.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-147,166-184,211-238`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/comb/app/services/FleetService.ts:62-77`
   - Why: `updates.start` returns `{}`, so `ProviderCliService.updateProviderClis` snapshots `before` from cached `machineClis` before calling `startUpdates`, commits `versionsBeforeUpdate` immediately, and scopes final `rows` to `key in before`. `FleetService.loadMachine` does not populate `machineClis`, leaving freshly upgraded, reconnected, or unpreloaded machines with empty `before` entries, while failed starts keep pre-written `versionsBeforeUpdate` entries that satisfy `isSettled && before.version === version` (`no change`) and never clear prior runs' entries on a new top-level run.
   - Fix: Return the started CLIs and their pre-update versions from `updates.start` (which `UpdateService.startProviders` already has from `installed`), remove `before` from `MachineRun`, clear `versionsBeforeUpdate` at the start of a full run (`!targets`), and record baseline entries and tracked keys only from each machine's successful `startUpdates` response. Update `ProviderCliService.test.ts:250-259` to start with `devbox` failing `listVersions` with `unknownMethod` so empty `machineClis` is actually tested.

4. **A provider CLI momentarily unlinked mid-upgrade disappears from polls and ends background tracking early** (High · introduced by this change)
   - Scenario: During a background update, a package manager briefly unlinks or replaces a CLI binary just as the comb's 2-second version poll runs. The CLI disappears from the list, background polling stops before the upgrade finishes, and the comb shows a premature completion toast.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232,240-244`
   - Why: `ProviderUpdatesService.versionOf` returns `undefined` on `if (!install) return undefined;` at line 113 before evaluating `isUpdaterAlive` and `settledRecordOf(saved, isUpdaterAlive)`. When `updates.listVersions` omits the CLI, `_isUpdatingOn` sees no row in `UpdateState.updating` and exits the polling loop early.
   - Fix: Compute `isUpdaterAlive` and `lastUpdate` before the `!install` check in `ProviderUpdatesService.versionOf`. When `!install` and `lastUpdate?.state === UpdateState.updating`, return `{ provider, label: Providers[provider].label, version: lastUpdate.from, installedWith: 'being replaced by its update', lastUpdate }`.

5. **The deferred "Update anyway?" prompt opens over active dialogs and text fields, letting a typed `y` forcibly update a running CLI** (High · introduced by this change)
   - Scenario: A user starts a background update, closes the CLI list, and opens an account, machine, or folder dialog to type a name containing `y` (or opens another confirmation or the usage screen). When the background run finishes with a running CLI left alone, the `"Update anyway?"` dialog appears on top without disabling the underlying screen or waiting for the active dialog to close, so typing `y` immediately launches a forced update on the running CLI, an existing confirmation is silently replaced, and keys on the usage screen stay active underneath.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126,207-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`, `apps/client/src/modules/usage/screens/Usage/index.tsx:27-35`
   - Why: `onUpdateAccept` calls `setConfirmation(...)` unconditionally after `await updateProviderClis()`. `ConfirmDialog` binds `y`, `n`, and `escape` globally whenever mounted, while none of the input/picker dialogs disable input when `confirmation` is set and `<Usage>` on line 207 passes `isEnabled={!isHelpOpen}` without `&& !confirmation`.
   - Fix: Store returned running targets in separate state (e.g., `pendingRunningTargets`) and promote them into `confirmation` inside a `useEffect` only when no other modal, input dialog, or confirmation is open (`!isHelpOpen && !isAddAccountOpen && !isRenameAccountOpen && !isAddMachineOpen && !isThemePickerOpen && !isDirectoryPickerOpen && !isThreadPickerOpen && !isUsageOpen && confirmation === undefined`). Also update line 207 to `<Usage isEnabled={!isHelpOpen && !confirmation} ... />`.

6. **One failing favo self-update causes `P` to skip provider CLI updates on other behind machines still installing** (Medium · introduced by this change)
   - Scenario: Two remote machines both run an older favo when the user presses `P`, and one machine fails to update favo while the other is still installing. Provider updates proceed immediately without waiting for the second machine to finish installing, skipping its provider CLIs altogether and overwriting the first machine's install error toast.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-135,211-222`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-70,81-90`
   - Why: `ProviderCliService.updateProviderClis` awaits `updateAllMachines()` and immediately filters `machines` by `machine.isOnline` in `_runsOf`. Because `MachineService.updateAllMachines` uses `Promise.all`, a fast failure on one machine rejects and returns while sibling machines are still in `MachinePresence.installing` (`isOnline === false`) before their `finally { await refreshMachine(machine.id) }` runs.
   - Fix: Switch `MachineService.updateAllMachines` to `Promise.allSettled` so every behind machine finishes `_installMachine` and `refreshMachine` before returning, and report failures without aborting sibling installs.

7. **A mid-update read failure leaves the machine header stuck on `updating…` after polling has stopped** (Medium · introduced by this change)
   - Scenario: A remote machine becomes unreachable while its provider CLIs are updating and the comb stops polling with an error toast. The provider CLI screen's machine summary header keeps showing that machine as `updating…` instead of `could not read`.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:122-125,189-203,240-244`
   - Why: `readMachineClis` preserves the stale `versions` array when setting `problem` on error. `_isUpdatingOn` checks `clis.problem !== undefined` and stops polling, but `_machineLineOf` checks `clis?.versions.some(updating)` on line 194 before `if (clis?.problem)` on line 198 without guarding on `problem`.
   - Fix: Extract a shared helper `_hasUpdating(clis?: MachineClis)` returning `clis !== undefined && clis.problem === undefined && clis.versions.some(({ lastUpdate }) => lastUpdate?.state === UpdateState.updating)` and use it in both `_machineLineOf` and `_isUpdatingOn`.

8. **Overlapping version reads can overwrite fresh `updating` status with stale results and stop polling early** (Medium · introduced by this change)
   - Scenario: A user presses `P` before the startup version read finishes over a slow SSH connection, or presses `r` while updates are being polled, and the earlier read resolves after the post-start read. The stale pre-update response (or an earlier error) overwrites the machine's live `updating` state and aborts polling while the update is still running.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96,105-126,224-244`
   - Why: `readMachineClis` unconditionally writes its result in `finish(...)` without checking whether a newer read for that `machineId` has started. Because `_follow` runs `readMachineClis` concurrently with startup `preloadProviderClis` or manual `refreshProviderClis` and terminates when `_isUpdatingOn` sees no `updating` entry or any `problem`, an out-of-order response cancels polling.
   - Fix: Track a per-machine monotonic read sequence counter in `ProviderCliService` (incremented on each `readMachineClis` call) and ignore `finish(...)` from superseded reads.

9. **Hitting the 15-minute poll limit shows a green `"No provider CLI changed version."` toast while updates are still running** (Medium · introduced by this change)
   - Scenario: A slow package-manager upgrade runs longer than 15 minutes and the comb stops polling while a CLI is still marked updating. Instead of reporting that the CLI is still updating in the background, the comb shows a green toast claiming no provider CLI changed version.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14,139-142,229-233,246-260`
   - Why: When `_follow` hits `UpdatePolls` (450 polls) with no read error, it returns `undefined`. `_summaryOf(rows)` checks only `failed`/`stopped`, `updatedFrom`, and `isLeftWhileRunning`, ignoring rows where `isUpdating` is still `true` and falling through to `{ message: 'No provider CLI changed version.', kind: ToastKind.success }`.
   - Fix: Check `const updating = rows.filter(({ isUpdating }) => isUpdating)` in `_summaryOf` (and report still-updating CLIs when polling stops early due to timeout or read failure) instead of falling through to `'No provider CLI changed version.'`.

10. **Uncancelled background update polls keep firing 2-second timers after store resets and pollute downstream tests** (Medium · introduced by this change)
    - Scenario: Two screen tests trigger `P` and finish while real 2-second update polls are still pending. Two seconds later, after the store and mock database have been reset for subsequent tests, the orphaned loops wake up and write version reads, update flags, and a completion toast into an unrelated test's state.
    - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-147,224-238`, `apps/client/src/__tests__/screens/Comb.test.tsx:639-647`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
    - Why: Unlike `SessionService.watchAppLogin` (which stores a unique watch token in store state and checks it after every wait and before cleanup), `ProviderCliService._follow` has no run-identity check after `await _wait(UpdatePollMs)` or before `showToast` and `set({ isUpdatingProviderClis: false })`. Both screen tests exit with real 2-second timers still sleeping against the singleton store and `mockDb`.
    - Fix: Store an opaque run token in `ProviderCliService` state (mirroring `SessionService.watchAppLogin`), abort `_follow` immediately after `_wait(UpdatePollMs)` if the token no longer matches, and guard `showToast` and the `finally` reset with the same check.

11. **The detached-PID ownership test passes even if the server records its own PID instead of the detached updater's** (Medium · introduced by this change)
    - Scenario: If background update startup stops passing the detached updater's process ID and falls back to the backend process's own ID, remote background updates would falsely report `stopped` as soon as the TUI exits, yet the server test meant to guard that behavior still passes.
    - Where: `apps/server/src/modules/system/gateways/scripted.process-runner.ts:21,68-71`, `apps/server/test/support/test-server.ts:19,86`, `apps/server/test/terminal/update.test.ts:187,214-220`
    - Why: `createTestServer` sets the server's own PID to `UpdaterPid = 7000`, and `ScriptedProcessRunner` initializes `nextPid = 7_000`, so the first detached PID equals the server's own PID. Adding `FirstPid` (`7_000`) to `server.processes.gone` kills both PIDs simultaneously.
    - Fix: Start `ScriptedProcessRunner.nextPid` at a value distinct from `UpdaterPid` (e.g., `8_000`), and assert in `update.test.ts:214-220` that adding `UpdaterPid` to `server.processes.gone` keeps `lastUpdate.state === 'updating'` while adding the detached PID transitions it to `'stopped'`.

**Rare cases and problems outside this change**

- Under extreme scheduling delay between `this.processes.detach(...)` and `this.providerUpdates.record(...)`, a detached `favo update` that finishes and clears its record before `startProviders` writes `updating` can be overwritten with a dead PID and read as `stopped`. `apps/server/src/modules/terminal/services/update.service.ts:66-76`

### Recommendations

- Remove leftover dead test-double state `mockDb.terminalExitCode` and return `0` directly from `TestTerminalGateway.run` now that the terminal-handoff update path is gone. `apps/client/src/__tests__/db.ts:341,379`, `apps/client/src/shared/app/gateways/TestTerminalGateway.ts:8`
- Guard `P` on the `ProviderClis` screen with `!isUpdating` (matching `KeyBar.tsx:57`) so pressing `P` or clicking `P updating…` while already updating on that screen does not re-trigger `openProviderClis()` reads on errored machines. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:33,78`, `apps/client/src/modules/comb/screens/Comb/index.tsx:99-103`
- Call `await flush()` after `await app.state.refreshMachine('devbox')` and before `await press('P')` so the keypress cannot run against a stale `machines` closure, per `client-tests`. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`
- Add a `clickOn('update all')` screen test in `ProviderClis.test.tsx` to cover mouse interaction with the new `P update all` hint, per `client-jsx-styleguide`. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-108`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies are not installed in this checkout; `node_modules` is absent)
- `bun run typecheck`: not run (dependencies are not installed in this checkout; `node_modules` is absent)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
