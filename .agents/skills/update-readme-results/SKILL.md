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
  - `leaderboard-dark.png` and `leaderboard-light.png`
  - `effort-dark.png` and `effort-light.png` (captured automatically once at least one model has scores across multiple effort levels)
  - `council-dark.png` and `council-light.png`
  - `change-dark.png` and `change-light.png`
- Prints a JSON manifest with live summary stats, the selected featured pull request, and exact pixel dimensions.

Optional flags:
- `--change <id>` — pick a specific pull request for the detail shot (default: auto-selects the change with the most judged problems).
- `--shots leaderboard,effort,council,change` — choose a subset of shots.
- `--width <1280>` and `--scale <2>` — adjust logical viewport width or DPR (keep `--scale 2` or higher for high-res README images).
- `--skip-build` — reuse the existing `.next` production build when re-running just to pick a different `--change` after `bun run build` has already run for the current `results/site.json`.
- `CHROME_PATH=/path/to/chrome` — override browser binary discovery if Chrome/Chromium lives in a non-standard location.

### 3. Visually inspect every screenshot

Open every captured PNG in `docs/screenshots/` (both dark and light variants) and verify:
- The data matches `results/site.json` (correct counts, models, date, and scores — not stale and not mock data).
- The top bar shows only the `>code review eval` wordmark, `Results`, the three palette dots with Barro's selected, and the theme button (`Moon` on dark, `Sun` on light) with no `Bench` tab and no Next.js dev indicator.
- Fonts (`Chakra Petch`, `IBM Plex Sans`, `JetBrains Mono`), provider icons, badges, and the Recharts score-history chart rendered cleanly with no blank SVGs or broken layouts.
- No table columns are clipped off-screen and no cards or next-section headings peek into the bottom edge.

If a different pull request showcases the benchmark better, re-run with `--change <id> --skip-build` and re-inspect `change-dark.png` and `change-light.png`.

### 4. Update `README.md`

Edit only the blocks between `<!-- results:hero:start -->` / `<!-- results:hero:end -->` and `<!-- results:start -->` / `<!-- results:end -->` in `README.md`:

1. Keep the hero leaderboard inside `<!-- results:hero:start -->` … `<!-- results:hero:end -->` centered at `width="900"` using GitHub's `#gh-dark-mode-only` and `#gh-light-mode-only` suffixes (never `<picture media="(prefers-color-scheme: ...)">`, which ignores GitHub's manual theme toggle when the OS theme differs):
   ```html
   <p align="center">
     <img src="docs/screenshots/leaderboard-dark.png#gh-dark-mode-only" alt="Code review eval leaderboard and score history in Barro Slate, the dark theme" width="900">
     <img src="docs/screenshots/leaderboard-light.png#gh-light-mode-only" alt="Code review eval leaderboard and score history in Barro Kaolin, the light theme" width="900">
   </p>
   ```
2. Inside `<!-- results:start -->` … `<!-- results:end -->`, update the summary line with exact numbers from the JSON manifest (`changes`, `runs`, `problems`, `unanimous`, and formatted date of `generatedAt`) and keep the link to `results/report.md`.
3. Keep or remove the `> [!NOTE]` small-sample callout honestly based on the real dataset size:
   - Keep a short caveat while there are fewer than 5 pull requests or mostly single-trial runs.
   - Remove the early-preview caveat once the benchmark spans a meaningful multi-PR sample.
4. Keep every secondary screenshot (`effort`, `council`, `change`) centered at `width="760"` using `#gh-dark-mode-only` and `#gh-light-mode-only` suffixes with accurate, descriptive `alt` text.
5. Update the featured pull request caption, link, and `alt` text to match `featuredChange` from the manifest (repo, PR number, problem count, confirmed/rejected breakdown). If `featuredChange` has zero problems, omit the change screenshot block and delete any stale `docs/screenshots/change-*.png`.
6. If `effort-dark.png` and `effort-light.png` were captured (and are not already inside `leaderboard-*.png`), add a `### Score by effort` centered image block at `width="760"`. Otherwise leave it out and delete any stale `docs/screenshots/effort-*.png`.
7. If `council` is empty, omit the council screenshot block and delete any stale `docs/screenshots/council-*.png`.

### 5. Validate

- Confirm every image path referenced in `README.md` exists under `docs/screenshots/`.
- Run `git status` and review `git diff README.md` to confirm only the intended screenshots, `README.md`, and (if re-scored) `results/` files changed.
