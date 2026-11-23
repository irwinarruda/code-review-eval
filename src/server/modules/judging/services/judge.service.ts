import type { PullRequest } from '~/domain/dataset/pull-request';
import { type Cluster, clusterReports } from '~/domain/judging/cluster';
import { parseVerdicts } from '~/domain/judging/verdict';
import { type Agent, agentSlug } from '~/domain/reviews/agent';
import { detectFailureReason } from '~/domain/reviews/run';
import { recentText, StepKind } from '~/domain/reviews/thread';
import type { ClusterRepository } from '~/server/modules/judging/repositories/cluster.repository';
import type { JudgeRunRepository } from '~/server/modules/judging/repositories/judge-run.repository';
import type { VoteRepository } from '~/server/modules/judging/repositories/vote.repository';
import { judgePrompt } from '~/server/modules/judging/utils/judge-prompt';
import type { SkillRepository } from '~/server/modules/reviews/repositories/skill.repository';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

const BatchSize = 12;

export class JudgeService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly clusters: ClusterRepository,
    private readonly votes: VoteRepository,
    private readonly judgeRuns: JudgeRunRepository,
    private readonly skills: SkillRepository,
    private readonly workspaces: WorkspaceGateway,
    private readonly runner: AgentRunner,
    private readonly now: () => Date
  ) {}

  votesFor(pr: string) {
    return this.votes.get(pr);
  }

  runsFor(pr: string) {
    return this.judgeRuns.list(pr);
  }

  pruneClusters(pr: string, clusterIds: string[]) {
    this.votes.removeClusters(pr, clusterIds);
  }

  clear(pr: string, judge?: string) {
    this.votes.clear(pr, judge);
    this.judgeRuns.clear(pr, judge);
  }

  async judge(pr: PullRequest, judge: Agent) {
    const name = agentSlug(judge);
    const votes = this.votes.get(pr.id);
    const pending = this.clusters.list(pr.id).filter((cluster) => !votes[cluster.id]?.[name]);
    for (let start = 0; start < pending.length; start += BatchSize) {
      const batch = pending.slice(start, start + BatchSize);
      const verdicts = await this.judgeBatch(pr, judge, batch, Math.floor(start / BatchSize) + 1);
      const saved = this.votes.get(pr.id);
      for (const [cluster, vote] of verdicts) {
        saved[cluster] = { ...saved[cluster], [name]: vote };
      }
      this.votes.save(pr.id, saved);
    }
    return pending.length;
  }

  private async judgeBatch(pr: PullRequest, judge: Agent, clusters: Cluster[], batchNumber: number) {
    const workspace = this.workspaces.createFor(pr);
    try {
      const name = agentSlug(judge);
      const skill = this.skills.load('adversarial-check');
      const findings = clusters.map((cluster) => ({
        id: cluster.id,
        ...cluster.representative,
        reports: clusterReports(cluster),
      }));
      this.workspaces.writeFile(workspace.repo, '.eval/findings.json', JSON.stringify(findings, null, 2));
      const startedAt = this.now().toISOString();
      const id = `batch-${batchNumber}-${startedAt.replace(/\D/g, '').slice(0, 17)}`;
      const result = await this.runner.run(judge, {
        cwd: workspace.repo,
        prompt: judgePrompt(skill.text, pr),
        transcript: this.judgeRuns.transcriptPath(pr.id, name, id),
        timeoutMinutes: this.benchmark.timeoutMinutes,
      });
      const finishedAt = this.now().toISOString();
      if (result.flags.length > 0) {
        throw new Error(`the judge left the workspace: ${result.flags.join('; ')}`);
      }
      const written = this.workspaces.readFile(workspace.repo, '.eval/verdicts.json');
      if (written === undefined) {
        const reason = detectFailureReason(result.exitCode, result.stderr, recentText(result.steps));
        throw new Error(reason ?? 'the judge did not write verdicts.json');
      }
      const verdicts = parseVerdicts(written, clusters);
      this.judgeRuns.append(pr.id, {
        id,
        pr: pr.id,
        benchmarkVersion: this.benchmark.version,
        judge: name,
        agent: judge,
        skill: skill.hash,
        harnessVersion: this.runner.version(judge.harness),
        sandbox: result.sandbox,
        clusters: clusters.map((cluster) => cluster.id),
        startedAt,
        finishedAt,
        durationMs: result.durationMs,
        exitCode: result.exitCode,
        usage: result.usage,
        stepCount: result.steps.length,
        toolCallCount: result.steps.filter((step) => step.kind === StepKind.Tool).length,
        flags: result.flags,
        verdicts: Object.fromEntries([...verdicts].map(([clusterId, vote]) => [clusterId, vote.verdict])),
      });
      return verdicts;
    } finally {
      this.workspaces.remove(workspace.dir);
    }
  }
}
