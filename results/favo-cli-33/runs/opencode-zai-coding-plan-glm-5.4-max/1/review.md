### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issue 1 before merging: for a CLI installed as a Homebrew cask, the followed row vanishes mid-upgrade and the comb reports success while the upgrade is still running. Issues 2 to 5 are Medium and each is a localized change; note that the PR body describes four behaviours (skipping CLIs already updating, the missing-binary row, the started list in the reply, waiting before "Update anyway?") that are not in the diff.

### Issues

1. **A CLI that its package manager unlinks mid-upgrade vanishes from the list, and the comb says "No provider CLI changed version." while it is still upgrading** (High · introduced by this change)
   - Scenario: Claude Code is installed as a Homebrew cask on the mac. `P` runs `brew upgrade --cask claude-code`, which removes the old version before it installs the new one, so `claude` is off `PATH` for a moment. The 2-second poll that lands in that moment gets no row for it. When it was the last `updating` CLI on that machine, the follow ends, a green "No provider CLI changed version." appears, and the row is missing until `r` is pressed.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:240-244`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:138-142`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-260`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:150-153`
   - Why: `versionOf` drops a CLI whose binary is not on `PATH` at that instant, and the follow decides a machine is finished only from the rows the last read returned. Nothing reads a machine again unless it has a problem, so the "updated from" line never shows up by itself, and because the comb now looks idle, `P` is offered again (Issue 2). The PR body says this case is handled; that code is not in the diff.
   - Fix: in `versionOf`, when `install` is `undefined` but the saved record is `updating` with a live pid, return a view built from the record (`version: saved.from`, that `lastUpdate`) instead of `undefined`. Add a server test that removes the installed command between two `listProviderVersions` calls.

2. **Pressing `P` while an update is already running starts a second updater on the same CLIs** (Medium · introduced by this change)
   - Scenario: `P` is pressed, favo is quit while npm or brew is still running, and favo is opened again. The reopened comb shows `P update CLIs` and toasts "Press P to update every machine", so `P` is pressed and confirmed. Every machine gets a second detached `favo update`: two package managers upgrade the same package, and the first to finish clears the record while the other is still running. The same happens after the 15-minute follow gives up, or while `favo update --providers` runs in a terminal.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
   - Why: `startProviders` detaches a new favo and marks every installed CLI `updating` without reading the existing records, although `versions()` already returns each row's `lastUpdate`. The only guard is the comb's in-memory `isUpdatingProviderClis`, which a new session does not have. The PR body says `startProviders` "leaves out any that another favo is still updating"; that filter is not in the diff.
   - Fix: in `startProviders`, drop the rows whose `lastUpdate.state` is `updating` (liveness is already applied by `versions()`), and report what was started as in Issue 4 so the comb still follows a run that started nothing. Derive the key bar hint and the "older" notice from the rows rather than from `isUpdatingProviderClis`, so neither invites `P` while a row reads `updating`.

3. **"Update anyway?" opens over another dialog, and a `y` meant for that dialog accepts it** (Medium · introduced by this change)
   - Scenario: The update takes a minute. The user closes the list with `esc` and opens "new machine" to type a target. The run ends with Claude Code left alone because it is running, and "Update anyway?" appears over the form; the next `y` typed into the field also starts updating the running CLI. A "delete cell" question that was already open is replaced, so the `y` meant for it updates the CLI and the cell stays.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation` the moment the run returns, whatever else is open, and `ConfirmDialog` acts on every `y` with no enabled check. Before this change every `setConfirmation` ran from a comb key, which is only possible with no dialog open. The PR body says the question waits until no other question or text field is open; nothing in the diff waits.
   - Fix: keep the `running` targets in state and open the question from an effect once no dialog is open (the add and rename forms, the pickers, help, and no other confirmation), or show a toast and let `P` open the question. Add a Comb test that types `y` into the add-machine input after the run ends and asserts that no second start was recorded.

4. **A machine whose CLI list the comb has not read is updated, but left out of the summary, the "updated from" lines and the running-CLI question** (Medium · introduced by this change)
   - Scenario: devbox was asleep when favo opened, or its older favo failed the version read. It is online by the time `P` is pressed and all its CLIs update, yet the toast says nothing about devbox (or "No provider CLI changed version." when devbox was the only machine that changed), its rows never show "updated from", and a CLI left there because it is running is never asked about.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:15`, `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:134-138`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:143`
   - Why: The server chooses what to update from a live listing (an undefined `providers` means every installed CLI), but the comb builds `before` from its own last read and keeps only those keys in `rows`. With nothing cached, `before` is empty for that machine, so nothing the server started there counts. The PR body says `updates.start` answers with the CLIs it started and their versions; it returns `{}`.
   - Fix: let `updates.start` return `{ started: [{ provider, version }] }` and write those keys into `versionsBeforeUpdate` when the call answers; delete `chosen` and `before` from `_runsOf`.

5. **Every row shows "no change" before anything has run, and keeps showing it when the update fails to start** (Medium · introduced by this change)
   - Scenario: `y` on the question. Until `updates.start` has answered and the first read has landed (a fraction of a second locally, longer over ssh), every row reads "no change" and then flips to the spinner. If `updates.start` fails (a dropped ssh connection, an older favo), the rows keep "no change" next to the error toast.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:135-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:168-182`
   - Why: `versionsBeforeUpdate` is written before `_follow` calls `startUpdates`, and `_groupsOf` treats "has a `before` and no record" as settled, which is also the state of a row that was never started.
   - Fix: store a machine's `before` only once its `startUpdates` has answered, inside `_follow`. This comes with the fix for Issue 4.

