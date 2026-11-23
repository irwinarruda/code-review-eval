### Assessment

**Ready to merge: With fixes**

**Reasoning:** The plumbing (`updates.start`, `detach` returning a pid, `--provider` and `--update-running`) works, but several behaviors the PR description relies on are not in the diff: no server-side guard against a second updater (Issue 1), no follow when the comb reopens mid-update (Issue 2), and an `updates.start` that returns `{}` where the description says it returns the started CLIs (Issue 3). Issues 4 and 5 are visible UI flaws on the main `P` path. Fix Issues 1 to 5 before merging; each fix is local.

### Issues

1. **A second `P` after quitting and reopening starts another updater on CLIs that are still updating** (High · introduced by this change)
   - Scenario: The user presses `P`, `y`, then quits favo. The change says quitting does not stop the update. They reopen it while Claude on devbox is still `updating`. The key bar offers `P update CLIs` because versions still differ. Pressing `P`, `y` detaches a second `favo update … --provider claude` next to the first and overwrites each CLI's `updating` record and pid.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-146` (the only guard, `isUpdatingProviderClis`, lives in the TUI process), `ProviderCliService.ts:73-79,180`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:27,57-59`
   - Why: `startProviders` filters only by the requested `providers`. It never looks at `lastUpdate.state === updating`, although `versions()` already returns that record with the pid checked. The description says it leaves out CLIs another favo is updating; no code or test does. Two package-manager runs then hit one CLI (npm has no lock). Whichever fails or finishes first overwrites or clears the other's record, so the comb stops following early and its toast is wrong.
   - Fix: In `startProviders`, drop providers whose settled `lastUpdate?.state` is `updating`, and skip `detach` when none are left. Add a server test next to the existing `startsOf` ones. In the client, have `_runsOf` follow those rows instead of starting them.

2. **Reopening favo during an update shows spinners that never finish, and warns the CLI is "older"** (Medium · introduced by this change)
   - Scenario: The user quits mid-update and reopens. Each CLI reads `updating · …` with a spinner until they press `r`. No summary toast, no `updated from`, and no "Update anyway?" ever appears for that run. At startup the toast "Claude Code on devbox is older than on another machine. Press P…" can fire for the very CLI being updated.
   - Where: `ProviderCliService.ts:87-96` (`preloadProviderClis`), `ProviderCliService.ts:127-146` (the only code that sets `isUpdatingProviderClis` and calls `_follow`), `ProviderCliService.ts:73-79,180,189-196`, `apps/client/src/modules/comb/app/services/FleetService.ts:46-52`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-38`
   - Why: Opening the comb reads versions once and nothing polls afterwards. `preloadProviderClis` checks only the in-process flag, which is false on open. `providerClisBehind` does not exclude `updating` rows. The description says the comb follows a running update and leaves it out of the notice.
   - Fix: After the first read in `preloadProviderClis`, if any row is `updating`, follow it: set the flag, capture `before`, and run the poll. Exclude `updating` rows from `providerClisBehind` and from the notice.

3. **A machine that needed favo updated first, or was not read yet, gets no summary, no "updated from" and no "Update anyway?"** (Medium · introduced by this change)
   - Scenario: devbox runs an older favo. The user presses `P`, `y`. favo installs first and devbox's CLIs update, but its rows show neither `updated from` nor `no change`. The toast ignores devbox, or says "No provider CLI changed version." A running Claude there is never offered again.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:14`, `apps/server/src/modules/terminal/services/update.service.ts:77`, `ProviderCliService.ts:131-143,211-222`, `apps/client/src/modules/comb/app/entities/Machine.ts:30-32`
   - Why: `updates.start` answers `{}`, so the run is whatever the client had cached, not the CLIs the machine started. An outdated machine is not readable (`canRead`), so its `versions` are empty and it gets no entry in `before`. `rows` keeps only keys in `before`. Even for readable machines, `before` is the last cached version and can be stale.
   - Fix: Return the started `{ provider, version }[]` from `updates.start`, as the description says, and build `before` and `rows` from it. Or re-read each machine after `updateAllMachines()` and before `_runsOf`.

4. **Every CLI reads "no change" for seconds after `P`, and keeps reading it on a machine where the start fails** (Medium · introduced by this change)
   - Scenario: The user presses `P`, `y` with a remote machine. The list opens at once and each CLI there shows muted "no change" until the start request and the next read land. If the start fails (`unknownMethod`, `updateNotStarted`, SSH trouble), an error toast appears, but "no change" stays under every CLI of that machine.
   - Where: `ProviderCliService.ts:136` (`versionsBeforeUpdate` set before the start), `ProviderCliService.ts:163-183` (`isSettled`), `ProviderCliService.ts:224-236`, `CliGroup.tsx:51-56`
   - Why: A row counts as settled when it has a `before` entry and no `lastUpdate`. That is also what a row looks like before `updates.start` has written `updating`, so the two cannot be told apart.
   - Fix: Treat a row as settled only after its machine's `startUpdates` has returned. For example, add `before` per machine after the start succeeds, and leave failed machines out.

