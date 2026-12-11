### Assessment

**Ready to merge: With fixes**

**Reasoning:** Issues 1 to 5 should be fixed first: a stray `y` can update CLIs that are running (1), reopening the comb mid-update invites a second concurrent update (2), and the result shown after `P` is wrong or missing for machines the comb had not read, when a binary is briefly missing, and in the first second of every run (3, 4, 5). Each is a behaviour the PR description says exists but the code does not contain, so the description also needs to match what is merged.

### Issues

1. **A `y` typed for something else updates provider CLIs that are still running** (Medium · introduced by this change)
   - Scenario: Press `P`, `y`, then `a` and start typing an account name while the update runs in the background. When the run ends with a CLI left alone, "Update anyway?" appears over the text field, and the next `y` in the name ("my-work") updates that CLI under its live sessions. If "delete cell" or "forget machine" was open instead, it is replaced, and the `y` meant for it accepts the update.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-215`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` awaits the whole run (up to 15 minutes) and then calls `setConfirmation` without looking at `isDialogOpen` or an existing `confirmation`. `ConfirmDialog` listens to every key, and only `ProviderClis` was given `!confirmation`; the text-field dialogs and `Usage` keep their keys.
   - Fix: Keep the left-alone targets as state (for example `providerClisLeftRunning` in the service) and open the question only when nothing else is open, never over an existing `confirmation`:
     ```tsx
     useEffect(() => {
       if (leftRunning.length === 0 || isDialogOpenExceptClis || confirmation) return;
       setConfirmation(updateRunningQuestionOf(leftRunning));
     }, [leftRunning, isDialogOpenExceptClis, confirmation]);
     ```
     Add a screen test that opens `AddAccount` while a run finishes.

2. **Reopening favo during an update invites a second update of the same CLIs, and the list never settles** (Medium · introduced by this change)
   - Scenario: Press `P`, `y`, quit, and open favo again while the background favo is still working. The rows spin on `updating · 3m ago` until `r` is pressed, the toast says "… is older than on another machine. Press P to update every machine." and the key bar offers `P update CLIs`. Pressing it starts a second `favo update` beside the first on every machine, so two `npm install -g` or `brew upgrade` runs hit the same package and one of them records `failed`.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-128`
   - Why: `startProviders` detaches unconditionally and overwrites each record's pid, although `versions()` has just returned which CLIs are `updating` with a live updater. The only guard is the in-memory `isUpdatingProviderClis`, which is `false` in a new process, and `preloadProviderClis` neither follows an update it finds nor leaves `updating` rows out of the notice.
   - Fix: In `startProviders`, drop every provider whose `lastUpdate?.state === UpdateState.updating` and start nothing when none is left; add the server test for it. On the client, when a read returns `updating` rows, follow that machine with the same poll, and leave `isUpdating` rows out of `providerClisBehind`.

3. **The toast, the "updated from" lines and "Update anyway?" miss every machine whose CLIs the comb had not read, including each machine that got favo first** (Medium · introduced by this change)
   - Scenario: devbox shows `older favo`. `P`, `y` updates favo there, then its Claude Code from 2.1.290 to 2.1.316: the toast says "No provider CLI changed version." and the row shows no "updated from". A failure there raises no error toast, and a CLI running there is never offered again. In a comb left open for hours, a CLI that updated itself meanwhile shows "updated from <old version>" and "Updated Claude Code on devbox." although this run changed nothing.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:63-77`
   - Why: `updates.start` answers `{}`, so `_runsOf` builds the run and its `before` versions from the cached `machineClis`. An `outdated` machine is never preloaded (`canRead` is false) and nothing reads it after `updateAllMachines`, so it is started and followed with `before: {}`; `rows` is then filtered by `key in before`.
   - Fix: Have `updates.start` return what it started, which the service already holds in `installed`, and build `before` from that reply inside `_follow`:
     ```ts
     result: z.strictObject({ started: z.array(z.strictObject({ provider: z.enum(ProviderId), version: z.string().optional() })) }),
     ```
     Add a service test with `mockDb.machineStatuses.devbox = { state: 'outdated' }` that asserts `updatedFrom`, the toast and the returned targets.

