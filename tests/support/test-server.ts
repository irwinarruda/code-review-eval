import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Harness } from '~/domain/reviews/agent';
import { TestJobLauncher } from '~/server/modules/bench/gateways/test.job-launcher';
import { TestPullRequestSource } from '~/server/modules/dataset/gateways/test.pull-request-source';
import { createServer } from '~/server/server';
import { type BenchmarkConfig, SandboxStrategy } from '~/server/shared/config/config';
import { TestAgentRunner } from '~/server/shared/gateways/test.agent-runner';
import { TestWorkspaceGateway } from '~/server/shared/gateways/test.workspace';

export const TestBenchmark: BenchmarkConfig = {
  version: 'v1',
  trials: 1,
  timeoutMinutes: 1,
  models: [
    { harness: Harness.Claude, model: 'strong', efforts: ['medium', 'high'], defaultEffort: 'high' },
    { harness: Harness.Codex, model: 'weak', efforts: ['high'], defaultEffort: 'high' },
  ],
  council: [
    { harness: Harness.Claude, model: 'judge-a', effort: 'high' },
    { harness: Harness.Antigravity, model: 'judge-b', effort: 'high' },
    { harness: Harness.OpenCode, model: 'judge-c', effort: 'high' },
  ],
  clusterer: { harness: Harness.Claude, model: 'clusterer', effort: 'low' },
  inspector: { harness: Harness.Claude, model: 'inspector', effort: 'high' },
};

export function createTestServer() {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'eval-test-'));
  for (const skill of ['code-review', 'adversarial-check']) {
    mkdirSync(join(root, 'skills', skill), { recursive: true });
    writeFileSync(join(root, 'skills', skill, 'SKILL.md'), `# ${skill}\n\n$ARGUMENTS\n`);
  }
  const runner = new TestAgentRunner();
  const workspaces = new TestWorkspaceGateway(root);
  const pullRequestSource = new TestPullRequestSource();
  const launcher = new TestJobLauncher();
  let tick = 0;
  const server = createServer(
    {
      root,
      home: '/Users/someone',
      temp: root,
      isLocal: true,
      sandbox: SandboxStrategy.Host,
      dockerImage: 'code-review-eval-sandbox:v1',
      benchmark: TestBenchmark,
    },
    {
      runner,
      workspaces,
      pullRequestSource,
      launcher,
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)),
    }
  );
  return { root, runner, workspaces, pullRequestSource, launcher, ...server };
}
