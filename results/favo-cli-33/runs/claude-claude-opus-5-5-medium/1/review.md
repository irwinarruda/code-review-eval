### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issue 1 before merging. Reopening the comb mid-update, or running a second comb, starts a second package-manager upgrade of the same CLI. Fix Issue 2 too: a "y" meant for another dialog or a text field can accept "Update anyway?" and update CLIs that are running live sessions. Issues 3–5 make the summary and the list rows wrong on paths normal use reaches. Several behaviors the PR description promises are not in the code: the server skipping CLIs already updating, `updates.start` returning what it started, rows that stay listed while their binary is missing, following an update already running when the comb opens, the offer waiting for other dialogs, and "favo first" waiting for every install.

### Issues

1. **Pressing P while an update is already running starts a second upgrade of the same CLIs** (High · introduced by this change)
   - Scenario: The user presses `P`, quits favo, reopens it, and presses `P` again. Or two combs run, or `favo update --providers` is running in a terminal. A second detached `favo update` starts, and two `npm`/`brew` upgrades of the same CLI run at once. The first run's record is overwritten, so it can later read `stopped` while it is still working.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-128`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:12-16`
   - Why: `startProviders` takes every installed CLI and never checks for an `updating` record with a live pid. The only guard is the client's in-memory `isUpdatingProviderClis`, which a new TUI process starts with set to `false`. The comb also does not follow an in-flight update when it opens, although the PR description says it does.
   - Fix: In `startProviders`, read each CLI's last record and drop any whose state is `updating` with `processes.isAlive(pid)` true. Return the CLIs it started, with their versions, from `updates.start` and build the client's `before` map from that answer. When the comb opens and finds rows already `updating`, have it follow them. Add a server test for "already updating → not started again".

2. **A "y" typed elsewhere can accept "Update anyway?" and update CLIs that are in use** (High · introduced by this change)
   - Scenario: The user presses `P`, `y`, then opens Add account (or Add machine) and starts typing while the update runs in the background. When the run ends, "Claude Code on devbox is running… Update anyway?" appears. The next `y` typed into the field accepts it and upgrades a CLI that has a live session. If a "forget machine" confirmation is open at that moment, it is silently replaced.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-127`, `:223`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation` as soon as `updateProviderClis()` resolves, up to 15 minutes after `P`, without checking whether another dialog or text field is open. `ConfirmDialog` listens to every key through `useKeyboard`, so it also gets the keys typed into the field below it. The PR description says the offer waits; the code does not.
   - Fix: Keep the running targets in state, for example `pendingRunningOffer`. Show the confirmation only when `confirmation`, `isAddAccountOpen`, `isAddMachineOpen`, help and every other modal are closed, for example from an effect that watches those flags.

3. **After "favo first", the updated machines' CLIs are left out of the summary and the "Update anyway?" offer** (Medium · introduced by this change)
   - Scenario: devbox runs an older favo, so its CLI list was never read (or read as `older favo`). The user presses `P`, `y`. favo is installed on devbox and its CLIs are updated, but none of them appear in the `updated from` lines, the toast or the running offer. The toast can say "No provider CLI changed version." even though devbox's CLIs did change.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-135`, `:211-222`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`
   - Why: `_runsOf` builds `before` from the `machineClis` read before favo was updated, so the just-updated machines have no rows in it. The summary keeps only rows whose key is in `before`. `updateAllMachines` also waits with `Promise.all`, so one failed install ends the wait early and catches the error itself. The machines still installing are then started against the old favo.
   - Fix: After `updateAllMachines`, re-read `readMachineClis` for each machine that was behind before calling `_runsOf`. Install with `Promise.allSettled` and skip, with a message, the machines whose install failed. Better still, build `before` from the `updates.start` answer (see Issue 1).

4. **Rows say "no change" for an update that never ran, and old results never go away** (Medium · introduced by this change)
   - Scenario: `updates.start` fails on devbox (unreachable, older favo, or detach failed). Every devbox row shows `no change`, as if it had been updated, for the rest of the session. On a successful run, the `updated from 2.1.290` lines also never clear, even after a later run.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-136`, `:166-182`
   - Why: `versionsBeforeUpdate` is written for every chosen row before any `startUpdates` call. A row counts as settled when it has a `before` entry and no `lastUpdate`, which is also true when nothing was started. The map is merged into and never cleared.
   - Fix: Write the `before` entries for a machine only after its `startUpdates` succeeds, using the CLIs that call returned. Clear a machine's entries when a new run starts on it.

5. **The list can stop following a CLI mid-upgrade and report it as unchanged** (Medium · introduced by this change)
   - Scenario: `npm i -g` or `brew upgrade` briefly removes the `claude` binary, and a 2-second poll lands in that window. The row disappears and the machine looks settled, so polling stops. The toast says "No provider CLI changed version." while the upgrade is still running.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:146-150`, `:239-244`
   - Why: `versionOf` returns `undefined` whenever the install is not found, even while the saved record is `updating` with a live pid. The PR description says such a row stays listed, but that change is not in the diff. `_isUpdatingOn` then sees no `updating` row.
   - Fix: In `versionOf`, when `install` is missing but the record is `updating` and its pid is alive, return a view with `version: undefined`, the provider's label and that `lastUpdate`. Add a server test for it.

**Rare cases and problems outside this change**

- One failed read ends polling for that machine for good, and after the 15-minute cap, CLIs still updating are counted as unchanged in the summary. Needs a transient read error or a very slow upgrade. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:146-150`, `:239-244`
- `--provider` and `--update-running` are ignored when `favo update` goes on to remote machines, so every CLI there is updated. Only someone typing these internal flags by hand hits this. `apps/cli/src/run-update.ts:137`, `:150-160`
- "Quitting favo does not stop an update" was checked only on Linux. A Windows or macOS remote may kill the detached favo when the SSH session ends. Untested, not shown to fail. `apps/server/src/modules/system/gateways/bun.process-runner.ts:78-90`
- The "says favo goes first" screen test changes the store and presses `P` without a flush or render, so the handler can still see the old `machines` and the test can flake. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`

### Recommendations

- Drop the `hasMachinesBehind` check before `updateAllMachines()`, which already returns early when no machine is behind. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`
- The "any row is `updating`" check is written three times. Extract one helper. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `:194`, `:243`
- Write the cap as a duration (`UpdateTimeoutMs = 15 * 60_000`) and work out the number of polls from it, so `450` doesn't silently stop meaning 15 minutes. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`
- The running offer works by matching the reason text `'it is running'` (`isLeftWhileRunning`). Record a structured flag instead, so rewording the message cannot silently disable the offer. `packages/domain/src/updates/update-outcome.ts`
- Have `detach` failures surface from the gateway, as the desktop-app gateways do, rather than the service checking for `undefined` itself (server-service-styleguide). `apps/server/src/modules/terminal/services/update.service.ts:66-71`
- Work out which machines get "favo first" in the service, not the view, so the confirmation text can't drift from what the action does. `apps/client/src/modules/comb/screens/Comb/index.tsx:104-105`
- Use a ternary for the two opposite `&&` guards, and drop the `_` prefix and explicit return type on the view helper `_versionColorOf` (client-jsx-styleguide). `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-44`, `:78-82`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run typecheck`: not run (dependencies are not installed; no `node_modules`)
- `bun run lint`: not run (dependencies are not installed; no `node_modules`)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
