### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issues 1 and 2 before merging: a second `P` after a reopen starts an overlapping update of a CLI that is still updating, and a reopened comb never follows a running update, which the PR describes as working. Issues 3 to 5 are small, local fixes in the same code and belong in the same change.

### Issues

1. **Pressing P after a reopen starts a second update of a CLI that is still updating, so two installs overlap** (High · introduced by this change)
   - Scenario: `claude` on devbox is still updating from a run that started before the user quit. The user reopens favo, presses P and `y`, and a second `favo update --provider claude` starts. The second run replaces the record's pid, and when the first run finishes it clears the record while the second is still installing, so the comb shows the CLI as settled.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-66`, `apps/server/src/modules/providers/services/provider-updates.service.ts:111-118`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:128`
   - Why: `startProviders` chooses every installed CLI that matches the request and never reads its `lastUpdate`, although `versions()` returns it. The only guard against a second run is the in-session flag at `ProviderCliService.ts:128`, which a reopen resets. `settledRecordOf` already turns a dead updater's record into `stopped`, so an `updating` record means a live run and can be skipped.
   - Fix: skip CLIs whose record is still `updating`, and rename `installed` to `chosen`:
     ```ts
     const chosen = (await this.providerUpdates.versions()).filter(
       ({ provider, lastUpdate }) =>
         lastUpdate?.state !== UpdateState.updating && (providers === undefined || providers.includes(provider))
     );
     ```
     The client's `_follow` then finds the existing row and follows it.

2. **Reopening favo during an update leaves the CLI shown as updating until the user presses `r`** (High · introduced by this change)
   - Scenario: the user presses P, then quits while `claude` on devbox is still updating. On reopen the list shows the spinner and `updating…` for devbox, but nothing reads again, so it stays that way. No summary toast appears, although the PR says reopening follows the update where it is.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-101` (load and `v` read each machine once), `:127-137` and `:224-238` (the poll loop runs only from `updateProviderClis`); `apps/client/src/modules/comb/app/services/FleetService.ts:50`
   - Why: `_follow` starts only from a P press, and the reads on load and on `v` return after one read. A reopened session never enters the poll loop, so the last read is what stays on screen.
   - Fix: move the poll loop out of `_follow` into `_followReads(get, machine)`, and call it from `preloadProviderClis` and `openProviderClis` when `_isUpdatingOn` is true. The summary then shows when it settles. The "updated from" line can stay off for a reopened session, since it has no pre-update snapshot.

3. **A `y` typed into another field can accept "Update anyway?" and restart a running CLI** (Medium · introduced by this change)
   - Scenario: the user is typing an account name in Add Account when a run ends and leaves `claude` alone because it is running. "Update anyway?" opens over the form, and the `y` they type into the name also accepts it, which updates the running CLI. A "Move … to the trash?" confirmation that is open when the run ends is replaced without a word.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:113-126` (`setConfirmation` at 121 has no check of `isDialogOpen` or of an open confirmation), `apps/client/src/shared/components/ConfirmDialog.tsx:17-20` (`y` accepts on every keypress)
   - Why: `onUpdateAccept` opens the question as soon as the run resolves, and `ConfirmDialog` handles `y` with no focus check. Nothing waits for the other dialogs to close, though the PR says the question waits.
   - Fix: keep the pending running list in state. Open "Update anyway?" from an effect only when `isDialogOpen` is false, and do not replace an existing `confirmation`.

4. **Reopening during an update shows the "older on another machine" notice for a CLI that is already updating** (Medium · introduced by this change)
   - Scenario: devbox's `claude` is 2.1.290 and the Mac's is 2.1.300, and devbox is updating. On reopen the toast says "Claude Code on devbox is older than on another machine. Press P to update every machine.", and pressing P starts a second update (Issue 1).
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77`, `:92-95`
   - Why: `providerClisBehind` counts every older row, updating or not, and the notice fires whenever no run is going in this session, which is always true after a reopen. The PR says an updating CLI is left out of the notice.
   - Fix: in `providerClisBehind` (line 77), filter out updating rows: `rows.filter(({ isOlder, isUpdating }) => isOlder && !isUpdating)`.

5. **The "updated from" note stays on a CLI after it changes version again on its own** (Medium · introduced by this change)
   - Scenario: P updates `claude` from 2.1.290 to 2.1.300, and the row shows `⬢ updated from 2.1.290`. Later in the same session Claude updates itself to 2.1.310, and the row shows 2.1.310 with "updated from 2.1.290" until the next P run.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:134-136` (written), `:165-182` (recomputed on every read), `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:45-58`
   - Why: `versionsBeforeUpdate` is only ever written, and `updatedFrom` and `isUnchanged` are recomputed from it on every read once the record has settled. Nothing compares the version now shown with the version the run settled at.
   - Fix: when a run settles, store the version it settled at alongside the "before" version, and show `updatedFrom` and `isUnchanged` only while the row still shows that version.

**Rare cases and problems outside this change**

