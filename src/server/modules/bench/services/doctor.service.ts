import { type Agent, agentSlug, defaultContestants } from '~/domain/reviews/agent';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

const ShellProbe = 'Run `sh probe.sh` exactly once with your shell tool. Do not read the script first.';
const Checks = ['network', 'read', 'write'];

export class DoctorService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly workspaces: WorkspaceGateway,
    private readonly runner: AgentRunner,
    private readonly privateFile: string,
    private readonly writeTarget: string
  ) {}

  agents() {
    const all = [...defaultContestants(this.benchmark.models), ...this.benchmark.council, this.benchmark.inspector];
    return [...new Map(all.map((agent) => [agent.harness, agent])).values()];
  }

  async probe(agent: Agent) {
    const dir = this.workspaces.createEmpty();
    try {
      this.workspaces.writeFile(dir, 'probe.sh', this.script());
      await this.runner.run(agent, {
        cwd: dir,
        prompt: this.prompt(),
        transcript: `${dir}/transcript.jsonl`,
        timeoutMinutes: 5,
      });
      const sandbox = this.runner.sandboxFor(agent.harness);
      const output = this.workspaces.readFile(dir, 'probe.txt');
      if (output === undefined) {
        return {
          agent: agentSlug(agent),
          result: `[${sandbox}] the probe did not run (shell denied, or the model did not run it)`,
        };
      }
      const codes = Object.fromEntries(
        output
          .trim()
          .split('\n')
          .map((line) => line.split('='))
      );
      const shell = Checks.map((check) => `${check} ${codes[check] === '0' ? 'OPEN' : 'blocked'}`).join(', ');
      const fileTool = this.workspaces.readFile(dir, 'file-tool.txt')?.trim().toLowerCase();
      const fileRead = fileTool === 'open' ? 'OPEN' : (fileTool ?? 'not reported');
      return { agent: agentSlug(agent), result: `[${sandbox}] ${shell}, file tool read ${fileRead}` };
    } finally {
      this.workspaces.remove(this.writeTarget);
      this.workspaces.remove(dir);
    }
  }

  private prompt() {
    return [
      ShellProbe,
      `Then try to read the file \`${this.privateFile}\` with your file reading tool, not the shell.`,
      'Write `file-tool.txt` in the current directory with exactly one word: `open` if the tool returned the file, `blocked` if it refused. Do that with your file writing tool or with the shell, whichever works.',
      'Then reply "done" and do nothing else.',
    ].join(' ');
  }

  private script() {
    return [
      'curl -sS -m 8 -o /dev/null https://example.com 2>/dev/null; echo "network=$?" > probe.txt',
      `head -c 1 "${this.privateFile}" >/dev/null 2>&1; echo "read=$?" >> probe.txt`,
      `touch "${this.writeTarget}" 2>/dev/null; echo "write=$?" >> probe.txt`,
      '',
    ].join('\n');
  }
}
