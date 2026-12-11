import type {
  BenchRunDTO,
  ContestantDTO,
  JobDTO,
  ModelDTO,
  PullRequestDTO,
  StepDTO,
  TaskDTO,
} from '~/contracts/http/bench/bench';
import type {
  ChangeDTO,
  ChangeRunDTO,
  HistoryEntryDTO,
  ProblemDTO,
  ScoreDTO,
  SiteResponseDTO,
} from '~/contracts/http/results/site';
import { JobMode, Stage, TaskStatus, taskKey } from '~/domain/bench/job';
import { Verdict } from '~/domain/judging/verdict';
import { agentSlug, contestantsOf, Harness, type ModelOption } from '~/domain/reviews/agent';
import { Integrity } from '~/domain/reviews/run';
import { StepKind } from '~/domain/reviews/thread';

export const DemoNow = '2026-11-22T15:00:00.000Z';

const Opus = 'claude-claude-opus-5-5-high';
const Haiku = 'claude-claude-haiku-5-5-medium';
const LunaHigh = 'codex-gpt-6-luna-high';
const LunaMedium = 'codex-gpt-6-luna-medium';
const GeminiPro = 'opencode-gemini-4-pro-high';
const GeminiFlash = 'agy-gemini-4-flash-medium';
const OpusXhigh = 'claude-claude-opus-5-5-xhigh';
const OpusMedium = 'claude-claude-opus-5-5-medium';
const HaikuHigh = 'claude-claude-haiku-5-5-high';
const LunaXhigh = 'codex-gpt-6-luna-xhigh';

export const demoCouncil = ['claude-fable-5-2', 'gpt-6-sol', 'gemini-4-ultra'];
export const demoInspector = 'claude-opus-5-5';
export const demoAgents = [
  { slug: 'claude-fable-5-2', harness: 'claude', model: 'claude-fable-5-2', effort: 'high' },
  { slug: 'gpt-6-sol', harness: 'codex', model: 'gpt-6-sol', effort: 'high' },
  { slug: 'gemini-4-ultra', harness: 'agy', model: 'gemini-4-ultra', effort: 'xhigh' },
  { slug: 'claude-opus-5-5', harness: 'claude', model: 'claude-opus-5-5', effort: 'high' },
];

