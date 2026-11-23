### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issues 1 and 2 before merging. Pressing `P` again after reopening favo starts a second package-manager upgrade of the same CLIs, and "Update anyway?" can be accepted by a `y` meant for another dialog. Issues 3–6 make the progress view and the summary wrong on common paths. Several safeguards the PR description promises are not in the code: skipping CLIs already updating, returning the started CLIs, following an update already running, keeping a CLI listed while its binary is replaced, and waiting before asking.

### Issues

1. **Pressing `P` while an update is already running starts a second updater on the same CLIs** (High · introduced by this change)
   - Scenario: The user presses `P`, `y`, quits favo during a slow `brew upgrade`, and reopens it. The "older than on another machine" toast and the `P update CLIs` hint both invite `P` again. Pressing it detaches a second `favo update --provider claude …`, which runs `brew`/`npm` on the same package while the first one is still upgrading it, and overwrites the first run's records and pid.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `:127-128`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
   - Why: `startProviders` takes every installed CLI from `versions()` and never leaves out one whose record is `updating` with a live pid, although the PR says it does. The only guard is the client's in-memory `isUpdatingProviderClis`, which a new session does not have. The same can happen from a second comb, or from a remote machine updated by two hubs.
   - Fix: In `startProviders`, leave out providers whose `lastUpdate?.state === UpdateState.updating` (`versionOf` already settles a dead pid to `stopped`), and return the CLIs it started and their versions, as the PR describes. Also don't count rows that are `updating` in `providerClisBehind`/the startup notice.

2. **"Update anyway?" opens over whatever dialog or text field is open, so a stray `y` updates CLIs that are running** (High · introduced by this change)
   - Scenario: During a minutes-long update the user opens "forget machine?" or the add-account/add-machine text field. When the run ends, `setConfirmation` replaces the forget prompt (its action is lost) or appears above the text field. The next `y` they type accepts updating Claude Code while it is running in a live session.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `:223`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation` right after `updateProviderClis()` resolves, unconditionally. `ConfirmDialog` listens to every key with no enable gate, so keys typed into another open dialog reach it too. The PR says the question waits until nothing else is open, but nothing makes it wait.
   - Fix: Keep the running targets in a pending state and show the question only when `isDialogOpen` (minus the CLI list) is false and no confirmation is open, e.g. an effect that turns `pendingRunning` into `setConfirmation` once those clear. Gate `ConfirmDialog`'s keyboard on an `isEnabled` prop.

3. **Reopening favo during an update leaves every CLI spinning "updating" and never settles** (Medium · introduced by this change)
   - Scenario: The user quits during an update and reopens favo. The `v` list shows each CLI as `updating · just now` and keeps spinning after the background favo has finished, until they press `r`. No summary toast appears, and the "older than on another machine" notice fires with the pre-update versions.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `:224-238`; `apps/client/src/modules/comb/app/services/FleetService.ts:50`
   - Why: The only polling loop is `_follow`, which runs only inside `updateProviderClis`. `preloadProviderClis` reads each machine once and does not start following when a row is `updating`, although the PR says "opening it again follows the update where it is".
   - Fix: In `preloadProviderClis`, when the read shows an `updating` row, run the poll part of `_follow` for that machine (without `startUpdates`), and skip the drift notice for those rows.

4. **CLIs on a machine whose favo is updated first are left out of the summary and of "Update anyway?"** (Medium · introduced by this change)
   - Scenario: devbox runs an older favo, so its CLI versions were never read (`versions: []`, `isOutdated`). `P` updates favo there first, then updates devbox's CLIs. The toast still says "No provider CLI changed version.", devbox's rows show no "updated from", and a CLI left alone there because it was running is never offered.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-147`, `:211-222`; `packages/contracts/src/rpc/updates/start-provider-updates.ts:15`
   - Why: `_runsOf` builds `before` from the `machineClis` read before `updateAllMachines()`, and the summary rows and running targets are filtered with `key in before`. `updates.start` returns `{}`, so there is no other source for what started.
   - Fix: Have `updates.start` return the started providers and their `from` versions, and build `before` from that answer. At minimum, re-read the machines `updateAllMachines()` touched before calling `_runsOf`.

