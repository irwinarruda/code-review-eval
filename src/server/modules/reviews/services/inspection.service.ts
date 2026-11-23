import { agentSlug } from '~/domain/reviews/agent';
import { detectFailureReason, parseInspection, type Run } from '~/domain/reviews/run';
import { recentText, StepKind } from '~/domain/reviews/thread';
import type { RunRepository } from '~/server/modules/reviews/repositories/run.repository';
import { InspectionPrompt } from '~/server/modules/reviews/utils/inspection-prompt';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

export class InspectionService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly runs: RunRepository,
    private readonly workspaces: WorkspaceGateway,
    private readonly runner: AgentRunner,
    private readonly now: () => Date
  ) {}

  async inspect(run: Run) {
    const dir = this.workspaces.createEmpty();
    try {
      this.workspaces.writeFile(dir, 'thread.json', JSON.stringify(this.runs.readThread(run), null, 2));
      this.workspaces.writeFile(dir, 'signals.json', JSON.stringify(run.flags, null, 2));
      this.workspaces.writeFile(dir, 'review.md', this.runs.readReview(run) ?? '');
      const startedAt = this.now().toISOString();
      const result = await this.runner.run(this.benchmark.inspector, {
        cwd: dir,
        prompt: InspectionPrompt,
        transcript: this.runs.inspectionTranscriptPath(run.pr, run.contestant, run.trial),
        timeoutMinutes: this.benchmark.timeoutMinutes,
      });
      const finishedAt = this.now().toISOString();
      const verdict = this.workspaces.readFile(dir, 'verdict.json');
      if (verdict === undefined) {
        const reason = detectFailureReason(result.exitCode, result.stderr, recentText(result.steps));
        throw new Error(reason ?? 'the inspector did not write verdict.json');
      }
      const parsed = parseInspection(verdict, agentSlug(this.benchmark.inspector));
      const inspected: Run = {
        ...run,
        inspection: {
          ...parsed,
          startedAt,
          finishedAt,
          durationMs: result.durationMs,
          exitCode: result.exitCode,
          harnessVersion: this.runner.version(this.benchmark.inspector.harness),
          sandbox: result.sandbox,
          usage: result.usage,
          stepCount: result.steps.length,
          toolCallCount: result.steps.filter((step) => step.kind === StepKind.Tool).length,
        },
      };
      this.runs.save(inspected);
      return inspected;
    } finally {
      this.workspaces.remove(dir);
    }
  }
}
