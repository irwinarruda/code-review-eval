import { SiteResponseDTO } from '~/contracts/http/results/site';
import {
  type SiteChange,
  toHistoryEntry,
  toSiteResponse,
  toTelemetryLedger,
} from '~/contracts/http/results/site-mapper';
import type { PullRequest } from '~/domain/dataset/pull-request';
import type { DatasetService } from '~/server/modules/dataset/services/dataset.service';
import type { ClusterService } from '~/server/modules/judging/services/cluster.service';
import type { JudgeService } from '~/server/modules/judging/services/judge.service';
import type { ResultsRepository } from '~/server/modules/results/repositories/results.repository';
import { reportMarkdown } from '~/server/modules/results/utils/report-markdown';
import type { ReviewService } from '~/server/modules/reviews/services/review.service';
import type { BenchmarkConfig } from '~/server/shared/config/config';

export class ResultsService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly results: ResultsRepository,
    private readonly dataset: DatasetService,
    private readonly reviews: ReviewService,
    private readonly clusters: ClusterService,
    private readonly judges: JudgeService,
    private readonly now: () => Date
  ) {}

  site() {
    const stored = this.results.readSite();
    if (stored === undefined) {
      return toSiteResponse({
        benchmarkVersion: this.benchmark.version,
        generatedAt: '',
        council: this.benchmark.council,
        changes: [],
        history: [],
      });
    }
    return SiteResponseDTO.parse(stored);
  }

  change(pr: PullRequest): SiteChange {
    return {
      pr,
      runs: this.reviews.list(pr.id),
      clusters: this.clusters.list(pr.id),
      votes: this.judges.votesFor(pr.id),
      judgeRuns: this.judges.runsFor(pr.id),
      clusterRuns: this.clusters.runsFor(pr.id),
    };
  }

  publish() {
    const input = {
      benchmarkVersion: this.benchmark.version,
      generatedAt: this.now().toISOString(),
      council: this.benchmark.council,
      changes: this.dataset.list().map((pr) => this.change(pr)),
    };
    const history = this.results.readHistory();
    const entry = toHistoryEntry(toSiteResponse({ ...input, history }));
    const last = history.at(-1);
    const hasChanged = JSON.stringify({ ...last, at: '' }) !== JSON.stringify({ ...entry, at: '' });
    const updated = hasChanged && entry.scores.length > 0 ? [...history, entry] : history;
    const site = toSiteResponse({ ...input, history: updated });
    const telemetry = toTelemetryLedger({ ...input, history: updated });
    this.results.saveHistory(updated);
    this.results.saveSite(site);
    this.results.saveTelemetry(telemetry);
    this.results.saveReport(reportMarkdown(site));
    return site;
  }
}
