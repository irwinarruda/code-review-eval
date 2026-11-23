### Assessment

**Ready to merge: With fixes**

**Reasoning:** Issue 1 (a second background `favo update` can start while one is still running) should be fixed here — the guard the change describes does not exist in `updates.start`, and the UI actively invites the retry that triggers it. Issues 2–5 are localized reporting/state bugs in the new client service and dialog flow; all five have small, local fixes.

### Issues

1. **Pressing `P` again during a running update starts a second `favo update` on the same CLIs** (High · introduced by this change)
   - Scenario: An update takes longer than 15 minutes, one poll read fails, or the TUI is quit and reopened mid-update. Pressing `P` again — which the key-bar hint and the "older than on another machine" toast both invite at that moment — detaches a second `favo update` for provider CLIs the first favo is still upgrading. The two processes overwrite each other's `updating` records and can run the same package-manager command concurrently.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`, `apps/server/src/modules/providers/services/provider-updates.service.ts:56-59,111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:128,137,229-232`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:57`
   - Why: `startProviders` filters only by the requested provider list; `versions()` reports each CLI's `lastUpdate` but nothing excludes a row still `updating`. The client's only guard, `isUpdatingProviderClis`, is session-local and released the moment the follow loop ends (`finally`, or the poll cap at line 229). On reopen the drift notice even fires mid-update, because `isProviderCliDriftNoticed` resets and versions still differ while rows are `updating` — though the change's own notes say an in-flight update is left out of that notice.
   - Fix: In `startProviders`, skip providers whose `lastUpdate?.state === 'updating'` (`versionOf` already computes the settled record, so a dead pid reads `stopped` there), and return a distinguishable result so the comb can say "already updating" instead of starting a second favo. Also suppress the drift notice while any machine still has `updating` rows after a reopen.

2. **An update that outlives 15 minutes is reported as success while it is still running** (Medium · introduced by this change)
   - Scenario: A slow `brew upgrade` or npm install outlasts the 450 × 2 s follow cap. The comb stops watching and toasts "No provider CLI changed version." as a success, while the rows keep spinning with a frozen age label until the user presses `r` by hand.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14,229-233,246-259`
   - Why: A row still `updating` falls into none of `_summaryOf`'s buckets — not failed/stopped, no `updatedFrom` (that needs `lastUpdate === undefined`), not left-while-running — so it hits the final branch's success toast.
   - Fix: Treat still-updating rows like the left-while-running case (`if (rows.some(({ isUpdating }) => isUpdating)) return undefined;`), or have `_follow` report "still updating after 15 minutes" when `_isUpdatingOn` is true after the loop.

3. **Provider CLIs on machines that were never read are updated invisibly** (Medium · introduced by this change)
   - Scenario: A machine comes online after startup, or its startup read failed, so its CLI cache is empty when `P` runs. Its detached update still happens, but its rows are excluded from the summary toast — which can claim "No provider CLI changed version." for a run that changed things there — from the "updated from X" labels, and from the "Update anyway?" hand-back, so a CLI left running on that machine is never offered.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:133-143,211-222,246-259`, `apps/client/src/modules/comb/app/services/FleetService.ts:46-52`
   - Why: `_runsOf` includes online machines with an empty cache (their `before` snapshot is `{}`), and every result path filters rows by `key in before`, so machines with no cached versions are started but never accounted for.
   - Fix: Read each run machine's versions before snapshotting (`await readMachineClis` for machines with no cache), or key the summary and targets on the machines/providers actually started rather than on `before`.

