### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issue 1 before merging. It lets a second `P` start a second package-manager run on a CLI that is already updating, which can break that install. Issues 2–4 also need fixing: the "Update anyway?" question can be answered by keys meant for another dialog, a reopened comb never follows a running update, and the result list and toast can be wrong. Several behaviors the PR description promises are not in the code: skipping CLIs already updating, `updates.start` returning what it started, following on reopen, the delayed question, listing a CLI whose binary is briefly gone, "favo first" waiting for every install, and a "still updating" toast. Each fix is local to `UpdateService.startProviders`, `ProviderCliService` or the comb's confirmation handling.

### Issues

1. **Pressing `P` again while an update still runs starts a second update of the same CLI** (High · introduced by this change)
   - Scenario: The user presses `P`, `y`, quits the comb mid-update (which the CHANGELOG says is fine), reopens it, and presses `P`, `y` again. This is what the startup "older than on another machine… Press P" toast and the `P update CLIs` hint invite. A second detached favo now runs `npm install -g` or `brew upgrade` on the same package at the same time as the first. With npm that can fail with ENOTEMPTY/EBUSY or leave a half-installed global package. With brew the second run hits the lock and records `failed` for a CLI that did update.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77`, `:87-96`; `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
   - Why: `startProviders` passes every installed CLI from `versions()` to `detach` and never filters out rows whose `lastUpdate.state` is `updating` with a live pid. It then overwrites their records with the new pid, so whichever favo finishes first clears or rewrites the record while the other is still running. The client's `isUpdatingProviderClis` guard is per process and starts `false` after a reopen. It also goes back to `false` in the same session after the 15-minute cap or a failed read.
   - Fix: In `startProviders`, drop entries with `lastUpdate?.state === UpdateState.updating` and return without detaching when none are left. Return what was started and what was skipped (see Issue 4). On the client, leave `isUpdating` rows out of `providerClisBehind` so neither the notice nor the key bar offers `P` for them.

2. **"Update anyway?" appears over whatever is open when the run ends, and keys meant for that screen answer it** (Medium · introduced by this change)
   - Scenario: A Claude Code session is running, so the background run leaves it alone. When the run ends a minute later, the user is typing a name in "add account" or is looking at a pending "forget machine?" question. "Update anyway?" replaces that question, or opens on top of the text field. The next `y`, whether typed into a name or meant for "forget machine", updates the running Claude Code under the live session. An `n` dismisses the question unseen. Over the usage screen, `esc` closes both and `q` quits favo.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `:207`, `:217-223`; `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation` as soon as `updateProviderClis()` resolves, which can be up to 15 minutes later, whatever is on screen. `ConfirmDialog` has no enable flag and takes every key. Only `ProviderClis` was changed to go quiet under a confirmation; `Usage` and the text dialogs were not. The description says this question "waits until no other question or text field is open"; nothing does that.
   - Fix: Keep the running targets in service state (for example `runningProviderClis`). Open the confirmation only when no dialog and no confirmation is open, for example from an effect on `isDialogOpen`, or offer them from the Provider CLIs screen with its own key. Never overwrite an existing `confirmation`, and pass `!confirmation` to `Usage`.

3. **A reopened comb never follows an update that is already running** (Medium · introduced by this change)
   - Scenario: The user quits mid-update and reopens favo. The list shows the CLIs `updating` with a pulsing spinner, and the machine line says `updating…`. These never settle, even after the detached favo has finished, until the user presses `r`. No summary toast appears, and running CLIs that were left alone are never offered again. The "older than on another machine" toast also fires for the CLI that is in the middle of updating, which leads into Issue 1.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `:77`, `:189-196`, `:224-238`
   - Why: Polling exists only inside `_follow`, which only `updateProviderClis` calls after `startUpdates`. `preloadProviderClis` reads once, and its notice check looks only at this process's `isUpdatingProviderClis`, not at `updating` rows. The description says the comb "follows it, and leaves it out of the 'older' notice"; neither is implemented, and no test covers it.
   - Fix: After `readMachineClis` in `preloadProviderClis` (and `openProviderClis`), start the `_follow` polling loop, without `startUpdates`, for any machine that has `updating` rows. Then show the summary for those rows. Leave `isUpdating` rows out of `providerClisBehind`.

