### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix Issue 1 before merging: `updates.start` does not skip CLIs another favo is already updating, although the PR description says it does, so a second `P` can run two package-manager upgrades of the same CLI. Issue 2 is a misleading toast and is cheap to fix. The rest is cleanup.

### Issues

1. **A second `P` (another comb, or after the 15-minute follow ended) starts a second updater for a CLI that is still updating** (Medium · introduced by this change)
   - Scenario: A brew or npm upgrade of Claude Code on devbox is still running after the comb stopped following it, or a second comb is open on the same machine. The user presses `P` and `updates.start` detaches another `favo update` for the same CLI. Two upgrades of one package run at once, and the first updater's pid is overwritten in the record.
   - Where: `apps/server/src/modules/terminal/services/update.service.ts:59-78`; `apps/client/src/modules/updates/app/services/ProviderCliService.ts:127-148` (the guard there is per comb session only)
   - Why: `startProviders` takes everything `versions()` lists and never looks at `lastUpdate.state === updating`, which `versionOf` already settles against a live pid. The PR description says CLIs another favo is updating are left out, and the code does not do this.
   - Fix: filter the chosen list, e.g. `.filter(({ lastUpdate }) => lastUpdate?.state !== UpdateState.updating)`, and return `{}` when nothing remains. Add a server test for it.

2. **After the 15-minute follow ends, or a read fails, the toast says "No provider CLI changed version."** (Medium · introduced by this change)
   - Scenario: A slow update outlives the poll cap. Rows are still `updating`, but the summary finds no failed or updated row and reports a plain no-change result as if the run were finished. Nothing says the update is still going in the background.
   - Where: `apps/client/src/modules/updates/app/services/ProviderCliService.ts:137-148`, `_summaryOf` (~280-296)
   - Why: `_summaryOf` only looks at settled outcomes and treats rows that are still `updating` as "unchanged".
   - Fix: when any followed row is still `updating`, toast "Still updating in the background." (the PR text says the toast names what is still updating, so this should be checked against `_summaryOf`).

**Rare cases and problems outside this change**

- The `updating` records are written after `detach`. A detached favo that finishes a CLI before the parent's `Promise.all` of saves lands would be overwritten by a stale `updating` record, which then reads as `stopped`. The child has to start, connect and run `--version` first, so this is very unlikely. `apps/server/src/modules/terminal/services/update.service.ts:66-76`
- If one `record` write fails after `detach`, the update runs with no `updating` record for that CLI and nothing rolls it back. `apps/server/src/modules/terminal/services/update.service.ts:72-76`
- The detached favo records `updating` itself with its own pid, replacing the pid the parent saved. That is the same process for `--machine local`, so it only matters if the record is written by a longer-lived serving process. Worth confirming with a real run. `apps/cli/src/run-update.ts`, `apps/server/src/modules/providers/services/provider-updates.service.ts:61-66`
- `startProviders` detaches without `FAVO_LAUNCHER`/`FAVO_LAUNCHER_NODE`. The old path set none either, but check it with an npm-installed favo. `apps/server/src/modules/terminal/services/update.service.ts:66`
- Removing `isHeld` from the strict `PlanUpdateParams` without a `Protocol` bump makes an older client that still sends it get `invalidParams`. The new `P` no longer calls `planUpdate`. `packages/contracts/src/rpc/updates/plan-update.ts`

### Recommendations

- Remove the now-unused `HoldFlag`/`isHeld` producer side, or say in the PR why `--hold` stays. The PR explains it is kept for older favo over SSH, so only the dead producer parts should go. `apps/cli/src/parse-command.ts`, `apps/cli/src/run-update.ts`
- Replace the one-field `VersionBefore` wrapper with a plain `string | undefined`. Fold `updatedFrom` and `isUnchanged` into one note. `ProviderCliService.ts:24-26,164-183`, `CliGroup.tsx:31-57`
- Use a ternary for the `isUpdating`/`!isUpdating` pair, which the JSX styleguide asks for. `CliGroup.tsx:33-44`, `ProviderClis/index.tsx:56-57`
- `updateProviderClis` returns UI-shaped `ProviderCliTarget`s, and the "label on machine" string is built in three places (`_nameOf`, `Comb/index.tsx`, `_behindNoticeOf`). Return the rows and use one name helper. `ProviderCliService.ts:44-48,263-269`, `Comb/index.tsx:117-126`
- Reword the `isOne ? 'is' : 'are'` and `favoFirst` message building without plurals, or use plain `if`s. `Comb/index.tsx:104-125`
- Drop the redundant `isRunningIncluded = false` default. `apps/cli/src/run-update.ts:166-168`
- Name the `UpdatePolls = 450` cap as a duration. `ProviderCliService.ts:15`
- `isUpdatingProviderClis` is checked in both `preloadProviderClis` and `updateProviderClis`. Keep one. `ProviderCliService.ts:90-94,128`
- Trim `TestProviderCliRepository.startUpdates` and its three new mockDb maps to what the tests use. `TestProviderCliRepository.ts:16-28`, `apps/client/src/__tests__/db.ts`

<details>
<summary>Checks and project rules</summary>

**Checks**

- `bun run typecheck`, `bun run lint`: not run (dependencies are not installed in this checkout, and bun, biome and tsc are not available)
- Tests: not run (the request did not ask for them)
- Reviewer passes ran as parallel subagents, from reading the code.

**Project rules applied**

- `client-architecture`, `client-jsx-styleguide`, `client-service-styleguide`, `client-tests`, `coding-styleguide`, `contracts-styleguide`, `domain-styleguide`, `server-architecture`, `server-providers`, `server-service-styleguide`

</details>