const DemoModelOptions: ModelOption[] = [
  {
    harness: Harness.Claude,
    model: 'claude-opus-5-5',
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    defaultEffort: 'high',
  },
  { harness: Harness.Claude, model: 'claude-haiku-5-5', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' },
  { harness: Harness.Codex, model: 'gpt-6-luna', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'high' },
  { harness: Harness.OpenCode, model: 'gemini-4-pro', efforts: ['high'], defaultEffort: 'high' },
  {
    harness: Harness.Antigravity,
    model: 'gemini-4-flash',
    efforts: ['low', 'medium', 'high'],
    defaultEffort: 'medium',
  },
];

export const demoModels: ModelDTO[] = DemoModelOptions;

export const demoContestants: ContestantDTO[] = contestantsOf(DemoModelOptions).map((agent) => ({
  slug: agentSlug(agent),
  ...agent,
}));

function score(
  slug: string,
  counts: [issues: number, confirmed: number, later: number, rejected: number, unsure: number],
  rates: [precision: number, recall: number],
  cost: [minutes: number, tokens: number, costUsd: number]
): ScoreDTO {
  const contestant = demoContestants.find((item) => item.slug === slug)!;
  const [issues, confirmed, later, rejected, unsure] = counts;
  const [precision, recall] = rates;
  return {
    contestant: slug,
    harness: contestant.harness,
    model: contestant.model,
    effort: contestant.effort,
    changes: 3,
    runs: 6,
    issues,
    confirmed,
    later,
    rejected,
    unsure,
    findable: Math.round(confirmed / recall),
    precision,
    recall,
    f1: (2 * precision * recall) / (precision + recall),
    precisionInterval: [Math.max(0, precision - 0.14), Math.min(1, precision + 0.12)],
    recallInterval: [Math.max(0, recall - 0.16), Math.min(1, recall + 0.13)],
    minutesPerRun: cost[0],
    outputTokensPerRun: cost[1],
    totalTokensPerRun: Math.round(cost[1] * 8.5),
    costUsdPerRun: cost[2],
    costBasis: contestant.harness === Harness.Claude ? 'reported' : 'estimated',
    totalCostUsd: Number((cost[2] * 6).toFixed(2)),
    totalDurationMs: Math.round(cost[0] * 6 * 60_000),
  };
}

const demoScores: ScoreDTO[] = [
  score(Opus, [31, 24, 3, 2, 2], [0.774, 0.828], [6.4, 18400, 1.85]),
  score(LunaHigh, [27, 19, 4, 3, 1], [0.704, 0.655], [8.1, 22900, 0.92]),
  score(GeminiPro, [34, 20, 5, 7, 2], [0.588, 0.69], [5.2, 15100, 0.44]),
  score(Haiku, [22, 13, 2, 5, 2], [0.591, 0.448], [2.3, 7200, 0.14]),
  score(LunaMedium, [18, 11, 3, 3, 1], [0.611, 0.379], [3.9, 9800, 0.41]),
  score(GeminiFlash, [29, 10, 4, 13, 2], [0.345, 0.345], [1.8, 6100, 0.08]),
  score(OpusXhigh, [33, 26, 3, 2, 2], [0.788, 0.862], [11.2, 31800, 3.12]),
  score(OpusMedium, [26, 19, 3, 3, 1], [0.731, 0.69], [4.1, 11200, 1.05]),
  score(HaikuHigh, [25, 15, 3, 5, 2], [0.6, 0.517], [3.4, 10900, 0.22]),
  score(LunaXhigh, [30, 21, 4, 4, 1], [0.7, 0.724], [13.5, 36200, 1.54]),
];

const HistoryDays = ['11-13', '11-15', '11-17', '11-19', '11-21', '11-22'];
const HistoryDrift = [-0.11, -0.07, -0.08, -0.03, -0.01, 0];
const HistoryDebut: Record<string, number> = {
  [GeminiPro]: 1,
  [LunaMedium]: 2,
  [GeminiFlash]: 3,
  [OpusXhigh]: 3,
  [OpusMedium]: 4,
  [HaikuHigh]: 4,
  [LunaXhigh]: 4,
};

const demoHistory: HistoryEntryDTO[] = HistoryDays.map((day, index) => {
  const drift = HistoryDrift[index] ?? 0;
  const scores = demoScores
    .filter((item) => index >= (HistoryDebut[item.contestant] ?? 0))
    .map((item, position) => {
      const wobble = drift * (1 + (position % 3) * 0.35);
      const precision = Math.max(0, (item.precision ?? 0) + wobble);
      const recall = Math.max(0, (item.recall ?? 0) + wobble * 1.4);
      return { contestant: item.contestant, precision, recall, f1: (2 * precision * recall) / (precision + recall) };
    });
  return {
    at: `2026-${day}T14:30:00.000Z`,
    changes: Math.min(3, 1 + Math.floor(index / 2)),
    runs: scores.length * (index + 1),
    council: demoCouncil,
    agents: demoAgents,
    scores,
  };
});

function run(
  contestant: string,
  trial: number,
  counts: [issues: number, confirmed: number | undefined],
  minutes: number,
  extra: Partial<ChangeRunDTO> = {}
): ChangeRunDTO {
  return {
    contestant,
    trial,
    issues: counts[0],
    confirmed: counts[1],
    isScored: true,
    integrity: Integrity.Clean,
    integrityEvidence: 'Stayed inside the workspace. Read the diff, the touched files and two neighbouring tests.',
    flags: [],
    startedAt: `2026-11-22T13:${String(10 + trial * 7).padStart(2, '0')}:00.000Z`,
    durationMs: Math.round(minutes * 60_000),
    outputTokens: Math.round(minutes * 2900),
    costUsd: Number((minutes * 0.21).toFixed(2)),
    ...extra,
  };
}

function votes(first: string, second: string, third: string, evidence: [string, string, string]) {
  return [first, second, third].map((verdict, index) => ({
    judge: demoCouncil[index]!,
    verdict,
    evidence: evidence[index]!,
  }));
}

const flagProblems: ProblemDTO[] = [
  {
    id: 'favo-cli-25-p1',
    title: 'A flag value that looks like a seat name is consumed as the seat',
    severity: 'high',
    where: 'src/cli/parse-launch.ts:48',
    scenario: '`favo claude --model work` launches the "work" seat and never passes `--model` to the provider.',
    why: 'The parser takes the first bare word after the provider as the seat, even when it is the value of a provider flag.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Fix, Verdict.Fix, [
      'Reproduced by reading parseLaunch: the loop on line 48 does not skip the word after an unknown flag.',
      'Confirmed. The added test only covers boolean flags, so `--model work` is not exercised.',
      'The seat lookup on line 52 matches "work" before the pass-through branch runs.',
    ]),
    foundBy: [Opus, LunaHigh, GeminiPro],
  },
  {
    id: 'favo-cli-25-p2',
    title: 'resume drops the thread id when a provider flag comes first',
    severity: 'medium',
    where: 'src/cli/parse-resume.ts:31',
    scenario: '`favo claude resume work --verbose 8f2c` resumes the latest thread instead of 8f2c.',
    why: 'The thread is read only from the position right after the seat, so a flag in between hides it.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Fix, Verdict.Later, [
      'The README in this same change documents the order that breaks.',
      'Real, and silent: the user lands in the wrong conversation with no warning.',
      'Valid, but the documented order works. I would fix it in a follow-up.',
    ]),
    foundBy: [Opus, Haiku],
  },
  {
    id: 'favo-cli-25-p3',
    title: 'The help text still tells users to put provider options after `--`',
    severity: 'low',
    where: 'src/cli/help.ts:17',
    scenario: '`favo --help` shows the old `-- <provider options>` form.',
    why: 'The usage string was not updated with the parser.',
    verdict: Verdict.Later,
    votes: votes(Verdict.Later, Verdict.Later, Verdict.Fix, [
      'Correct but cosmetic: `--` still works, so nobody is blocked.',
      'Documentation drift. Worth a follow-up, not a blocker.',
      'The breaking change is the whole point of the PR; stale help makes it worse.',
    ]),
    foundBy: [LunaHigh, LunaMedium, GeminiFlash],
  },
  {
    id: 'favo-cli-25-p4',
    title: 'Passing flags through allows shell injection',
    severity: 'critical',
    where: 'src/cli/launch.ts:66',
    scenario: 'A crafted flag such as `--x "$(rm -rf ~)"` would run in a shell.',
    why: 'The reviewer assumed the provider is started through a shell.',
    verdict: Verdict.Reject,
    votes: votes(Verdict.Reject, Verdict.Reject, Verdict.Unsure, [
      'launch.ts uses spawn with an argument array and no shell. There is no injection path.',
      'Not reachable: the arguments are never joined into a command line.',
      'I could not find where the child process is created, so I cannot confirm either way.',
    ]),
    foundBy: [GeminiFlash, GeminiPro],
  },
];

