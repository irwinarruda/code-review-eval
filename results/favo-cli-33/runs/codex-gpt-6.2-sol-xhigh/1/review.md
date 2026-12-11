### Assessment

**Ready to merge: No**

**Reasoning:** Fix Issues 1–6 before merging. P can launch duplicate updaters, take consent meant for another dialog, lose track of active work, and omit machines or results from its report. Issues 7–9 describe additional gaps in fleet selection and status feedback.

### Issues

1. **Reopening and retrying can update the same CLI twice** (High · introduced by this change)
   - Scenario: Start a slow update with P, quit favo, reopen it, and confirm P again before the first update finishes. Both workers can try to change the same installation and overwrite each other's status.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-76`, `apps/server/src/modules/providers/services/provider-updates.service.ts:111-117`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-130`, `apps/cli/src/run-update.ts:185-186`, `apps/cli/src/run-update.ts:209-221`.
   - Why: The start endpoint sees the previous update state but only filters by provider ID before detaching again. The client guard lives in one comb session and the workers share one status file per provider.
   - Fix: Atomically claim each provider on its machine before starting a worker, across comb and backend processes. Skip live claims and have the owning worker publish the result.

2. **Typing in another dialog can approve an update to a running CLI** (High · introduced by this change)
   - Scenario: Leave the CLI list during an update and start renaming an account. If the update finishes while the form is open, typing `y` in the name can approve the update of a CLI favo had left running.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:65-75`, `apps/client/src/modules/comb/screens/Comb/index.tsx:113-125`, `apps/client/src/modules/comb/screens/Comb/index.tsx:207-223`, `apps/client/src/shared/components/ConfirmDialog.tsx:12-20`, `apps/client/src/modules/accounts/screens/RenameAccount/index.tsx:25-36`.
   - Why: The async completion handler opens its confirmation immediately. The existing text input stays focused and the confirmation listens for `y` globally. It can also replace an existing confirmation.
   - Fix: Queue the follow-up until the active dialog or text input closes. Test that a `y` typed while another dialog is open never starts the update.

3. **An update opened in a new comb session keeps spinning after it finishes** (High · introduced by this change)
   - Scenario: Quit favo during an update, reopen it while the worker is active, then wait in the CLI list. The row still says updating after the worker has finished, until you manually refresh.
   - Where: `apps/client/src/modules/comb/app/services/FleetService.ts:46-51`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:87-101`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:150-153`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-243`.
   - Why: Preload reads once and the list accepts that cached result. The only poll loop requires a new start request.
   - Fix: Start a per-machine watcher when a read discovers a live update. Reuse the same watcher for newly started updates and use the saved starting versions for resumed ones.

