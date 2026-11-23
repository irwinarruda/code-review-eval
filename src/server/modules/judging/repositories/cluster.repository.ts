import { join } from 'node:path';
import type { Cluster, ClusterRun } from '~/domain/judging/cluster';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class ClusterRepository {
  constructor(private readonly paths: Paths) {}

  list(pr: string) {
    return readJson<Cluster[]>(join(this.paths.change(pr), 'clusters.json'), []);
  }

  save(pr: string, clusters: Cluster[]) {
    writeJson(join(this.paths.change(pr), 'clusters.json'), clusters);
  }

  listRuns(pr: string) {
    return readJson<ClusterRun[]>(this.paths.clustering(pr), []);
  }

  appendRun(pr: string, run: ClusterRun) {
    writeJson(this.paths.clustering(pr), [...this.listRuns(pr), run]);
  }

  transcriptPath(pr: string, id: string) {
    return this.paths.clusterTranscript(pr, id);
  }
}