5. **A CLI whose binary is replaced mid-upgrade drops out of the list and ends the follow early** (Medium · introduced by this change)
   - Scenario: `brew upgrade` or `npm i -g` unlinks `claude` for a moment, and a 2-second poll lands in that window. Claude disappears from the list. If it was the last CLI updating on that machine, polling stops and the toast reports the result before the update finishes.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:108-115`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-244`
   - Why: `versionOf` returns `undefined` when `installOf` finds no binary, even when the record says `updating`. The PR says `listVersions` keeps such a CLI listed, but the change does not touch `versionOf`.
   - Fix: When there is no binary but `saved` is `updating` with a live updater, return a view with `version: undefined`, the spec's label, `installedWith: 'being replaced by its update'`, and the settled `lastUpdate`.

6. **Every CLI flashes "no change" before it shows "updating"** (Medium · introduced by this change)
   - Scenario: After `P`, `y`, each row shows `no change` until its machine answers `updates.start`. On a remote machine that can take seconds, because each `--version` check may take up to 15 s. Rows that settled in an earlier run keep stale "updated from X"/"no change" labels for the rest of the session.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:135-137`, `:169-183`; `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:53-58`
   - Why: `versionsBeforeUpdate` is set before `startUpdates` is called, and a row with a `before` and no `lastUpdate` counts as settled. Nothing ever clears `versionsBeforeUpdate`.
   - Fix: Set the `before` entries for a machine only after its `startUpdates` resolves, or mark rows as pending until then. Clear the run's earlier keys when a new run starts.

**Rare cases and problems outside this change**

- When "favo first" runs on two or more machines and one install fails quickly, `Promise.all` rejects while another install is still running. That machine's CLI update then hits the old favo or races its restart, although the PR says favo first waits for every install. `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`
- An update still running after 15 minutes stops being followed, and the toast then says "No provider CLI changed version." while rows still spin. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `:246-259`
- The `P update CLIs` hint and the "older" notice never clear for a CLI that `P` will not update (pinned in Homebrew, self-updating, or held back), because "behind" only compares versions across machines. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
- `favo update --provider X` typed by hand without `--skip-favo` loses `--provider`/`--update-running` when favo updates itself and restarts. The comb always passes `--skip-favo`. `apps/cli/src/run-update.ts:40-43`
- At 80 columns the new "older than on another machine" toast is cut off, so "Press P…" is lost with long machine names. The 80×24 tests now dismiss it instead of checking it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`
- The test "says favo goes first on a machine that runs an older one" changes the store with `refreshMachine` and presses `P` without `flush()`. `onUpdateProviderClis` reads `machines` from the render closure, so the test can flake. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`

### Recommendations

- Drop the `hasMachinesBehind` check before `updateAllMachines()`, which already returns when no machine is behind. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`
- Pass `problem` into `_summaryOf` and merge its two "updated" branches, so the end of a run has one toast path. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-142`, `:246-260`
- `MachineRun.before` is built per machine only to be flattened at once, and `_follow` never reads it. Build the map in one place. Un-export `VersionBefore` and `UpdateArguments`, which nothing outside their files uses. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:24`, `:48`, `:211-222`; `packages/domain/src/terminal/terminal-plan.ts:94-101`
- Add an `isUpdating(record)` helper beside `isLeftWhileRunning` for the three `lastUpdate?.state === UpdateState.updating` checks. Render CliGroup's four mutually exclusive notes as one status. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `:194`, `:243`; `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-58`
- Format "`<label> on <machine>`" and plurals in one helper, not three. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `:266-272`; `apps/client/src/modules/comb/screens/Comb/index.tsx:116-123`
- Rename `_follow` (it also starts the update) and `isProviderCliDriftNoticed` (the code says "behind" everywhere else). Express the 15-minute limit as a timeout instead of `UpdatePolls = 450`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`, `:55`, `:224`
- In `startProviders`, `installed` holds the filtered list, while `run-update.ts` uses the same name for the unfiltered one. Use matching names. `apps/server/src/modules/terminal/services/update.service.ts:59-63`, `apps/cli/src/run-update.ts:168-169`
- Remove `mockDb.terminalExitCode`, which nothing sets or reads now that the terminal handoff for `P` is gone. `apps/client/src/__tests__/db.ts`
- Add a click test for the new `P update all` hint in the CLI list, as the JSX skill's checklist asks. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`
- Shorten the CHANGELOG `Changed` entry to the one plain-language line AGENTS.md asks for. `CHANGELOG.md:11`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run typecheck`: not run (environmental: dependencies are not installed, `tsc: command not found`)
- `bun run lint`: not run (environmental: dependencies are not installed, `biome: command not found`)
- Tests were not requested and were not run.

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