**Rare cases and problems outside this change**

- After the 15-minute follow gives up with a CLI still `updating`, the toast is still the green "No provider CLI changed version." and `P` is offered again, which is the second way into Issue 2. Needs an update longer than 15 minutes. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`
- With two machines behind on favo, one failed install returns `updateAllMachines` at once (`Promise.all`) while the other is still installing, so that machine's CLIs are skipped in this run without a word. Needs two or more machines behind and a failed install. `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`
- Known layout issue, already on main: at 80×24 the cell overflows over the toast line and the key bar. The new "older" notice toasts on every open while a CLI is behind, so it covers the cell's last line until dismissed. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:92-95`

### Recommendations

- Make the detached-pid test able to fail. The scripted `detach` hands out pids from 7,000, which is also the test backend's `UpdaterPid`, so dropping the pid argument at `update.service.ts:74` leaves "ties the update to the favo it started" green; start the double's counter elsewhere and assert both halves through `listProviderVersions`. `apps/server/src/modules/system/gateways/scripted.process-runner.ts:21`, `apps/server/test/terminal/update.test.ts:187`, `apps/server/test/terminal/update.test.ts:214-220`
- `_summaryOf` returns `undefined` to mean "the comb will ask about running ones" and the caller recomputes the same predicate; decide about running rows once in `updateProviderClis` and make `_summaryOf` total. The `hasMachinesBehind` check is redundant (`updateAllMachines` returns at once when nothing is behind), and a run that started nothing should not toast. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-260`
- On the Provider CLIs screen the complementary `isUpdating && …` / `!isUpdating && …` pair is one ternary (both sides render), and the `P updating…` hint still takes the key (`onPress={isUpdating ? undefined : onUpdate}`). `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`
- `providerIdOf` repeats the provider half of `seatOf` with a different message; one helper taking the usage text covers both. `apps/cli/src/parse-command.ts:254-264`
- The row key `${machine.id}/${provider}` is built in `_groupsOf` and again in `_runsOf`, the `updating` predicate is written out three times, and `label on machine` exists in the service and inline in the comb. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:167`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:194`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:218`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:243`, `apps/client/src/modules/comb/screens/Comb/index.tsx:117`
- `RunningReason` is a sentence the comb branches on, stored in the free-text `reason`; reword it on one side and the "Update anyway?" offer silently stops. Branch on a name (a const-object `LeftAloneReason`) and keep the sentence where it is printed; `UpdateRecord` is strict, so a new field is a `Protocol` bump. `packages/domain/src/updates/update-outcome.ts:12`, `packages/domain/src/updates/update-outcome.ts:38-40`
- `BunProcessRunner.detach` swallows the spawn error and `startProviders` maps `undefined` to `updateNotStarted` itself, so the user never learns why and the mapping now lives in three places (the desktop gateways share the shape, pre-existing); have the gateway raise. `apps/server/src/modules/system/gateways/bun.process-runner.ts:77-91`, `apps/server/src/modules/terminal/services/update.service.ts:66-71`
- `hasProvidersIn` ignores `--provider`, so a hand-typed `favo update --provider claude` updates favo on every machine and no CLI, then prints the `--providers` hint. `packages/domain/src/terminal/terminal-plan.ts:109`
- The `P update all` hint on the Provider CLIs screen has no click test (`client-jsx-styleguide`: "A screen test covers the new key and the click"). `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`
- "says favo goes first on a machine that runs an older one" presses `P` right after `refreshMachine` with no flush, which `client-tests` warns may run against the previous render; the sibling test at `:618-628` flushes. `apps/client/src/__tests__/screens/Comb.test.tsx:648-653`
- "offers to update every provider CLI, and asks first" and "updates every machine with P" press `y` and never settle the run, so a 15-minute polling loop outlives the test and its tail (`showToast`, a `readMachineClis`) can land in a later test; settle them at the end. `apps/client/src/__tests__/screens/Comb.test.tsx:639-646`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-87`
- Test doubles: `mockDb.providerUpdateOutcomes.devbox = {}` reads as "no outcomes" but means "settle every CLI at once", so name that mode; `mockDb.terminalExitCode` has no writer any more, so delete it. `apps/client/src/modules/updates/app/repositories/TestProviderCliRepository.ts:21-25`, `apps/client/src/__tests__/db.ts:341`
- The new `server-providers` paragraph records the Linux lab run but not that macOS and Windows were not run, unlike the rest of that section. `.agents/skills/server-providers/SKILL.md:90`
- The README still says `P` updates "provider CLIs on a machine" and "runs the update for the selected machine in your terminal"; the PR says it was left untouched as asked. `README.md:274`, `README.md:368`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run typecheck`: not run (this checkout has no `node_modules`, and the review may not install dependencies or run tools from outside the repository)
- `bun run lint` (`biome ci .`): not run (same reason)
- `bun test`: not run (not requested)
- `git diff --check c45d981…b417e34`: passed

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