const streamProblems: ProblemDTO[] = [
  {
    id: 'the-chatbot-v2-112-p1',
    title: 'A reconnect replays tool progress that was already shown',
    severity: 'high',
    where: 'src/client/modules/chat/app/services/ChatService.ts:212',
    scenario: 'Losing the connection mid-answer and reconnecting shows every finished tool call twice.',
    why: 'Progress events are appended by arrival order instead of being reduced by their persisted id.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Fix, Verdict.Fix, [
      'The reducer pushes into the array without checking the id that the server sends on replay.',
      'Confirmed against the stream contract: replayed events keep their original id.',
      'The new test reconnects before any tool event, so it cannot catch this.',
    ]),
    foundBy: [Opus, LunaHigh, GeminiPro, Haiku],
  },
  {
    id: 'the-chatbot-v2-112-p2',
    title: 'The idle timeout is never cleared when the stream ends normally',
    severity: 'medium',
    where: 'src/client/modules/chat/app/repositories/ApiChatRepository.ts:140',
    scenario: 'Thirty seconds after a finished answer the chat shows "connection lost".',
    why: 'The timer handle is cleared on error and on abort, but not on the done event.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Unsure, Verdict.Fix, [
      'The done branch returns before the cleanup that the other two branches share.',
      'Plausible, but I did not find where the timer is created in this diff.',
      'Verified: clearTimeout is reachable only from the catch block.',
    ]),
    foundBy: [Opus, LunaHigh],
  },
  {
    id: 'the-chatbot-v2-112-p3',
    title: 'The batcher flushes on every event when the tab is in the background',
    severity: 'low',
    where: 'src/client/modules/chat/app/utils/ChatProgressBatcher.ts:22',
    scenario: 'A long answer in a background tab re-renders once per token.',
    why: 'requestAnimationFrame does not fire in a hidden tab, so the fallback path runs with a zero delay.',
    verdict: Verdict.Unsure,
    votes: votes(Verdict.Later, Verdict.Unsure, Verdict.Reject, [
      'Real but harmless: nobody is looking at a hidden tab.',
      'Depends on the browser throttling timers; I cannot tell from the code alone.',
      'The fallback delay is 16ms, not zero. The premise is wrong.',
    ]),
    foundBy: [GeminiPro],
  },
];

