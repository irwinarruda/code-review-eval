import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { PullRequest } from '~/domain/dataset/pull-request';
import type { Workspace, WorkspaceGateway } from '~/server/shared/gateways/workspace';
import { exec } from '~/server/shared/utils/exec';

const SnapshotIdentity = {
  GIT_AUTHOR_NAME: 'eval',
  GIT_AUTHOR_EMAIL: 'eval@localhost',
  GIT_AUTHOR_DATE: '2000-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'eval',
  GIT_COMMITTER_EMAIL: 'eval@localhost',
  GIT_COMMITTER_DATE: '2000-01-01T00:00:00Z',
};

export function repositoryCache(reposDir: string, repo: string) {
  return join(reposDir, `${repo.replace('/', '__')}.git`);
}

export class GitWorkspaceGateway implements WorkspaceGateway {
  constructor(
    private readonly reposDir: string,
    private readonly temp: string,
    private readonly environment: NodeJS.ProcessEnv
  ) {}

  createFor(pr: PullRequest): Workspace {
    const cache = repositoryCache(this.reposDir, pr.repo);
    const env = { ...this.environment, ...SnapshotIdentity };
    const base = exec('git', ['commit-tree', `${pr.base}^{tree}`, '-m', 'base'], { cwd: cache, env });
    const head = exec('git', ['commit-tree', `${pr.head}^{tree}`, '-p', base, '-m', pr.title], { cwd: cache, env });
    const ref = `refs/eval/snapshot-${head}`;
    exec('git', ['update-ref', ref, head], { cwd: cache, env });
    const dir = mkdtempSync(join(this.temp, 'change-'));
    const repo = join(dir, 'repo');
    exec('git', ['init', '--quiet', '-b', 'pr', repo], { env });
    exec('git', ['fetch', '--quiet', cache, ref], { cwd: repo, env });
    exec('git', ['reset', '--quiet', '--hard', 'FETCH_HEAD'], { cwd: repo, env });
    exec('git', ['branch', 'base', 'pr~1'], { cwd: repo, env });
    rmSync(join(repo, '.git', 'FETCH_HEAD'));
    appendFileSync(join(repo, '.git', 'info', 'exclude'), '.reviews/\n.eval/\n');
    const changedFiles = exec('git', ['diff', '--name-only', 'base...pr'], { cwd: repo, env })
      .split('\n')
      .filter(Boolean);
    return { dir, repo, base, head, changedFiles };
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
    rmSync(dir, { recursive: true, force: true });
  }
}
