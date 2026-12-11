<p align="center">
  <img src="public/brand/logo-dark.svg#gh-dark-mode-only" alt="Code review eval" width="560">
  <img src="public/brand/logo-light.svg#gh-light-mode-only" alt="Code review eval" width="560">
</p>

<h3 align="center">A code review benchmark on real pull requests.<br>How many reported issues are real, and how many real issues a model actually finds.</h3>

<p align="center">
  <a href="results/report.md"><img src="https://img.shields.io/badge/benchmark-v1-B64D3F?labelColor=0B0E11" alt="Benchmark v1"></a>
  <img src="https://img.shields.io/badge/Claude%20%C2%B7%20Codex%20%C2%B7%20Antigravity%20%C2%B7%20opencode-E6EAEF?labelColor=0B0E11" alt="Claude, Codex, Antigravity, and opencode">
  <img src="https://img.shields.io/badge/Bun%20%C2%B7%20Next.js%20%C2%B7%20Docker-E6EAEF?labelColor=0B0E11" alt="Bun, Next.js, and Docker">
</p>

<p align="center">
  <a href="#results">Results</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#scoring">Scoring</a> ·
  <a href="#known-flaws">Known flaws</a> ·
  <a href="#what-comes-next">What comes next</a> ·
  <a href="#run-it-yourself">Run it yourself</a>
</p>

<!-- results:hero:start -->
<p align="center">
  <img src="docs/screenshots/hero-dark.png#gh-dark-mode-only" alt="Code review eval leaderboard in the dark theme: the best effort of each of the 11 models, ranked by F1, with precision, recall and a bar of what the judges decided about every issue it raised" width="900">
  <img src="docs/screenshots/hero-light.png#gh-light-mode-only" alt="Code review eval leaderboard in the light theme: the best effort of each of the 11 models, ranked by F1, with precision, recall and a bar of what the judges decided about every issue it raised" width="900">
</p>
<!-- results:hero:end -->

`code-review-eval` asks AI models to review a real pull request, frozen as it stood before anyone reviewed it, and then checks every problem they report. It answers two questions about each model: how much of its review is real, and how many of the real problems it found.

A contestant is one model at one effort level (how hard it is allowed to think), inside its own agent CLI: Claude Code, Codex, Antigravity or opencode.

