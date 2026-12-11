### Assessment

**Ready to merge: No**

**Reasoning:** Fix #1–6 before merging. A reopened comb can launch a duplicate upgrade, progress and results can be lost, a failed favo install can skip another machine, and an unrelated confirmation can authorize an update.

### Issues

1. **A second comb can start the same package upgrade twice** (High · introduced by this change)

   - Scenario: Start an update, quit the comb, reopen it, and confirm `P` while the first updater is still running. Two processes now update the same installation, and either can clear the other’s progress record.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-137`
   - Why: The server reads the saved status but selects providers solely by ID. The only duplicate guard lives in the client that started the run and resets on restart.
   - Fix: Have the machine claim eligible providers before launching. Skip providers owned by a live updater, and make the claim safe across concurrent starts. Test two starts against the same backend before the first updater exits.

2. **A reopened comb keeps showing an update that has already finished** (High · introduced by this change)

   - Scenario: Reopen favo during a detached upgrade and leave the version list open. The row keeps spinning after the upgrade finishes, and the result never appears without a manual refresh.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-101`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:150-153`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-233`
   - Why: Preloading reads each machine once. The polling loop is reachable only after starting an update, and opening the list reuses the cached successful read.
   - Fix: When a read discovers a live update, follow that machine without starting work. Keep the saved starting version for the completion display and share one polling loop per machine.

3. **The comb can report that nothing changed after a successful upgrade** (High · introduced by this change)

   - Scenario: Confirm `P` before the remote version preload finishes. If the only version change is on that machine, the toast says “No provider CLI changed version.” A CLI left running there also gets no retry prompt.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`, `apps/server/src/modules/terminal/services/update.service.ts:60-78`, `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`
   - Why: The client decides which rows to summarize from its cache before the request. The server independently reads the current inventory and versions, then returns an empty object. An empty or stale cache therefore produces missing targets or a wrong “updated from” version.
   - Fix: Return the providers actually started and their starting versions from each successful request. Use those replies for the row annotations, summary, and running-CLI retry.

4. **An answer meant for another dialog can authorize updating a running CLI** (High · introduced by this change)

   - Scenario: Leave the version list during an update, open a delete confirmation, and press `y` as the background job finishes. The delete request can disappear and the same keystroke can authorize updating a running provider.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-125`, `apps/client/src/modules/comb/screens/Comb/index.tsx:216-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:12-20`
   - Why: The completion handler unconditionally replaces the current confirmation. The new dialog immediately registers its `y` handler, including while a different form has focus.
   - Fix: Queue the pending retry targets. Present the question only after the active confirmation, form, or other modal closes, and cover that ordering in a screen test.

5. **A CLI can disappear from the list halfway through its upgrade** (High · introduced by this change)

   - Scenario: A package manager briefly unlinks the only CLI on a machine to replace it. If the next poll falls in that interval, the row disappears and the comb announces completion while the updater is still working.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-123`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:228-243`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-259`
   - Why: The version reader discards the saved update when the executable is missing. The polling loop takes the absence of an updating row as completion.
   - Fix: Return a temporary row from the live update record when the executable is absent. Use the saved starting version and keep polling until the record settles.

6. **A failed favo installation can skip a healthy machine’s provider updates** (High · introduced by this change)

   - Scenario: Two machines need favo first, and one installation fails while the other is still underway. The second machine gets the new favo but misses the provider update.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:130-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-215`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-69`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-89`
   - Why: The install helper catches the first rejection from `Promise.all` and returns while the other installations continue. The provider pass then selects only machines already online, excluding the one still installing or refreshing.
   - Fix: Wait for every install to settle and retain its result by machine. Start provider updates on each successful machine and keep install failures in the final report.

7. **A reachable machine can miss the update during startup** (Medium · introduced by this change)

   - Scenario: Open the comb and confirm `P` after the local machine appears but while a remote is still connecting. The local CLIs update. The remote comes online moments later and is silently skipped.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:99-110`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-135`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-215`, `apps/client/src/modules/comb/app/services/FleetService.ts:40-54`
   - Why: The update action is available before fleet discovery completes. It snapshots the online machines once, so a pending status check is treated like an offline machine.
   - Fix: Wait for the outstanding machine status checks before choosing targets, or hold the confirmation until reachability has been established.

8. **A long upgrade can produce a success toast while it is still running** (Medium · introduced by this change)

   - Scenario: A slow package upgrade outlasts the follow period. The comb clears its busy state and can report “No provider CLI changed version” even though the row still says “updating”.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:139-146`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:228-233`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:246-259`
   - Why: Exhausting the poll count returns the same result as normal completion. The summary ignores updating rows, and time spent reading versions adds to the nominal 15-minute limit.
   - Fix: Use an elapsed-time deadline and an explicit still-running result. Include outstanding providers in the toast and keep the row available for a later status read.

