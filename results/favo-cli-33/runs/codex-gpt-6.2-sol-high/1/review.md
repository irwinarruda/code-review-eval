### Assessment

**Ready to merge: No**

**Reasoning:** Fix Issues 1–6 before merging. The new flow can start competing updaters, update a live CLI without the intended consent, and lose or misattribute results during ordinary updates and after reopening the comb.

### Issues

1. **Reopening the comb lets users start a second update for the same CLI** (High · introduced by this change)
   - Scenario: Start a slow provider upgrade, quit the comb, reopen it, and confirm P again while the upgrade is still running. A second updater can target the same installation, and either worker can replace or clear the other's progress record.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`, `apps/server/src/modules/providers/repositories/provider-update.repository.ts:20-30`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:82-86`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-137`
   - Why: The comb's busy flag exists only in its own process. The backend reads each provider's last update but selects providers by ID alone and starts a worker even when a live worker already owns that provider.
   - Fix: Atomically claim each provider on the target machine before launch, skip providers with live claims, and scope outcome writes to the owning worker.

2. **Typing yes in another dialog can approve updating a running CLI** (High · introduced by this change)
   - Scenario: Leave the versions screen during an update and open the rename field or the forget-machine confirmation. If a running CLI was skipped, the new prompt can appear while the user is typing and accept a `y` intended for the other task.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:59-75`, `apps/client/src/modules/comb/screens/Comb/index.tsx:113-125`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:12-19`, `apps/client/src/modules/accounts/screens/RenameAccount/index.tsx:25-35`
   - Why: Completion writes directly to the current confirmation slot. The dialog listens globally for `y`, including when another input has focus.
   - Fix: Queue the follow-up prompt until every other confirmation and interactive overlay has closed. Test a focused input and an existing confirmation.

3. **A CLI opened during the batch can be updated without consent** (High · introduced by this change)
   - Scenario: Start updates with Claude Code and Codex idle. While a slow Claude Code upgrade runs, leave the list and launch Codex from the comb. When Codex's turn comes, favo can start upgrading it without asking.
   - Where: `apps/cli/src/run-update.ts:165-186`, `apps/cli/src/run-update.ts:200-210`, `apps/server/src/modules/providers/services/provider-updates.service.ts:51-54`, `apps/server/src/modules/providers/services/provider-updates.service.ts:95-108`, `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:30-35`, `apps/client/src/modules/comb/screens/Comb/useCombKeys.ts:59-60`
   - Why: The worker snapshots running accounts for all providers before processing them sequentially. The comb can now launch another provider while that snapshot waits to be used.
   - Fix: Check the current running-account records immediately before each provider's upgrade. Coordinate the check with favo-managed launches if both operations must be mutually exclusive.

4. **The comb can leave a finished update spinning after it reopens** (High · introduced by this change)
   - Scenario: Quit during a provider update, reopen while it is still running, and open the versions list. The first read shows progress, but after the updater finishes the spinner stays until a manual refresh.
   - Where: `apps/client/src/modules/comb/app/services/FleetService.ts:40-51`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:82-109`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:150-153`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-243`
   - Why: Startup and the versions screen make one-time reads. The only code that polls is reached by starting another update.
   - Fix: Start tracking when a normal read finds a live update. Carry forward its recorded starting version and follow it to completion without starting another worker.

5. **An upgrade can vanish while its package manager replaces the executable** (High · introduced by this change)
   - Scenario: A scheduled read lands while a package manager has removed the old CLI binary and is still installing the new one. The row drops out, and if it was the only active provider on that machine the comb stops following it while the package manager is still working.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-127`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
   - Why: The version endpoint discards the stored outcome when it cannot find the installation. The client treats the absence of an updating row as completion.
   - Fix: Return providers with live update records even during a missing-binary window, using the recorded starting version and a replacement status until the installation reappears.

6. **The comb can omit a CLI from the report or ask to rerun a previous update** (High · introduced by this change)
   - Scenario: Confirm P while the versions list is still loading. A provider the server starts can finish without appearing in the summary or the follow-up question. If starting a machine fails and its cache still says a provider was left running last time, the old result can also trigger a new override prompt.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/client/src/modules/updates/app/repositories/ApiProviderCliRepository.ts:16-18`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:166-183`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-237`
   - Why: The start RPC returns an empty result. The comb takes its before versions and set of targets from cached rows before the RPC runs, then treats records for those keys as outcomes of this attempt.
   - Fix: Return the actual started providers, their before versions, and the run identity. Use only outcomes belonging to that run for the summary, row annotations, and override prompt.

7. **One failed favo install makes the comb skip another machine's provider updates** (Medium · introduced by this change)
   - Scenario: Two remote machines need favo updated first. One install fails quickly and the other succeeds later, but the successful machine's provider CLIs are skipped.
   - Where: `apps/client/src/modules/machines/app/services/MachineService.ts:60-69`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-89`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:130-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`
   - Why: The machine action's `Promise.all` exits at the first rejection. The updater then filters out the other machine because its install is still in progress.
   - Fix: Wait for all install attempts to settle and use their per-machine results to continue with compatible machines and report failures.

8. **Pressing P during startup skips machines that are still connecting** (Medium · introduced by this change)
   - Scenario: Confirm P after the local machine appears while SSH is still connecting to a saved remote. The remote comes online during the run, but the comb never attempts its provider updates or says it was skipped.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:65-75`, `apps/client/src/modules/comb/screens/Comb/index.tsx:99-109`, `apps/client/src/modules/comb/screens/Comb/index.tsx:158-170`, `apps/client/src/modules/comb/app/services/FleetService.ts:40-53`, `apps/client/src/modules/comb/app/services/FleetService.ts:62-69`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:130-142`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`
   - Why: P is enabled during fleet discovery. The updater takes one snapshot of machines already marked online and never reevaluates machines still connecting.
   - Fix: Resolve pending machine statuses before choosing the update targets and surface any machines the run skips.