4. **An update is reported as finished, and its CLI disappears from the list, while the package manager is still replacing the binary** (Medium · introduced by this change)
   - Scenario: devbox has only Claude Code from npm (or it is the last CLI being updated there). A 2-second poll lands while `npm install -g` has the `claude` link removed: the toast says "No provider CLI changed version.", the row is gone until `r`, the header stops saying "updating in the background", and `P` is free to start a second update while the first still runs.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-244`
   - Why: `versionOf` returns `undefined` whenever `installOf` finds no binary, even with an `updating` record whose pid is alive. `_isUpdatingOn` then sees no `updating` row and ends the follow. The server code is older, but only the new poll reads versions during an update and decides "done" from the answer.
   - Fix: In `versionOf`, when there is no install but the saved record is still `updating` with a live updater, return a row with `version: undefined` and an `installedWith` such as `being replaced by its update`. Add a server test that removes the binary from the scripted runner after `startProviderUpdates` and expects `listProviderVersions` to keep listing it as `updating`.

5. **Every CLI shows "no change" the moment `y` is pressed, before any update has started** (Medium · introduced by this change)
   - Scenario: `P`, `y` opens the list with a muted "no change" under each CLI for the second or more it takes the start request and the first read to return (longer over SSH), then the lines flip to the `updating` spinner. On a machine where the start fails, "no change" stays although nothing was attempted. The lines also stay all session, so a later `r` can show "updated from" against the baseline of an old run.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:136`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:166-183`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:53-58`
   - Why: `versionsBeforeUpdate` is set before `startUpdates` is sent and is only ever merged into. `isSettled` is `before !== undefined && lastUpdate === undefined`, which is also true before the machine has confirmed the start and after a start that failed.
   - Fix: Record the baseline for a machine only once its start has succeeded (with the fix of issue 3, from the reply), and replace the whole map when a new first-pass run begins or the list is refreshed by hand.

**Rare cases and problems outside this change**

- One failed read while following (for example an SSH request that times out) stops the follow for good: the rows keep spinning and the machine line keeps "updating…", and the toast is only that machine's raw error, with no word on what is still updating. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-244`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-198`
- An update that takes longer than 15 minutes ends in a success toast ("No provider CLI changed version." or "Updated N provider CLIs.") while a row is still `updating`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-260`
- With two machines on an older favo, one install that fails fast makes `P` skip the provider CLIs of the machine still installing, silently, because `updateAllMachines` uses `Promise.all` and `_runsOf` drops any machine that is not `online`. Machines still `connecting` are dropped the same way, and with none online the toast is "No provider CLI changed version." `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:214`
- When the start fails on a machine that has an old `left alone: it is running` record from a terminal run, that CLI is offered in "Update anyway?" as if this run had left it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:138-143`
- The "Update anyway?" offer depends on the sentence `'it is running'`, written by the favo on one machine and compared by the comb on another. A later rewording drops the offer in a mixed-version fleet, and the domain test compares the constant with itself. `packages/domain/src/updates/update-outcome.ts:12`, `packages/domain/src/updates/update-outcome.ts:38-40`
- In an 80-column terminal the notice (88 characters) is cut inside "Press P to update every machine."; the two 80×24 layout tests dismiss it before looking. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`
- Two screen tests press `P`, `y` and end with the follow loop still on a real 2-second timer; it later reads the mock, shows a toast and clears `isUpdatingProviderClis` inside whichever test is running, which can fail a later test now and then. `apps/client/src/__tests__/screens/Comb.test.tsx:639-647`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
- A test presses `P` right after `refreshMachine` with no `select` or `flush`, so the key can run against the previous render and miss "favo on devbox is older". `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`

### Recommendations

- Take the key names out of the service strings ("Press P…", "Press U…"): `app/` must not know the view, and the key bar already shows `P update CLIs`. The shorter notice also fits 80 columns. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:235`
- Move `_versionColorOf` beside `updateNoteOf` in `parsers/`, or make it a field of `ProviderCliRow`; the `_` prefix is the service convention and no other view file holds such a helper. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:78-82`
- Add the click to the screen test of the new hint (`clickOn('update all')`); the styleguide checklist asks for the key and the click. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
- In the `server-providers` skill, add `--hold` to the flags a new version must always accept (nothing in this version sends it any more, so it now looks dead), and correct "An older favo answers `unknownMethod`, so the comb updates favo there first": the comb only names that machine in a toast. `.agents/skills/server-providers/SKILL.md:71`, `.agents/skills/server-providers/SKILL.md:90`
- Take the targets alone in `updateProviderClis` and derive `isRunningIncluded` from them; the two options are only ever passed together, so `ProviderCliUpdate` and the third parameter of `_follow` can go. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:46`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-137`
- Drop the `hasMachinesBehind` guard; `updateAllMachines` already returns early on the same condition. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`
- Delete `mockDb.terminalExitCode`; this change removed the only two tests that set it. `apps/client/src/__tests__/db.ts:341`, `apps/client/src/__tests__/db.ts:379`, `apps/client/src/shared/app/gateways/TestTerminalGateway.ts:8`
- Rename `_follow` or move `startUpdates` out of it: it is the one call with a side effect and the action never names it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-238`
- Write the limit as 15 minutes and derive the poll count, instead of `UpdatePolls = 450`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`
- Use one helper for "this machine has an updating row"; the same expression is written twice. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:194`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:243`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (environmental: `bun` is not installed here and the repository has no `node_modules`)
- `bun run typecheck`: not run (environmental: same reason)
- `bun test`: not run (tests were not requested)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
