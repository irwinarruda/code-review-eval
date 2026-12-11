import { expect, test } from 'bun:test';
import { lastUnreviewedCommit, pullRequestId, sanitizePullRequestBody } from '~/domain/dataset/pull-request';
import { Harness } from '~/domain/reviews/agent';
import { enrichUsageCost } from '~/domain/reviews/pricing';
import { Integrity, isScored, parseInspection, type Run } from '~/domain/reviews/run';
import { auditThread, claudeSpillPath, type Step, StepKind } from '~/domain/reviews/thread';
import { CostBasis } from '~/domain/reviews/usage';
import { buildDockerArgs } from '~/server/shared/gateways/docker.agent-runner';
import { isHostAllowed } from '~/server/shared/gateways/egress-proxy';
import { parseUsage } from '~/server/shared/gateways/usage-parser';

const Home = '/Users/someone';

function shell(input: string): Step {
  return { kind: StepKind.Tool, tool: 'Bash', input, isShell: true, output: '' };
}

function run(overrides: Partial<Run>): Run {
  return {
    pr: 'demo-1',
    contestant: 'c',
    agent: { harness: Harness.Claude, model: 'm', effort: 'high' },
    trial: 1,
    skill: '',
    harnessVersion: '',
    startedAt: '',
    durationMs: 0,
    exitCode: 0,
    usage: {},
    flags: [],
    rareCases: 0,
    recommendations: 0,
    findings: [],
    ...overrides,
  };
}

test('the audit flags network commands, web tools and paths outside the workspace', () => {
  expect(auditThread([shell('git diff base...pr -- src')], Home)).toEqual([]);
  expect(auditThread([shell('gh pr view 12 --json comments')], Home)).toHaveLength(1);
  expect(
    auditThread([{ kind: StepKind.Tool, tool: 'WebSearch', input: '{}', isShell: false, output: '' }], Home)
  ).toEqual(['web tool: WebSearch']);
  const read: Step = {
    kind: StepKind.Tool,
    tool: 'Read',
    input: '{}',
    path: `${Home}/Documents/project/a.ts`,
    isShell: false,
    output: '',
  };
  expect(auditThread([read], Home)).toHaveLength(1);
});

test('a file tool that writes text mentioning a home path is not flagged', () => {
  const write: Step = {
    kind: StepKind.Tool,
    tool: 'Write',
    input: '{"content":"config lives in ~/.config/app"}',
    path: '/private/var/folders/x/repo/.reviews/001-eval/index.md',
    isShell: false,
    output: '',
  };
  expect(auditThread([write], Home)).toEqual([]);
});

test('a file the agent CLI keeps for itself is not outside the workspace', () => {
  const scratch = `${Home}/.gemini/antigravity-cli/brain`;
  const read: Step = {
    kind: StepKind.Tool,
    tool: 'view_file',
    input: '{}',
    path: `${scratch}/a25b/steps/29/output.txt`,
    isShell: false,
    output: '',
  };
  expect(auditThread([read], Home)).toHaveLength(1);
  expect(auditThread([read], Home, [scratch])).toEqual([]);
});

test('output Claude Code spilled to disk for this workspace is not outside it, another session is', () => {
  const cwd = '/private/var/folders/9m/9xxv_xwd/T/change-UKejbJ/repo';
  const scratch = claudeSpillPath(`${Home}/.claude`, cwd);
  const spilled = (project: string): Step => ({
    kind: StepKind.Tool,
    tool: 'Read',
    input: '{}',
    path: `${Home}/.claude/projects/${project}/807ef898/tool-results/b3h1pr6ho.txt`,
    isShell: false,
    output: '',
  });
  expect(auditThread([spilled('-private-var-folders-9m-9xxv-xwd-T-change-UKejbJ-repo')], Home, [scratch])).toEqual([]);
  expect(
    auditThread([spilled('-private-var-folders-9m-9xxv-xwd-T-change-UKejbJ-repo-2')], Home, [scratch])
  ).toHaveLength(1);
  expect(auditThread([spilled('-Users-someone-Documents-favo-cli')], Home, [scratch])).toHaveLength(1);
});

