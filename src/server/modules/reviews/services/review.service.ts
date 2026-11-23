import type { PullRequest } from '~/domain/dataset/pull-request';
import { type Agent, agentSlug } from '~/domain/reviews/agent';
import { parseReview, type Review } from '~/domain/reviews/review';
import { detectFailureReason, type Run } from '~/domain/reviews/run';
import { recentText, StepKind } from '~/domain/reviews/thread';
import type { RunRepository } from '~/server/modules/reviews/repositories/run.repository';
import type { SkillRepository } from '~/server/modules/reviews/repositories/skill.repository';
import { ReviewDirectory, reviewPrompt } from '~/server/modules/reviews/utils/review-prompt';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import { NotFoundException } from '~/server/shared/errors/application-errors';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

export class ReviewService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly runs: RunRepository,
    private readonly skills: SkillRepository,
    private readonly workspaces: WorkspaceGateway,
    private readonly runner: AgentRunner,
    private readonly now: () => Date
  ) {}

  find(pr: string, contestant: string, trial: number) {
    return this.runs.find(pr, contestant, trial);
  }

  get(pr: string, contestant: string, trial: number) {
    const run = this.runs.find(pr, contestant, trial);
    if (!run) {
      throw new NotFoundException(`No run for ${pr} ${contestant} trial ${trial}`);
    }
    return run;
  }

  list(pr: string) {
    return this.runs.list(pr);
  }

  detail(run: Run) {
    return { run, review: this.runs.readReview(run), thread: this.runs.readThread(run) };
  }

  remove(pr: string, contestant: string, trial: number) {
    const existing = this.runs.find(pr, contestant, trial);
    this.runs.remove(pr, contestant, trial);
    return existing ? existing.findings.map((finding) => finding.id) : [];
  }

  async review(pr: PullRequest, agent: Agent, trial: number) {
    const workspace = this.workspaces.createFor(pr);
    try {
      const skill = this.skills.load('code-review');
      const contestant = agentSlug(agent);
      const startedAt = this.now().toISOString();
      this.workspaces.makeDirectory(workspace.repo, ReviewDirectory);
      const result = await this.runner.run(agent, {
        cwd: workspace.repo,
        prompt: reviewPrompt(skill.text, pr, workspace),
        transcript: this.runs.transcriptPath(pr.id, contestant, trial),
        timeoutMinutes: this.benchmark.timeoutMinutes,
      });
      const finishedAt = this.now().toISOString();
      const markdown = this.workspaces.readFile(workspace.repo, `${ReviewDirectory}/index.md`);
      const parsed = readReview(markdown);
      const failureReason =
        result.exitCode !== 0 || parsed.formatError !== undefined
          ? detectFailureReason(result.exitCode, result.stderr, recentText(result.steps))
          : undefined;
      const run: Run = {
        pr: pr.id,
        benchmarkVersion: this.benchmark.version,
        contestant,
        agent,
        trial,
        skill: skill.hash,
        harnessVersion: this.runner.version(agent.harness),
        sandbox: result.sandbox,
        startedAt,
        finishedAt,
        durationMs: result.durationMs,
        exitCode: result.exitCode,
        usage: result.usage,
        stepCount: result.steps.length,
        toolCallCount: result.steps.filter((step) => step.kind === StepKind.Tool).length,
        flags: result.flags,
        formatError: parsed.formatError,
        failureReason,
        rareCases: parsed.review.rareCases,
        recommendations: parsed.review.recommendations,
        findings: parsed.review.issues.map((issue, index) => ({ id: `${contestant}.${trial}.${index + 1}`, ...issue })),
      };
      this.runs.save(run);
      this.runs.saveThread(run, result.steps);
      if (markdown !== undefined) {
        this.runs.saveReview(run, markdown);
      }
      return run;
    } finally {
      this.workspaces.remove(workspace.dir);
    }
  }
}

function readReview(markdown?: string): { review: Review; formatError?: string } {
  const empty: Review = { issues: [], rareCases: 0, recommendations: 0 };
  if (markdown === undefined) {
    return { review: empty, formatError: 'index.md was not written' };
  }
  try {
    return { review: parseReview(markdown) };
  } catch (error) {
    return { review: empty, formatError: error instanceof Error ? error.message : String(error) };
  }
}
