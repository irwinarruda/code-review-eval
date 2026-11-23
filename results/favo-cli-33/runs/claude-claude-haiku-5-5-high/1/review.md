### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issue 1 before merging: a second `P` while an update is still running starts a duplicate install of the same CLI. Issues 2 to 5 break behavior the PR body promises (reopening follows the update, a binary replaced mid-update, failed reads, and accurate summaries) and should land in this PR too. Issues 6 to 8 are smaller correctness and cost problems. The rest of the change, including the process handoff, keyboard guards, and argument handling, was checked and holds.

### Issues

1. **A second `P` during a running update starts a duplicate install of the same CLI** (High · introduced by this change)
   - Scenario: favo is quit during a `claude` update, reopened, and `P` is pressed. A second `claude` update starts while the first is still installing. When the first finishes, it clears the shared record, so the second install runs with no `updating` state shown.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`; `apps/server/src/modules/providers/services/provider-updates.service.ts:61-68`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-128`
   - Why: `startProviders` takes every installed CLI and never checks for a saved `updating` record. The only guard is the in-session flag `isUpdatingProviderClis`, which a reopened favo does not have. The PR body says the start skips CLIs another favo is still updating; the code does not do that.
   - Fix: In `startProviders`, drop providers whose saved record is `updating` with a live pid, and return `{}` when none are left. The check and the detach can race, so also take a per-provider lock file (exclusive create, removed on finish). Add a server test for a second start.

2. **A reopened favo does not follow a running update; rows stay on "updating" until a manual refresh** (Medium · introduced by this change)
   - Scenario: favo is reopened while a background update runs. The rows show spinners and the machine line says "updating…". When the detached favo finishes, the screen keeps the old snapshot until `r` is pressed.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:97-101` (`openProviderClis` reads once); `:224-237` (`_follow` runs only from `updateProviderClis`)
   - Why: the bounded poll is started only by `updateProviderClis`, so opening the panel never resumes it. The PR body says "opening it again follows the update where it is".
   - Fix: When the panel opens or the fleet loads and any machine shows `updating`, start the same bounded `_follow` loop, and stop it when no row is `updating`.

3. **An updating CLI drops out of the list when its binary is briefly missing, so the wait ends early** (Medium · introduced by this change)
   - Scenario: a package manager removes and recreates `claude` during the update. A poll finds no `claude` row, the wait ends, and the summary says "No provider CLI changed version." even though the update then succeeds.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229, 240-244, 246-263`
   - Why: `versionOf` returns `undefined` when `installOf` finds no binary, and it never looks at a saved `updating` record. The PR body says `updates.listVersions` keeps listing an `updating` CLI in this case.
   - Fix: In `versionOf`, when no install is found but the saved record is `updating`, return a row with the label, no version, and the record. Add a test where the binary is absent during a run.

4. **A failed read during a run leaves spinners on and shows "updating…" instead of the read error** (Medium · introduced by this change)
   - Scenario: a poll over SSH fails. The toast shows the error, but the devbox rows keep their spinners and the machine line reads "updating…". Nothing is updating any more, and only `r` clears it.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:110-125` (`readMachineClis` keeps the previous `versions`); `:194-195` (`_machineLineOf` checks `updating` before `problem`); `:226-237`
   - Why: on a failed read, the last known rows, including their `updating` entries, are kept as they were, and the machine line checks the running state before the error.
   - Fix: On a failed read during a run, settle the kept `updating` entries (or drop them). In `_machineLineOf`, check `problem` before `updating`.

5. **The "updated from" and "no change" notes go stale, and a failed start shows "no change"** (Medium · introduced by this change)
   - Scenario: (a) the start fails (`updateNotStarted` or `unknownMethod`), and every row on that machine then reads "no change" though nothing ran. (b) In one session `claude` goes from 2.1.290 to 2.1.316, so the row says "updated from 2.1.290". Later it is updated in a terminal to 2.1.330, and the row still says "updated from 2.1.290".
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:135-136` (written before the start succeeds); `:165-182` (`isSettled`, `updatedFrom`, `isUnchanged`); nothing clears `versionsBeforeUpdate`
   - Why: the before-version is stored before `startUpdates` resolves, and no entry is ever cleared. The PR body does not ask for these annotations; the CHANGELOG does advertise them, so this is a product call.
   - Fix: Either remove the annotation and its state (`versionsBeforeUpdate`, `VersionBefore`, `isUnchanged`, `updatedFrom`, the rows in `CliGroup.tsx:45-59`, `_summaryOf`), or write the before-version only after the start resolves and clear an entry once its row changes outside a run.

6. **A machine that was offline when the TUI opened gets no "Update anyway?" prompt and no summary** (Medium · introduced by this change)
   - Scenario: devbox is offline when favo starts and comes online later. `P` is pressed before the versions panel was opened. The server updates devbox's CLIs, but the TUI has no before-version for devbox, so its running CLIs are never offered for "Update anyway?" and no summary covers devbox.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222` (`_runsOf` builds `before` only from rows already loaded), `:138` and `:143`; `apps/client/src/modules/comb/app/services/FleetService.ts:45-51` (preload runs only for machines readable at load time)
   - Why: `before` is built only from machine data that is already loaded, so a machine read for the first time during `P` is missing from it.
   - Fix: In `updateProviderClis`, read the targeted machines before building `before`, or take `before` from the server's response.