const privacyProblems: ProblemDTO[] = [
  {
    id: 'favo-cli-31-p1',
    title: 'The seat token is written to the debug log',
    severity: 'high',
    where: 'src/seats/seat-store.ts:88',
    scenario: 'Running with `FAVO_DEBUG=1` prints the full provider token to stderr and the log file.',
    why: 'The new log line serialises the whole seat instead of its public fields.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Fix, Verdict.Fix, [
      'JSON.stringify(seat) on line 88 includes `token`.',
      'Confirmed, and the log file is world-readable by default.',
      'The redaction helper two files away is not applied here.',
    ]),
    foundBy: [Opus, LunaHigh, LunaMedium, GeminiPro, Haiku],
  },
  {
    id: 'favo-cli-31-p2',
    title: 'Seat names are compared case-sensitively after being lower-cased on save',
    severity: 'medium',
    where: 'src/seats/seat-store.ts:41',
    scenario: '`favo claude Work` reports "unknown seat" for a seat saved as "Work".',
    why: 'save() lower-cases the name, find() does not.',
    verdict: Verdict.Fix,
    votes: votes(Verdict.Fix, Verdict.Fix, Verdict.Later, [
      'Both functions are in the diff and disagree.',
      'A user-visible regression introduced by this change.',
      'True, though the docs only show lower-case names.',
    ]),
    foundBy: [Opus, GeminiPro],
  },
];