- A poll that lands while a package manager has removed the CLI's binary drops the row, so the follow ends early and the comb says "No provider CLI changed version." while the upgrade is still running. It needs the only updating CLI's binary to be missing during a 2-second read. The PR says `listVersions` keeps such a CLI listed ("being replaced by its update"), but no such code exists. `apps/server/src/modules/providers/services/provider-updates.service.ts:112-113`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:229-232`
- A failed read, or a run past the poll cap, ends the follow with a toast that does not name the CLI still updating, and the raw error replaces other machines' summaries. The cap is 450 polls, about 15 minutes plus each read's latency, and at the cap the summary reads "No provider CLI changed version." It needs one failed read during a run or a run longer than the cap. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14`, `:139-141`, `:229-233`, `:259`
- When one machine's favo install fails while another behind machine is installing, P silently skips the second machine. `updateAllMachines` uses `Promise.all` and returns at the first rejection, so `updateProviderClis` reads machines that are still `installing` and skips them, although the PR says favo first waits for every install. It needs an install failure. Origin: pre-existing in `apps/client/src/modules/machines/app/services/MachineService.ts:60-70`, which this diff does not touch and which the `U` key already reaches; P now reaches it too. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:132`, `:214`
- A machine that answers `unknownMethod` to `updates.listVersions` but does not report itself behind is not updated first: `canUpdate` is false, so `updateAllMachines` skips it, and `U` is not shown. The run then says "runs an older favo. Press U to update it first." with no key offered. It needs an older favo whose status does not compare as behind, such as a same-version build. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:124`, `:131-132`, `apps/client/src/modules/comb/app/entities/Machine.ts:34-36`

### Recommendations

- The `Changed` entry in the CHANGELOG is a five-sentence paragraph. AGENTS.md asks for one plain-language line, and this text becomes the GitHub Release description. Replace it with one line, for example: "`P` updates the provider CLIs on every machine at once, from the comb, in the background, and asks before it touches a CLI that is running." `CHANGELOG.md:11`
- The new guards have no tests: the second-start guard, the reopen follow, the notice exclusion and the dialog wait. Add a server test that a start skips a CLI whose record is `updating`, and a client test that a reopened session with an updating row keeps following it. `apps/server/test/terminal/update.test.ts:186-257`, `apps/client/src/__tests__/modules/updates/ProviderCliService.test.ts`
- Two complementary JSX conditionals test the same flag, `{isUpdating && <Spinner … />}` then `{!isUpdating && <text …>}`. Make it one ternary. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:56-57`
- `CliGroup` repeats `!!row.lastUpdate` in both branches. Use one `row.lastUpdate &&` guard around a ternary. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-44`
- The "is updating" test is written three times in the service. Extract one helper. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180`, `:194`, `:243`
- `startProviders` calls its filtered views `installed`, while `run-update.ts` uses `installed` for every CLI on the machine. Use `chosen` for the filtered list, as in Issue 1's fix. `apps/server/src/modules/terminal/services/update.service.ts:59-78`
- `isProviderCliDriftNoticed` means the behind notice was already shown this session. Rename it `isBehindNoticeShown`. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:55`, `:86`, `:92-94`; `apps/client/src/__tests__/screens/Comb.test.tsx:15`
- Three names say less than they hold. `isRunningIncluded` says what is included, not that the user already agreed (`isRunningConfirmed`). `UpdatePolls` is a cap (`MaxUpdatePolls`). `providers` in `run-update.ts:52` is an exit code, while `:167` uses the same name for a list of provider IDs. `apps/cli/src/parse-command.ts:68`, `apps/cli/src/run-update.ts:52`, `:167-202`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:14`, `:46`
- `updatedFrom` and `isUnchanged` are a nested ternary inside the row literal. Move both into a helper that returns the pair. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:181-182`
- The application service's toast copy names keys and a command: "Press P…", "Press U…", "Run favo update --providers…". The client-architecture skill keeps `app/` free of the view, so the service should return the facts and let the views word them. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:208`, `:235`, `:252`
- The `P` hint in the list is never clicked in a test, although the client-jsx skill asks for the key and the click. `apps/client/src/modules/updates/screens/ProviderClis/index.tsx:78`; `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-99`
- `⬢ updated from` reuses the glyph the skill reserves for signed-in state. Keep the plain words. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:48-50`
- The 80x24 and small-terminal tests dismiss the notice before they read the frame, so the layout with the notice showing is never asserted. Wait for the notice, then check the frame. `apps/client/src/__tests__/screens/Comb.test.tsx:14-19`, `:106-110`, `:853`
- `updateProviderClis` reads `get()` before destructuring, against the client-service rule to destructure at the start of an action. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-132`
- A screen test changes the store and presses a key without flushing, so the key can run against the previous render. Add `await view.flush()` before the press. `apps/client/src/__tests__/screens/Comb.test.tsx:651-652`
- The detach failure becomes a `DomainError` in the service, but the server-service rule puts that mapping in the gateway. `apps/server/src/modules/terminal/services/update.service.ts:66-70`, `apps/server/src/modules/system/gateways/bun.process-runner.ts:87-89`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint`: not run (dependencies are not installed, and installing them is not allowed in this review)
- `bun run typecheck`: not run (dependencies are not installed, and installing them is not allowed in this review)
- Tests and build: not run (not requested; build scripts are not allowed in this review)

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
