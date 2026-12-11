import {
  type ChangeDTO,
  type ChangeRunDTO,
  type HistoryEntryDTO,
  type JudgeDTO,
  type JudgeRunSummaryDTO,
  type ScoreDTO,
  SiteResponseDTO,
  type SiteTelemetryDTO,
  type SupportTelemetryDTO,
} from '~/contracts/http/results/site';
import { TelemetryLedgerDTO } from '~/contracts/http/results/telemetry';
import type { PullRequest } from '~/domain/dataset/pull-request';
import type { Cluster, ClusterRun } from '~/domain/judging/cluster';
import type { JudgeRun } from '~/domain/judging/judge-run';
import { Verdict, type Votes } from '~/domain/judging/verdict';
import {
  clusterVerdicts,
  type Interval,
  judgeAgreement,
  judgeByContestant,
  judgedSoFar,
  type Score,
  type ScoredPullRequest,
  score,
} from '~/domain/results/score';
import { type Agent, agentSlug } from '~/domain/reviews/agent';
import { enrichUsageCost } from '~/domain/reviews/pricing';
import { isScored, type Run } from '~/domain/reviews/run';
import { CostBasis, effectiveCostUsd, effectiveTotalTokens, sumUsage, type Usage } from '~/domain/reviews/usage';

export type SiteChange = {
  pr: PullRequest;
  runs: Run[];
  clusters: Cluster[];
  votes: Votes;
  judgeRuns?: JudgeRun[];
  clusterRuns?: ClusterRun[];
};

export type SiteInput = {
  benchmarkVersion?: string;
  generatedAt: string;
  council: Agent[];
  changes: SiteChange[];
  history: HistoryEntryDTO[];
};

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

function enrichedUsage(model: string, usage: Usage) {
  return enrichUsageCost(model, usage);
}

function costBasisOf(usages: Usage[]) {
  const bases = [
    ...new Set(usages.map((usage) => usage.costBasis).filter((basis): basis is CostBasis => Boolean(basis))),
  ];
  if (bases.length === 0) {
    return undefined;
  }
  return bases.includes(CostBasis.Estimated) ? CostBasis.Estimated : CostBasis.Reported;
}

function toScore(row: Score, runs: Run[]): ScoreDTO {
  const own = runs.filter((run) => run.contestant === row.contestant);
  const agent = own[0]?.agent;
  const usages = own.map((run) => enrichedUsage(run.agent.model, run.usage));
  return {
    contestant: row.contestant,
    harness: agent?.harness ?? '',
    model: agent?.model ?? row.contestant,
    effort: agent?.effort ?? '',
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
    inputTokensPerRun: average(usages.map((usage) => usage.inputTokens)),
    outputTokensPerRun: average(usages.map((usage) => usage.outputTokens)),
    thinkingTokensPerRun: average(usages.map((usage) => usage.thinkingTokens)),
    cacheReadTokensPerRun: average(usages.map((usage) => usage.cacheReadTokens)),
    totalTokensPerRun: average(usages.map(effectiveTotalTokens)),
    costUsdPerRun: average(usages.map(effectiveCostUsd)),
    costBasis: costBasisOf(usages),
    totalCostUsd: sumDefined(usages.map(effectiveCostUsd)),
    totalDurationMs: own.reduce((sum, run) => sum + run.durationMs, 0),
  };
}

function judgedPartOf(change: SiteChange, council: string[]) {
  return judgedSoFar(
    { id: change.pr.id, runs: change.runs.filter(isScored), clusters: change.clusters, votes: change.votes },
    council
  );
}

function verdictsOf(judged: ScoredPullRequest, council: string[]) {
  return judged.runs.length > 0 ? clusterVerdicts(judged, council) : undefined;
}

