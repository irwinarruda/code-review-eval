import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { PullRequest } from '~/domain/dataset/pull-request';
import type { Workspace, WorkspaceGateway } from '~/server/shared/gateways/workspace';

export class TestWorkspaceGateway implements WorkspaceGateway {
  readonly removed: string[] = [];

  constructor(private readonly temp: string) {}

  createFor(pr: PullRequest): Workspace {
    const dir = mkdtempSync(join(this.temp, 'change-'));
    const repo = join(dir, 'repo');
    mkdirSync(repo);
    return { dir, repo, base: `base-of-${pr.id}`, head: `head-of-${pr.id}`, changedFiles: ['src/changed.ts'] };
  }

  createEmpty() {
    return mkdtempSync(join(this.temp, 'task-'));
  }

  makeDirectory(root: string, path: string) {
    mkdirSync(join(root, path), { recursive: true });
  }

  writeFile(root: string, path: string, content: string) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }

  readFile(root: string, path: string) {
    return existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined;
  }

  remove(dir: string) {
    this.removed.push(dir);
    rmSync(dir, { recursive: true, force: true });
  }
}
