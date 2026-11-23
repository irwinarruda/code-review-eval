import type { Agent, ModelOption } from '~/domain/reviews/agent';
import type { ValueOf } from '~/domain/shared/value-of';

export const SandboxStrategy = {
  Hybrid: 'hybrid',
  Docker: 'docker',
  Host: 'host',
} as const;
export type SandboxStrategy = ValueOf<typeof SandboxStrategy>;

export type BenchmarkConfig = {
  version: string;
  trials: number;
  timeoutMinutes: number;
  models: ModelOption[];
  council: Agent[];
  clusterer: Agent;
  inspector: Agent;
};

export type Config = {
  root: string;
  home: string;
  temp: string;
  isLocal: boolean;
  sandbox: SandboxStrategy;
  dockerImage: string;
  benchmark: BenchmarkConfig;
};
