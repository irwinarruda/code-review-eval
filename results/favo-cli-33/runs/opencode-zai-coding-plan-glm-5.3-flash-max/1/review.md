### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issues 1–3 before merging: the background run can declare success while installers are still running (a poll that lands in the binary-unlink window, or the 15-minute cap), and nothing then prevents a second detached update from racing the first. All fixes are localized — keep a CLI recorded `updating` listed in `updates.listVersions`, refuse `updates.start` while a chosen CLI has an `updating` record with a live pid, make the cap honest, and fix two smaller summary/status bugs (Issues 4–5).

### Issues

1. **A poll that lands while the installer has the binary unlinked ends the whole run as a false success and invites a second, concurrent background update** (High · introduced by this change)
   - Scenario: Press `P` with two CLIs installed. The detached favo updates them one by one; when it reaches the second, `brew upgrade`/`npm i -g` unlinks the binary for a moment. If the client's 2-second version poll lands in that window, the CLI's row disappears from `updates.listVersions`, no row is `updating` any more, the run ends with a success toast while the install is still going, and `P` becomes pressable again — pressing it starts a second detached `favo update` over the running one, so two installers race on the same package (brew fails on its lock and is recorded as `failed` although the CLI did update; npm has no lock and can leave a broken global install), each run clearing and rewriting the other's `updating` records.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:56-59,111-130` (`versionOf` returns `undefined` when `binaryOf`'s `which` finds nothing, and `versions()` drops it — there is no fallback to the saved `updating` record, so the PR's claim that `listVersions` "keeps listing it even if its binary is gone for a moment" is not implemented anywhere); `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-244` (the poll loop exits as soon as `_isUpdatingOn` sees no updating row).
   - Why: The new polling loop treats "no row says `updating`" as "the machine is done", but the server only lists CLIs whose binary is currently findable, so the updating row itself vanishing is read as completion.
   - Fix: In `versionOf`, when `installOf` finds no binary but a saved `updating` record with a live pid exists, return a view for it (`version: undefined`, the saved `lastUpdate`) instead of `undefined`. Also refuse `startProviders` while a chosen provider already has an `updating` record with a live pid — that guard closes the double-run window for every trigger below too.

2. **Reopening favo mid-update does not follow the running update — it nags "Press P" and can start a second update over the first** (High · introduced by this change)
   - Scenario: You quit favo while the background update runs (supported and advertised), and reopen while machine A is still mid-update and momentarily older than machine B — the normal state mid-run. A toast says "Claude Code on devbox is older than on another machine. Press P to update every machine." and nothing follows the running update: the list shows the persisted `updating` rows but never re-reads, so it sits on "updating · just now" and never settles or toasts until you press `r` yourself. Pressing `P` starts a second detached `favo update` on the machine where the first is still running, with the record-racing consequences from Issue 1.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:77` (`providerClisBehind` counts rows that are mid-update — the drift notice is not suppressed for them), `:87-96` (on preload, the notice's guards are `isProviderCliDriftNoticed`/`isUpdatingProviderClis`, both false in a fresh process, so the notice fires during someone else's in-flight update), `:224-238` (polling exists only inside `updateProviderClis` — nothing polls or re-reads when the comb opens on an already-running update, so the PR's "opening it again follows the update where it is" and "leaves it out of the older notice" are not implemented); `apps/server/src/modules/terminal/services/update.service.ts:59-79` (`startProviders` has no in-flight filter — the PR's claim that it "leaves out any that another favo is still updating" is not implemented).
   - Why: The update's progress lives only in this client process (`isUpdatingProviderClis`) and in the machines' records; neither the open path nor the server reconciles with an in-flight run, so the comb treats a mid-update machine as merely behind.
   - Fix: The server-side guard from Issue 1 makes a second start impossible. On the client, either poll on open when rows are `updating` (the same `_follow` loop, minus `startUpdates`), or at minimum exclude updating rows from `providerClisBehind` so the notice cannot invite a duplicate.

3. **The 15-minute poll cap ends the run with a success toast while CLIs are still updating** (Medium · introduced by this change)
   - Scenario: A provider update legitimately takes longer than 15 minutes (slow network, large download). After 450 polls the run abandons the machine while its rows still say `updating`, toasts the success-kind "No provider CLI changed version." under spinners that are still on screen, and releases the guard — `P` is pressable again, with the same double-run hazard as Issues 1–2. The PR claims "either way the toast says what is still updating"; no such branch exists.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:13-14,229-232` (the cap), `:246-260` (`_summaryOf` has no still-updating branch, so it falls through to the success message), `:144-146` (the flag resets in `finally`).
   - Why: The loop gives up silently, and the summary cannot distinguish "finished, nothing changed" from "gave up, still running".
   - Fix: On cap, toast an explicit "still updating in the background" (error or neutral, not success) and keep the server-side guard from Issue 1 so a second run cannot start while the first is alive.

