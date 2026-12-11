### Assessment

**Ready to merge: No**

**Reasoning:** Issue 1 lets a second `P` start another package-manager run on a CLI that is still updating, and Issues 2 to 6 make the new background flow accept the wrong key, report the wrong result, or stop reporting at all on paths the change advertises (quit and reopen, "favo first", a running CLI). Most of them are behaviours the description states (skip a CLI already updating, answer with what was started, keep a CLI listed while its binary is replaced, follow an update on reopen, hold "Update anyway?" until nothing else is open) that have no code in this diff. Nothing was run: `bun` and `node_modules` are missing here, so every finding comes from reading the code.

### Issues

1. **Pressing `P` again while an update is still running starts a second update on top of it** (High · introduced by this change)
   - Scenario: Press `P`, accept, quit favo while `npm install -g` or `brew upgrade` runs on devbox, then open favo again. The comb says "Claude Code on devbox is older than on another machine. Press P to update every machine."; pressing `P`, `y` starts a second `favo update` on every machine, so two package managers upgrade the same package at once. The same happens with two combs open, or with `favo update --providers` running in a terminal there.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:128`
   - Why: `startProviders` filters the installed CLIs only by the requested ids and never looks at the `lastUpdate` that `versions()` already returned, then overwrites every record with the new pid. The only guard is `isUpdatingProviderClis`, which lives in the memory of one TUI process. With the pid overwritten, the first favo clearing the record makes the CLI read as settled while the second run is still going, and a Homebrew lock failure in the second run writes `failed` over an update that worked.
   - Fix: In `startProviders`, leave out every CLI whose `lastUpdate?.state === UpdateState.updating` before building `chosen`, and return without detaching when none is left. Add a server test for a second `updates.start` while the first pid is alive.

2. **"Update anyway?" opens over whatever the user is doing, so a `y` meant for something else updates a running CLI** (Medium · introduced by this change)
   - Scenario: Claude Code is running on devbox. Press `P`, accept, close the list and press `a` to type an account name such as `my-quick-cell`. When the run ends the question appears over the text field, and the next `y` typed for the name accepts it: favo updates the running CLI. If "Move work on devbox to the trash?" or "Forget devbox?" was open instead, it is replaced and its `y` goes to the update.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-215`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:130`
   - Why: `onUpdateAccept` calls `setConfirmation` straight after an await that lasts as long as the update, without checking `isDialogOpen`, and `ConfirmDialog` accepts `y` from a global `useKeyboard`. Accepting also sets `isProviderClisOpen: true`, which mounts the list with its keys live under the open text field, so a typed `q` quits favo. A typed `n` or `esc` drops the offer for good, with no toast.
   - Fix: Keep the left-alone targets in state and raise the question from an effect only while no other dialog or text field is open, checking again when one closes. Pass `!confirmation` to `Usage` as was done for `ProviderClis`. Add a Comb test that ends a run while `AddAccount` is open and types `y`.

3. **Every row says "no change" as soon as `P` is accepted, and keeps saying it on a machine where the update never started** (Medium · introduced by this change)
   - Scenario: Press `P`, `y`. Until `updates.start` and the first read have both returned (seconds over SSH), every CLI shows `no change`, then flips to the spinner. If the start fails on devbox (older favo, unreachable, `updateNotStarted`), its rows show `no change` for good although nothing ran there.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:134-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:169-182`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-238`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:53-58`
   - Why: `versionsBeforeUpdate` is written before `updates.start` is sent, and a row counts as settled when it has a "before" entry and no `lastUpdate`, which is exactly its state before the server has written `updating`. `_follow` returns on a failed start without removing the entries, and the map is only ever merged, never cleared.
   - Fix: Write a machine's "before" entries only after its `updates.start` succeeded (from its reply, see Issue 4), and clear the previous run's entries when a full run begins.