9. **An interrupted connection leaves a machine labeled “updating” indefinitely** (Medium · introduced by this change)

   - Scenario: Disconnect a machine after its first progress report. The error toast expires, but the version list still shows the machine as updating even though favo has stopped following it.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:120-125`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-199`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:228-243`
   - Why: A failed read preserves the previous versions and sets a problem. The machine label gives the cached updating state priority over that problem, while the poller stops immediately on the problem.
   - Fix: Prioritize the read failure in the machine label and identify row data as last known. Include the machine and the outstanding work in the final report.

10. **The fleet summary can hide which machines failed to start** (Medium · introduced by this change)

   - Scenario: If two machines fail to start their updates, the toast reports only the first error. A detach failure can omit the machine name entirely, leaving the user unable to tell which installations need attention.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-237`, `apps/server/src/modules/terminal/services/update.service.ts:66-72`
   - Why: Each start resolves to a bare error string and the caller keeps only the first. A failed start never records a problem on the corresponding machine in the list.
   - Fix: Keep each result with its machine ID and name, show failures on their machine rows, and summarize the count of failed machines.

11. **The startup notice recommends updating a CLI that is already updating** (Medium · introduced by this change)

   - Scenario: Open favo while a remote is upgrading an older copy of Claude Code. The startup toast and key hint direct you to press `P` for that same copy.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:73-78`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-95`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:176-181`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:56-59`
   - Why: The list used by the notice includes every older row, including ones carrying an active update record. The in-memory flag only suppresses the toast for a run started in this session.
   - Fix: Exclude rows with a live update from the actionable drift list used by both the notice and the hint.

12. **Updates never finish in the default mock comb** (Medium · introduced by this change)

   - Scenario: In `bun run dev:mock`, press `P` and accept. Every selected row becomes “updating” and remains there even after the client stops polling.
   - Where: `apps/client/src/modules/updates/app/repositories/TestProviderCliRepository.ts:8-26`, `apps/client/src/__tests__/db.ts:318-323`, `apps/client/src/shared/container/dev.ts:15-25`
   - Why: The default mock has no scripted outcomes. Starting an update writes permanent updating records, and reads always return those records unchanged.
   - Fix: Give the default mock a deterministic transition to a settled outcome. Let tests explicitly request a held update when they need to inspect it in progress.

13. **The update shortcut can disappear at 80 columns** (Medium · introduced by this change)

   - Scenario: With a long machine name, the startup notice can be cut off before it says which key to press. If the selected seat also has thread, desktop, and machine-update actions, the key bar can clip the update hint too.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:205-209`, `apps/client/src/shared/components/ToastLine.tsx:20-25`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:39-59`, `apps/client/src/shared/components/KeyHint.tsx:7-13`
   - Why: The single-line toast puts the shortcut after the machine name. The key bar puts it after several fixed-width hints inside a box with hidden overflow.
   - Fix: Put `P` near the start of the notice and prioritize its hint when an update is available. Check the 80-column frame with the notice visible.

14. **A CLI opened while another provider upgrades can be updated without confirmation** (Medium · pre-existing, in code this change touches)

   - Scenario: Start a run that updates Claude before Codex. Open Codex through favo while Claude is downloading. When Codex’s turn comes, the updater can start its package manager without asking.
   - Where: `apps/cli/src/run-update.ts:165-175`, `apps/cli/src/run-update.ts:198-210`, `apps/server/src/modules/providers/services/provider-updates.service.ts:95-107`
   - Why: Running accounts are read once for every provider before the sequential update loop. Launches during an earlier provider’s update never reach the later provider’s running check.
   - Fix: Refresh the running accounts for each provider immediately before its update decision, unless the user already confirmed that target.

**Rare cases and problems outside this change**

- A delayed parent can overwrite the child’s completed result with `updating` if the detached child finishes before the parent’s file write. Make initialization and subsequent writes respect ownership and ordering. `apps/server/src/modules/terminal/services/update.service.ts:66-77`
- A client using the earlier `updates.plan` wire shape gets `invalidParams` from a newer standalone RPC server when it sends `isHeld`. The bundled comb uses its own hub, so this requires a separately versioned caller. Preserve the optional field for those callers. `packages/contracts/src/rpc/updates/plan-update.ts:5-13`
- Overlapping version reads can publish an older result last. This needs a slow manual refresh or preload to overlap a poll for the same machine and finish out of order. Serialize per-machine reads or ignore superseded responses. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:110-125`
- A screen test can change another test’s store or toast when its unawaited real-time poll wakes after teardown. This requires a later test to be active when the timer fires. Settle the simulated job before disposing the renderer. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`, `apps/client/src/__tests__/screens/Comb.test.tsx:639-646`

### Recommendations

- Replace the fixed twenty promise turns with a bounded wait for the pending start or read. The polling tests will then tolerate changes in async call depth. `apps/client/src/__tests__/modules/updates/ProviderCliService.test.ts:147-158`
- Reuse the required-provider lookup for seat arguments and the new flag, passing in the usage string so both paths keep their diagnostics. `apps/cli/src/parse-command.ts:254-265`
- Click “update all” in the version-list screen test and assert that its confirmation opens. The existing click test exercises a separate binding on the comb. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (project dependencies are absent).
- `bun run typecheck`: not run (project dependencies are absent).
- `bun test`: not run (tests were outside the requested review).
- The code quality, bugs and impacts, and project rules passes ran sequentially because the reviewer threads could not start.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
