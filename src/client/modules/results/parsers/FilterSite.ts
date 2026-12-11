import type {
  ChangeDTO,
  ChangeRunDTO,
  JudgeDTO,
  ScoreDTO,
  SiteResponseDTO,
  SiteTelemetryDTO,
} from '~/contracts/http/results/site';
import type { Cluster } from '~/domain/judging/cluster';
import { Verdict, type Votes } from '~/domain/judging/verdict';
import {
  type Interval,
  judgeAgreement,
  judgeByContestant,
  judgedSoFar,
  type Score,
  type ScoredPullRequest,
  score,
} from '~/domain/results/score';
import { Harness } from '~/domain/reviews/agent';
import type { Issue } from '~/domain/reviews/review';
import type { Run } from '~/domain/reviews/run';

const EmptyIssue: Issue = { title: '', severity: '', origin: '', scenario: '', where: '', why: '', fix: '' };

function finite(value: number) {
  return Number.isFinite(value) ? value : undefined;
}

function finiteInterval([low, high]: Interval): [number, number] | undefined {
  return Number.isFinite(low) && Number.isFinite(high) ? [low, high] : undefined;
}

function average(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length === 0 ? undefined : known.reduce((sum, value) => sum + value, 0) / known.length;
}

function sumDefined(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length === 0 ? undefined : known.reduce((sum, value) => sum + value, 0);
}

function clusterIdsForRun(run: ChangeRunDTO, change: ChangeDTO) {
  if (run.findings !== undefined) {
    return run.findings;
  }
  return change.problems.filter((problem) => problem.foundBy.includes(run.contestant)).map((problem) => problem.id);
}

function toVerdict(value: string): Verdict {
  return Object.values(Verdict).find((candidate) => candidate === value) ?? Verdict.Unsure;
}

function toHarness(value?: string): Harness {
  return Object.values(Harness).find((candidate) => candidate === value) ?? Harness.Claude;
}

function isJudgedRun(run: ChangeRunDTO) {
  return run.isScored && run.confirmed !== undefined;
}

function toScoredPullRequest(change: ChangeDTO, site: SiteResponseDTO): ScoredPullRequest {
  const agentMap = new Map(site.agents.map((agent) => [agent.slug, agent]));
  const clusterFindings = new Map<string, string[]>(change.problems.map((problem) => [problem.id, []]));
  const runs: Run[] = change.runs.filter(isJudgedRun).map((run) => {
    const agent = agentMap.get(run.contestant);
    const clusterIds = clusterIdsForRun(run, change);
    const findings = clusterIds.map((clusterId, position) => {
      const id = `${run.contestant}.${run.trial}.${position + 1}`;
      clusterFindings.get(clusterId)?.push(id);
      return { id, ...EmptyIssue };
    });
    return {
      pr: change.id,
      contestant: run.contestant,
      agent: {
        harness: toHarness(agent?.harness),
        model: agent?.model ?? run.contestant,
        effort: agent?.effort ?? '',
      },
      trial: run.trial,
      skill: '',
      harnessVersion: '',
      startedAt: run.startedAt,
      durationMs: run.durationMs,
      exitCode: 0,
      usage: {
        inputTokens: run.inputTokens,
        outputTokens: run.outputTokens,
        thinkingTokens: run.thinkingTokens,
        cacheReadTokens: run.cacheReadTokens,
        cacheWriteTokens: run.cacheWriteTokens,
        totalTokens: run.totalTokens,
        costUsd: run.costUsd,
      },
      flags: run.flags,
      rareCases: 0,
      recommendations: 0,
      findings,
    };
  });

  const clusters: Cluster[] = change.problems.map((problem) => ({
    id: problem.id,
    findings: clusterFindings.get(problem.id) ?? [],
    representative: {
      ...EmptyIssue,
      title: problem.title,
      severity: problem.severity,
      where: problem.where,
      scenario: problem.scenario,
      why: problem.why,
    },
  }));

  const votes: Votes = Object.fromEntries(
    change.problems.map((problem) => [
      problem.id,
      Object.fromEntries(
        problem.votes.map((vote) => [vote.judge, { verdict: toVerdict(vote.verdict), evidence: vote.evidence }])
      ),
    ])
  );

  return { id: change.id, runs, clusters, votes };
}