4. **A machine that goes offline mid-run shows "updating…" instead of "could not read"** (Medium · introduced by this change)
   - Scenario: During a `P` run a machine drops off the network (reboot, flaky VPN). The failed read keeps the last known versions — which still contain `updating` records — and sets `problem`, but the machine line checks `updating` first, so the fleet overview shows it as `updating…`, healthy and not old, for as long as it stays down. The read failure the previous ordering would have surfaced is lost.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-203` (the new `updating…` branch is ordered before the `problem` branch), `:110-126` (`readMachineClis` keeps the previous `versions` when the read fails, which is what keeps the `updating` rows alive).
   - Why: Both branches are true at once (updating records present AND the read is failing), and the updating branch wins.
   - Fix: Check `clis.problem` before the `updating` branch, or add `!clis.problem` to the updating condition.

5. **A run that reaches nothing still reports success, and updates on machines the comb never read stay invisible to the summary** (Medium · introduced by this change)
   - Scenario: Press `P` while every machine is offline, accept the dialog: `_runsOf` silently drops them all, `rows` is empty, and `_summaryOf([])` toasts the success-kind "No provider CLI changed version." — success for a run that attempted nothing. Same hole, sharper shape: an online machine whose CLIs were never successfully read (`versions: []`) is included in the run, its update does start, but its rows have no baseline, so they never contribute to the summary, the toast, or the "updated from" annotations — with only that machine in the fleet, a run that actually updated CLIs reports "No provider CLI changed version."
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222` (`_runsOf` skips offline machines and builds no baseline for unread ones), `:246-260` (`_summaryOf`'s fallthrough), `apps/client/src/modules/comb/screens/Comb/index.tsx:99-111` (the confirmation is offered with no reachability gate — the old `P` required an online selected machine).
   - Why: The summary counts only rows whose `before` key exists, so both the nothing-ran case and the started-but-unreadable case collapse into the same success message.
   - Fix: Return `undefined` (no toast) when `rows.length === 0`, and gate the confirmation on at least one machine being online; ideally toast the machines that were skipped or had no baseline by name.

**Rare cases and problems outside this change**

- `favo update --provider <id>` and `--update-running` are parsed, validated, and error on bad values, but gate nothing outside the comb's exact detached invocation: without `--skip-favo`/`--providers` the provider phase never runs and the names are silently dropped (exit 0, with a hint pointing at a different flag); the favo-first restart arguments drop the list; the remote `--machine` path never carries it; a named-but-uninstalled CLI updates nothing and prints nothing. Condition: someone types these undocumented internal flags by hand. `apps/cli/src/run-update.ts:40-50,132-145,165-178`, `packages/domain/src/terminal/terminal-plan.ts:101-111`, `apps/cli/src/parse-command.ts:142-156`
- `isLeftWhileRunning` detects "left alone because running" by exact-matching the freeform `reason` text `'it is running'`, which is now frozen cross-version wire data: rewording it in a future release silently breaks the "Update anyway?" flow against records written by older favos. `packages/domain/src/updates/update-outcome.ts:12,38-40`
- `versionsBeforeUpdate` is never pruned, so after a provider is uninstalled/reinstalled or updated by anything other than favo in the same session, rows show "updated from …"/"no change" attributed to runs that did not do it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:53,84,136`

### Recommendations

- Join the per-machine problems instead of keeping only the first (`problems.find` → join or count), so a second machine's failure is not dropped. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:139-142`
- Write the "is updating" predicate once and reuse it; it appears three times in one file. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:180,194,240-244`
- Drop the redundant `&& !!row.lastUpdate` from the spinner branch — `isUpdating` already implies it. `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33`
- Simplify `_runsOf`: split the `providers?.length === 0` guard into two plain checks (it conflates "update all" with "no targets"), and pass `_follow` only what it uses (`before` exists solely for the caller). `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-222`
- `preloadProviderClis` now also decides the once-per-session drift toast; give the notice its own named step and split the three-reason guard into separate early returns. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-96`
- Confirmation copy reads oddly with several machines behind ("favo on devbox, studio is older…") — join with "and" and name the variable for what it holds. `apps/client/src/modules/comb/screens/Comb/index.tsx:104-108`
- Make the new pid-provenance test able to fail: the scripted runner's first pid (7000) equals the test server's `UpdaterPid`, so recording the server's pid instead of the detached pid would pass the same test. Bump the scripted runner's starting pid. `apps/server/test/terminal/update.test.ts:186-190`, `apps/server/src/modules/system/gateways/scripted.process-runner.ts:21`, `apps/server/test/support/test-server.ts:19`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run lint` (biome ci .): passed — 381 files, no diagnostics (one environmental info: the biome binary on PATH is 2.6.7 against the repo's 2.6.4 config schema, not a repo problem).
- `bun run typecheck`: not run (environmental — `node_modules` is not installed in this checkout and installing is out of scope for a review; a direct attempt fails on the missing `bun` type library).
- `bun test`: not run (not requested, and dependencies are missing).
- The PR author reports `bun run verify` (lint, typecheck, 1565 tests, build) green on Bun 1.3.14; that is the author's claim, unverified here.

**Project rules applied**

- `coding-styleguide`, `domain-styleguide`, `contracts-styleguide`, `server-architecture`, `server-service-styleguide`, `server-providers`, `client-architecture`, `client-service-styleguide`, `client-jsx-styleguide`, `client-tests` — all ten applicable skills checked; none skipped for applicability. (`numbered-specs` and `readme-screenshots` are workflow skills whose governed paths the diff does not touch.)

</details>