7. **Each 2-second poll re-runs `--version` for every CLI on every machine, for up to 15 minutes** (Medium · introduced by this change)
   - Scenario: a 10-minute `brew upgrade` on a remote machine takes about 300 polls. Each poll re-runs the version check, `realPath`, and `readHead` for every CLI, which costs an SSH round trip and process spawns each time.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:17-18, 229`; `apps/server/src/modules/providers/services/provider-updates.service.ts:111-130` (`versionOf` calls `installOf`, which runs `--version` at line 127)
   - Why: the poll needs only the saved records and their pids, but it goes through the full version read each time.
   - Fix: Add a light status read for polling that returns only records and pids, or lengthen the interval with backoff.

8. **The confirmation grammar is wrong when two or more machines are behind** (Medium · introduced by this change)
   - Scenario: with devbox and macbook both older, the confirmation reads "favo on devbox, macbook is older, so it updates first."
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:105`
   - Why: the verb is fixed to "is" whatever the count is.
   - Fix: Use "are" when `behind.length > 1`, as the `isOne` branch below already does for the other sentence.

**Rare cases and problems outside this change**

- A pid reused by an unrelated process keeps a row on "updating" for the full 15-minute poll, after the detached favo has exited. Needs the pid to be reused before the next record is written. `apps/server/src/modules/providers/services/provider-updates.service.ts:115`, `packages/domain/src/updates/update-outcome.ts:33-36`
- A run started from source uses the `favo` on PATH. If that is an older favo, it rejects `--provider` and exits with its stdio ignored, so the user sees only "did not update." Needs `binary` to be unset. `apps/server/src/modules/terminal/services/update.service.ts:66`
- `favo update --provider <id>` without `--skip-favo` updates favo itself and drops `--provider` and `--update-running` from the restart arguments. Needs someone to type the internal flag directly; the comb always passes `--skip-favo`. `apps/cli/src/run-update.ts:42, 86`
- `favo update --provider codex` on a machine without Codex exits 0 with no output, because the "not installed" check looks at the unfiltered list. Needs someone to type the internal flag; the comb never sends an uninstalled CLI. `apps/cli/src/run-update.ts:165-178`
- The summary says "No provider CLI changed version." when no row matched at all (for example, every machine is offline). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-263`
- Only the first failing machine's problem is shown, so other machines' failures are hidden. Needs two machines to fail in the same run. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-141`
- "no change" is shown when both versions are unknown. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:182`

### Recommendations

- The application-layer service words toasts with TUI keys and a CLI command ("Press P", "Press U", "Run favo update --providers"). Return structured outcomes and let the views word them, so only the view knows the keymap (client-architecture). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:208, 235, 252`
- Failure mapping for `detach` lives in the service, while the desktop gateways map their own failures. Have the real gateway own the mapping (server-service-styleguide). `apps/server/src/modules/system/gateways/bun.process-runner.ts:80-90`; `apps/server/src/modules/terminal/services/update.service.ts:66-71`
- The new "update all" hint has no click test; the screen checklist asks for one (client-jsx-styleguide). `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`; `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
- The skill says the running favo writes `updating` through `updates.record`, but the code, and the paragraph this PR adds at line 90, have the starting favo write it with the detached pid. Amend line 88 so the two agree. `.agents/skills/server-providers/SKILL.md:88`
- Two mutually exclusive JSX conditions re-test the same value; use one ternary each. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33, 39`; `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`
- `providers` has three meanings (undefined, `[]`, list) and the same filter is written three times. Add one domain helper and use it in all three places. `apps/cli/src/parse-command.ts:154`; `apps/cli/src/run-update.ts:169`; `apps/server/src/modules/terminal/services/update.service.ts:60-62`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:212-214`
- Favo-first behavior depends on `targets` being absent. Name it as a flag in `ProviderCliUpdate`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-132`
- "Left while running" is detected by comparing display text. Give it a stable reason value, and print the label separately. `packages/domain/src/updates/update-outcome.ts:12, 38-40`; `apps/cli/src/run-update.ts:204-205`
- Unused exports: `VersionBefore`, `ProviderCliTarget`, `ProviderCliUpdate`, `UpdateArguments`. Drop the `export` keyword. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:23, 44, 46`; `packages/domain/src/terminal/terminal-plan.ts:94`
- The "updating" test is repeated four times; use one helper. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180, 194, 243, 247-248`
- `--providers` and `--provider` differ by one letter and mean different things; `isRunningIncluded` and `updateProviderClis` (which returns the rows left running) hide their meaning. `packages/domain/src/terminal/terminal-plan.ts:9-13`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:65`
- The client service holds message builders and polling in about 277 lines, and the preload has a side-effecting toast. Move the summary helpers to a sibling module, and move the drift notice out of `preloadProviderClis`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:89-96, 246-275`
- `this.binary ?? FavoCommand` is written twice, and `chosen` is used once. `apps/server/src/modules/terminal/services/update.service.ts:43, 64, 66`
- The test hard-codes the scripted runner's first pid (`FirstPid = 7_000`). Have the double expose the pid it handed out. `apps/server/test/terminal/update.test.ts:186`; `apps/server/src/modules/system/gateways/scripted.process-runner.ts:21`
- A keyed lookup uses `in`, while the module's convention is `ownValue`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:138`
- `updateProviders` takes the whole command for two fields, and `question` is used once. `apps/cli/src/run-update.ts:165-169, 201-202`
- The string `'an unknown version'` is defined in two apps. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:181`; `apps/cli/src/run-update.ts:19`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint` (biome): not run (dependencies are not installed, `bun` is not on the PATH, and the review does not install).
- `bun run typecheck`: not run (same reason).
- Tests: not run (not requested).

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
