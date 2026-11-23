import type { Agent, Harness } from '~/domain/reviews/agent';
import type { Step } from '~/domain/reviews/thread';
import type { SandboxMode, Usage } from '~/domain/reviews/usage';

export type AgentRunOptions = {
  cwd: string;
  prompt: string;
  transcript: string;
  timeoutMinutes: number;
};

export type AgentRun = {
  exitCode: number;
  durationMs: number;
  usage: Usage;
  steps: Step[];
  flags: string[];
  sandbox: SandboxMode;
  stderr?: string;
};

export interface AgentRunner {
  run(agent: Agent, options: AgentRunOptions): Promise<AgentRun>;
  version(harness: Harness): string;
  sandboxFor(harness: Harness): SandboxMode;
}
