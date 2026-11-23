### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issues 1 to 4 before merging. They are localized and each has a small fix. Issue 1 can force-update a running CLI on a stray `y`. Issue 2 drops a machine's CLIs silently after one install fails. Issues 3 and 4 show wrong "updated from" and "no change" labels. No Critical or High findings. The review covered the full diff, the touched client, server, CLI and domain code, and the applicable project rule skills. Static checks were not run (see Checks).

### Issues

1. **A stray `y` can force-update a running provider CLI** (Medium · introduced by this change)
   - Scenario: the user accepts `P`, then presses `esc` while the run is still going and opens Add account. A run that leaves a CLI running then raises "Update anyway?". Typing `y` in the account name field also accepts that prompt, so the running CLI is updated without the user meaning to.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126` (`onUpdateAccept` calls `setConfirmation` unconditionally after the await); `apps/client/src/shared/components/ConfirmDialog.tsx:17-19` (`useKeyboard` handles `y` globally).
   - Why: the prompt is set regardless of which dialog or text field is open, and `ConfirmDialog` reads `y` from every keystroke rather than only when it is the active dialog. The PR body says the prompt "waits until no other question or text field is open", and the code does not do that.
   - Fix: when the run ends, set the prompt only if no other dialog or text field is open. Otherwise queue it and show it from an effect once the other dialog closes. Scope `ConfirmDialog`'s keys so they ignore input while another dialog owns it.

2. **One failed favo install silently drops the other machines' CLIs from the run** (Medium · introduced by this change)
   - Scenario: two machines are behind on favo, `devbox` and `studio`. `devbox`'s install fails. `studio` is still installing, so `P` shows the install error, then the run reads `studio` as offline and skips its CLIs with no message. The later summary toast replaces the error.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:65` (`updateAllMachines` uses `Promise.all`); `apps/client/src/modules/updates/app/services/ProviderCliService.ts` (`updateProviderClis` awaits `updateAllMachines`, then `_runsOf` skips machines that are not online).
   - Why: `Promise.all` rejects on the first failure, so `updateProviderClis` continues while the other installs are still in progress. Those machines show `installing`, so `_runsOf` drops them. The defect is in code this change did not touch, but the new `P` flow is what makes it reachable, so it counts as introduced. The PR body says "favo first waits for every install", which is not what the code does.
   - Fix: use `Promise.allSettled` in `updateAllMachines`, collect the errors, and wait for every install before reading machines. Keep the install errors in the final toast. Add a test where one install rejects while another is still pending.

3. **Machines that never started their update show "no change" under each CLI** (Low · introduced by this change)
   - Scenario: `devbox` runs an older favo, so `startUpdates` fails with `unknownMethod`. Each of its CLIs is shown as "no change", although no update ran. The real reason appears only in the toast.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts` `updateProviderClis` (writes `versionsBeforeUpdate` around line 136, before `_follow`), `_groupsOf` (`isSettled` and `isUnchanged` around lines 168-182), `_follow` (returns early when `startUpdates` throws).
   - Why: `before` is recorded before the update starts. When the start fails, no record is written, so `isSettled` is true and `isUnchanged` is true for a version that matches.
   - Fix: record `versionsBeforeUpdate` only for machines whose `startUpdates` succeeded, or show no status for failed starts. The test "names a machine on a favo too old to start it" checks only the toast. Add a check on the row.

4. **"Updated from" labels go stale for the rest of the session** (Medium · introduced by this change)
   - Scenario: `claude` on `devbox` moves from 2.1.290 to 2.1.316, so the row shows "updated from 2.1.290". Later it moves to 2.1.330 through a manual update, and the row still says "updated from 2.1.290".
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:84` (initial `{}`), `:136` (merged on each run, never removed), `:168-182` (`updatedFrom` and `isUnchanged` derived from it).
   - Why: the snapshot is merged on every run and never removed or scoped to the run that created it. Once a row settles, the stored "before" version is still compared against the current version.
   - Fix: clear a row's entry when the run settles, or when a read sees its version change. Alternatively, store the start version on the run and drop it when the version changes.

**Rare cases and problems outside this change**

- Remote and fleet paths drop `--provider` (and `--update-running`), so `favo update --machine devbox --provider codex` updates every CLI on `devbox`. Needs someone to type the internal flag by hand. `apps/cli/src/run-update.ts:137` and `:153`, `apps/server/src/modules/terminal/services/update.service.ts:40-41`.
- A detached favo that finishes before the server writes its `updating` record can leave a record with a dead pid, which reads as `stopped` and shows a false failure. Needs a child that finishes before the record write. `apps/server/src/modules/terminal/services/update.service.ts:66-76`.
- A pid reused by another process, or a hung `npm` or `brew` step, keeps a row on `updating` for the full 15-minute cap. The state is persisted in `~/.favo/updates/`, so it can survive restarts, and `P` stays hidden while it is set. `apps/server/src/modules/providers/services/provider-updates.service.ts:115-116`, `packages/domain/src/updates/update-outcome.ts:33-37`.
- The poll loop keeps reading the machine for up to 15 minutes after the list is closed. Overlapping reads can let an earlier read write stale state over a newer one. Needs an overlapping read, and the next poll corrects the state. `apps/client/src/modules/updates/app/services/ProviderCliService.ts` `_follow` and `readMachineClis`.

### Recommendations

- The provider filter runs twice, once on the server and again in the CLI. Keep the server filter and pass the original `providers` through, or accept the duplication. `apps/server/src/modules/terminal/services/update.service.ts:59-64`, `apps/cli/src/run-update.ts:165-170`.
- `_runsOf` uses `undefined`, `[]` and a list to mean three different things. Compute `isSelected` once to make the control flow clear. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-221`.
- Two `&&` branches with opposite conditions should be one ternary. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`.
- `{!!row.updatedFrom && (` and `!!row.lastUpdate` are coercions where the skill asks for a real boolean. Use `!== undefined` or a computed flag. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33`, `:39`, `:45`.
- The check `state === UpdateState.updating` appears three times. Use one helper. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `:194`, `:243`.
- `_summaryOf` splits the one-updated case into two branches with the same shape. Use one branch with a message chosen by count. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:255-257`.
- `onUpdateProviderClis` opens the list when an update is already running, and the same key is labelled "update CLIs", "update all" and "update every provider CLI" in different places. Separate the "show running" branch and use one label. `apps/client/src/modules/comb/screens/Comb/index.tsx:99-104`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx`.
- Two near-identical unknown-provider checks differ only in message. Share one helper. `apps/cli/src/parse-command.ts:252-264`.
- The `ProviderCliService` messages "Press P to update every machine" and "Press U to update it first" put key names into the application layer. Return a reason code and let the view write the wording. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:208`, `:235`.
- `.agents/skills/server-providers/SKILL.md:90` says the comb updates an older favo first. The code does that only when the machine is flagged as behind. Reword the skill, or update favo on the other path too.
- `apps/client/src/__tests__/screens/Comb.test.tsx:651-652` changes the store and presses `P` without a flush. That can make the test flaky. Flush before the key press.
- The footer "update all" control has no click test. Add `clickOn('update all')`. `apps/client/src/__tests__/screens/ProviderClis.test.tsx`.
- `CHANGELOG.md:9-11`: AGENTS.md asks for one plain-language line per change, and the `Changed` entry is five sentences. Shorten it to one line.

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint` (`biome ci .`): not run (dependencies are not installed; the review does not install them)
- `bun run typecheck`: not run (dependencies are not installed)
- Tests and build: not run (not requested; build is excluded by the review rules)

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
