### Assessment

**Ready to merge: No**

**Reasoning:** Fix issues 1–6 before merging. A second run can overlap an active upgrade, typing into another dialog can authorize a forced update, and normal startup, polling, and install paths can leave machines untracked or skipped.

### Issues

1. **Reopening the comb can start a second upgrade for the same CLI** (High · introduced by this change)
   - Scenario: Start a slow upgrade, quit, reopen the comb, and accept P again. Two workers can update the same CLI and overwrite each other's status.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:82-95`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-137`
   - Why: The client's guard resets at startup. The backend reads the existing outcome and then chooses providers solely by ID, even when a live updater owns the record.
   - Fix: Claim each provider on the target machine before spawning, atomically across requests and processes, and skip providers with a live owner.

2. **Reopened combs keep showing an update after it finishes** (High · introduced by this change)
   - Scenario: Quit during an upgrade and reopen the comb while it is still running. The row keeps spinning after completion until someone manually refreshes, and no completion summary appears.
   - Where: `apps/client/src/modules/comb/app/services/FleetService.ts:40-51`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-109`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:150-153`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-243`
   - Why: Startup reads the persisted outcome once. Only the action that starts a new worker enters the polling loop, and opening the versions screen reuses a successful cached read.
   - Fix: Separate tracking from starting and resume tracking when a read discovers an active outcome. Use its saved starting version when summarizing completion.

3. **Typing a name can approve a forced update** (High · introduced by this change)
   - Scenario: Leave the versions list, open Rename Account, and type a name containing y just as an update finishes with a running CLI skipped. That y can start an update on the running CLI.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-125`, `apps/client/src/modules/comb/screens/Comb/index.tsx:217-223`, `apps/client/src/modules/accounts/screens/RenameAccount/index.tsx:25-36`, `apps/client/src/shared/components/ConfirmDialog.tsx:12-20`
   - Why: The async completion replaces the current confirmation and can mount the new one over a focused field. The confirmation's keyboard listener accepts y as soon as it mounts.
   - Fix: Queue the follow-up until the active dialog or input closes, and route approval keys only to the active confirmation.

