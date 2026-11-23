### Assessment

**Ready to merge: With fixes**

**Reasoning:** The happy path works and is tested at every layer, but four safety behaviors the PR body states as decisions have no code behind them, and the one that matters most is dangerous: nothing stops a second update from starting over one that is still running, and after quitting and reopening favo (a flow this PR advertises) the comb actively invites pressing `P` again. Fix Issues 1–4 before merging; 5–7 are smaller wrong-result paths on the same feature.

### Issues

1. **Pressing P after reopening favo starts a second update over one that is still running** (High · introduced by this change)
   - Scenario: the user presses `P`, quits favo mid-update (the update keeps running by design), and reopens the comb. The startup toast says "Claude Code on devbox is older than on another machine. Press P to update every machine." and the key bar shows `P update CLIs` — neither excludes rows that are currently `updating`. The user presses `P`, accepts, and a second `favo update --provider claude …` starts on that machine while the first is mid-`npm install` of the same CLI. Two package managers upgrade one binary at once (Homebrew's per-formula lock fails; two concurrent `npm i -g` can corrupt a global install), and the two runs interleave their record writes so the follow settles on the wrong run.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-66`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77` and `:127-137` and `:211-222`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
   - Why: `startProviders` filters the installed CLIs only by the request's `providers` list — it never checks `lastUpdate.state === 'updating'`, so the server-side guard the PR body claims ("leaves out any that another favo is still updating") does not exist. On the client, `isUpdatingProviderClis` tracks only this session's run, and `providerClisBehind` counts `isOlder` rows without excluding updating ones, so a fresh comb is told to start what is already running. A second comb on another machine, or a follow that ended early (Issues 5 and 7), reaches the same double start.
   - Fix: guard where the truth lives — in `startProviders`, since that also covers a second comb: filter out providers whose record is `updating`; on the client, exclude `isUpdating` rows from `providerClisBehind` so neither the notice nor the key bar invites the second press, and follow an already-running update instead of starting it (Issue 2).

2. **A reopened comb never follows a running update and shows it as updating forever** (Medium · introduced by this change)
   - Scenario: the user quits favo during an update and reopens it later. The machine line shows `updating…` and the row shows `⬡ updating · just now`, but nothing polls: the row stays frozen with that text even after the update finishes and its record is cleared, until the user manually presses `r`. The PR's stated behavior — "opening it again follows the update where it is" — has no code behind it.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-101` (`preloadProviderClis`/`openProviderClis` are one-shot reads), `:224-238` (`_follow`'s poll loop is reachable only from `updateProviderClis`)
   - Why: the only polling code lives in `_follow`, which nothing calls on startup; `preloadProviderClis` and `openProviderClis` read once and return, and `openProviderClis` re-reads only machines that are "due". The frozen row also feeds Issue 1's invitation.
   - Fix: after the load-time read, if any machine has rows in `updating`, run the existing `_follow` loop for those machines without calling `startUpdates` — reusing one code path is the smallest version.