5. **"Update anyway?" can open over another dialog and take its `y`, `n` or Esc** (Medium · introduced by this change)
   - Scenario: The user presses `P`, `y`, goes back to the comb, and opens Add account or Add machine. When the update finishes, "update running CLIs" appears over the text field. Typing `y` in the name accepts it and starts updating a running CLI. Esc declines it and also closes the dialog beneath. An open "delete cell" or "forget machine" confirmation is silently replaced, so the user's `y` now means "update anyway".
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126` (`onUpdateAccept`), `apps/client/src/shared/components/ConfirmDialog.tsx:17-20` (global `useKeyboard`), `apps/client/src/modules/comb/screens/Comb/index.tsx:207-222` (only `ProviderClis` is gated on `!confirmation`)
   - Why: `onUpdateAccept` awaits `updateProviderClis()`, which can take up to 15 minutes, then calls `setConfirmation` unconditionally. The description says the question waits until no other question or text field is open. No such logic exists, and `ConfirmDialog` handles keys globally.
   - Fix: Hold the question and show it only when `!isDialogOpen`, for example with an effect on a pending-question state. Toast "Codex on macbook is running. Press P to update it" if it cannot open at once. Add a screen test where another dialog is open when the update ends.

**Rare cases and problems outside this change**

- `listVersions` omits a CLI whose binary is missing even while it is `updating`, although the description says it keeps listing it. If a poll lands while a package manager has unlinked the last CLI still updating, the follow ends early, the toast is wrong, and `P` is available again. `apps/server/src/modules/providers/services/provider-updates.service.ts:111-125`, `ProviderCliService.ts:224-244`
- `updateAllMachines` uses `Promise.all`, so with two machines behind and one install failing early, the other is still `installing`. `_runsOf` skips it silently, though the description says favo-first waits for every install. This code is pre-existing, but the new flow depends on it. `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `ProviderCliService.ts:131-134,214`
- The follow ends without naming what is still updating when the 15-minute cap runs out or one read fails. The toast says "No provider CLI changed version.", and the machine line shows "updating…" instead of "could not read". `ProviderCliService.ts:13-14,189-196,224-260`
- An exception inside the detached favo, such as a spawn failure, leaves the current and every remaining CLI at `updating` with a dead pid. They read as `stopped` and count as "did not update" though they were never tried, and the output goes to `/dev/null`. `update.service.ts:72-76`, `apps/cli/src/run-update.ts:172-177`
- If writing the `updating` records fails after `detach` (disk full), `updates.start` errors while the detached favo already runs, and `Promise.all` leaves the other CLIs unmarked. `update.service.ts:66-76`
- The `P update CLIs` hint and the drift notice stay for CLIs `P` cannot change: pinned in Homebrew, updates turned off, or an offline machine's cached version. `KeyBar.tsx:57-59`, `ProviderCliService.ts:73-79,180`
- A stale `leftAlone` / "it is running" record on a machine whose start failed still feeds the "Update anyway?" question, for a CLI this run never started. `ProviderCliService.ts:143`
- `--provider` and `--update-running` are ignored on `--machine <remote>` and on the `--providers` fan-out, and `--provider codex` matching nothing prints nothing. Both flags are internal. `apps/cli/src/run-update.ts:132-178`

### Recommendations

- Delete the dead `mockDb.terminalExitCode` and the exit-code return in `TestTerminalGateway`; the tests that set it were removed. `apps/client/src/__tests__/db.ts:341,379`, `apps/client/src/shared/app/gateways/TestTerminalGateway.ts:8`
- Drop `hasMachinesBehind` from `updateProviderClis`; `updateAllMachines` already returns early when nothing is behind, so `if (!targets) await updateAllMachines();` behaves the same. `ProviderCliService.ts:131-132`
- Delete `_targetOf`; a `ProviderCliRow` already satisfies `ProviderCliTarget`. `ProviderCliService.ts:143,262-264`
- Rename `_follow` (it also starts the update), and name the 15-minute cap instead of leaving it as `2_000 * 450`. `ProviderCliService.ts:13-14,224`
- Trim the row model: `isUpdating` is derivable from `lastUpdate`, `NoteColors.updating` can no longer be reached because updating rows take the spinner branch, and `updatedFrom` and `isUnchanged` could be one field. `CliGroup.tsx:10-15,33-58`, `ProviderCliService.ts:25-38`
- `_versionColorOf` is the only `_`-prefixed helper in any client view; inline it or move it to `parsers/`. `CliGroup.tsx:78-82`
- Hide the inert `P updating…` hint on the CLIs screen while updating; pressing it only reopens the list that is already open. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`, `Comb/index.tsx:99-103`
- `_wait` is a copy of the one in `SessionService`, and "label on machine" is built in three places. Share one of each. `ProviderCliService.ts:207,255,266-276`, `apps/client/src/modules/sessions/app/services/SessionService.ts:167-169`, `Comb/index.tsx:117`
- Make `TestProviderCliRepository.startUpdates` settle by default; otherwise `dev:mock` shows a spinner for 15 minutes after `P`. `apps/client/src/modules/updates/app/repositories/TestProviderCliRepository.ts:17-27`
- Extend the skill's compatibility rule for internal flags to `--provider`, `--update-running` and `--hold`. In the new paragraph, also say the comb stops following a machine after a failed read, that a step needing a password fails in the background, and that macOS, Windows and real SSH were not run. `.agents/skills/server-providers/SKILL.md:71,90`
- Make the new tests less brittle: flush after `refreshMachine` before `press('P')`, replace the 20-microtask-turn `wait`, and import `RunningReason` instead of the literal `'it is running'`. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654,669`, `apps/client/src/__tests__/modules/updates/ProviderCliService.test.ts:148-152`
- Destructure `isUpdatingProviderClis` from `get()` at the start of `updateProviderClis`, as the client service style guide asks. `ProviderCliService.ts:128`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies are not installed and `bun` and `node` are not available here)
- `bun run typecheck`: not run (same reason)
- Tests, build: not run (not requested; build is never run by this review)
- The three reviewer passes ran in parallel as separate subagents.

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