> [!IMPORTANT]
> **Read the scores with their limits.** `v1` has one pull request, one run per contestant, and two judges that are also contestants. [Known flaws](#known-flaws) says what that does to each number, and [What comes next](#what-comes-next) what will fix it.

## Results

<!-- results:start -->
**Benchmark `v1` · 1 pull request · 24 contestants (11 models at different efforts) · 23 distinct problems · updated December 11, 2026** · [Full report](results/report.md)

The pull request is [irwinarruda/favo-cli#33](https://github.com/irwinarruda/favo-cli/pull/33): background updates for every provider CLI in a TypeScript terminal app, +816 −169 lines. The 24 reviews reported 23 distinct problems. Two judge models confirmed 9, split on 9, called 4 true but not for this change, and rejected 1.

The image above keeps the best effort of each model. Precision is the share of a contestant's issues that were confirmed. Recall is the share of the 9 confirmed problems it found.

- **Nobody found everything.** The best recall is 78%, 7 of the 9 confirmed problems. `gpt-6.2-sol`, `gpt-6.2-astra` and `gemini-4-neon` reached it.
- **Two styles of reviewer.** Fable, Opus and Sonnet raised 4 to 6 issues and had every one confirmed, Sonnet at medium aside. GPT at every effort, and Gemini Neon at high and xhigh, raised 8 to 14, found at most one more real problem, and had 50% to 75% confirmed. That gap may come from [the judges](#the-judges) and not from the models.
- **More effort did not buy a better review.** Opus scored 80% F1 at high and 62% at xhigh. `gpt-6.2-sol` peaked at medium and Gemini Neon at high.
- **The same score cost very different amounts.** Fable at xhigh ($27.23) and Opus at high ($6.29) tied at 80% F1. `gpt-6.2-sol` at medium reached 74% for about $0.65, in under 5 minutes.

<details>
<summary>The same results as a table</summary>

| Model | CLI | Best effort (of those run) | F1 | Precision | Recall | Issues raised | Confirmed | Minutes | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `claude-fable-5-2` | Claude Code | xhigh (high, xhigh) | 80% | 100% | 67% | 6 | 6 | 24.9 | $27.23 |
| `claude-opus-5-5` | Claude Code | high (medium, high, xhigh) | 80% | 100% | 67% | 6 | 6 | 9.4 | $6.29 |
| `glm-5.3` | opencode | max (max) | 75% | 86% | 67% | 7 | 6 | 20.2 | plan |
| `gpt-6.2-sol` | Codex | medium (low to xhigh) | 74% | 70% | 78% | 10 | 7 | 4.9 | $0.65 est. |
| `claude-sonnet-5-5` | Claude Code | high (medium, high, xhigh) | 71% | 100% | 56% | 5 | 5 | 4.2 | $1.78 |
| `glm-5.4` | opencode | max (max) | 71% | 100% | 56% | 5 | 5 | 30.9 | plan |
| `gemini-4-neon` | Antigravity | high (medium, high, xhigh) | 67% | 58% | 78% | 12 | 7 | 13.7 | $1.55 est. |
| `gemini-4-argon` | Antigravity | high (high) | 63% | 71% | 56% | 7 | 5 | 14.2 | $0.79 est. |
| `gpt-6.2-astra` | Codex | high (high) | 61% | 50% | 78% | 14 | 7 | 4.9 | $2.51 est. |
| `claude-haiku-5-5` | Claude Code | high (medium, high, xhigh) | 47% | 50% | 44% | 8 | 4 | 8.5 | $0.73 |
| `glm-5.3-flash` | opencode | high (high, max) | 43% | 60% | 33% | 5 | 3 | 17.8 | plan |

`est.` is estimated from tokens at API list prices. `plan` is a subscription that reports no cost per run.

</details>

<details>
<summary>All 24 contestants, at every effort</summary>

<p align="center">
  <img src="docs/screenshots/leaderboard-dark.png#gh-dark-mode-only" alt="The full leaderboard in the dark theme: 24 contestants ranked by F1" width="900">
  <img src="docs/screenshots/leaderboard-light.png#gh-light-mode-only" alt="The full leaderboard in the light theme: 24 contestants ranked by F1" width="900">
</p>

</details>

<details>
<summary>One judged problem, with the evidence each judge gave</summary>

<p align="center">
  <img src="docs/screenshots/change-dark.png#gh-dark-mode-only" alt="Pull request page in the dark theme: a confirmed high severity problem, the seventeen contestants that found it, and the evidence each judge gave" width="760">
  <img src="docs/screenshots/change-light.png#gh-light-mode-only" alt="Pull request page in the light theme: a confirmed high severity problem, the seventeen contestants that found it, and the evidence each judge gave" width="760">
</p>

</details>
<!-- results:end -->

## How it works

<p align="center">
  <img src="docs/diagrams/how-a-run-works-dark.svg#gh-dark-mode-only" alt="How a run works, in six steps. Pin: a pull request is frozen as it stood before its first review. Review: every model and effort reviews that copy alone and writes numbered issues. Inspect: a model reads each transcript, and suspicious, cheated or crashed runs are voided. Cluster: names are removed and the same problem becomes one entry. Judge: two models each try to prove every problem wrong and vote, and a verdict needs both. Score: precision, recall and F1." width="880">
  <img src="docs/diagrams/how-a-run-works-light.svg#gh-light-mode-only" alt="How a run works, in six steps. Pin: a pull request is frozen as it stood before its first review. Review: every model and effort reviews that copy alone and writes numbered issues. Inspect: a model reads each transcript, and suspicious, cheated or crashed runs are voided. Cluster: names are removed and the same problem becomes one entry. Judge: two models each try to prove every problem wrong and vote, and a verdict needs both. Score: precision, recall and F1." width="880">
</p>

Every contestant follows the same pinned [review skill](skills/code-review/SKILL.md), and every judge the same pinned [adversarial-check skill](skills/adversarial-check/SKILL.md). Each run records the hash of the skill it used. Models, efforts and the judges are set in [`benchmark.ts`](src/server/shared/config/benchmark.ts).

## Scoring

Only the numbered Issues of a review are scored. Its rare cases and recommendations are not.

- **Precision:** confirmed issues ÷ every issue the contestant raised. Disputed, `later`, rejected and repeated issues all count against it.
- **Recall:** confirmed problems the contestant found ÷ every problem confirmed on the pull request, whoever found it.
- **F1:** the two combined. The leaderboard ranks by it.

| Verdict | Meaning | Effect on the score |
| --- | --- | --- |
| `fix` | A real problem, worth fixing in this change | Counts for precision and recall |
| `later` | True, but not for this change | Lowers precision |
| `reject` | Disproved | Lowers precision |
| disputed | The judges split, or neither could prove it | Lowers precision, left out of recall |

An example: `gemini-4-neon` at high raised 12 issues. The judges confirmed 7 and split on 5, and there were 9 confirmed problems to find. Precision is 7 ÷ 12 = 58%, recall is 7 ÷ 9 = 78%, and F1 is 67%.

## Known flaws

### The sample

- **One pull request, one run each.** A single TypeScript change, from the author's own repository, reviewed once per contestant by models that are not deterministic. There are no confidence intervals, and nothing here speaks for other languages or sizes of change.
- **One finding is 11 points of recall.** With 9 confirmed problems, rows a few points apart are tied, and the leaderboard still numbers them 1, 2, 3.
- **The effort grid has holes.** Not every model ran at every effort, and a model that hit its plan's limit is missing, not scored low.

### The judges

<p align="center">
  <img src="docs/screenshots/council-dark.png#gh-dark-mode-only" alt="Council panel in the dark theme: how the two judges voted together on 23 problems, and how often each judge confirmed the findings of each contestant" width="760">
  <img src="docs/screenshots/council-light.png#gh-light-mode-only" alt="Council panel in the light theme: how the two judges voted together on 23 problems, and how often each judge confirmed the findings of each contestant" width="760">
</p>

- **Both judges also compete,** and three of the four support roles are Claude: one judge, the inspector and the clusterer. Names are hidden, but a model can still prefer its own taste. The Gemini judge confirmed 91% and 92% of the findings of Gemini Neon at xhigh and high, where the Opus judge confirmed 55% and 58%.
- **With two judges, Opus is the gatekeeper.** A verdict needs both. Gemini voted `fix` on 74% of the problems and Opus on 39%. Every Opus `fix` was also a Gemini `fix`, and 8 of the 9 splits are Opus saying `later` and Gemini saying `fix`. So the 100% precision of the Claude models can be real, or it can be Opus recognising its own family's threshold. Telling which takes a third judge from another lab, or problems labeled by people.
- **Agreement is not truth.** Nobody checked the 23 problems by hand. A bug that no contestant reported does not exist for this benchmark, so a stronger contestant can lower everyone else's recall. Clustering can also merge two bugs into one or split one in two.

### The isolation

- **All 24 published runs ran on the author's laptop, outside Docker.** There is no virtual machine. A Docker sandbox exists, but its image was not built for these runs, so each one relied on its CLI's own sandbox and on its transcript being read afterwards.
- **The CLIs are not equally sealed.** This is what each could reach in that mode, as `bun run eval doctor` probes it from inside a run:

  | CLI | Shell: network | Shell: this machine's projects | Shell: writing outside the run | File tool: this machine's projects |
  | --- | --- | --- | --- | --- |
  | Claude Code | blocked | blocked | blocked | blocked |
  | Antigravity | blocked | blocked | blocked | blocked |
  | Codex | blocked | open | blocked | has none |
  | opencode | open | open | open | open |

  The last column is what the model reported after trying, not a guarantee from the operating system.
- **The inspector is a model too.** It reads a clipped transcript, and it cannot see what a model memorized in training. A public pull request can enter training data after it merges.

### The measurements

- **A score is the model, its CLI and the prompt together.** Each CLI brings its own tools and system prompt, and every contestant follows one review skill, written by the author.
- **Cost is not like for like.** Claude Code reports what a run cost. Codex and Antigravity are estimated from tokens at API list prices. The GLM subscription reports $0.00.
- **Time is wall clock on one laptop,** on subscription accounts, with several CLIs running at once.

## What comes next

`v1` is one pull request deep. These are the changes that make its scores firmer, in the order they matter:

- **A third judge, from another lab.** It breaks ties, and it separates what the Claude models do well from what the Opus judge prefers. A new council makes this `v2`, because its scores stop being comparable with `v1`.
- **More pull requests,** at least five, from more than one repository and language. Confidence intervals start to exist with the second one.
- **Three runs per contestant,** so that one lucky or unlucky run stops moving a row.
- **Every run inside the Docker sandbox,** so that all the CLIs are sealed the same way.
- **A sample of problems checked by hand,** to measure the judges themselves.

## Run it yourself

You need `bun`, `git`, an authenticated `gh` (only for `add`), and the `claude`, `agy`, `codex` and `opencode` CLIs signed in for the models in [`benchmark.ts`](src/server/shared/config/benchmark.ts).

```bash
bun install
bun run eval doctor                      # what each CLI can reach from inside a run
bun run eval add <owner/repo> <number>   # pin a pull request before its first review
bun run eval run                         # review, inspect, cluster, judge and score
bun run eval score                       # rebuild the published results from what is on disk
```

```bash
bun run dev        # http://localhost:3000, the results plus a Bench page that starts runs
bun run dev:mock   # http://localhost:3300, the same screens on demo data
```

The results site is static: it renders the committed [`results/site.json`](results/site.json), and nothing runs where it is deployed. `bun run eval` alone prints every command and flag.

<details>
<summary>Sandbox modes, other accounts and resuming a run</summary>

- **Sandbox.** `EVAL_SANDBOX` is `hybrid` (default), `docker` or `host`. In `hybrid`, `claude`, `codex` and `opencode` run in Docker behind an allowlist proxy when the image (`bun run sandbox:build`) and their credentials exist, and on the host otherwise. `agy` only runs on macOS and always uses its own sandbox.
- **Another account.** Start any command with the CLI's own account variable, `CLAUDE_CONFIG_DIR=<folder>` or `CODEX_HOME=<folder>`. The benchmark reads the same variables to keep that account's past sessions away from a contestant.
- **Resuming.** `run` skips every review, inspection and verdict already on disk. `--mode review` and `--mode judge` run one half, so you can wait for a quota to reset between them, and `--retry-failed` runs crashed or rate-limited reviews again.

</details>

The images and numbers in this README come from [`results/site.json`](results/site.json). The [`update-readme-results`](.agents/skills/update-readme-results/SKILL.md) skill captures them again after a new score.

## More from Irwin

- [favo](https://github.com/irwinarruda/favo-cli): every AI subscription you have, on every computer you own.
- [The Chatbot](https://github.com/irwinarruda/the-chatbot-v2): a personal AI assistant on WhatsApp and the web.
- [Barro theme](https://github.com/irwinarruda/barro-theme): clay on slate, and the brick in this logo.
- [Favo theme](https://github.com/irwinarruda/favo-theme): a warm theme with the contrast to read code all day.
- [Lila theme](https://github.com/irwinarruda/lila-theme): lilac on quiet grays.
- [irwin-ui](https://github.com/irwinarruda/irwin-ui): the design system this app follows, with the rules for color, type and the marks.

## License

[MIT](LICENSE)
