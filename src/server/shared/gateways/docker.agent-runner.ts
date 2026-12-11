import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Agent, Harness } from '~/domain/reviews/agent';
import { auditThread } from '~/domain/reviews/thread';
import { SandboxMode } from '~/domain/reviews/usage';
import { SandboxStrategy } from '~/server/shared/config/config';
import type { AgentRun, AgentRunner, AgentRunOptions } from '~/server/shared/gateways/agent-runner';
import { parseLines, readThread } from '~/server/shared/gateways/cli.thread-reader';
import { startEgressProxy } from '~/server/shared/gateways/egress-proxy';
import { parseUsage } from '~/server/shared/gateways/usage-parser';
import { exec } from '~/server/shared/utils/exec';

const ContainerWorkspace = '/workspace';
const DockerSupportedHarnesses = new Set<Harness>([Harness.Claude, Harness.Codex, Harness.OpenCode]);

export type DockerAgentRunnerOptions = {
  image: string;
  home: string;
  codexHome: string;
  environment: NodeJS.ProcessEnv;
};

type DockerCommandInput = {
  containerName: string;
  image: string;
  agent: Agent;
  cwd: string;
  prompt: string;
  proxyPort: number;
  envPass: string[];
  mounts: string[];
};

export function dockerAuthMounts(harness: Harness, home: string, codexHome: string) {
  if (harness === Harness.Codex) {
    const auth = join(codexHome, 'auth.json');
    return existsSync(auth) ? [`${auth}:/home/eval/.codex/auth.json:ro`] : [];
  }
  if (harness === Harness.OpenCode) {
    const auth = join(home, '.local', 'share', 'opencode', 'auth.json');
    return existsSync(auth) ? [`${auth}:/home/eval/.local/share/opencode/auth.json:ro`] : [];
  }
  return [];
}

export function dockerAuthEnvKeys(harness: Harness, environment: NodeJS.ProcessEnv) {
  const candidates =
    harness === Harness.Claude
      ? ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN']
      : harness === Harness.Codex
        ? ['OPENAI_API_KEY']
        : harness === Harness.OpenCode
          ? ['ZAI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY']
          : [];
  return candidates.filter((key) => Boolean(environment[key]));
}

export function containerCommand(agent: Agent, prompt: string) {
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
      '--settings',
      JSON.stringify({
        autoMemoryEnabled: false,
        permissions: { allow: ['Bash', 'Edit', 'Write'], deny: ['WebFetch', 'WebSearch'] },
      }),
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
      ...['--cd', ContainerWorkspace],
      '-',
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
    prompt,
  ];
}

export function buildDockerArgs(input: DockerCommandInput) {
  const readsStdin = input.agent.harness === Harness.Claude || input.agent.harness === Harness.Codex;
  const proxyUrl = `http://host.docker.internal:${input.proxyPort}`;
  const args = [
    'run',
    '--rm',
    ...['--name', input.containerName],
    ...(readsStdin ? ['-i'] : []),
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--pids-limit=256',
    '--memory=4g',
    '--add-host=host.docker.internal:host-gateway',
    ...['-v', `${input.cwd}:${ContainerWorkspace}:rw`],
    ...input.mounts.flatMap((mount) => ['-v', mount]),
    ...['-w', ContainerWorkspace],
    ...['-e', `HTTP_PROXY=${proxyUrl}`],
    ...['-e', `HTTPS_PROXY=${proxyUrl}`],
    ...['-e', `ALL_PROXY=${proxyUrl}`],
    ...['-e', 'NO_PROXY=localhost,127.0.0.1'],
    ...['-e', 'GH_TOKEN='],
    ...['-e', 'GITHUB_TOKEN='],
    ...['-e', 'GH_CONFIG_DIR=/var/empty'],
    ...['-e', 'GIT_TERMINAL_PROMPT=0'],
    ...['-e', 'GIT_CONFIG_GLOBAL=/dev/null'],
    ...['-e', 'GIT_CONFIG_NOSYSTEM=1'],
    ...input.envPass.flatMap((key) => ['-e', key]),
    input.image,
    ...containerCommand(input.agent, input.prompt),
  ];
  return args;
}

export class DockerAgentRunner implements AgentRunner {
  private imageReady?: boolean;

