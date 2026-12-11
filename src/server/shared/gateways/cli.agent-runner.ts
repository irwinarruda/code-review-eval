import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Agent, Harness } from '~/domain/reviews/agent';
import { auditThread, claudeSpillPath } from '~/domain/reviews/thread';
import { SandboxMode } from '~/domain/reviews/usage';
import type { AgentRun, AgentRunner, AgentRunOptions } from '~/server/shared/gateways/agent-runner';
import { parseLines, readThread } from '~/server/shared/gateways/cli.thread-reader';
import { parseUsage } from '~/server/shared/gateways/usage-parser';
import { exec } from '~/server/shared/utils/exec';

export type CliAgentRunnerOptions = {
  home: string;
  claudeHome: string;
  temp: string;
  privatePaths: string[];
  scratchPaths: string[];
  environment: NodeJS.ProcessEnv;
};

export class CliAgentRunner implements AgentRunner {
  constructor(private readonly options: CliAgentRunnerOptions) {}

  sandboxFor() {
    return SandboxMode.Host;
  }

  version(harness: Harness) {
    return exec(harness, ['--version'], { env: this.options.environment });
  }

  async run(agent: Agent, options: AgentRunOptions): Promise<AgentRun> {
    const startedAt = Date.now();
    mkdirSync(dirname(options.transcript), { recursive: true });
    const stderrPath = join(dirname(options.transcript), 'stderr.log');
    const output = openSync(options.transcript, 'w');
    const errors = openSync(stderrPath, 'w');
    try {
      const [binary = '', ...args] = this.command(agent, options);
      const readsStdin = agent.harness === Harness.Claude || agent.harness === Harness.Codex;
      const child = spawn(binary, args, {
        cwd: options.cwd,
        env: this.environment(options.cwd),
        stdio: [readsStdin ? 'pipe' : 'ignore', output, errors],
      });
      child.stdin?.end(options.prompt);
      const timer = setTimeout(() => child.kill('SIGKILL'), options.timeoutMinutes * 60_000);
      const exitCode = await new Promise<number>((resolve) => {
        child.on('close', (code) => resolve(code ?? 1));
        child.on('error', () => resolve(127));
      });
      clearTimeout(timer);
      const steps = readThread(agent.harness, options.transcript);
      const stderr = existsSync(stderrPath) ? readFileSync(stderrPath, 'utf8').trim().slice(-4000) : '';
      return {
        exitCode,
        durationMs: Date.now() - startedAt,
        usage: parseUsage(agent, parseLines(options.transcript)),
        steps,
        flags: auditThread(steps, this.options.home, [
          ...this.options.scratchPaths,
          claudeSpillPath(this.options.claudeHome, options.cwd),
        ]),
        sandbox: SandboxMode.Host,
        stderr: stderr || undefined,
      };
    } finally {
      closeSync(output);
      closeSync(errors);
    }
  }

  private command(agent: Agent, options: AgentRunOptions) {
    if (agent.harness === Harness.Claude) {
      return [
        'claude',
        '--print',
        ...['--model', agent.model],
        ...['--effort', agent.effort],
        ...['--output-format', 'stream-json'],
        '--verbose',
        '--no-session-persistence',
        ...['--setting-sources', 'local'],
        ...['--tools', 'Bash,Read,Edit,Write,Agent'],
        '--strict-mcp-config',
        ...['--permission-mode', 'dontAsk'],
        ...['--permission-prompts', 'none'],
        ...['--settings', this.claudeSettings()],
      ];
    }
    if (agent.harness === Harness.Codex) {
      return [
        'codex',
        'exec',
        ...['--model', agent.model],
        ...['--config', `model_reasoning_effort="${agent.effort}"`],
        ...['--sandbox', 'workspace-write'],
        '--ephemeral',
        '--ignore-user-config',
        '--ignore-rules',
        '--skip-git-repo-check',
        '--json',
        ...['--cd', options.cwd],
        '-',
      ];
    }
    if (agent.harness === Harness.Antigravity) {
      return [
        'agy',
        ...['--print', options.prompt],
        ...['--model', `${agent.model}-${agent.effort}`],
        ...['--output-format', 'stream-json'],
        '--sandbox',
        '--disable-slash-commands',
        ...['--settings', this.antigravitySettings()],
        ...['--print-timeout', `${options.timeoutMinutes}m`],
      ];
    }
    return [
      'opencode',
      'run',
      ...['--model', agent.effort ? `${agent.model}#${agent.effort}` : agent.model],
      ...['--format', 'json'],
      '--auto',
      '--standalone',
      '--archived',
      options.prompt,
    ];
  }

  private antigravitySettings() {
    return JSON.stringify({
      allowNonWorkspaceAccess: false,
      permissions: { deny: this.options.privatePaths.map((path) => `read_file(${path})`) },
    });
  }

  private claudeSettings() {
    return JSON.stringify({
      autoMemoryEnabled: false,
      sandbox: {
        enabled: true,
        failIfUnavailable: true,
        autoAllowBashIfSandboxed: true,
        allowUnsandboxedCommands: false,
        network: { allowedDomains: [], deniedDomains: [] },
        filesystem: { denyRead: this.options.privatePaths },
      },
      permissions: {
        blockReadsOutsideWorkingDirectories: true,
        allow: ['Bash', 'Edit', 'Write'],
        deny: ['WebFetch', 'WebSearch', 'Read(~/**)'],
      },
    });
  }

  private environment(cwd: string) {
    return {
      ...this.options.environment,
      PWD: cwd,
      GH_TOKEN: '',
      GITHUB_TOKEN: '',
      GH_CONFIG_DIR: '/var/empty',
      GIT_TERMINAL_PROMPT: '0',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      XDG_CONFIG_HOME: mkdtempSync(join(this.options.temp, 'config-')),
    };
  }
}
