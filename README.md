<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="public/brand/logo-light.svg">
    <img alt="Code review eval" src="public/brand/logo.svg" width="440">
  </picture>
</h1>

**A code review benchmark on real pull requests: how many reported issues are real, and how many real issues a model actually finds.**

Most review evaluations either use synthetic diffs, leak the merged fix, or reward noisy reviewers that flood a pull request with nitpicks. `code-review-eval` runs each contestant (a model at one effort level inside its real agent CLI — Claude Code, Antigravity, Codex, or opencode) on a frozen pull request captured *before* its first human review, audits every transcript for cheating, deduplicates findings blindly across contestants, and asks a three-provider council to try to disprove every reported problem before scoring precision, recall, and F1.

## Latest results

<!-- results:start -->
**2 frozen pull requests · 3 review runs · 4 judged problems · 75% unanimous council agreement** · Updated Nov 22, 2026 · [Full markdown report](results/report.md)

> **Early snapshot:** Only 2 pull requests and 1 trial per contestant are published so far. Treat these screenshots as a live preview of the benchmark output rather than a stable model ranking.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/leaderboard-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/leaderboard-light.png">
  <img alt="Code review eval leaderboard and score history showing ranked contestants, F1, precision, recall, verdict counts, runtime, and output tokens" src="docs/screenshots/leaderboard-dark.png" width="100%">
</picture>

### Council agreement

Every finding is judged independently by three models from different providers. Per-contestant confirm rates make provider self-preference visible at a glance.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/council-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/council-light.png">
  <img alt="Council agreement panel showing 75% unanimous agreement across 4 problems and confirm rates by judge and contestant" src="docs/screenshots/council-dark.png" width="100%">
</picture>

### Inside a judged pull request

Each pull request page lists every deduplicated problem, which contestants found it, and each judge's independent verdict with file-and-line evidence — shown here for [`irwinarruda/favo-cli#25`](https://github.com/irwinarruda/favo-cli/pull/25) (4 reported problems: 3 confirmed, 1 rejected).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/change-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/change-light.png">
  <img alt="Pull request verdict breakdown for irwinarruda/favo-cli#25 showing a reported issue, which contestant found it, and independent judge verdicts with code citations" src="docs/screenshots/change-dark.png" width="100%">
</picture>
<!-- results:end -->

## How a run works

```text
Pin PR  →  Review (isolated repo)  →  Inspect transcript  →  Cluster blindly  →  Adversarial council  →  Score & publish
```

1. **Pin.** A pull request is frozen as it stood before anyone reviewed it: the last commit older than the first comment or review, and its merge base. Commits pushed after human feedback — the answers — are excluded.
2. **Review.** Each contestant gets a fresh two-commit git repository (`base` and `pr`) with no remote, no history, and no GitHub credentials. It follows [`skills/code-review/SKILL.md`](skills/code-review/SKILL.md) and writes `index.md`. Only numbered **Issues** are scored; rare cases and recommendations are counted separately.
3. **Inspect.** A separate inspector model reads the contestant's full thread — every message and tool call — alongside deterministic leak flags, and assigns `clean`, `suspicious`, or `cheated` with evidence. Any `cheated` run is excluded from clustering, judging, and scoring.
4. **Cluster.** Findings from every scored run on a pull request are anonymized (contestant names and trial IDs removed) and grouped into distinct problems (same root cause, same code location) with read-only access to the frozen repo. Every merged finding's anonymized write-up is preserved on the cluster so judges evaluate all evidence without seeing who wrote what.
5. **Judge.** Benchmark `v1` pins a static two-judge frontier council (`claude-opus-5-5` at `xhigh` + `gemini-4-neon` at `xhigh`). Each judge gets its own isolated copy of the repository and all anonymized reports per cluster. Following [`skills/adversarial-check/SKILL.md`](skills/adversarial-check/SKILL.md), it tries to prove each problem wrong and votes `fix`, `later`, `reject`, or `unsure`. Judge runs are also checked for leaving the workspace, and every batch records wall time, token breakdown, and cost into `results/<pr>/judging.json`. A verdict requires strictly more than half the council (2/2 unanimity in `v1`); any split becomes `unsure`.
6. **Score.** Writes [`results/site.json`](results/site.json) (rendered by the web app), [`results/telemetry.json`](results/telemetry.json) (typed JSON ledger of every review, inspection, cluster, and judge run), [`results/history.json`](results/history.json), and [`results/report.md`](results/report.md).