function toRun(run: Run, change: SiteChange, judged: ScoredPullRequest, verdicts?: Map<string, Verdict>): ChangeRunDTO {
  const clusterOf = new Map(
    change.clusters.flatMap((cluster) => cluster.findings.map((id) => [id, cluster.id] as const))
  );
  const findings = run.findings.flatMap((finding) => {
    const cluster = clusterOf.get(finding.id);
    return cluster ? [cluster] : [];
  });
  const found = change.clusters.filter(
    (cluster) =>
      verdicts?.get(cluster.id) === Verdict.Fix && run.findings.some((finding) => cluster.findings.includes(finding.id))
  );
  const usage = enrichedUsage(run.agent.model, run.usage);
  const inspectionUsage = run.inspection?.usage
    ? enrichedUsage(run.inspection.inspector, run.inspection.usage)
    : undefined;
  return {
    contestant: run.contestant,
    trial: run.trial,
    benchmarkVersion: run.benchmarkVersion,
    sandbox: run.sandbox,
    issues: run.findings.length,
    confirmed: verdicts && (!isScored(run) || judged.runs.includes(run)) ? found.length : undefined,
    findings: findings.length > 0 ? findings : undefined,
    isScored: isScored(run),
    integrity: run.inspection?.verdict,
    integrityEvidence: run.inspection?.evidence,
    flags: run.flags,
    exitCode: run.exitCode,
    formatError: run.formatError,
    failureReason: run.failureReason,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    durationMs: run.durationMs,
    durationApiMs: usage.durationApiMs,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    thinkingTokens: usage.thinkingTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    totalTokens: effectiveTotalTokens(usage),
    costUsd: effectiveCostUsd(usage),
    costBasis: usage.costBasis,
    numTurns: usage.numTurns,
    stepCount: run.stepCount,
    toolCallCount: run.toolCallCount,
    inspectionDurationMs: run.inspection?.durationMs,
    inspectionCostUsd: inspectionUsage ? effectiveCostUsd(inspectionUsage) : undefined,
  };
}

function toJudgeRunSummary(run: JudgeRun): JudgeRunSummaryDTO {
  const usage = enrichedUsage(run.agent.model, run.usage);
  return {
    id: run.id,
    judge: run.judge,
    benchmarkVersion: run.benchmarkVersion,
    sandbox: run.sandbox,
    clusters: run.clusters.length,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    durationMs: run.durationMs,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    thinkingTokens: usage.thinkingTokens,
    cacheReadTokens: usage.cacheReadTokens,
    totalTokens: effectiveTotalTokens(usage),
    costUsd: effectiveCostUsd(usage),
    costBasis: usage.costBasis,
    numTurns: usage.numTurns,
  };
}

export function toChangeRun(run: Run, change: SiteChange, council: string[]) {
  const judged = judgedPartOf(change, council);
  return toRun(run, change, judged, verdictsOf(judged, council));
}

function toChange(change: SiteChange, council: string[]): ChangeDTO {
  const judged = judgedPartOf(change, council);
  const verdicts = verdictsOf(judged, council);
  const councilSet = new Set(council);
  const contestantOf = new Map(
    change.runs.flatMap((run) => run.findings.map((finding) => [finding.id, run.contestant]))
  );
  const judgeRuns = (change.judgeRuns ?? []).filter((run) => councilSet.has(run.judge)).map(toJudgeRunSummary);
  return {
    id: change.pr.id,
    repo: change.pr.repo,
    number: change.pr.number,
    title: change.pr.title,
    url: `https://github.com/${change.pr.repo}/pull/${change.pr.number}`,
    additions: change.pr.additions,
    deletions: change.pr.deletions,
    problems: change.clusters.map((cluster) => ({
      id: cluster.id,
      title: cluster.representative.title,
      severity: cluster.representative.severity,
      where: cluster.representative.where,
      scenario: cluster.representative.scenario,
      why: cluster.representative.why,
      verdict: verdicts?.get(cluster.id),
      votes: council.flatMap((judge) => {
        const vote = change.votes[cluster.id]?.[judge];
        return vote ? [{ judge, ...vote }] : [];
      }),
      foundBy: [...new Set(cluster.findings.flatMap((id) => contestantOf.get(id) ?? []))].sort(),
    })),
    runs: change.runs.map((run) => toRun(run, change, judged, verdicts)),
    judgeRuns: judgeRuns.length > 0 ? judgeRuns : undefined,
    support: supportTelemetry(change),
  };
}