function toScoreDTO(row: Score, scoredRuns: ChangeRunDTO[], site: SiteResponseDTO): ScoreDTO {
  const own = scoredRuns.filter((run) => run.contestant === row.contestant);
  const meta =
    site.agents.find((agent) => agent.slug === row.contestant) ??
    site.scores.find((item) => item.contestant === row.contestant);
  const bases = [...new Set(own.map((run) => run.costBasis).filter((basis): basis is string => Boolean(basis)))];
  return {
    contestant: row.contestant,
    harness: meta?.harness ?? '',
    model: meta?.model ?? row.contestant,
    effort: meta?.effort ?? '',
    changes: row.pullRequests,
    runs: row.runs,
    issues: row.issues,
    confirmed: row.confirmed,
    later: row.later,
    rejected: row.rejected,
    unsure: row.unsure,
    findable: row.findable,
    precision: finite(row.precision),
    recall: finite(row.recall),
    f1: finite(row.f1),
    precisionInterval: finiteInterval(row.precisionInterval),
    recallInterval: finiteInterval(row.recallInterval),
    minutesPerRun: average(own.map((run) => run.durationMs / 60_000)),
    inputTokensPerRun: average(own.map((run) => run.inputTokens)),
    outputTokensPerRun: average(own.map((run) => run.outputTokens)),
    thinkingTokensPerRun: average(own.map((run) => run.thinkingTokens)),
    cacheReadTokensPerRun: average(own.map((run) => run.cacheReadTokens)),
    totalTokensPerRun: average(own.map((run) => run.totalTokens ?? run.outputTokens)),
    costUsdPerRun: average(own.map((run) => run.costUsd)),
    costBasis: bases.length === 0 ? undefined : bases.includes('estimated') ? 'estimated' : bases[0],
    totalCostUsd: sumDefined(own.map((run) => run.costUsd)),
    totalDurationMs: own.reduce((sum, run) => sum + run.durationMs, 0),
  };
}

function filteredTelemetry(changes: ChangeDTO[]): SiteTelemetryDTO {
  const runs = changes.flatMap((change) => change.runs);
  const judgeRuns = changes.flatMap((change) => change.judgeRuns ?? []);
  const reviewDurationMs = runs.reduce((sum, run) => sum + run.durationMs, 0);
  const judgeDurationMs = judgeRuns.reduce((sum, run) => sum + run.durationMs, 0);
  const reviewCostUsd = sumDefined(runs.map((run) => run.costUsd));
  const judgeCostUsd = sumDefined(judgeRuns.map((run) => run.costUsd));
  const support = changes.flatMap((change) => (change.support ? [change.support] : []));
  return {
    reviewDurationMs,
    reviewTokens: sumDefined(runs.map((run) => run.totalTokens ?? run.outputTokens)),
    reviewCostUsd,
    judgeDurationMs,
    judgeTokens: sumDefined(judgeRuns.map((run) => run.totalTokens ?? run.outputTokens)),
    judgeCostUsd,
    totalDurationMs: reviewDurationMs + judgeDurationMs + support.reduce((sum, item) => sum + item.durationMs, 0),
    totalCostUsd: sumDefined([reviewCostUsd, judgeCostUsd, ...support.map((item) => item.costUsd)]),
  };
}

export function togglePullRequestSelection(selectedIds: string[], allIds: string[], id: string): string[] {
  if (selectedIds.length === 0) {
    return allIds.includes(id) && allIds.length > 1 ? [id] : [];
  }
  const next = selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id];
  return next.length === 0 || next.length >= allIds.length ? [] : next;
}

export function filterSiteByChanges(site: SiteResponseDTO, selectedIds: string[]): SiteResponseDTO {
  if (selectedIds.length === 0 || selectedIds.length >= site.changes.length) {
    return site;
  }
  const selected = new Set(selectedIds);
  const changes = site.changes.filter((change) => selected.has(change.id));
  const judged = changes
    .map((change) => judgedSoFar(toScoredPullRequest(change, site), site.council))
    .filter((pr) => pr.runs.length > 0);
  const judgedIds = new Set(judged.map((pr) => pr.id));
  const scoredRuns = changes
    .filter((change) => judgedIds.has(change.id))
    .flatMap((change) => change.runs.filter(isJudgedRun));
  const allJudgeRuns = changes.flatMap((change) => change.judgeRuns ?? []);
  const agreement = judgeAgreement(judged, site.council);
  const byContestant = judgeByContestant(judged, site.council);
  const judges: JudgeDTO[] = site.council.map((judge, index) => {
    const own = allJudgeRuns.filter((run) => run.judge === judge);
    const durationMs = own.length > 0 ? own.reduce((sum, run) => sum + run.durationMs, 0) : undefined;
    return {
      judge,
      fixRate: finite(agreement.fixRate[index]?.fixRate ?? Number.NaN),
      byContestant: byContestant.map((row) => ({
        contestant: row.contestant,
        fixRate: finite(row.fixRates[index] ?? Number.NaN),
      })),
      batches: own.length > 0 ? own.length : undefined,
      durationMs,
      minutesPerBatch: durationMs !== undefined && own.length > 0 ? durationMs / own.length / 60_000 : undefined,
      inputTokens: sumDefined(own.map((run) => run.inputTokens)),
      outputTokens: sumDefined(own.map((run) => run.outputTokens)),
      thinkingTokens: sumDefined(own.map((run) => run.thinkingTokens)),
      totalTokens: sumDefined(own.map((run) => run.totalTokens ?? run.outputTokens)),
      costUsd: sumDefined(own.map((run) => run.costUsd)),
    };
  });
  return {
    ...site,
    problems: agreement.clusters,
    unanimous: finite(agreement.unanimous),
    scores: score(judged, site.council)
      .map((row) => toScoreDTO(row, scoredRuns, site))
      .sort((first, second) => (second.f1 ?? -1) - (first.f1 ?? -1)),
    changes,
    judges,
    telemetry: filteredTelemetry(changes),
  };
}
