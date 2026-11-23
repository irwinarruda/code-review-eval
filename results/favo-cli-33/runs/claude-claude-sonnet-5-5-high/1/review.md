### Assessment

**Ready to merge: With fixes**

**Reasoning:** The PR body describes three behaviors the code does not have: skipping CLIs another favo is already updating, following an update when the comb is reopened, and keeping a CLI listed while its binary is briefly missing. Issues 1 to 3 are those gaps. Issue 1 starts two package-manager upgrades at once. Issue 4 drops a machine's results from the summary and the "Update anyway?" offer. Issue 5 is a wrong label on the rows. The fixes are local to `startProviders`, `versionOf`, and `ProviderCliService`.

### Issues

1. **Pressing `P` again after reopening the comb starts a second updater on a CLI that is still updating** (High · introduced by this change)
   - Scenario: The user presses `P`, quits the comb while `brew upgrade` or `npm i -g` is still running, reopens favo and presses `P`, `y`. A second detached `favo update` starts for the same CLIs and overwrites each `updating` record with its own pid. Two upgrades of the same package now run at once.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:128`
   - Why: The PR says `startProviders` leaves out CLIs another favo is updating, but it filters only by the requested `providers`. The only guard is the client flag `isUpdatingProviderClis`, which is `false` on every new TUI session. `versions()` already returns `lastUpdate` checked against `isAlive`, so the data to skip with is available.
   - Fix: In `startProviders`, drop entries whose `lastUpdate?.state === UpdateState.updating` before building `chosen`, and return early if none are left. Add a server test that starts twice.

2. **A reopened comb shows CLIs as "updating" but never follows them to the end** (Medium · introduced by this change)
   - Scenario: The user quits mid-update and reopens favo. The list shows the rows `updating · just now`, but nothing polls them. They stay that way until the user presses `r`, and no summary toast or "Update anyway?" offer ever appears.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-101`, `224-232`
   - Why: The PR says the comb follows an update already running when it opens. `_follow` is called only from `updateProviderClis`. `preloadProviderClis` and `openProviderClis` do one read and stop.
   - Fix: After the first read of a machine in `preloadProviderClis` and `openProviderClis`, if `_isUpdatingOn` is true, run the same poll loop and summary. Set `isUpdatingProviderClis` while it runs, so `P` does not start a second run.

3. **A CLI disappears from the list, and polling can stop early, while its package manager has the binary unlinked** (Medium · introduced by this change)
   - Scenario: An `npm i -g` or `brew upgrade` unlinks the CLI's binary for a moment. A poll that lands then gets no entry for that CLI. If it was the only `updating` CLI on that machine, polling for the machine stops while the update is still running, and the summary toast fires early.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118` (`versionOf`), `apps/client/src/modules/updates/app/services/ProviderCliService.ts:240-244`
   - Why: The PR says `listVersions` keeps listing an `updating` CLI whose binary is gone ("being replaced by its update"). `versionOf` still returns `undefined` when `installOf` finds no binary, and that string appears nowhere in the code.
   - Fix: In `versionOf`, when there is no install but `saved` is `updating` and its updater is alive, return the view with `version: undefined`, `installedWith: 'being replaced by its update'` and the `lastUpdate`. Add a server test for it.

4. **A machine whose favo was just updated, or whose list was never read, is left out of the summary and the "Update anyway?" offer** (Medium · introduced by this change)
   - Scenario: `devbox` runs an older favo, so its cached CLI list is empty. The user presses `P`. favo is updated first and the CLI update starts, but `before` for `devbox` is `{}`. Its failures, "left alone: running" results and "updated" results are filtered out of the toast. A running CLI there is never offered, and the toast can say "No provider CLI changed version." A stale cache also gives a wrong "updated from" version.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143`, `211-222`
   - Why: `_runsOf` builds `before` from the cache read before `updateAllMachines()` ran, and `rows` keeps only rows whose key is in `before`.
   - Fix: After `updateAllMachines()`, re-read machines that were outdated, had a problem or were never read, and only then build `before`. Alternatively take `before` from the first read after `startUpdates` when the cache has no entry.

5. **Rows read "no change" for the seconds before the update has actually started** (Medium · introduced by this change)
   - Scenario: The user presses `P`, `y`. The list opens at once, but until each machine's `updates.start` call returns (several seconds over SSH, since the server runs `--version` for every CLI) and the first read lands, its rows show "no change" instead of `updating`.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:136`, `166-183`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:46-57`
   - Why: `versionsBeforeUpdate` is set before `startUpdates` is called. A row with a `before` entry and no `lastUpdate` is treated as settled, which is true only after the run.
   - Fix: Mark rows as started only after `startUpdates` returns and the first read lands, or show a "starting" state while the call is pending.

**Rare cases and problems outside this change**

- After 15 minutes of polling with a CLI still `updating`, the loop ends and the toast reads "No provider CLI changed version." instead of saying what is still updating, as the PR describes. It needs an update that runs longer than 15 minutes. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `255-259`
- `updates.plan` is a strict object that no longer accepts `isHeld`, so an older comb talking to this backend gets `invalidParams` on `P`. It needs a TUI and a backend on different versions. `packages/contracts/src/rpc/updates/plan-update.ts:5-8`

### Recommendations

- Pull the "any CLI on this machine is `updating`" test into one helper. `_machineLineOf` and `_isUpdatingOn` repeat it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:194`, `243`
- The comb view recomputes which machines are behind (`machine.canUpdate`), while `FleetService` already has `hasMachinesBehind` and `ProviderCliService` repeats the rule. Expose one computed list so the dialog text and the "favo first" behavior cannot drift apart. `apps/client/src/modules/comb/screens/Comb/index.tsx:104-105`
- Add a click test for the `P update all` hint in the provider CLIs list. Only the key press is tested, and `client-jsx-styleguide` asks for both. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx`
- `README.md:274` and `:368` still describe `P` as updating the selected machine in the user's terminal. The PR leaves the README alone on purpose, so this only needs a follow-up.

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run typecheck`: not run (Bun is not installed and `node_modules` is missing).
- `bun run lint`: not run (same reason).
- Tests, build: not run (not requested; dependencies are missing).

**Project rules applied**

- `coding-styleguide`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`

</details>