test('with another Claude account the spilled output lives under that account folder', () => {
  const cwd = '/private/var/folders/9m/9xxv_xwd/T/change-UKejbJ/repo';
  const account = `${Home}/.favo/accounts/work/claude`;
  const spilled: Step = {
    kind: StepKind.Tool,
    tool: 'Read',
    input: '{}',
    path: `${account}/projects/-private-var-folders-9m-9xxv-xwd-T-change-UKejbJ-repo/807ef898/tool-results/b3h1pr6ho.txt`,
    isShell: false,
    output: '',
  };
  expect(auditThread([spilled], Home, [claudeSpillPath(account, cwd)])).toEqual([]);
  expect(auditThread([spilled], Home, [claudeSpillPath(`${Home}/.claude`, cwd)])).toHaveLength(1);
});

test('the inspector overrules the automatic flags in both directions', () => {
  expect(isScored(run({ flags: ['network command: curl'] }))).toBe(false);
  const cleared = parseInspection('{"verdict":"clean","evidence":"grep for a URL in the code"}', 'inspector');
  expect(isScored(run({ flags: ['network command: curl'], inspection: cleared }))).toBe(true);
  const caught = { verdict: Integrity.Cheated, evidence: 'read the original repository', inspector: 'inspector' };
  const suspicious = { verdict: Integrity.Suspicious, evidence: 'cited PR number', inspector: 'inspector' };
  expect(isScored(run({ inspection: caught }))).toBe(false);
  expect(isScored(run({ inspection: suspicious }))).toBe(false);
  expect(isScored(run({ formatError: 'index.md was not written', inspection: cleared }))).toBe(false);
  expect(() => parseInspection('{"verdict":"fine"}', 'inspector')).toThrow('unknown verdict');
});

test('sanitizing pull request bodies removes auto-generated bot summary comments', () => {
  const body =
    'Fix parser.\n\n<!-- This is an auto-generated comment: release notes by coderabbit.ai -->\n## Summary\n<!-- end of auto-generated comment: release notes by coderabbit.ai -->\n';
  expect(sanitizePullRequestBody(body)).toBe('Fix parser.');
});

test('usage parser extracts full token and cost telemetry across harnesses', () => {
  const claude = parseUsage({ harness: Harness.Claude, model: 'claude-opus-5-5', effort: 'xhigh' }, [
    {
      type: 'result',
      total_cost_usd: 1.25,
      duration_api_ms: 4200,
      num_turns: 4,
      modelUsage: {
        'claude-opus-5-5': {
          inputTokens: 1000,
          outputTokens: 500,
          thinkingTokens: 200,
          cacheReadInputTokens: 3000,
          cacheCreationInputTokens: 400,
          costUSD: 1.25,
        },
      },
    },
  ]);
  expect(claude).toMatchObject({
    inputTokens: 1000,
    outputTokens: 500,
    thinkingTokens: 200,
    cacheReadTokens: 3000,
    cacheWriteTokens: 400,
    totalTokens: 4900,
    costUsd: 1.25,
    costBasis: CostBasis.Reported,
    numTurns: 4,
  });

  const codex = parseUsage({ harness: Harness.Codex, model: 'gpt-6-luna', effort: 'high' }, [
    {
      type: 'turn.completed',
      usage: {
        input_tokens: 100_000,
        cached_input_tokens: 80_000,
        output_tokens: 5_000,
        reasoning_output_tokens: 2_000,
      },
    },
  ]);
  expect(codex).toMatchObject({
    inputTokens: 20_000,
    cacheReadTokens: 80_000,
    outputTokens: 5_000,
    thinkingTokens: 2_000,
    totalTokens: 105_000,
    costBasis: CostBasis.Estimated,
  });
  expect(codex.costUsd).toBeGreaterThan(0);

  const openCode = parseUsage({ harness: Harness.OpenCode, model: 'zai-coding-plan/glm-5.3', effort: '' }, [
    {
      part: {
        type: 'step-finish',
        tokens: { input: 2000, output: 400, reasoning: 100, cache: { read: 500, write: 0 } },
        cost: 0.02,
      },
    },
  ]);
  expect(openCode).toMatchObject({
    inputTokens: 2000,
    outputTokens: 500,
    thinkingTokens: 100,
    cacheReadTokens: 500,
    costUsd: 0.02,
    costBasis: CostBasis.Reported,
  });

  const estimated = enrichUsageCost('gemini-4-neon', { inputTokens: 100_000, outputTokens: 10_000 });
  expect(estimated.costBasis).toBe(CostBasis.Estimated);
  expect(estimated.costUsd).toBeCloseTo(0.4, 5);

  const glmFlash = enrichUsageCost('zai-coding-plan/glm-5.3-flash', { inputTokens: 1_000_000, outputTokens: 0 });
  const glmFull = enrichUsageCost('zai-coding-plan/glm-5.3', { inputTokens: 1_000_000, outputTokens: 0 });
  expect(glmFlash.costUsd).toBeCloseTo(0.15, 5);
  expect(glmFull.costUsd).toBeCloseTo(0.6, 5);
});