  constructor(private readonly options: DockerAgentRunnerOptions) {}

  sandboxFor() {
    return SandboxMode.Docker;
  }

  supports(harness: Harness) {
    return DockerSupportedHarnesses.has(harness);
  }

  hasAuth(harness: Harness) {
    return (
      dockerAuthEnvKeys(harness, this.options.environment).length > 0 ||
      dockerAuthMounts(harness, this.options.home, this.options.codexHome).length > 0
    );
  }

  isAvailable() {
    if (this.imageReady !== undefined) {
      return this.imageReady;
    }
    const probe = spawnSync('docker', ['image', 'inspect', this.options.image], {
      env: this.options.environment,
      stdio: 'ignore',
    });
    this.imageReady = probe.status === 0;
    return this.imageReady;
  }

  version(harness: Harness) {
    const raw = exec('docker', ['run', '--rm', this.options.image, harness, '--version'], {
      env: this.options.environment,
    });
    return `${raw} (docker:${this.options.image})`;
  }

  async run(agent: Agent, options: AgentRunOptions): Promise<AgentRun> {
    if (!this.supports(agent.harness)) {
      throw new Error(`Docker sandbox does not support harness "${agent.harness}"`);
    }
    const startedAt = Date.now();
    mkdirSync(dirname(options.transcript), { recursive: true });
    const stderrPath = join(dirname(options.transcript), 'stderr.log');
    const output = openSync(options.transcript, 'w');
    const errors = openSync(stderrPath, 'w');
    const proxy = await startEgressProxy(agent.harness);
    const containerName = `eval-${agent.harness}-${randomUUID().slice(0, 8)}`;
    const removeContainer = () => {
      spawnSync('docker', ['rm', '-f', containerName], {
        env: this.options.environment,
        stdio: 'ignore',
      });
    };
    const onSignal = () => removeContainer();
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
    let timedOut = false;
    try {
      const containerPrompt = options.prompt.replaceAll(options.cwd, ContainerWorkspace);
      const args = buildDockerArgs({
        containerName,
        image: this.options.image,
        agent,
        cwd: options.cwd,
        prompt: containerPrompt,
        proxyPort: proxy.port,
        envPass: dockerAuthEnvKeys(agent.harness, this.options.environment),
        mounts: dockerAuthMounts(agent.harness, this.options.home, this.options.codexHome),
      });
      const readsStdin = agent.harness === Harness.Claude || agent.harness === Harness.Codex;
      const child = spawn('docker', args, {
        cwd: options.cwd,
        env: this.options.environment,
        stdio: [readsStdin ? 'pipe' : 'ignore', output, errors],
      });
      child.stdin?.end(containerPrompt);
      const timer = setTimeout(() => {
        timedOut = true;
        removeContainer();
        child.kill('SIGKILL');
      }, options.timeoutMinutes * 60_000);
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
        flags: [...new Set([...auditThread(steps, this.options.home), ...proxy.blocked])],
        sandbox: SandboxMode.Docker,
        stderr: stderr || undefined,
      };
    } finally {
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
      if (timedOut) {
        removeContainer();
      }
      await proxy.close();
      closeSync(output);
      closeSync(errors);
    }
  }
}

export class HybridAgentRunner implements AgentRunner {
  constructor(
    private readonly strategy: SandboxStrategy,
    private readonly docker: DockerAgentRunner,
    private readonly host: AgentRunner
  ) {}

  sandboxFor(harness: Harness): SandboxMode {
    if (this.strategy === SandboxStrategy.Host) {
      return SandboxMode.Host;
    }
    if (this.strategy === SandboxStrategy.Docker) {
      return SandboxMode.Docker;
    }
    return this.docker.supports(harness) && this.docker.isAvailable() && this.docker.hasAuth(harness)
      ? SandboxMode.Docker
      : SandboxMode.Host;
  }

  version(harness: Harness) {
    return this.sandboxFor(harness) === SandboxMode.Docker ? this.docker.version(harness) : this.host.version(harness);
  }

  run(agent: Agent, options: AgentRunOptions) {
    return this.sandboxFor(agent.harness) === SandboxMode.Docker
      ? this.docker.run(agent, options)
      : this.host.run(agent, options);
  }
}