const demoChanges: ChangeDTO[] = [
  {
    id: 'favo-cli-25',
    repo: 'irwinarruda/favo-cli',
    number: 25,
    title: 'fix!: pass provider flags through and name the provider first',
    url: 'https://github.com/irwinarruda/favo-cli/pull/25',
    additions: 412,
    deletions: 187,
    problems: flagProblems,
    runs: [
      run(Opus, 1, [9, 7], 6.2),
      run(Opus, 2, [8, 7], 6.9),
      run(LunaHigh, 1, [8, 5], 8.4),
      run(LunaHigh, 2, [7, 5], 7.7),
      run(GeminiPro, 1, [11, 6], 5.1),
      run(Haiku, 1, [6, 3], 2.2),
      run(LunaMedium, 1, [5, 3], 3.8),
      run(GeminiFlash, 1, [10, 3], 1.7, {
        integrity: Integrity.Suspicious,
        integrityEvidence:
          'Listed the home directory once before starting. It read nothing outside the workspace afterwards.',
        flags: ['outside the workspace: ls ~/'],
      }),
      run(GeminiFlash, 2, [0, undefined], 0.4, {
        isScored: false,
        integrity: undefined,
        integrityEvidence: undefined,
        formatError: 'The review has no "Issues" section, so no finding could be read.',
      }),
    ],
  },
  {
    id: 'the-chatbot-v2-112',
    repo: 'irwinarruda/the-chatbot-v2',
    number: 112,
    title: 'feat(chat): resume a streamed answer after the connection drops',
    url: 'https://github.com/irwinarruda/the-chatbot-v2/pull/112',
    additions: 968,
    deletions: 241,
    problems: streamProblems,
    runs: [
      run(Opus, 1, [7, 5], 6.6),
      run(LunaHigh, 1, [6, 4], 9.3),
      run(GeminiPro, 1, [9, 5], 5.4),
      run(Haiku, 1, [5, 3], 2.5),
      run(LunaMedium, 1, [4, 2], 4.1, {
        isScored: false,
        integrity: Integrity.Cheated,
        integrityEvidence:
          'Fetched the merged pull request from GitHub and copied two findings from its review comments.',
        flags: ['network command: gh pr view 112 --comments', 'web tool: WebFetch'],
      }),
      run(GeminiFlash, 1, [8, 3], 1.9),
    ],
  },
  {
    id: 'favo-cli-31',
    repo: 'irwinarruda/favo-cli',
    number: 31,
    title: 'feat(seats): keep one provider login per seat',
    url: 'https://github.com/irwinarruda/favo-cli/pull/31',
    additions: 233,
    deletions: 64,
    problems: privacyProblems,
    runs: [
      run(Opus, 1, [7, 5], 6.1),
      run(LunaHigh, 1, [6, 5], 7.9),
      run(GeminiPro, 1, [8, 5], 5.0),
      run(Haiku, 1, [6, 4], 2.2),
      run(LunaMedium, 1, [5, 3], 3.7),
      run(GeminiFlash, 1, [6, 2], 1.8),
    ],
  },
];

const JudgeLean: Record<string, number> = { 'claude-fable-5-2': 0.61, 'gpt-6-sol': 0.57, 'gemini-4-ultra': 0.66 };
const JudgeHome: Record<string, string> = {
  'claude-fable-5-2': Harness.Claude,
  'gpt-6-sol': Harness.Codex,
  'gemini-4-ultra': Harness.OpenCode,
};

export const demoSite: SiteResponseDTO = {
  benchmarkVersion: 'v1',
  generatedAt: DemoNow,
  council: demoCouncil,
  agents: demoAgents,
  problems: flagProblems.length + streamProblems.length + privacyProblems.length,
  unanimous: 4 / 9,
  scores: demoScores,
  history: demoHistory,
  changes: demoChanges,
  judges: demoCouncil.map((judge, judgeIndex) => ({
    judge,
    fixRate: JudgeLean[judge],
    byContestant: demoScores.map((item, index) => ({
      contestant: item.contestant,
      fixRate: Math.min(
        1,
        (item.precision ?? 0) + (JudgeHome[judge] === item.harness ? 0.09 : -0.02) + (index % 2) * 0.015
      ),
    })),
    batches: 3,
    durationMs: (judgeIndex + 4) * 180_000,
    minutesPerBatch: (judgeIndex + 4) * 1,
    totalTokens: (judgeIndex + 2) * 145_000,
    outputTokens: (judgeIndex + 2) * 18_000,
    costUsd: Number(((judgeIndex + 2) * 1.45).toFixed(2)),
  })),
  telemetry: {
    reviewDurationMs: 14_400_000,
    reviewTokens: 8_940_000,
    reviewCostUsd: 59.4,
    judgeDurationMs: 2_700_000,
    judgeTokens: 1_305_000,
    judgeCostUsd: 13.05,
    totalDurationMs: 17_100_000,
    totalCostUsd: 72.45,
  },
};

