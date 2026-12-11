---
name: update-readme-results
description: >-
  Inspect the latest real benchmark results in results/site.json, capture
  high-resolution dark and light screenshots of the live public results UI,
  visually verify them, and update the Results section of README.md. Use after
  running `bun run eval run` or `bun run eval score`, or whenever asked to
  refresh README results and screenshots.
---

# Update README Results

Refresh the live benchmark snapshot and high-resolution UI screenshots in `README.md` from the real published data in `results/site.json`.

## Rules

- Always render the real `results/site.json` in public mode (`EVAL_LOCAL` and `EVAL_MOCK` unset). Never capture `dev:mock` demo data or the local-only `Bench` nav tab.
- Never modify `skills/code-review/` or `skills/adversarial-check/` while running this skill.
- Visually inspect every generated PNG before editing `README.md`.

## Workflow

### 1. Inspect the actual results

1. Read `results/site.json` and `results/report.md`.
2. Check `git status` and `results/` to see if new runs, clusters, or votes exist that have not been scored yet. If `results/site.json` is missing or stale relative to `results/<pr>/`, run:
   ```bash
   bun run eval score
   ```
3. Review the real numbers in `results/site.json`:
   - Total frozen pull requests (`changes.length`), total review runs, ranked contestants (`scores.length`), distinct judged problems (`problems`), council unanimous rate (`unanimous`), and `generatedAt`.
   - Which pull request in `changes` is the strongest showcase for the detail screenshot (prefer the PR with the most judged problems and a mix of confirmed/rejected or split council verdicts so readers see real adversarial judging in action).
4. If `results/site.json` has zero scored runs and zero changes, stop and report that there are no results to screenshot yet.

### 2. Capture high-resolution dark and light screenshots

Run the bundled capture script from the repository root:

```bash
bun .agents/skills/update-readme-results/scripts/capture.ts
```

What the script does:
- Rebuilds the Next.js production app (`bun run build`) with `EVAL_LOCAL` and `EVAL_MOCK` unset so static routes match the latest `results/site.json` without dev badges or the `Bench` tab.
- Starts an ephemeral `next start` server on a free loopback port (safe to run even if `bun run dev` is already listening on port 3000) and stops it automatically on exit.
- Drives headless Chrome/Chromium via Chrome DevTools Protocol at `1280px` CSS width and `2x` Retina scale (`2560px` wide PNGs) in both **Barro Slate** (`dark`) and **Barro Kaolin** (`light`) themes.
- Waits for Google Fonts, provider logos, and Recharts SVGs to finish rendering, then clips cleanly to DOM section and card boundaries so cards are never cut in half.
- Writes deterministic filenames to `docs/screenshots/`:
  - `hero-dark.png` and `hero-light.png`: the first image of the README. The leaderboard with **Best effort per model** chosen in its effort filter, so one row per model, clipped at the end of the table.
  - `leaderboard-dark.png` and `leaderboard-light.png`: every contestant at every effort.
  - `council-dark.png` and `council-light.png`
  - `change-dark.png` and `change-light.png`
- Prints a JSON manifest with live summary stats, the selected featured pull request, and exact pixel dimensions.

Optional flags:
- `--change <id>` — pick a specific pull request for the detail shot (default: auto-selects the change with the most judged problems).
- `--shots hero,leaderboard,council,change` — choose a subset of shots. `effort` (the score by effort chart) is also available, and is not captured by default because the README does not use it.
- `--width <1280>` and `--scale <2>` — adjust logical viewport width or DPR (keep `--scale 2` or higher for high-res README images).
- `--skip-build` — reuse the existing `.next` production build when re-running just to pick a different `--change` after `bun run build` has already run for the current `results/site.json`.
- `CHROME_PATH=/path/to/chrome` — override browser binary discovery. The script prefers the installed Google Chrome over Playwright's Chromium, which on some machines cannot load a page from `127.0.0.1`. If it fails with `Timed out waiting for CDP event Page.loadEventFired`, the browser it picked has that problem: point `CHROME_PATH` at another one.

### 3. Visually inspect every screenshot

Open every captured PNG in `docs/screenshots/` (both dark and light variants) and verify:
- The data matches `results/site.json` (correct counts, models, date, and scores — not stale and not mock data).
- The top bar shows only the `>code review eval` wordmark, `Results`, the three palette dots with Barro's selected, and the theme button (`Moon` on dark, `Sun` on light) with no `Bench` tab and no Next.js dev indicator.
- Fonts (`Chakra Petch`, `IBM Plex Sans`, `JetBrains Mono`), provider icons, badges, and the Recharts score-history chart rendered cleanly with no blank SVGs or broken layouts.
- No table columns are clipped off-screen and no cards or next-section headings peek into the bottom edge.

If a different pull request showcases the benchmark better, re-run with `--change <id> --skip-build` and re-inspect `change-dark.png` and `change-light.png`.

### 4. Update `README.md`

Every number in `README.md` comes from `results/site.json`. The images are replaced by the capture, so the work here is the text.

1. Keep the hero inside `<!-- results:hero:start -->` … `<!-- results:hero:end -->` centered at `width="900"` using GitHub's `#gh-dark-mode-only` and `#gh-light-mode-only` suffixes (never `<picture media="(prefers-color-scheme: ...)">`, which ignores GitHub's manual theme toggle when the OS theme differs). Correct the model count in its `alt` text:
   ```html
   <p align="center">
     <img src="docs/screenshots/hero-dark.png#gh-dark-mode-only" alt="..." width="900">
     <img src="docs/screenshots/hero-light.png#gh-light-mode-only" alt="..." width="900">
   </p>
   ```
2. Inside `<!-- results:start -->` … `<!-- results:end -->`:
   - Update the summary line (`changes`, contestants and models, `problems`, formatted date of `generatedAt`) and keep the link to `results/report.md`.
   - Rewrite the paragraph about the pull requests and every number in the four takeaways. Keep them to what the data shows, each in two or three sentences, and drop one that stopped being true.
   - Rebuild the table inside the first `<details>` so it has the same rows as the hero image: the best F1 of each model, and the lower effort on a tie.
   - Keep the full leaderboard and the pull request page inside their `<details>` blocks. Update the caption and `alt` text of the pull request page to match `featuredChange` from the manifest. If `featuredChange` has zero problems, remove that block and delete `docs/screenshots/change-*.png`.
3. Re-read `## Known flaws` and correct every figure the new data changed: the sample (pull requests, runs per contestant, points of recall per finding), the judges (confirm rates, how the splits fall), the sandbox the published runs used, and the isolation table if `bun run eval doctor` now prints something else. The council screenshot lives under **The judges**; if `council` is empty, remove it and delete `docs/screenshots/council-*.png`.
4. Keep the note under the intro and `## What comes next` honest for the dataset: correct the counts in the note, remove a flaw that no longer applies, and remove an item from **What comes next** once it is done.
5. `docs/diagrams/how-a-run-works-dark.svg` and `-light.svg` are drawn by hand and differ only in their colors. Change both, in the same way, only when the pipeline or a role in `src/server/shared/config/benchmark.ts` changes.

### 5. Validate

- Confirm every image path referenced in `README.md` exists under `docs/screenshots/` or `docs/diagrams/`.
- Run `git status` and review `git diff README.md` to confirm only the intended screenshots, `README.md`, and (if re-scored) `results/` files changed.