## Scoring

- **Precision:** of the decided Issues a contestant reported (excluding split `unsure` verdicts), the share the council confirmed as `fix`. A contestant that never raises a false alarm scores 100%.
- **Recall:** of all problems the council confirmed on a pull request — found by *any* contestant in *any* run — the share this contestant found. This prevents a model from gaming precision by reporting nothing or one trivial issue.
- **F1:** precision and recall combined. The leaderboard ranks by F1.
- **Efficiency:** every review and judge run tracks runtime, full token counts (input, output, thinking, cache), and cost (CLI-reported or token-estimated), rendered as Score vs. Time, Tokens, and Cost Pareto frontier charts.

| Verdict | Meaning | Counted in score |
| --- | --- | --- |
| `fix` | Confirmed real problem worth fixing in this change | Numerator of precision & recall |
| `later` | True observation, but not worth blocking or fixing in this change | Reported separately (lowers precision, not a confirmed `fix`) |
| `reject` | Disproved by the council or contradicts the codebase | Reported separately (lowers precision) |
| `unsure` | Cannot be proven from the repo alone, or judges split | Reported separately (excluded from precision denominator) |

Counts are summed across pull requests and trials, with 95% bootstrap confidence intervals over pull requests once at least two changes are scored.

> **Recall is relative, not absolute.** A bug no contestant ever finds is invisible. Adding a stronger contestant can surface new confirmed problems and lower everyone else's recall, so compare scores only within a single published report.

## Running it

Requires `bun`, `git`, an authenticated `gh` (only for `add`), and the `claude`, `agy`, `codex`, and `opencode` CLIs signed in for the models configured in [`src/server/shared/config/benchmark.ts`](src/server/shared/config/benchmark.ts).

```bash
bun install
bun run sandbox:build                    # optional: build Docker sandbox image for claude, codex, and opencode
bun run eval doctor                      # check sandbox mode and what each CLI can reach from inside a run
bun run eval add <owner/repo> <number>   # pin a pull request before its first review
bun run eval run                         # review, inspect, cluster, judge, and score
bun run eval score                       # rebuild site.json, telemetry.json, history.json, and report.md
```

Set `EVAL_SANDBOX=hybrid` (default), `docker`, or `host`. In `hybrid` mode, Linux-capable CLIs (`claude`, `codex`, `opencode`) run inside Docker with a host allowlist egress proxy whenever the `code-review-eval-sandbox:v1` image and container credentials (`ANTHROPIC_API_KEY` / `CLAUDE_CODE_OAUTH_TOKEN`, `OPENAI_API_KEY` or `~/.codex/auth.json`, `~/.local/share/opencode/auth.json`) are available, while macOS-only `agy` uses its built-in host sandbox.

`run` accepts `--pr <id>`, `--contestant <slug>` (both repeatable), and `--trials <n>`. It skips reviews, inspections, and verdicts that already exist on disk, so an interrupted run can resume cleanly. To redo a review, delete its folder under `results/<change>/runs/`.

### Web app

```bash
bun run dev        # http://localhost:3000 — local mode with the Bench UI
bun run dev:mock   # http://localhost:3300 — the same screens on demo data, no backend
```

- **Results** (`/`, `/changes/<id>`) is the public site: leaderboard, score history, council agreement matrix, and every problem with each judge's vote and evidence. It renders statically from the committed `results/site.json`, so deploying to Vercel publishes whatever was last scored and committed. Nothing runs on Vercel.
- **Bench** (`/bench`) is available only locally (`EVAL_LOCAL=1`, set by `bun run dev`). Pick pull requests and contestants, launch a run, and watch tasks finish — one review at a time per CLI, in parallel across CLIs. Finished runs show the written review, the inspector's verdict, and the full agent thread.

A run started from `/bench` and one started with `bun run eval run` share the same job runner: both appear on the bench, and only one job can run at a time.