3. **A stray y can accept the "Update anyway?" question while the user is typing in another dialog** (Medium · introduced by this change)
   - Scenario: the user presses `P`, accepts, closes the CLI list (`esc` — the update keeps running by design) and opens another question or text field, say AddAccount. Minutes later the run settles with a CLI left alone because it was running, and the "update running CLIs" confirmation appears on top of the text field. `ConfirmDialog` handles `y`/`n`/`escape` unconditionally, so the next `y` the user types as part of the account name both types into the field and accepts updating a CLI that is currently running. An open confirmation (e.g. "forget devbox?") is silently replaced instead.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/shared/components/ConfirmDialog.tsx:14-21`
   - Why: `onUpdateAccept` calls `setConfirmation` directly after `await updateProviderClis()` — up to 15 minutes later — with no check of what is open. The PR body claims the question "waits until no other question or text field is open, so a `y` meant for something else can't accept it"; no wait, queue, or guard exists.
   - Fix: park the question and show it only when nothing else is open (the component already computes `isDialogOpen`), or downgrade it to a toast telling the user to press `P` again for the running CLIs.

4. **The end-of-run report is built from a stale cache: machines vanish from the summary, and favo takes credit for CLIs that updated themselves** (Medium · introduced by this change)
   - Scenario: two shapes, both real. (a) A machine runs an older favo, so its version read failed at load (or is still in flight right after opening the comb — `loadFleet` fires the preload without awaiting it). The user presses `P`: favo is updated there first, the run updates every CLI on that machine, but its `before` snapshot is empty, so the summary reports "No provider CLI changed version." as a success toast while that machine just updated everything — and its left-alone running CLIs are never offered again. (b) The comb is open for hours and a CLI updates itself; the user presses `P`, the update is a no-op, but the row shows `⬢ updated from 2.1.290` and the toast says "Updated Claude Code on devbox."
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-138` and `:211-222`, `apps/client/src/modules/comb/app/services/FleetService.ts:46-52`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:15-16`
   - Why: `before` comes from `machineClis` as it happens to be at press time, with no read between the favo-first step and the snapshot, and the run's rows are later filtered by `key in before`. `updates.start` returns `{}` (the PR body says it "answers with the CLIs it started and their versions" — it does not), so the client cache is the only source, and it is exactly empty for the machines this feature targets.
   - Fix: re-read every due machine right before `_runsOf` (the run already polls every 2 s, so one extra `--version` round is noise), or make `startProviders` return the started providers with their versions and build the report from that answer.

5. **A CLI whose binary is briefly replaced mid-upgrade disappears from the list, and the follow ends early claiming nothing changed** (Medium · introduced by this change)
   - Scenario: the detached update unlinks the CLI binary — the replace window npm and Homebrew go through on every upgrade. The next 2-second poll finds no binary, `versionOf` returns `undefined`, and the row vanishes even though its record says `updating` with a live pid. `_isUpdatingOn` then sees no updating row, the poll loop exits, and the toast says "No provider CLI changed version." (success) while the update is still running; `isUpdatingProviderClis` resets and the `P` hint returns, chaining into Issue 1.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-244`
   - Why: `versionOf` discards the saved `updating` record when `installOf` fails, so the "keeps listing it even if its binary is gone for a moment (`being replaced by its update`)" handling the PR body claims does not exist anywhere in the code.
   - Fix: in `versionOf`, when `installOf` fails and the saved record is `updating` with a live pid, keep the row using the record's `from` version (with `installedWith` saying it is being replaced), so the follow survives the window.

