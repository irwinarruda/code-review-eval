import type { PullRequest } from '~/domain/dataset/pull-request';
import {
  type Assignment,
  applyAssignments,
  type Cluster,
  clusterReports,
  removeFindingsFromClusters,
  toIssue,
} from '~/domain/judging/cluster';
import { agentSlug } from '~/domain/reviews/agent';
import type { Finding } from '~/domain/reviews/review';
import { detectFailureReason, isScored } from '~/domain/reviews/run';
import { recentText, StepKind } from '~/domain/reviews/thread';
import type { ClusterRepository } from '~/server/modules/judging/repositories/cluster.repository';
import { ClusterPrompt } from '~/server/modules/judging/utils/cluster-prompt';
import type { ReviewService } from '~/server/modules/reviews/services/review.service';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

export class ClusterService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly clusters: ClusterRepository,
    private readonly reviews: ReviewService,
    private readonly workspaces: WorkspaceGateway,
    private readonly runner: AgentRunner,
    private readonly now: () => Date
  ) {}

  list(pr: string) {
    return this.clusters.list(pr);
  }

  runsFor(pr: string) {
    return this.clusters.listRuns(pr);
  }

  pruneFindings(pr: string, findingIds: string[]) {
    if (findingIds.length === 0) {
      return [];
    }
    const existing = this.clusters.list(pr);
    const { clusters, removedClusterIds } = removeFindingsFromClusters(existing, new Set(findingIds));
    this.clusters.save(pr, clusters);
    return removedClusterIds;
  }

  async cluster(pr: PullRequest) {
    const clusters = this.clusters.list(pr.id);
    const known = new Set(clusters.flatMap((cluster) => cluster.findings));
    const findings = this.reviews
      .list(pr.id)
      .filter(isScored)
      .flatMap((run) => run.findings)
      .filter((finding) => !known.has(finding.id));
    if (findings.length === 0) {
      return { total: clusters.length, added: 0 };
    }
    const updated = await this.assign(pr, clusters, findings);
    this.clusters.save(pr.id, updated);
    return { total: updated.length, added: updated.length - clusters.length };
  }

  private async assign(pr: PullRequest, clusters: Cluster[], findings: Finding[]) {
    const blind = new Map(findings.map((finding, index) => [`f${index + 1}`, finding]));
    if (clusters.length === 0 && findings.length === 1) {
      return applyAssignments(clusters, blind, [{ finding: 'f1', cluster: 'new-1' }]);
    }
    const workspace = this.workspaces.createFor(pr);
    try {
      const known = clusters.map((cluster) => ({
        id: cluster.id,
        finding: cluster.representative,
        reports: clusterReports(cluster),
      }));
      const fresh = [...blind].map(([id, finding]) => ({ ...toIssue(finding), id }));
      this.workspaces.writeFile(workspace.repo, '.eval/clusters.json', JSON.stringify(known, null, 2));
      this.workspaces.writeFile(workspace.repo, '.eval/findings.json', JSON.stringify(fresh, null, 2));
      const startedAt = this.now().toISOString();
      const id = `cluster-${startedAt.replace(/\D/g, '').slice(0, 17)}`;
      const result = await this.runner.run(this.benchmark.clusterer, {
        cwd: workspace.repo,
        prompt: ClusterPrompt,
        transcript: this.clusters.transcriptPath(pr.id, id),
        timeoutMinutes: this.benchmark.timeoutMinutes,
      });
      const finishedAt = this.now().toISOString();
      if (result.flags.length > 0) {
        throw new Error(`the clusterer left the workspace: ${result.flags.join('; ')}`);
      }
      const written = this.workspaces.readFile(workspace.repo, '.eval/assignments.json');
      if (written === undefined) {
        const reason = detectFailureReason(result.exitCode, result.stderr, recentText(result.steps));
        throw new Error(reason ?? 'the clusterer did not write assignments.json');
      }
      const updated = applyAssignments(clusters, blind, JSON.parse(written) as Assignment[]);
      this.clusters.appendRun(pr.id, {
        id,
        pr: pr.id,
        benchmarkVersion: this.benchmark.version,
        clusterer: agentSlug(this.benchmark.clusterer),
        agent: this.benchmark.clusterer,
        harnessVersion: this.runner.version(this.benchmark.clusterer.harness),
        sandbox: result.sandbox,
        startedAt,
        finishedAt,
        durationMs: result.durationMs,
        exitCode: result.exitCode,
        usage: result.usage,
        stepCount: result.steps.length,
        toolCallCount: result.steps.filter((step) => step.kind === StepKind.Tool).length,
        flags: result.flags,
        findingsAssigned: findings.length,
        clustersBefore: clusters.length,
        clustersAfter: updated.length,
      });
      return updated;
    } finally {
      this.workspaces.remove(workspace.dir);
    }
  }
}