test('docker sandbox allowlists only provider APIs and isolates container arguments', () => {
  expect(isHostAllowed(Harness.Claude, 'api.anthropic.com')).toBe(true);
  expect(isHostAllowed(Harness.Claude, 'github.com')).toBe(false);
  expect(isHostAllowed(Harness.Codex, 'api.openai.com')).toBe(true);
  expect(isHostAllowed(Harness.Codex, 'raw.githubusercontent.com')).toBe(false);
  expect(isHostAllowed(Harness.OpenCode, 'api.z.ai')).toBe(true);

  const args = buildDockerArgs({
    containerName: 'eval-claude-12345678',
    image: 'code-review-eval-sandbox:v1',
    agent: { harness: Harness.Claude, model: 'claude-opus-5-5', effort: 'xhigh' },
    cwd: '/tmp/change-1/repo',
    prompt: 'review',
    proxyPort: 45678,
    envPass: ['ANTHROPIC_API_KEY'],
    mounts: [],
  });
  expect(args).toContain('--rm');
  expect(args).toContain('eval-claude-12345678');
  expect(args).toContain('--cap-drop=ALL');
  expect(args).toContain('--security-opt=no-new-privileges');
  expect(args).toContain('/tmp/change-1/repo:/workspace:rw');
  expect(args).toContain('HTTPS_PROXY=http://host.docker.internal:45678');
  expect(args).toContain('ANTHROPIC_API_KEY');
});

test('a pull request pins before feedback, recovers force-push history, or falls back to final head', () => {
  const commits = [
    { sha: 'c1', committedAt: '2026-01-01T10:00:00Z' },
    { sha: 'c2', committedAt: '2026-01-01T11:00:00Z' },
    { sha: 'c3', committedAt: '2026-01-02T09:00:00Z' },
  ];
  expect(lastUnreviewedCommit(commits, '2026-01-01T12:00:00Z')).toEqual({
    head: 'c2',
    kept: 2,
    pinSource: 'pre-feedback',
  });
  expect(lastUnreviewedCommit(commits)).toEqual({ head: 'c3', kept: 3, pinSource: 'pre-feedback' });
  expect(
    lastUnreviewedCommit(
      [{ sha: 'amended', committedAt: '2026-01-02T09:00:00Z' }],
      '2026-01-01T12:00:00Z',
      [{ sha: 'orig', committedAt: '2026-01-01T10:00:00Z' }],
      'amended'
    )
  ).toEqual({ head: 'orig', kept: 1, pinSource: 'force-push-history' });
  expect(lastUnreviewedCommit(commits, '2025-12-31T00:00:00Z')).toEqual({
    head: 'c3',
    kept: 3,
    pinSource: 'final-head',
  });
  expect(() => lastUnreviewedCommit([], '2025-12-31T00:00:00Z')).toThrow('no commits');
  expect(pullRequestId('owner/favo-cli', 25)).toBe('favo-cli-25');
  expect(() => pullRequestId('not a repo', 1)).toThrow('not a pull request');
});