### Refreshing README results

When new benchmark data is scored, use the [`update-readme-results`](.agents/skills/update-readme-results/SKILL.md) skill — or run its capture script directly — to rebuild the public site, capture 2x Retina dark and light screenshots into `docs/screenshots/`, inspect them, and refresh the `Latest results` section above:

```bash
bun .agents/skills/update-readme-results/scripts/capture.ts
```

## Isolation & integrity

What a contestant or judge can reach determines whether a score means anything — read this before trusting any number. `bun run eval doctor` probes each CLI from inside a run to test network access, reading this repository, and writing outside the workspace.

| CLI | Shell: network | Shell: this machine's projects | Shell: writing outside the run | File-reading tool: this machine's projects |
| --- | --- | --- | --- | --- |
| Claude Code | blocked | blocked | blocked | blocked |
| Antigravity | blocked | blocked | blocked | blocked |
| Codex | blocked | open | blocked | has none |
| opencode | open | open | open | open |

The last column is what the model reported after trying, so treat it as a self-report rather than an OS-level guarantee. Antigravity's sandbox covers only its shell: its file-reading tool could read private files until the harness configured `allowNonWorkspaceAccess: false` and denied `read_file` on private paths, and its other search tools are not proven blocked.

- **Ephemeral two-commit repository.** Built fresh in the system temp directory (outside `$HOME`) with synthetic author/timestamp metadata, no remote, no other refs, and stripped GitHub/git config environment variables.
- **Two-stage transcript audit.** Deterministic pattern checks flag network commands, web tools, or `$HOME` paths. The inspector then reads the full thread and decides — it can clear false flags and catch subtler leaks. Uninspected flagged runs stay out of the score, and judge runs that trigger workspace flags fail immediately.
- **Pinned skills.** `skills/` holds frozen copies of both benchmark skills, and every run records the SHA-256 hash prefix of the skill it used.

## What can still go wrong

- **Judges are relatives of contestants.** A council model may still favor its own provider's style even without names. Check the council confirm-rate matrix on the site, and calibrate against a hand-labeled sample before making strong claims.
- **Council consensus is not ground truth.** Three models agreeing does not guarantee correctness. Watch the unanimous agreement rate — a low rate means the verdicts are noisy.
- **The inspector is a model too.** It reads a clipped thread (long tool outputs are truncated) and cannot detect what a model already memorized during training.
- **Training data contamination.** Public repositories may appear in a model's pretraining corpus after a pull request merges. Prefer pull requests newer than the newest contestant's training cutoff.
- **Scores measure the model and CLI together.** Each CLI supplies different tools, system prompts, and sandboxes; the score applies to the pair.
- **User-level instructions may leak in.** Claude Code runs with `--setting-sources local` (without the machine's skills and plugins), and Codex runs with `--ignore-user-config --ignore-rules`, but global instruction isolation is not independently verified across every CLI version.
- **Clustering can err.** Merging two distinct bugs hides one; splitting one bug into two double-counts it in recall.
- **Small samples have wide intervals.** With only a handful of pull requests, read the 95% confidence interval rather than the point estimate.
- **Pinning relies on commit timestamps.** Rebased or force-pushed branches can have commit dates that do not reflect push time. `eval add` prints how many commits it kept — verify it matches the pull request's actual pre-review history.

## Project layout

```text
src/domain/       pure rules: review parsing, verdicts, scoring, transcript audit
src/contracts/    zod schemas for HTTP and results/site.json, plus mappers
src/server/       modules (dataset, reviews, judging, results, bench) with services,
                  repositories, and gateways; server.ts wires them, production.ts builds real ones
src/client/       React web app: screens, Zustand services, repositories
src/app/          Next.js routes: one screen or one controller each
src/cli/main.ts   CLI over the same server
skills/           the two pinned benchmark skills every run uses
.agents/skills/   workspace agent skills (e.g. update-readme-results)
dataset/prs.json  pinned pull requests
results/          per-change runs, clusters.json, votes.json; site.json, history.json, report.md
public/brand/     wordmark, mark, favicon tiles, and provider logos
docs/screenshots/ high-resolution dark and light screenshots embedded in this README
```
