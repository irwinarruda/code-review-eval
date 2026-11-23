'use client';

import { Trophy } from 'lucide-react';
import { useState } from 'react';
import { hasEfficiencyData } from '~/client/modules/results/parsers/EfficiencyChart';
import { effortChart, hasEffortComparison } from '~/client/modules/results/parsers/EffortChart';
import { filterSiteByChanges, togglePullRequestSelection } from '~/client/modules/results/parsers/FilterSite';
import { ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import { rankScores } from '~/client/modules/results/parsers/Leaderboard';
import { ListEmptyState } from '~/client/shared/components/ListEmptyState';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { TerminalPageHeader } from '~/client/shared/components/terminal/TerminalPageHeader';
import { indexSite } from '~/client/shared/utils/Contestant';
import { formatCost, formatCount, formatDuration, formatFullDay } from '~/client/shared/utils/Format';
import type { SiteResponseDTO } from '~/contracts/http/results/site';
import { ChangeList } from './ChangeList';
import { CouncilPanel } from './CouncilPanel';
import { EfficiencyChart } from './EfficiencyChart';
import { EffortChart } from './EffortChart';
import { HistoryChart } from './HistoryChart';
import { LeaderboardTable } from './LeaderboardTable';
import { PullRequestFilter } from './PullRequestFilter';
import { ScoreGuide } from './ScoreGuide';

export function LeaderboardContent({ site }: { site: SiteResponseDTO }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const allIds = site.changes.map((change) => change.id);
  const view = filterSiteByChanges(site, selectedIds);
  const isFiltered = selectedIds.length > 0;
  const scores = rankScores(view.scores);
  const index = indexSite(site);
  const runs = view.changes.reduce((total, change) => total + change.runs.length, 0);
  const hasResults = scores.length > 0;
  const hasEfforts = hasEffortComparison(effortChart(view.scores, view.history, index, ScoreMetric.F1));
  const hasEfficiency = hasEfficiencyData(view.scores);
  const versionTag = view.benchmarkVersion ? `Benchmark ${view.benchmarkVersion} · ` : '';
  const telemetryParts = [
    view.telemetry?.totalCostUsd !== undefined ? `${formatCost(view.telemetry.totalCostUsd)} total` : undefined,
    view.telemetry && view.telemetry.totalDurationMs > 0 ? formatDuration(view.telemetry.totalDurationMs) : undefined,
  ].filter(Boolean);
  const telemetrySummary = telemetryParts.length > 0 ? ` · ${telemetryParts.join(' · ')}` : '';
  const summary = `${versionTag}${formatCount(view.changes.length)} frozen pull requests, ${formatCount(runs)} review runs${telemetrySummary}. Updated ${formatFullDay(site.generatedAt)}.`;

  function onToggle(id: string) {
    setSelectedIds((current) => togglePullRequestSelection(current, allIds, id));
  }

  return (
    <>
      <TerminalPageHeader
        heading="Code review leaderboard"
        subtitle={`Which model and effort finds the real problems in a pull request, without the noise. ${site.changes.length > 0 ? summary : ''}`}
      />
      <div className="flex min-w-0 flex-col gap-8">
        <PullRequestFilter
          changes={site.changes}
          onClear={() => setSelectedIds([])}
          onToggle={onToggle}
          selectedIds={selectedIds}
        />
        {hasResults ? (
          <section aria-labelledby="leaderboard-heading">
            <SectionHeading
              id="leaderboard-heading"
              count={scores.length}
              description={
                isFiltered
                  ? `Ranked by F1 on the ${view.changes.length} selected pull request${view.changes.length === 1 ? '' : 's'}.`
                  : 'Ranked by F1. The range under precision and recall is the 95% interval.'
              }
            >
              Contestants
            </SectionHeading>
            <LeaderboardTable index={index} scores={scores} />
          </section>
        ) : (
          <ListEmptyState
            className="rounded-xl border border-border border-solid bg-card"
            description={
              isFiltered
                ? 'No judged scores exist yet for this pull request selection.'
                : 'Scores appear here once the first benchmark run is judged and published.'
            }
            icon={Trophy}
            title={isFiltered ? 'No scores for selection' : 'No results yet'}
          />
        )}
        {hasEfficiency && (
          <section aria-labelledby="efficiency-heading">
            <SectionHeading
              id="efficiency-heading"
              description="Compare score against runtime, tokens, and cost per run to spot the best trade-offs."
            >
              Score by time, tokens &amp; cost
            </SectionHeading>
            <EfficiencyChart history={view.history} index={index} scores={view.scores} />
          </section>
        )}
        {hasEfforts && (
          <section aria-labelledby="effort-heading">
            <SectionHeading
              id="effort-heading"
              description="Does more effort find more real problems? One line per model, left to right from the lowest effort."
            >
              Score by effort
            </SectionHeading>
            <EffortChart history={view.history} index={index} scores={view.scores} />
          </section>
        )}
        {site.history.length > 0 && (
          <section aria-labelledby="history-heading">
            <SectionHeading
              id="history-heading"
              description={isFiltered ? 'Full-benchmark history across all published runs.' : undefined}
            >
              Score history
            </SectionHeading>
            <HistoryChart history={site.history} index={index} />
          </section>
        )}
        <section aria-labelledby="guide-heading">
          <SectionHeading id="guide-heading">How the score works</SectionHeading>
          <ScoreGuide />
        </section>
        {view.council.length > 0 && (
          <section aria-labelledby="council-heading">
            <SectionHeading
              id="council-heading"
              description="How often each judge voted to confirm a finding, alongside judge runtime, token usage, and cost."
            >
              The council
            </SectionHeading>
            <CouncilPanel
              benchmarkVersion={view.benchmarkVersion}
              council={view.council}
              index={index}
              judges={view.judges}
              problems={view.problems}
              scores={scores}
              unanimous={view.unanimous}
            />
          </section>
        )}
        {view.changes.length > 0 && (
          <section aria-labelledby="changes-heading">
            <SectionHeading id="changes-heading" count={view.changes.length}>
              Pull requests
            </SectionHeading>
            <ChangeList changes={view.changes} />
          </section>
        )}
      </div>
    </>
  );
}