4. **A CLI can disappear from the list while its upgrade is still running** (High · introduced by this change)
   - Scenario: A package manager temporarily removes the only CLI binary on a machine while replacing it. The comb can stop following the upgrade and announce that no version changed.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-122`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
   - Why: The server drops the version row when binary discovery fails, even if it has an active record for that provider. The client treats the resulting empty list as settled.
   - Fix: Return a placeholder row from the active record, with the saved starting version, while the binary is unavailable. Surface a missing binary after settlement as an unavailable result.

5. **The update summary and follow-up can omit CLIs that actually ran** (High · introduced by this change)
   - Scenario: Accept P while the initial version read on devbox is pending. A CLI that upgrades there can be left out of the summary, and a running CLI skipped there can go unmentioned.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/client/src/modules/updates/app/repositories/ApiProviderCliRepository.ts:16-18`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-237`
   - Why: The server chooses the actual providers and replies with an empty object. The client builds run membership from its earlier cache, so missing rows are excluded and cached outcomes can count even after a start fails.
   - Fix: Return the providers actually started, their prior versions, and a run identifier. Bind summaries, row annotations, and approval prompts to outcomes from that run.

6. **One failed favo install can make another machine miss the upgrade** (High · introduced by this change)
   - Scenario: Two machines need a favo upgrade. One install fails quickly while the other is still running and later succeeds. The second machine gets no provider update from this run.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-69`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-89`
   - Why: The favo install action returns on the first rejection from Promise.all. The provider action then snapshots the fleet and excludes the machine that is still marked installing.
   - Fix: Wait for every install to settle and continue on each machine that is ready. Preserve the failed machine's outcome in the fleet summary.

7. **The comb can report completion while work is still unverified** (Medium · introduced by this change)
   - Scenario: A package upgrade is still running when polling reaches its limit. The user can see “No provider CLI changed version” even though the worker is still active. If a machine disconnects, its row can continue to show an active spinner based on the last read.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-145`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-198`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
   - Why: Hitting the poll limit produces no pending result for the summary. On a read failure, the cached active row also takes precedence over the machine's read error.
   - Fix: Track settled, pending, and unreadable results explicitly. Include pending and unreadable counts in the toast and label their rows with the last known status.

8. **Startup can tell users to update a CLI that is already updating** (Medium · introduced by this change)
   - Scenario: Reopen during a devbox upgrade while another machine already has the higher version. The toast and P hint invite another update of the same CLI.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-95`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:160-181`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:27-28`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:56-59`
   - Why: The application flag starts false, and the drift calculation includes rows with an active update record.
   - Fix: Exclude active rows from update-eligible drift. Use persisted active outcomes when determining whether to offer the update hint after startup.

9. **The startup notice covers cell content on an 80×24 terminal** (Medium · pre-existing, in code this change touches)
   - Scenario: Open the comb on an 80×24 terminal with a provider version mismatch. The new startup toast covers the last line of a compact cell.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:177-205`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-95`, `apps/client/src/shared/components/ToastLine.tsx:20-26`, `apps/client/src/__tests__/screens/Comb.test.tsx:14-19`, `apps/client/src/__tests__/screens/Comb.test.tsx:106-113`
   - Why: The compact cell can extend into the toast row, as the PR description notes. The changed layout test clears the new notice before capturing the frame.
   - Fix: Clip or scroll the main pane within the height above the toast and key bar. Assert the compact layout with the notice visible.

10. **A CLI opened during the batch can be upgraded without approval** (Medium · pre-existing, in code this change touches)
    - Scenario: While the first provider in a batch is upgrading, open a later provider from the comb or another favo session. Its update can proceed while it is running without asking.
    - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:51-53`, `apps/server/src/modules/providers/services/provider-updates.service.ts:95-107`, `apps/cli/src/run-update.ts:165-175`, `apps/cli/src/run-update.ts:180-210`
    - Why: Favo gathers running accounts for every provider before running the first step. Later providers use that earlier snapshot when deciding whether to ask.
    - Fix: Recheck running accounts immediately before each provider's update and apply the override only to providers the user approved.

**Rare cases and problems outside this change**

- A client that still sends `isHeld` gets a validation error against the new hub on the same protocol. The bundled TUI and its hub normally run together. `packages/contracts/src/rpc/updates/plan-update.ts:5-13` `packages/contracts/src/rpc/envelope.ts:3`
- A stalled parent write can replace a fast worker's outcome with a late start record, which eventually reads as stopped. `apps/server/src/modules/terminal/services/update.service.ts:65-76` `apps/cli/src/run-update.ts:185-222` `.agents/skills/server-providers/SKILL.md:90`
- Manually using the new internal flags on a fleet or named-remote update can lose the flags during handoff and update additional providers. `apps/cli/src/parse-command.ts:142-156` `apps/cli/src/run-update.ts:37-55` `apps/cli/src/run-update.ts:132-169`
- A polling screen test can write into the next test's shared store if its timer fires after renderer disposal and the next test has already started. `apps/client/src/__tests__/screens/Comb.test.tsx:639-647` `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88` `apps/client/src/__tests__/utils/getApp.ts:5-10`

### Recommendations

- Derive the row spinner from the last update record so the row carries one source of status. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:33-35` `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-44`
- Keep the prior-version type private to the service that uses it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:23`
- Click the versions screen's P hint in one confirmation test to cover that binding alongside the keyboard path. `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-107`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `git diff --check c45d981a1c6e4bd275b3789e7f8c4e282bb1a12f...b417e34356d5a9ba2aebd44eec10fb61baa835c5`: passed
- `bun run typecheck`: not run (dependencies are absent)
- `bun run lint`: not run (dependencies are absent)
- `bun test`: not run (outside the requested static review)
- The three reviewer passes ran sequentially because the subagent tool failed to start them.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
