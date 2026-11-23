import type { PullRequest } from '~/domain/dataset/pull-request';

export type Workspace = {
  dir: string;
  repo: string;
  base: string;
  head: string;
  changedFiles: string[];
};

export interface WorkspaceGateway {
  createFor(pr: PullRequest): Workspace;
  createEmpty(): string;
  makeDirectory(root: string, path: string): void;
  writeFile(root: string, path: string, content: string): void;
  readFile(root: string, path: string): string | undefined;
  remove(dir: string): void;
}