4. **The "Update anyway?" dialog can silently replace a confirmation the user is answering** (Medium · introduced by this change)
   - Scenario: A `P` update runs in the background; meanwhile the user opens "Move … to the trash?" or "Forget …?". When the run ends with a left-running CLI, that dialog is replaced by "update running CLIs", so pressing `y` confirms a CLI update and the deletion never happens. Clicking a key-bar hint mid-dialog does the same, since `KeyHint` handles mouse presses regardless of dialog state.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:60,99-111,113-126,223`, `apps/client/src/shared/components/KeyHint.tsx:8`
   - Why: `onUpdateAccept` awaits the whole run — up to 15 minutes — and then calls `setConfirmation` unconditionally, and `Comb` renders exactly one `confirmation` slot shared by every dialog.
   - Fix: Only set the follow-up confirmation when `confirmation === undefined` (or queue it), and gate `KeyHint` mouse presses on the dialog state.

5. **Rows keep claiming "updated from X" for version changes favo did not make** (Medium · introduced by this change)
   - Scenario: After one `P` run, Claude updates itself (as these CLIs do) or is updated from another window; pressing `r` shows a green "⬢ updated from 2.1.290" attributed to favo's earlier run — wrong version, wrong author — and the label persists for the rest of the session.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:53,84,136,168-169,181-182`
   - Why: `versionsBeforeUpdate` only ever grows, and `isSettled` is defined purely as `before !== undefined && lastUpdate === undefined`, so any later settled read is compared against a snapshot a run made long ago; `closeProviderClis` and `refreshProviderClis` clear nothing.
   - Fix: Drop the affected keys from `versionsBeforeUpdate` once a run's summary is produced, or expire a label when a refresh observes a version the run cannot explain.

**Rare cases and problems outside this change**

- Pressing `P` with every machine offline still toasts "No provider CLI changed version." as success for a run that started nothing. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222,246-259` — early-return when `_runsOf` comes back empty.
- `favo update --provider codex` typed without `--skip-favo` silently drops the filter: favo restarts itself with arguments that carry no `--provider`. `packages/domain/src/terminal/terminal-plan.ts:109-111`, `apps/cli/src/run-update.ts:40-52` — include `providers` in `hasProvidersIn`.
- In hand-typed `--machine devbox` runs, `--provider` filters only the local list; the remote handoff updates every CLI there. `apps/cli/src/run-update.ts:147-163`, `apps/server/src/modules/terminal/services/update.service.ts:41-42` — the comb never hits this (it always sends `--machine local` per machine).
- A named provider that is not installed here exits 0 with no output at all. `apps/cli/src/run-update.ts:165-178` — print which requested providers are absent.

### Recommendations

- Toast every machine's problem instead of only the first (`problems.find`); the second machine's failure is currently invisible. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:139-142`
- Correct the new skill paragraph's claim that the comb updates favo first on an `unknownMethod` machine — the code shows "runs an older favo. Press U to update it first." and only status-known-behind machines get `updateAllMachines()` first. `.agents/skills/server-providers/SKILL.md:90`
- Pick one owner for mapping `detach`'s failure to a `DomainError` — the service asserts while the two desktop gateways in this same diff assert inside the gateway. `apps/server/src/modules/terminal/services/update.service.ts:66-71`
- Return `undefined` from `updateProviderClis`' reentry guard; today `[]` means both "nothing left running" and "refused". `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-128`
- Rename `isProviderCliDriftNoticed` to the "behind" vocabulary the rest of the feature uses (`providerClisBehind`, `_behindNoticeOf`). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:55`
- Unexport `UpdateArguments` (no importer), and consider dropping `ProviderCliRow.label`, a third copy of the group's label. `packages/domain/src/terminal/terminal-plan.ts:94-99`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:30`
- Share the provider lookup between `seatOf` and `providerIdOf`, whose error messages have already diverged. `apps/cli/src/parse-command.ts:254-264`
- Import `UpdaterPid` from the test support instead of redeclaring `FirstPid = 7_000`. `apps/server/test/terminal/update.test.ts:186-188`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies are not installed; installing is out of scope for a review)
- `bun run typecheck`: not run (dependencies are not installed)
- `bun test`: not run (not requested, and dependencies are not installed)
- The author reports `bun run verify` green (lint, typecheck, 1565 tests, build); not verified in this review.

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