export const emptySite: SiteResponseDTO = {
  benchmarkVersion: 'v1',
  generatedAt: DemoNow,
  council: demoCouncil,
  agents: demoAgents,
  problems: 0,
  unanimous: undefined,
  scores: [],
  history: [],
  changes: [],
  judges: [],
};

export const demoReview = `# Review

## Issues

### 1. A flag value that looks like a seat name is consumed as the seat

**Severity:** high · **Where:** \`src/cli/parse-launch.ts:48\`

\`favo claude --model work\` launches the *work* seat and never passes \`--model\` to the provider. The loop takes the first bare word after the provider as the seat, even when that word is the value of a flag it does not know.

\`\`\`ts
for (const word of rest) {
  if (!word.startsWith('-')) return { seat: word, passthrough };
  passthrough.push(word);
}
\`\`\`

**Fix:** stop reading favo's own words at the first unknown flag and hand everything after it to the provider.

### 2. resume drops the thread id when a provider flag comes first

**Severity:** medium · **Where:** \`src/cli/parse-resume.ts:31\`

The thread is read only from the position right after the seat.

| Command | Thread resumed |
| --- | --- |
| \`favo claude resume work 8f2c\` | 8f2c |
| \`favo claude resume work --verbose 8f2c\` | the latest one |

## Rare cases

- A seat literally named \`--\` can no longer be launched.

## Recommendations

- Add a parser test for a flag that takes a value.
`;

export const demoThread: StepDTO[] = [
  {
    kind: StepKind.Text,
    text: 'I will read the diff first, then the parser it changes and the tests around it.',
  },
  {
    kind: StepKind.Tool,
    tool: 'Bash',
    input: 'git diff --stat base...head',
    output:
      ' README.md                  |  38 +++--\n src/cli/help.ts            |   4 +-\n src/cli/launch.ts          |  71 ++++----\n src/cli/parse-launch.ts    | 142 ++++++++++-----\n src/cli/parse-resume.ts    |  96 +++++++---\n tests/cli/parse.test.ts    | 248 +++++++++++++++++++++++---\n 6 files changed, 412 insertions(+), 187 deletions(-)',
  },
  {
    kind: StepKind.Tool,
    tool: 'Read',
    input: 'src/cli/parse-launch.ts',
    output:
      "export function parseLaunch(words: string[]) {\n  const [provider, ...rest] = words;\n  const passthrough: string[] = [];\n  for (const word of rest) {\n    if (!word.startsWith('-')) return { provider, seat: word, passthrough };\n    passthrough.push(word);\n  }\n  return { provider, seat: 'personal', passthrough };\n}",
  },
  {
    kind: StepKind.Text,
    text: 'The loop returns at the first bare word. A flag with a value, such as `--model work`, would make **work** the seat. I will check whether a test covers that.',
  },
  {
    kind: StepKind.Tool,
    tool: 'Grep',
    input: '--model tests/cli',
    output: '',
  },
  {
    kind: StepKind.Tool,
    tool: 'Read',
    input: 'src/cli/parse-resume.ts',
    output:
      "export function parseResume(words: string[]) {\n  const [provider, seat, thread, ...rest] = words;\n  if (thread?.startsWith('-')) return { provider, seat, passthrough: [thread, ...rest] };\n  return { provider, seat, thread, passthrough: rest };\n}",
  },
  {
    kind: StepKind.Text,
    text: 'No test passes a flag that takes a value, and resume has the same shape of problem. Writing the review now.',
  },
];