4. **After `P`, the result list and toast can be wrong: "favo first" machines are left out, stale versions read as "updated", and failed starts read as "no change"** (Medium · introduced by this change)
   - Scenario: devbox runs a favo too old to read versions, so `P` updates favo there first. devbox's CLIs then update, but its rows never show `updated from …`. The toast can say "No provider CLI changed version.", and a running CLI on devbox is never offered "Update anyway?". Two related cases:
     - In a comb opened hours ago, Claude Code updated itself from 2.1.290 to 2.1.316. `P` changes nothing, yet the row shows `⬢ updated from 2.1.290` and the toast says "Updated Claude Code on devbox."
     - Every row shows `no change` for a moment right after `P`. On a machine where the start failed (older favo, unreachable, `updateNotStarted`), every row keeps showing `no change` for the rest of the session.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-138`, `:166-182`, `:211-222`; `apps/server/src/modules/terminal/services/update.service.ts:59-78`; `packages/contracts/src/rpc/updates/start-provider-updates.ts:15`
   - Why: The before versions are taken from the client's cached `machineClis` when `P` is accepted. That cache is empty for a machine that was `outdated` at load or not read yet, and it can be hours old. The before versions are also stored before `startUpdates` is sent. A row then counts as "settled" whenever `lastUpdate` is undefined, so it reads as `no change` before anything starts, or when nothing started at all. The server already knows exactly which CLIs it started and from which version, but `updates.start` returns `{}`, although the description says it returns them.
   - Fix: Make `updates.start` return `[{ provider, from }]` from the `installed` list `startProviders` already builds. In `_follow`, record `versionsBeforeUpdate` for that machine from the reply, only after `startUpdates` succeeds. Build the summary and running targets from the keys each `_follow` returns. This deletes `MachineRun.before`, the `chosen`/`Object.fromEntries` block in `_runsOf`, the early `set`, and the `key in before` check.

**Rare cases and problems outside this change**

- "favo first" moves on as soon as one install fails. If two machines run an older favo and one install fails fast, `Promise.all` rejects while the other is still `installing`, so `_runsOf` skips that machine without saying so. The summary toast then overwrites the install error. The description says it waits for every install. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`
- When npm or brew briefly unlinks a CLI's binary mid-upgrade and a poll lands in that window, the CLI drops out of `updates.listVersions`. Following then stops early with a wrong summary. `versionOf` still returns `undefined` when there is no binary, though the description says an `updating` CLI stays listed. `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`
- An update that outlasts the 15-minute cap ends with a success toast "No provider CLI changed version." while it still runs. Spinners stay up with nobody polling, and `P` is offered again; there is no "still updating" message. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `:246-260`
- On a Windows remote, OpenSSH kills the session's job object on disconnect; the same happens on Linux with systemd `KillUserProcesses=yes`. Either can kill the detached favo when the comb quits, mid-install. On a Windows desktop, the console-less detached favo may open a visible console window for each package-manager step. Not tested on Windows. `apps/server/src/modules/system/gateways/bun.process-runner.ts:77-91`
- The `updating` record is written after `detach` returns. If the detached favo wrote its own final record first, the server's write would overwrite it, leaving `updating`, then `stopped`. This is safe only by timing: the child first boots and lists every CLI. `apps/server/src/modules/terminal/services/update.service.ts:66-76`
- Launching a seat from the comb while its CLI's package is being replaced can fail ("command not found" or a crash). The detached favo checks "running" only once, before its first CLI, so a later CLI the user starts meanwhile is updated anyway. This needs a launch during the seconds the package is replaced. `apps/cli/src/run-update.ts:165-177`, `:200-209`
- The startup notice and `P update CLIs` keep coming back for drift `P` cannot fix: a Homebrew pin, a CLI that updates itself, or a cask that lags other install sources. They use the success toast style. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77`, `:92-95`
- When one machine fails to start or read, its error toast replaces the summary for every other machine. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:139-142`
- The internal `--provider` and `--update-running` flags are ignored without `--skip-favo`/`--providers`, and dropped when favo restarts itself or forwards to a remote. This matters only if someone passes them by hand. `apps/cli/src/parse-command.ts:152-155`, `apps/cli/src/run-update.ts:42`, `:137`, `:153`
- `README.md:274` and `:368` still describe the old `P`, which ran for the selected machine in the terminal. The PR leaves the README untouched on purpose, so this is outside the diff.

### Recommendations

- Service messages name TUI keys ("Press P…", "Press U to update it first"). This breaks the client-architecture rule that `app/` must not know the view. The "Press U" toast also shows on the Provider CLIs list, where `U` does nothing. Keep the message about the outcome and let the view add the hint. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `:234-235`
- Drop `hasMachinesBehind &&`: `updateAllMachines` already returns when nothing is behind. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`
- Add an `isUpdating(record)` helper beside `isLeftWhileRunning` and use it instead of the three inline `lastUpdate?.state === UpdateState.updating` checks. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `:194`, `:243`
- Render the update note once: `{!!row.lastUpdate && (row.isUpdating ? <Spinner …/> : <text …/>)}`. Do the same for the header's `isUpdating` / `!isUpdating` pair. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-44`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`
- `"<label> on <machine>"` is built in three places, and `_nameOf` is used once. Reuse it in `_behindNoticeOf` and for the comb's question. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `:266-268`; `apps/client/src/modules/comb/screens/Comb/index.tsx:117`
- The row key `${machineId}/${provider}` is built twice and must match for the before lookup. This goes away with the Issue 4 fix; otherwise add a `_keyOf`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:167`, `:218`
- Delete `mockDb.terminalExitCode` and return `0` from `TestTerminalGateway.run`. Nothing sets or reads it since the old `P` and its tests are gone. `apps/client/src/__tests__/db.ts:341`, `:379`; `apps/client/src/shared/app/gateways/TestTerminalGateway.ts:8`
- Rename `_follow` (it also starts the update) to `_startAndFollow`, and `UpdatePolls` (a ceiling) to `MaximumUpdatePolls`. Use "behind" in `isProviderCliDriftNoticed` to match `providerClisBehind`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:14`, `:55`, `:224`
- Destructure `isUpdatingProviderClis`, `hasMachinesBehind`, `updateAllMachines` and `showToast` from `get()` at the start of `updateProviderClis` (client-service-styleguide). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-133`
- Flush after `refreshMachine` before `press('P')`, as every other test in the file does, so the "favo on devbox is older" frame isn't read from a stale render. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`
- Add a `clickOn('update all')` test for the new hint on the Provider CLIs screen (client-jsx-styleguide checklist). `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`
- Drop the inferred return annotations on the private helpers `_versionColorOf` and `_targetOf` (coding-styleguide). `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:262`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (Bun is not installed in the review environment and there is no `node_modules`)
- `bun run typecheck`: not run (Bun is not installed in the review environment and there is no `node_modules`)
- Tests: not run (not requested)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