4. **CLIs on a machine the comb had not read yet are updated but left out of the toast, the `updated from` lines and "Update anyway?"** (Medium · introduced by this change)
   - Scenario: devbox runs an older favo, so `P` updates favo there first and then its CLIs. Claude Code goes from 2.1.290 to 2.1.316 on devbox and the toast says "No provider CLI changed version."; the row has no `updated from` line, and a CLI left alone there because it was running is never offered. The same happens when `P` is pressed before a machine's startup read has finished, or after that read failed.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:77`
   - Why: `updates.start` answers `{}`, so `_runsOf` builds the run from the cached `machineClis`, and everything afterwards is filtered by `key in before`. A machine whose presence was `outdated` is never read (`canRead` is false), and nothing reads it between the favo install and the snapshot, so it is started with an empty "before". The cache is also read once at startup, so a CLI that updated itself since then is reported as "updated from" by a run that changed nothing.
   - Fix: Have `updates.start` return the CLIs it started with their versions, and build "before" in `_follow` from that reply:
     ```ts
     result: z.strictObject({ started: z.array(z.strictObject({ provider: z.enum(ProviderId), version: z.string().optional() })) }),
     ```

5. **Reopening favo during an update shows it spinning forever and tells the user to press `P` again** (Medium · introduced by this change)
   - Scenario: Press `P`, accept, quit and open favo again while devbox is still updating. The `v` list shows `updating · 2m ago` with a spinner that never settles until `r` is pressed, no toast reports the end, and "Update anyway?" is never asked. Meanwhile the comb toasts "Claude Code on devbox is older than on another machine. Press P to update every machine." and the key bar shows `P update CLIs` for the CLI being updated right now, which leads into Issue 1.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
   - Why: `_follow` is called only from `updateProviderClis`; `preloadProviderClis` reads each machine once and starts no poll for rows that come back `updating`. `providerClisBehind` keeps every `isOlder` row, updating or not, and `isUpdatingProviderClis` is false in the new process.
   - Fix: After a preload read, enter the follow loop when any row on that machine is `updating` (taking "before" from the record's `from`), and filter `isUpdating` rows out of `providerClisBehind`.

6. **A CLI vanishes from the list while its binary is being replaced, and the comb announces "No provider CLI changed version." while it is still updating** (Medium · introduced by this change)
   - Scenario: devbox has one provider CLI, installed with npm or Homebrew. A 2-second read lands while the package manager has removed the old binary and not yet linked the new one: the row disappears, the follow ends, the success toast says nothing changed, and `P` is offered again while the update is still running. Timing-dependent; the length of the gap was not measured, but the description itself names this case as handled.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:240-244`
   - Why: `versionOf` returns `undefined` whenever `installOf` finds no binary, even when the saved record is `updating` with a live pid. The client then sees no `updating` row on that machine, so `_isUpdatingOn` is false and the summary is built from rows that no longer include the CLI.
   - Fix: In `versionOf`, when there is no install but the record is `updating` and its pid is alive, return a row from the spec with no version and the settled record. Add a server test that uninstalls the binary mid-update.

**Rare cases and problems outside this change**

- An update that outlasts the 450 reads (about 15 minutes) ends with "No provider CLI changed version." or a count of the others, while its rows still spin and `P` is offered again; `_summaryOf` has no branch for `updating`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-233`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-260`
- One failed read during the follow (an SSH drop) stops it: the rows keep a stale spinner, the machine line says `updating…` instead of `could not read`, and the raw error replaces the summary of every other machine. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:120-125`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:139-142`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:194-198`
- "favo first" with two machines behind, where one install fails while the other is still running: `updateAllMachines` returns at the first failure, the machine still `installing` is not online, and its CLIs are skipped without a word. Needs `Promise.allSettled`. `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:132`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:214`
- `P` with no machine online starts nothing and toasts "No provider CLI changed version." as a success. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:134-142`
- A hand-typed `favo update --provider claude` (one letter from `--providers`) no longer stops with `Unknown flag`: it updates favo everywhere and leaves the provider alone, and both internal flags are dropped on the self-restart and the remote legs. Rename the flag (for example `--only`) or refuse it without `--skip-favo --machine local`. `apps/cli/src/parse-command.ts:234-235`, `apps/cli/src/run-update.ts:42`, `apps/cli/src/run-update.ts:137`, `apps/cli/src/run-update.ts:153`
- An update step that asks for a password can only fail from `P`, because the detached favo has no terminal; the user sees `failed, exit N` and must run `favo update --providers`. `apps/server/src/modules/system/gateways/bun.process-runner.ts:77-91`
- Two screen tests accept `P` with no outcome set, so the real 2-second follow loop outlives them and later reads and toasts inside whichever test is running on the shared store; whether an assertion fails depends on timing. Make the test double settle by default and hold only on request. `apps/client/src/__tests__/screens/Comb.test.tsx:639-647`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`, `apps/client/src/modules/updates/app/repositories/TestProviderCliRepository.ts:16-27`
- On Windows, each 2-second read runs the provider's `--version` while its updater replaces that binary, and the project's own skill says a running `.exe` cannot be overwritten. Not verified here; the new path was run on Linux only. `apps/server/src/modules/providers/services/provider-updates.service.ts:120-130`
- The README still says `P` updates "provider CLIs on a machine" and "runs the update for the selected machine in your terminal". It is outside this diff, and the description says it was left on request. `README.md:274`, `README.md:368`

### Recommendations

- Keep key names out of the service: "Press P to update every machine." and "Press U to update it first." are the first key bindings under an `app/` folder, which `client-architecture` says must not know the view. Let the view add the key. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:235`
- Delete `mockDb.terminalExitCode` and the number `ITerminalGateway.run` returns; this change removed their only reader and writers. `apps/client/src/__tests__/db.ts:341`, `apps/client/src/__tests__/db.ts:379`, `apps/client/src/shared/app/gateways/TestTerminalGateway.ts:6-9`
- Replace the `ProviderCliUpdate` options object with `updateProviderClis(running?: ProviderCliTarget[])`; two of its four shapes have no caller and mean things nobody wants. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:46`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127`
- Drop the `hasMachinesBehind` check: `updateAllMachines` already returns when nothing is behind. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-132`
- Write the row key in one place; `${machine.id}/${provider}` is built twice, and the toast, the `updated from` lines and "Update anyway?" all go silent if the two drift apart. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:167`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:218`
- Drop `_targetOf` (a row already is a target), the `noun` parameter of `_countOf` (always `'provider CLI'`), and use `_nameOf` and `_countOf` in `_behindNoticeOf`, which writes both by hand. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:262-272`
- Rename `isSettled` (true only when the update worked and its record was cleared), `_follow` (it also starts the update) and `isProviderCliDriftNoticed` ("drift" names what the rest of the file calls older or behind). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:55`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:169`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224`
- In `CliRow`, branch once on `row.lastUpdate`: `row.isUpdating && !!row.lastUpdate` restates itself for the type checker, and `NoteColors.updating` can no longer be read. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:11-16`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-44`
- Move `_versionColorOf` beside `updateNoteOf` in `parsers/`, or drop the `_`; it is the only module-level helper in a view and borrows the service prefix. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:78-82`
- Add `--hold` to the `server-providers` sentence listing the flags a new version must keep accepting (sent by `P` up to 0.10.2). Nothing in the repository sends it any more, so `HoldFlag`, `isHeld` and `context.hold()` now read as dead code. `.agents/skills/server-providers/SKILL.md:71`, `apps/cli/src/run-update.ts:29-33`
- Tighten two sentences of the new skill paragraph: the cap is 450 reads, not 15 minutes, and "favo first" is triggered by `canUpdate`, not by the `unknownMethod` answer, which only produces a toast. `.agents/skills/server-providers/SKILL.md:90`
- Add a click test for the new `P update all` hint; the `client-jsx-styleguide` checklist asks for the key and the click. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
- Flush after `refreshMachine` before pressing `P`, as the three neighbouring tests do; `client-tests` warns that the key may run against the previous render. `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (`bun` is not installed in this environment and `node_modules` is missing)
- `bun run typecheck`: not run (`bun` is not installed in this environment and `node_modules` is missing)
- `bun test`: not run (not requested)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