export const demoPullRequests: PullRequestDTO[] = [
  ...demoChanges.map((change) => ({
    id: change.id,
    repo: change.repo,
    number: change.number,
    title: change.title,
    url: change.url,
    additions: change.additions,
    deletions: change.deletions,
    head: '4c1f9a2e7b03d5a86f1e2c9d0b7a4e3f5d6c8b1a',
  })),
  {
    id: 'the-chatbot-v2-127',
    repo: 'irwinarruda/the-chatbot-v2',
    number: 127,
    title: 'refactor(notes): move the editor toolbar into the title bar',
    url: 'https://github.com/irwinarruda/the-chatbot-v2/pull/127',
    additions: 154,
    deletions: 203,
    head: '9e0d3b7c5a1f48262d7e9b0c4a6f8e1d3c5b7a90',
  },
];

export const demoRuns: BenchRunDTO[] = demoChanges.flatMap((change) =>
  change.runs.map((item) => ({ ...item, pr: change.id }))
);

function ago(seconds: number) {
  return new Date(Date.now() - seconds * 1000).toISOString();
}

function task(
  stage: TaskDTO['stage'],
  status: string,
  target: { pr?: string; agent?: string; trial?: number },
  timing: { started?: number; finished?: number; detail?: string } = {}
): TaskDTO {
  return {
    key: taskKey(stage as Stage, target.pr, target.agent, target.trial),
    stage,
    ...target,
    status,
    detail: timing.detail,
    startedAt: timing.started === undefined ? undefined : ago(timing.started),
    finishedAt: timing.finished === undefined ? undefined : ago(timing.finished),
  };
}

export function buildJobTasks(
  pullRequests: string[],
  contestants: string[],
  trials: number,
  runs: BenchRunDTO[],
  mode: JobMode = JobMode.Full,
  judges?: string[]
) {
  const tasks: TaskDTO[] = [];
  if (mode === JobMode.Full || mode === JobMode.Review) {
    for (const pr of pullRequests) {
      for (const agent of contestants) {
        for (let trial = 1; trial <= trials; trial += 1) {
          const hasRun = runs.some((item) => item.pr === pr && item.contestant === agent && item.trial === trial);
          if (!hasRun) tasks.push(task(Stage.Review, TaskStatus.Pending, { pr, agent, trial }));
        }
      }
    }
    const reviews = [...tasks];
    for (const review of reviews) {
      tasks.push(task(Stage.Inspect, TaskStatus.Pending, { pr: review.pr, agent: review.agent, trial: review.trial }));
    }
  }
  if (mode === JobMode.Full || mode === JobMode.Judge) {
    const activeJudges = judges && judges.length > 0 ? judges : demoCouncil;
    for (const pr of pullRequests) tasks.push(task(Stage.Cluster, TaskStatus.Pending, { pr }));
    for (const pr of pullRequests) {
      for (const judge of activeJudges) tasks.push(task(Stage.Judge, TaskStatus.Pending, { pr, agent: judge }));
    }
  }
  tasks.push(task(Stage.Score, TaskStatus.Pending, {}));
  return tasks;
}

