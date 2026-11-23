# AGENTS.md

Code review eval scores how well a model reviews a real pull request. One Next.js app, laid out like the-chatbot-v2 and favo-cli: `src/domain` and `src/contracts` are pure and shared by both sides, `src/server` is the backend, `src/client` is the React web app, `src/app` only maps URLs to a screen or a controller, and `src/cli/main.ts` is the command line over the same server.

## Commands

Use `bun` as the package manager.

- `bun run eval <command>` runs the benchmark from the terminal: `add`, `run`, `score`, `doctor`. `bun run eval` alone prints the usage.
- `bun run dev` starts the web app in local mode (`EVAL_LOCAL=1`), where the bench can start runs on this machine.
- `bun run dev:mock` runs the web app on demo data, with no backend.
- `bun run build` builds the public site from the committed `results/site.json`. Vercel runs this.
- `bun run lint` is `biome ci .`; `bun run lint:fix` applies fixes.
- `bun run typecheck` runs `tsc --noEmit`.
- `bun test` runs every test. No test starts a real agent, the network or GitHub.

## Working agreements

- `src/domain` is pure: no I/O, no framework, no environment. It imports only `zod` and `~/domain/*`.
- `src/contracts` holds the zod shapes of everything that crosses HTTP or is committed as `results/site.json`, and the mappers that build them.
- Every external thing on the server goes through a gateway with a test double beside it: the agent CLIs (`agent-runner`), the frozen repository (`workspace`), GitHub (`pull-request-source`) and the detached job process (`job-launcher`). Only `src/server/production.ts` reads the environment and builds the real ones.
- Services hold the rules, repositories hold the files under `results/`, `dataset/` and `.cache/`, controllers only parse, call one service and map. A service never imports `node:*`.
- A server module imports only lower ones: `dataset`, `reviews`, `judging`, `results`, `bench`. `bench` owns the pipeline and the jobs.
- On the client, views call Zustand services, services call repositories. Everything under an `app/` folder knows nothing about React or Next.
- A page in `src/app` renders one screen. A route under `src/app/api` re-exports one controller.
- No comments in production code. No `../`. No barrels. No TS `enum`. `undefined`, never `null`.
- `tests/architecture.test.ts` enforces the structural rules above. Change it together with the rule.

## What must stay true for the score to mean anything

- A contestant or a judge never sees the real pull request: only the two-commit repository `GitWorkspaceGateway` builds.
- Judges never learn who wrote a finding. Model and effort live in `run.json`, not in what a judge reads.
- `skills/` holds the two skills every run uses. Changing one changes the benchmark: old and new scores stop being comparable.
- Changing the council in `src/server/shared/config/benchmark.ts` does the same.
- After changing a harness flag or upgrading an agent CLI, run `bun run eval doctor` and read what it prints.

## Completion gate

`bun run lint`, `bun run typecheck`, `bun test` and `bun run build` must pass before you say something works. Running real agents is a separate check and is reported separately.

## Git

Commits follow Conventional Commits. `results/` and `dataset/` are committed on purpose: they are the published data. Transcripts and threads stay local (`.gitignore`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
