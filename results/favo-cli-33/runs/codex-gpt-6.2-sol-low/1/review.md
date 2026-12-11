### Assessment

**Ready to merge: No**

**Reasoning:** Fix Issues 1–5 before merging. The fleet update can launch two workers for the same CLI, lose track of a live worker, omit real results, or skip a machine that successfully upgraded favo.

### Issues

1. **Pressing P after reopening the comb can update the same CLI twice** (High · introduced by this change)
   - Scenario: Close the comb while Codex is updating, reopen it, and press P again. Two jobs can now modify the same installation and report conflicting outcomes.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/cli/src/run-update.ts:209-221`
   - Why: The server includes installed providers whose saved update still has a live PID. Starting the second worker also replaces the first worker's record.
   - Fix: Reserve each provider on the machine before launching work. Reuse the live job for occupied providers and make the reservation safe across backend processes.

2. **The comb can report no change while a package manager is replacing a CLI** (High · introduced by this change)
   - Scenario: On a machine with one provider, the package manager removes the old executable before putting the new one in place. The row disappears, polling ends, and the comb can say no CLI changed version.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
   - Why: The version reader drops the row before checking the saved worker PID. The follower treats the absence of an updating row as completion.
   - Fix: Keep returning the provider and its saved update record while the worker is alive, using that record's prior version when discovery cannot find the binary.

3. **Reopening the comb can leave a completed update spinning until a manual refresh** (High · introduced by this change)
   - Scenario: Reopen the comb and view the CLI list while an update is running. The spinner can stay on screen after the update finishes, including when the list is closed and reopened again.
   - Where: `apps/client/src/modules/comb/app/services/FleetService.ts:46-51`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-108`, `:150-153`, `:224-243`
   - Why: Startup reads once, and a successful read makes the cached result ineligible for a fresh read when the list opens. The only poller is tied to starting a new update.
   - Fix: Start a read-only follower when a read discovers live update records and seed it with the records' prior versions.

4. **The comb can omit installed CLIs from the update results and the retry question** (High · introduced by this change)
   - Scenario: Press P before version discovery completes, or let P upgrade a machine that previously could not report versions. A provider can update without being counted, or be left running without the comb offering to retry it.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-143`, `:211-231`
   - Why: The client builds its result set from cached versions before starting. The machine independently discovers providers and returns an empty object, so the client never learns which providers it actually started.
   - Fix: Return the accepted provider IDs and version baselines from the machine. Use them to drive the row results, summary, and retry question.

5. **One favo install failure can skip another machine whose install succeeds** (High · introduced by this change)
   - Scenario: Two outdated machines need favo first. One install fails quickly and the other finishes successfully a few seconds later, but P never starts provider updates on the second machine.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:60-69`, `:81-89`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-137`, `:211-215`
   - Why: The install action catches the first rejection from Promise.all and returns while other jobs are still installing. The provider worker list then excludes machines whose status has yet to refresh to online.
   - Fix: Wait for every install and status refresh to settle before building the provider worker list. Retain the failures in the fleet result.

6. **The background update can take over an unrelated confirmation** (Medium · introduced by this change)
   - Scenario: Close the CLI list during an update and open the forget-machine question. If the update finishes with a running CLI left alone, pressing y on the replaced question can approve an update to that running CLI.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:59-75`, `:90-97`, `:113-125`, `:216-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:10-22`
   - Why: Completion writes directly to the active confirmation slot. The shared dialog accepts y for whatever action currently occupies that slot.
   - Fix: Queue the running-CLI question and display it after the active confirmation, dialogs, and focused inputs close.

7. **A long update can produce a success toast while it is still running** (Medium · introduced by this change)
   - Scenario: A package manager is still working when polling reaches its limit. The comb can toast that no CLI changed version while the provider row is still spinning.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
   - Why: Exhausting the poll limit returns the same value as a clean read. The summary looks for changed and failed rows, then falls through to success when the only row is still updating.
   - Fix: Carry an explicit still-running result out of the follower and show which updates are pending.

8. **The comb can recommend updating a CLI that is already updating** (Medium · introduced by this change)
   - Scenario: Reopen the comb while a machine still reports the old version during an update. If another machine has the newer version, the toast and key bar can suggest pressing P again.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-95`, `:160-182`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:27-28`, `:57-59`
   - Why: Drift calculation includes live update rows. A fresh comb has no active session-level update flag to suppress the notice.
   - Fix: Compare settled version rows and keep live update rows out of the drift notice and hint.

**Rare cases and problems outside this change**

- A fast worker can finish before a delayed parent write and have its terminal state overwritten with an updating record that later reads as stopped. `apps/server/src/modules/terminal/services/update.service.ts:66-75`, `apps/cli/src/run-update.ts:185-206`, `:217-221`
- An older client talking to a newer hub can get invalidParams when it sends the former isHeld option to updates.plan. `packages/contracts/src/rpc/updates/plan-update.ts:5-13`, `apps/server/src/modules/terminal/services/update.service.ts:41-56`

### Recommendations

- Build the baseline map once from machine start results. The per-machine maps are only flattened and the polling helper never uses them. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-143`, `:211-231`
- Exercise the versions list's P button with a click as well as the keyboard shortcut to cover its separate binding. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:77-83`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`
- Narrow the first drift row in the single-row branch and use its label and machine name directly. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `git diff --check c45d981a1c6e4bd275b3789e7f8c4e282bb1a12f...b417e34356d5a9ba2aebd44eec10fb61baa835c5`: passed.
- `bun run typecheck`: not run (dependencies missing).
- `bun run lint`: not run (dependencies missing).
- `bun test`: not run (not requested).
- Reviewer passes ran sequentially because the subagent launcher failed to load thread context.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