function judgeTelemetry(judge: string, judgeRuns: JudgeRun[]) {
  const own = judgeRuns.filter((run) => run.judge === judge);
  if (own.length === 0) {
    return {};
  }
  const totals = sumUsage(own.map((run) => enrichedUsage(run.agent.model, run.usage)));
  const durationMs = own.reduce((sum, run) => sum + run.durationMs, 0);
  return {
    batches: own.length,
    durationMs,
    minutesPerBatch: durationMs / own.length / 60_000,
    inputTokens: totals.inputTokens,
    outputTokens: totals.outputTokens,
    thinkingTokens: totals.thinkingTokens,
    totalTokens: totals.totalTokens,
    costUsd: totals.costUsd,
  };
}

function supportTelemetry(change: SiteChange): SupportTelemetryDTO {
  const inspections = change.runs.flatMap((run) => (run.inspection ? [run.inspection] : []));
  const clusterRuns = change.clusterRuns ?? [];
  const usage = sumUsage([
    ...inspections.flatMap((inspection) =>
      inspection.usage ? [enrichedUsage(inspection.inspector, inspection.usage)] : []
    ),
    ...clusterRuns.map((run) => enrichedUsage(run.agent.model, run.usage)),
  ]);
  return {
    durationMs:
      inspections.reduce((sum, inspection) => sum + (inspection.durationMs ?? 0), 0) +
      clusterRuns.reduce((sum, run) => sum + run.durationMs, 0),
    costUsd: usage.costUsd,
  };
}

function siteTelemetry(runs: Run[], judgeRuns: JudgeRun[], support: SupportTelemetryDTO[]): SiteTelemetryDTO {
  const reviewUsage = sumUsage(runs.map((run) => enrichedUsage(run.agent.model, run.usage)));
  const judgeUsage = sumUsage(judgeRuns.map((run) => enrichedUsage(run.agent.model, run.usage)));
  const reviewDurationMs = runs.reduce((sum, run) => sum + run.durationMs, 0);
  const judgeDurationMs = judgeRuns.reduce((sum, run) => sum + run.durationMs, 0);
  return {
    reviewDurationMs,
    reviewTokens: reviewUsage.totalTokens,
    reviewCostUsd: reviewUsage.costUsd,
    judgeDurationMs,
    judgeTokens: judgeUsage.totalTokens,
    judgeCostUsd: judgeUsage.costUsd,
    totalDurationMs: reviewDurationMs + judgeDurationMs + support.reduce((sum, item) => sum + item.durationMs, 0),
    totalCostUsd: sumDefined([reviewUsage.costUsd, judgeUsage.costUsd, ...support.map((item) => item.costUsd)]),
  };
}

export function toSiteResponse(input: SiteInput): SiteResponseDTO {
  const council = input.council.map(agentSlug);
  const everyone = [...input.council, ...input.changes.flatMap((change) => change.runs.map((run) => run.agent))];
  const agents = new Map(everyone.map((agent) => [agentSlug(agent), { slug: agentSlug(agent), ...agent }]));
  const scored = input.changes
    .map((change) => judgedPartOf(change, council))
    .filter((change) => change.runs.length > 0);
  const runs = scored.flatMap((change) => change.runs);
  const allRuns = input.changes.flatMap((change) => change.runs);
  const allJudgeRuns = input.changes.flatMap((change) => change.judgeRuns ?? []);
  const agreement = judgeAgreement(scored, council);
  const byContestant = judgeByContestant(scored, council);
  const judges: JudgeDTO[] = council.map((judge, index) => ({
    judge,
    fixRate: finite(agreement.fixRate[index]?.fixRate ?? Number.NaN),
    byContestant: byContestant.map((row) => ({
      contestant: row.contestant,
      fixRate: finite(row.fixRates[index] ?? Number.NaN),
    })),
    ...judgeTelemetry(judge, allJudgeRuns),
  }));
  return SiteResponseDTO.parse({
    benchmarkVersion: input.benchmarkVersion,
    generatedAt: input.generatedAt,
    council,
    agents: [...agents.values()],
    problems: agreement.clusters,
    unanimous: finite(agreement.unanimous),
    scores: score(scored, council)
      .map((row) => toScore(row, runs))
      .sort((a, b) => (b.f1 ?? -1) - (a.f1 ?? -1)),
    history: input.history,
    changes: input.changes.filter((change) => change.runs.length > 0).map((change) => toChange(change, council)),
    judges,
    telemetry: siteTelemetry(allRuns, allJudgeRuns, input.changes.map(supportTelemetry)),
  });
}