6. **One failed favo install silently skips other still-installing machines from the update run** (Medium · introduced by this change)
   - Scenario: two machines run older favo. `P` first awaits `updateAllMachines`, whose `Promise.all` returns at the first install failure (say machine A's SSH breaks after 5 s) while machine B's install is still running. B is at presence `installing`, so `_runsOf`'s `machine.isOnline` filter leaves it out: no `updates.start` is sent, no row, no mention in the summary — B's provider CLIs are simply not updated by this `P`, and the favo-install error toast is later overwritten by the run's summary toast. The PR body claims "favo first waits for every install, so one failure doesn't skip another machine" — `Promise.all` does the opposite.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:60-70` and `:81-90`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-134`, `apps/client/src/modules/comb/app/entities/Machine.ts:26-28`
   - Why: `Promise.all` rejects as soon as one install fails; the remaining installs keep running unawaited, and machines still at `installing` fail the `isOnline` check when the runs are computed.
   - Fix: wait for every install to settle (`Promise.allSettled`), toast the failures, and only then compute the runs.

7. **An update still running after the 15-minute cap is reported as a success with nothing changed** (Medium · introduced by this change)
   - Scenario: a slow `brew`/`npm` step on a remote machine is still `updating` when the 450th poll ends the follow. No `problem` is returned, `_summaryOf` has no branch for still-updating rows (they are not failed, have no `updatedFrom`, are not left alone), so the toast says "No provider CLI changed version." in success green while the update runs. `isUpdatingProviderClis` resets, the key bar's `v` label reverts to `versions`, and the `P` hint returns — three parts of the UI disagree, and nothing "says what is still updating" as the PR body claims.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14` and `:224-238` and `:246-260`
   - Why: the loop exits by count without any signal, and the summary's fall-through branch assumes a settled run.
   - Fix: after the loop, check `_isUpdatingOn` once more and report "still updating" (and keep the list following) instead of the no-change message.

**Rare cases and problems outside this change**

- A hand-run `favo update --provider <id> [--update-running]` (the flags are hidden but parseable) applies them only on the machine you are at: every reachable remote machine updates every provider and asks again about running CLIs, breaking the "same arguments over `ssh -t`" contract in the `server-providers` skill. `apps/cli/src/run-update.ts:147-178`
- A hand-run `favo update --provider <id>` without `--providers` or `--skip-favo` is a silent no-op for the named provider: `hasProvidersIn` ignores the `providers` flag. `apps/cli/src/parse-command.ts:151-158`
- The `updating` record written after `detach` can resurrect an already-settled record if the detached favo finishes a no-change update within the record-write window; the row then reads `stopped` once that favo exits. Sub-second window, documented as designed in the `server-providers` skill. `apps/server/src/modules/terminal/services/update.service.ts:63-78`
- At 80×24 the comb cell already overflows onto the toast line and key bar on `base`; the new startup notice covers the cell's last line there (pre-existing, disclosed in the PR; the two layout tests dismiss the notice before asserting).

### Recommendations

- Make the "ties the update to the favo it started" test able to fail: `ScriptedProcessRunner.nextPid` starts at 7 000, the same value as the test server's `UpdaterPid`, so a regression back to the server's own pid still passes; start the counter elsewhere or expose the handed-out pids. `apps/server/src/modules/system/gateways/scripted.process-runner.ts:21`, `apps/server/test/support/test-server.ts:19`
- Move the detach-failure → `updateNotStarted` mapping into the gateway layer — this is the third caller-side mapping of the same external failure. `apps/server/src/modules/terminal/services/update.service.ts:66-71`
- Keep key bindings out of the app-layer toast strings ("Press P", "Press U"): the application layer must stay view-neutral, and the key bar already owns those keys. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:208,235`
- Add the click half of the test for the new `P update all` key hint (the Comb's parallel hint has both key and click coverage). `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-90`
- Reuse one provider-name validator: `providerIdOf` duplicates `seatOf` with a drifting, less helpful error message. `apps/cli/src/parse-command.ts:254-264`
- Extract the row-key template `` `${machine.id}/${provider}` `` built in both `_groupsOf` and `_runsOf` — the report silently breaks if the two copies diverge. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:167,218`
- Drop the unused `UpdateArguments` export; the file's siblings take inline input types. `packages/domain/src/terminal/terminal-plan.ts:94-107`
- Rename `isProviderCliDriftNoticed` to `isProviderClisBehindNoticed` — "drift" is a third word for the "behind"/"older" concept. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:55`
- Normalize `isRunningIncluded` like its sibling `providers` (the `= false` destructure default is dead code). `apps/cli/src/run-update.ts:167`
- Deduplicate the "machines behind" predicate, now written in the view, `MachineService` and `FleetService`; expose the names once. `apps/client/src/modules/comb/screens/Comb/index.tsx:104`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint` (biome ci .): not run (node_modules is absent in this checkout and the review does not install dependencies)
- `bun run typecheck` (tsc over every project): not run (same reason)
- Tests: not run (not requested); the PR reports `bun run verify` passing with 1565 tests

**Project rules applied**

- coding-styleguide, domain-styleguide, contracts-styleguide, server-architecture, server-service-styleguide, server-providers, client-architecture, client-service-styleguide, client-jsx-styleguide, client-tests

</details>