9. **Refreshing the list can bring back a spinner for a finished update** (Medium · introduced by this change)
   - Scenario: Press `r` between polls on a slow machine. A manual read that captured the old updating record returns after a later poll has shown completion, and the row can stay stuck on the old status.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:105-125`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-243`, `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`
   - Why: Manual refresh checks for an in-flight read, but polling can start while the manual read is active. Both requests write unconditionally to the same cache slot.
   - Fix: Serialize per-machine version reads across preload, manual refresh, and polling, or accept only the latest response and base poll decisions on that response.

10. **The comb tells users to update a CLI that is already updating** (Medium · introduced by this change)
    - Scenario: Reopen the comb while an older Claude Code on devbox is already updating. The toast and key bar advise starting an update for the same CLI.
    - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:73-95`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:160-180`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:25-28`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57-59`
    - Why: Drift detection uses every older version in the cache, including rows with live update records. It suppresses the notice only while this comb's own update action is active.
    - Fix: Build the actionable drift list from current, reachable providers whose updates have settled.

11. **The comb gives a completion message while a slow upgrade is still running** (Medium · introduced by this change)
    - Scenario: A provider upgrade outlasts the polling limit. Its row still says updating while the toast reports that nothing changed or mentions only the other providers that finished.
    - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-145`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
    - Why: Exhausting the poll loop returns no error, and the summary has no pending outcome. The 450 iterations also include version-read time on top of each two-second delay, so the cutoff can exceed the documented 15 minutes.
    - Fix: Use an elapsed deadline and include providers still in progress in the summary.

12. **The versions shortcut becomes unreadable on an 80-column terminal** (Medium · introduced by this change)
    - Scenario: Select a signed-in local Claude Code seat with the desktop app installed and a provider version behind elsewhere. At 80 columns the versions hint that previously fit is clipped after the new P hint appears. With U visible as well, the P hint itself can be clipped.
    - Where: `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:39-65`, `apps/client/src/shared/components/KeyHint.tsx:5-13`, `apps/client/src/__tests__/screens/Comb.test.tsx:655-660`
    - Why: The one-line bar clips overflow and each hint has a fixed minimum width and margin. In this state, the hints before `v` consume 77 columns before bar padding.
    - Fix: Prioritize or shorten the shortcuts in the compact layout and verify both P and v at 80 columns.

**Rare cases and problems outside this change**

- A fast worker can settle before the backend finishes writing its initial record, so a late parent write can turn a completed update into a stopped one. This requires delayed parent I/O or unusually fast child completion. `apps/server/src/modules/terminal/services/update.service.ts:66-76`
- In a source checkout with an older favo on PATH, P can launch that older binary and show a generic stopped result when it rejects the new flags. `apps/server/src/production.ts:67-72`, `apps/server/src/modules/terminal/services/update.service.ts:65-66`
- An independently paired old client and new hub can share the same protocol number but the hub rejects the client's formerly valid `isHeld` parameter. The bundled old comb normally uses its own hub. `packages/contracts/src/rpc/updates/plan-update.ts:5-14`, `packages/contracts/src/rpc/envelope.ts:3`
- Screen tests that dispose while their real poll is pending can mutate a subsequent test's singleton store when the timer wakes after fixture reset. `apps/client/src/__tests__/screens/Comb.test.tsx:639-647`, `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`, `apps/client/src/__tests__/utils/getApp.ts:4-8`
- The unchanged README still tells users that P runs in the foreground on the selected machine. `README.md:274`, `README.md:368`

### Recommendations

- Derive whether to show the spinner from the existing update record and compute the note once, removing the redundant row flag and render check. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:166-183`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-43`
- Keep the four newly exported helper types module-local since every caller uses them through the existing public actions and types. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:23-46`, `packages/domain/src/terminal/terminal-plan.ts:94-101`
- Update the provider skill's claim about parent/child write order to describe the actual mechanism and the conditions the regression test exercises. `.agents/skills/server-providers/SKILL.md:88-90`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `git diff --check c45d981a1c6e4bd275b3789e7f8c4e282bb1a12f...b417e34356d5a9ba2aebd44eec10fb61baa835c5 --`: passed.
- `bun run typecheck`: not run (workspace dependencies are absent).
- `bun run lint`: not run (workspace dependencies are absent).
- `bun test`: not run (the request did not include test execution).
- Review passes ran sequentially after reviewer agents failed to load their thread context.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