export function toHistoryEntry(site: SiteResponseDTO): HistoryEntryDTO {
  return {
    at: site.generatedAt,
    benchmarkVersion: site.benchmarkVersion,
    changes: site.changes.filter((change) => change.problems.every((problem) => problem.verdict !== undefined)).length,
    runs: site.scores.reduce((sum, row) => sum + row.runs, 0),
    council: site.council,
    scores: site.scores.map((row) => ({
      contestant: row.contestant,
      precision: row.precision,
      recall: row.recall,
      f1: row.f1,
    })),
  };
}

export function toTelemetryLedger(input: SiteInput): TelemetryLedgerDTO {
  const reviews = input.changes.flatMap((change) =>
    change.runs.map((run) => ({ ...run, usage: enrichedUsage(run.agent.model, run.usage) }))
  );
  const clusters = input.changes.flatMap((change) =>
    (change.clusterRuns ?? []).map((run) => ({ ...run, usage: enrichedUsage(run.agent.model, run.usage) }))
  );
  const judges = input.changes.flatMap((change) =>
    (change.judgeRuns ?? []).map((run) => ({ ...run, usage: enrichedUsage(run.agent.model, run.usage) }))
  );
  const inspections = reviews.flatMap((run) => (run.inspection ? [run.inspection] : []));
  const reviewUsage = sumUsage(reviews.map((run) => run.usage));
  const inspectionUsage = sumUsage(
    inspections.flatMap((inspection) =>
      inspection.usage ? [enrichedUsage(inspection.inspector, inspection.usage)] : []
    )
  );
  const clusterUsage = sumUsage(clusters.map((run) => run.usage));
  const judgeUsage = sumUsage(judges.map((run) => run.usage));
  const reviewDurationMs = reviews.reduce((sum, run) => sum + run.durationMs, 0);
  const inspectionDurationMs = inspections.reduce((sum, inspection) => sum + (inspection.durationMs ?? 0), 0);
  const clusterDurationMs = clusters.reduce((sum, run) => sum + run.durationMs, 0);
  const judgeDurationMs = judges.reduce((sum, run) => sum + run.durationMs, 0);
  return TelemetryLedgerDTO.parse({
    schemaVersion: 1,
    benchmarkVersion: input.benchmarkVersion ?? 'v1',
    generatedAt: input.generatedAt,
    council: input.council.map(agentSlug),
    totals: {
      reviews: { runs: reviews.length, durationMs: reviewDurationMs, usage: reviewUsage },
      inspections: { runs: inspections.length, durationMs: inspectionDurationMs, usage: inspectionUsage },
      clustering: { runs: clusters.length, durationMs: clusterDurationMs, usage: clusterUsage },
      judging: { runs: judges.length, durationMs: judgeDurationMs, usage: judgeUsage },
      durationMs: reviewDurationMs + inspectionDurationMs + clusterDurationMs + judgeDurationMs,
      totalTokens: sumDefined([
        reviewUsage.totalTokens,
        inspectionUsage.totalTokens,
        clusterUsage.totalTokens,
        judgeUsage.totalTokens,
      ]),
      costUsd: sumDefined([reviewUsage.costUsd, inspectionUsage.costUsd, clusterUsage.costUsd, judgeUsage.costUsd]),
    },
    reviews,
    clusters,
    judges,
  });
}
