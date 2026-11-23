import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HistoryEntryDTO, SiteResponseDTO } from '~/contracts/http/results/site';
import type { TelemetryLedgerDTO } from '~/contracts/http/results/telemetry';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class ResultsRepository {
  constructor(private readonly paths: Paths) {}

  readSite() {
    return readJson<unknown>(join(this.paths.results, 'site.json'), undefined);
  }

  saveSite(site: SiteResponseDTO) {
    writeJson(join(this.paths.results, 'site.json'), site);
  }

  saveTelemetry(ledger: TelemetryLedgerDTO) {
    writeJson(this.paths.telemetry, ledger);
  }

  readHistory() {
    return readJson<HistoryEntryDTO[]>(join(this.paths.results, 'history.json'), []);
  }

  saveHistory(history: HistoryEntryDTO[]) {
    writeJson(join(this.paths.results, 'history.json'), history);
  }

  saveReport(markdown: string) {
    mkdirSync(this.paths.results, { recursive: true });
    writeFileSync(join(this.paths.results, 'report.md'), markdown);
  }
}