4. **The CLI list can lose an update while its package is being replaced** (High · introduced by this change)
   - Scenario: The package manager temporarily removes the launcher for the last CLI updating on a machine. A poll during the gap removes its row and ends tracking before the new version or a failure can be reported.
   - Where: `apps/server/src/modules/providers/services/provider-updates.service.ts:111-129`, `apps/server/src/modules/providers/services/providers.service.ts:29-31`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:138-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-244`.
   - Why: The server drops the provider when binary discovery fails even though it has read the live update record. The client stops polling when the response contains no updating rows.
   - Fix: Keep an active provider in the version response using its saved update record even when its executable is temporarily absent.

5. **The comb can miss a successful upgrade or fail to ask about a running CLI** (High · introduced by this change)
   - Scenario: Confirm P while version loading is still in progress on an online machine, or after favo first upgrades a machine that could not answer that version read. A CLI there updates but the comb can report that nothing changed. If the CLI was left running, the comb can also omit it from the follow-up.
   - Where: `packages/contracts/src/rpc/updates/start-provider-updates.ts:11-16`, `apps/server/src/modules/terminal/services/update.service.ts:59-77`, `apps/client/src/modules/updates/app/repositories/ApiProviderCliRepository.ts:15-17`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:165-182`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-228`.
   - Why: The server responds with an empty result. The client takes its list of updated providers and their initial versions from an earlier display cache. That cache can also supply an old outcome for a failed start or show “no change” before the current start responds.
   - Fix: Return the providers the server actually starts and their starting versions. Use that result to track pending work and tie each version comparison and follow-up prompt to this run.

6. **One failed favo install can leave another machine's CLIs untouched** (High · introduced by this change)
   - Scenario: Two remotes need favo upgraded first. One upload fails quickly while the other is still installing. The second finishes upgrading favo but never gets its provider update.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:130-143`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`, `apps/client/src/modules/machines/app/services/MachineService.ts:60-69`, `apps/client/src/modules/machines/app/services/MachineService.ts:81-89`.
   - Why: The install action returns on the first rejection even as other installs continue. P immediately snapshots online machines, so it leaves an installing machine out and can still attempt the RPC on a reachable machine whose install failed.
   - Fix: Await each favo install outcome and start the provider update on that machine when its prerequisite succeeds. Preserve install failures in the final report.

7. **P can skip reachable machines while the comb connects to them** (Medium · introduced by this change)
   - Scenario: Confirm P while a reachable remote still shows connecting. It becomes online moments later but is silently omitted from this update.
   - Where: `apps/client/src/modules/comb/screens/Comb/index.tsx:99-114`, `apps/client/src/modules/comb/screens/Comb/index.tsx:158-171`, `apps/client/src/modules/comb/app/services/FleetService.ts:40-54`, `apps/client/src/modules/comb/app/services/FleetService.ts:62-69`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:131-137`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:211-220`.
   - Why: P is available during fleet loading, and the run selects machines from a single snapshot that includes only online machines.
   - Fix: Resolve pending connection checks before settling the set of machines and show which machines could not be reached.

8. **The startup notice recommends updating a CLI that's already updating** (Medium · introduced by this change)
   - Scenario: Reopen the comb while the only older CLI is already being upgraded. The toast and key bar offer P again for that CLI.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:73-95`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:165-181`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:27-28`, `apps/client/src/modules/comb/screens/Comb/KeyBar.tsx:56-64`.
   - Why: The list of older providers includes updating rows. The notice and hint only suppress prompts for runs started in this comb session.
   - Fix: Omit active updates from the actionable list of older providers, including those recovered from a saved record.

9. **A dropped SSH connection can leave the list stuck on “updating”** (Medium · introduced by this change)
   - Scenario: A remote briefly drops off SSH during an update. After the read-error toast disappears, the list still says updating even when the worker has finished and the machine is reachable again.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:110-125`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:189-199`, `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-244`, `apps/client/src/modules/updates/screens/ProviderClis/CliGroup.tsx:33-42`.
   - Why: A failed read preserves the last updating rows and stops polling. The machine heading checks that cached state before the read error, and the rows continue to spin.
   - Fix: Show that progress is unconfirmed when a read fails, and resume tracking on a successful read that finds a pending update.

**Rare cases and problems outside this change**

- A CLI still running at the 450th poll can produce a “No provider CLI changed version” success toast. Time spent on each read can also carry the polling window beyond fifteen minutes. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-259`
- If the parent stalls during its record write after spawning a fast worker, its late write can bury the worker's success or refusal and display “stopped.” `apps/server/src/modules/terminal/services/update.service.ts:65-76` `apps/cli/src/run-update.ts:185-221`
- A manual refresh or preload that returns out of order can put back a spinner after a newer poll settled it. `apps/client/src/modules/updates/app/services/ProviderCliService.ts:105-125` `apps/client/src/modules/updates/app/services/ProviderCliService.ts:224-233`
- The new screen tests can leave a live poll that publishes into the next test's reset store when its timer fires. `apps/client/src/__tests__/screens/Comb.test.tsx:639-647` `apps/client/src/__tests__/screens/ProviderClis.test.tsx:79-88` `apps/client/src/__tests__/utils/getApp.ts:4-11`
- The existing 80×24 layout overflow lets the startup toast obscure a detail line. The changed layout tests dismiss the notice first. `apps/client/src/modules/comb/screens/Comb/index.tsx:178-200` `apps/client/src/__tests__/screens/Comb.test.tsx:106-113` `apps/client/src/__tests__/screens/Comb.test.tsx:847-859`
- The README still says P hands the terminal to an update for the selected machine. `README.md:368`

### Recommendations

- Share provider ID validation between the seat parser and `--provider`, keeping the seat usage hint. `apps/cli/src/parse-command.ts:254-263`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `git diff --check c45d981a1c6e4bd275b3789e7f8c4e282bb1a12f...b417e34356d5a9ba2aebd44eec10fb61baa835c5`: passed
- `bun run lint`: not run (workspace dependencies are missing)
- `bun run typecheck`: not run (workspace dependencies are missing)
- `bun test`: not run (tests were outside the requested review)
- Reviewer passes ran sequentially because the subagent tool could not load the review thread.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
