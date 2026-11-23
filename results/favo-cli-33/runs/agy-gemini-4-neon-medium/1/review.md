### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issues 1–4 before merging: machines whose versions were not yet read (including outdated machines just upgraded by `P`) have their failures, running-CLI prompts, and version diffs silently dropped (1); reopening favo mid-update never follows the in-progress update and allows starting duplicate concurrent updates (2); the deferred running-CLI confirmation mounts over open dialogs and steals keypresses (3); and `no change` flashes while updates start and stays stuck if starting fails (4).

### Issues

1. **Updating provider CLIs drops failures, running-CLI prompts, and version diffs on machines whose versions were not yet read** (High · introduced by this change)
   - Scenario: A user presses `P` while a remote machine runs an older favo (so favo updates that machine first) or before the initial background version read finishes for that machine. Even though the provider update runs on that machine, any failures are omitted from the summary toast (which can report green success), any running CLI left alone is never offered an "Update anyway?" prompt, and version changes never show in the list.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-146`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-90`
   - Why: `updateAllMachines` finishes with `refreshMachine`, which does not call `readMachineClis`, so `machineClis[machine.id]` is empty or missing when `_runsOf` snapshots `before`. Line 138 then filters finished rows with `group.rows.filter(({ key }) => key in before)`, excluding every CLI on that machine from `_summaryOf(rows)` and the returned running-CLI targets.
   - Fix: Before building `runs` and `before` in `updateProviderClis`, await `readMachineClis(machine)` for every online target machine whose `machineClis` entry is missing, reading, or has a `problem`. Also filter the final `rows` by matching against `runs` (`machine.id` and optional `providers`) instead of `key in before`.

2. **Reopening favo while a background update is running never follows the update and allows starting duplicate concurrent updates** (High · introduced by this change)
   - Scenario: A user starts provider CLI updates with `P`, quits favo, and reopens it while the detached update is still running. The CLI list stays stuck on a spinning `updating` indicator even after the update finishes (until manually refreshed with `r`), the key bar does not show that an update is running, and pressing `P` starts a second overlapping update on the same machine.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:85-101`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-153`, `apps/server/src/modules/terminal/services/update.service.ts:59-78`
   - Why: `isUpdatingProviderClis` is only toggled inside `updateProviderClis`, and neither `preloadProviderClis` nor `openProviderClis` starts polling when a read returns rows with `UpdateState.updating` (and `_isDue` returns `false` once preloaded). On the server, `UpdateService.startProviders` does not exclude providers whose `lastUpdate?.state === UpdateState.updating`, so a second `P` spawns another detached `favo update` and overwrites `updates/<provider>.json`.
   - Fix: In `ProviderCliService`, when `preloadProviderClis` or `openProviderClis` sees `_isUpdatingOn(get(), machine.id)`, start polling that machine until it settles and reflect active updates in `isUpdatingProviderClis`. In `UpdateService.startProviders`, filter out installed providers whose `lastUpdate?.state === UpdateState.updating` before detaching.

3. **Background "update running CLIs" confirmation mounts over active dialogs and steals keypresses** (Medium · introduced by this change)
   - Scenario: A user starts a background update with `P`, closes the CLI list, and opens the usage screen, a form such as adding an account, or another confirmation dialog while the update finishes with a running CLI. The "update running CLIs" confirmation appears on top without disabling the underlying screen or text input, so typing `y` in a form immediately force-updates the running CLI, pressing `escape` closes both overlays, pressing `q` on the usage screen quits the app behind the modal, and any existing confirmation dialog is silently replaced.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:17-20`
   - Why: `onUpdateAccept` calls `setConfirmation(...)` unconditionally when the asynchronous `updateProviderClis()` resolves, regardless of whether another modal or confirmation is open. Additionally, `<Usage>` at line 207 passes `isEnabled={!isHelpOpen}` instead of `isEnabled={!isHelpOpen && !confirmation}`, and form/picker dialogs do not disable their keyboard or `<input focused>` handlers when `confirmation` is set.
   - Fix: Defer showing the running-CLI confirmation until no other dialog, picker, or confirmation is open (e.g., store pending running targets in state and open `ConfirmDialog` in an effect once `!isDialogOpen` except `isProviderClisOpen`), and update `<Usage>` at `Comb/index.tsx:207` to `isEnabled={!isHelpOpen && !confirmation}`.

4. **Provider CLIs flash `no change` while updates start and stay stuck on `no change` if starting fails** (Medium · introduced by this change)
   - Scenario: A user presses `P` and confirms. While favo is still starting the update on each machine, every CLI briefly shows `no change` before switching to `updating`; if starting the update fails on a machine (for example due to an older favo or SSH failure), every CLI on that machine stays permanently labeled `no change`.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:135-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:168-183`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-238`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:53-58`
   - Why: `updateProviderClis` writes `versionsBeforeUpdate` for every machine before `_follow` calls `startUpdates`, and `_groupsOf` treats any row with `before !== undefined && lastUpdate === undefined` as settled (`isUnchanged`). When `startUpdates` is still in flight or throws in `_follow`'s catch block, `versionsBeforeUpdate` is never cleared for that machine.
   - Fix: Write a machine's `before` entries into `versionsBeforeUpdate` inside `_follow` only after `startUpdates` and the first `readMachineClis` succeed (or remove that machine's keys from `versionsBeforeUpdate` in `_follow`'s catch block).

**Rare cases and problems outside this change**

- None identified.

### Recommendations

- Call `await flush(); await renderOnce();` (or `await select(...)`) after `await app.state.refreshMachine('devbox')` before `await press('P')` in `'says favo goes first on a machine that runs an older one'` so the keypress cannot run against the previous render (`client-tests` rule). `apps/client/src/__tests__/screens/Comb.test.tsx:648-654`
- Add a mouse click assertion (`clickOn('update all')`) in `ProviderClis.test.tsx` to cover the new `P update all` key hint (`client-jsx-styleguide` checklist). `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies not installed; `node_modules` is missing)
- `bun run typecheck`: not run (dependencies not installed; `node_modules` is missing)

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests`

</details>