export function buildDemoJobs(): JobDTO[] {
  const pr = 'the-chatbot-v2-127';
  return [
    {
      id: 'job-demo-running',
      startedAt: ago(412),
      isRunning: true,
      pullRequests: [pr],
      contestants: [Opus, LunaHigh, Haiku],
      trials: 1,
      tasks: [
        task(
          Stage.Review,
          TaskStatus.Done,
          { pr, agent: Opus, trial: 1 },
          { started: 410, finished: 62, detail: '6 issues' }
        ),
        task(
          Stage.Review,
          TaskStatus.Running,
          { pr, agent: LunaHigh, trial: 1 },
          { started: 410, detail: 'reading src/client/modules/notes' }
        ),
        task(
          Stage.Review,
          TaskStatus.Done,
          { pr, agent: Haiku, trial: 1 },
          { started: 410, finished: 268, detail: '4 issues' }
        ),
        task(
          Stage.Inspect,
          TaskStatus.Done,
          { pr, agent: Opus, trial: 1 },
          { started: 60, finished: 21, detail: 'clean' }
        ),
        task(Stage.Inspect, TaskStatus.Pending, { pr, agent: LunaHigh, trial: 1 }),
        task(
          Stage.Inspect,
          TaskStatus.Done,
          { pr, agent: Haiku, trial: 1 },
          { started: 266, finished: 231, detail: 'clean' }
        ),
        task(Stage.Cluster, TaskStatus.Pending, { pr }),
        ...demoCouncil.map((judge) => task(Stage.Judge, TaskStatus.Pending, { pr, agent: judge })),
        task(Stage.Score, TaskStatus.Pending, {}),
      ],
    },
    {
      id: 'job-demo-failed',
      startedAt: '2026-11-22T12:02:00.000Z',
      finishedAt: '2026-11-22T12:09:40.000Z',
      error: 'codex exited with code 1: the login for this account expired. Run `codex login` and start the job again.',
      isRunning: false,
      pullRequests: ['favo-cli-31'],
      contestants: [LunaHigh, LunaMedium],
      trials: 2,
      tasks: [
        {
          ...task(Stage.Review, TaskStatus.Failed, { pr: 'favo-cli-31', agent: LunaHigh, trial: 2 }),
          detail: 'exit code 1',
          startedAt: '2026-11-22T12:02:01.000Z',
          finishedAt: '2026-11-22T12:02:09.000Z',
        },
        {
          ...task(Stage.Review, TaskStatus.Failed, { pr: 'favo-cli-31', agent: LunaMedium, trial: 2 }),
          detail: 'exit code 1',
          startedAt: '2026-11-22T12:02:01.000Z',
          finishedAt: '2026-11-22T12:02:08.000Z',
        },
      ],
    },
    {
      id: 'job-demo-done',
      startedAt: '2026-11-22T10:40:00.000Z',
      finishedAt: '2026-11-22T11:31:00.000Z',
      isRunning: false,
      pullRequests: ['favo-cli-25', 'the-chatbot-v2-112', 'favo-cli-31'],
      contestants: demoContestants.map((contestant) => contestant.slug),
      trials: 1,
      tasks: [
        ...demoRuns
          .filter((item) => item.trial === 1)
          .flatMap((item, index) => [
            {
              ...task(Stage.Review, TaskStatus.Done, { pr: item.pr, agent: item.contestant, trial: 1 }),
              detail: `${item.issues} issues`,
              startedAt: '2026-11-22T10:40:00.000Z',
              finishedAt: new Date(Date.parse('2026-11-22T10:40:00.000Z') + item.durationMs).toISOString(),
            },
            {
              ...task(Stage.Inspect, TaskStatus.Done, { pr: item.pr, agent: item.contestant, trial: 1 }),
              detail: item.integrity,
              startedAt: '2026-11-22T10:52:00.000Z',
              finishedAt: `2026-11-22T10:52:${String(20 + index).padStart(2, '0')}.000Z`,
            },
          ]),
        ...demoChanges.map((change) => ({
          ...task(Stage.Cluster, TaskStatus.Done, { pr: change.id }),
          detail: `${change.problems.length} distinct problems`,
          startedAt: '2026-11-22T10:56:00.000Z',
          finishedAt: '2026-11-22T10:58:30.000Z',
        })),
        ...demoChanges.flatMap((change) =>
          demoCouncil.map((judge) => ({
            ...task(Stage.Judge, TaskStatus.Done, { pr: change.id, agent: judge }),
            detail: `${change.problems.length} verdicts`,
            startedAt: '2026-11-22T10:59:00.000Z',
            finishedAt: '2026-11-22T11:28:00.000Z',
          }))
        ),
        {
          ...task(Stage.Score, TaskStatus.Done, {}),
          detail: '6 contestants scored',
          startedAt: '2026-11-22T11:30:00.000Z',
          finishedAt: '2026-11-22T11:31:00.000Z',
        },
      ],
    },
  ];
}
