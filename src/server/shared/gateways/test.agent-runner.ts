import type { Agent } from '~/domain/reviews/agent';
import { SandboxMode } from '~/domain/reviews/usage';
import type { AgentRun, AgentRunner, AgentRunOptions } from '~/server/shared/gateways/agent-runner';

type Script = (agent: Agent, options: AgentRunOptions) => Partial<AgentRun> | undefined;

type Call = {
  agent: Agent;
  options: AgentRunOptions;
};

export class TestAgentRunner implements AgentRunner {
  readonly calls: Call[] = [];
  script: Script = () => undefined;

  async run(agent: Agent, options: AgentRunOptions): Promise<AgentRun> {
    this.calls.push({ agent, options });
    return {
      exitCode: 0,
      durationMs: 1,
      usage: {},
      steps: [],
      flags: [],
      sandbox: SandboxMode.Host,
      ...this.script(agent, options),
    };
  }

  version() {
    return 'test';
  }

  sandboxFor() {
    return SandboxMode.Host;
  }
}
