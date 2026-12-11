import { realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProcessJobLauncher } from '~/server/modules/bench/gateways/process.job-launcher';
import { GitHubPullRequestSource } from '~/server/modules/dataset/gateways/github.pull-request-source';
import { createServer, type Server } from '~/server/server';
import { Benchmark } from '~/server/shared/config/benchmark';
import { type Config, SandboxStrategy } from '~/server/shared/config/config';
import { createPaths } from '~/server/shared/config/paths';
import { CliAgentRunner } from '~/server/shared/gateways/cli.agent-runner';
import { DockerAgentRunner, HybridAgentRunner } from '~/server/shared/gateways/docker.agent-runner';
import { GitWorkspaceGateway } from '~/server/shared/gateways/git.workspace';

let server: Server | undefined;

function parseSandboxStrategy(value?: string): SandboxStrategy {
  if (value === SandboxStrategy.Docker || value === SandboxStrategy.Host || value === SandboxStrategy.Hybrid) {
    return value;
  }
  return SandboxStrategy.Hybrid;
}

function createProductionServer() {
  const environment = process.env;
  const home = homedir();
  const config: Config = {
    root: environment.EVAL_ROOT ?? process.cwd(),
    home,
    temp: realpathSync(tmpdir()),
    isLocal: environment.EVAL_LOCAL === '1',
    sandbox: parseSandboxStrategy(environment.EVAL_SANDBOX),
    dockerImage: environment.EVAL_DOCKER_IMAGE ?? 'code-review-eval-sandbox:v1',
    benchmark: Benchmark,
  };
  const paths = createPaths(config);
  const claudeHome = environment.CLAUDE_CONFIG_DIR || join(home, '.claude');
  const codexHome = environment.CODEX_HOME || join(home, '.codex');
  const privatePaths = [
    ...new Set([
      config.root,
      join(home, 'Documents'),
      join(home, 'Desktop'),
      join(home, 'Downloads'),
      join(home, '.claude', 'projects'),
      join(claudeHome, 'projects'),
      join(home, '.codex', 'sessions'),
      join(codexHome, 'sessions'),
      join(home, '.gemini', 'antigravity-cli', 'conversations'),
      join(home, '.t3'),
    ]),
  ];
  const hostRunner = new CliAgentRunner({
    home,
    claudeHome,
    temp: config.temp,
    privatePaths,
    scratchPaths: [join(home, '.gemini', 'antigravity-cli', 'brain')],
    environment,
  });
  const dockerRunner = new DockerAgentRunner({
    image: config.dockerImage,
    home,
    codexHome,
    environment,
  });
  return createServer(config, {
    runner: new HybridAgentRunner(config.sandbox, dockerRunner, hostRunner),
    workspaces: new GitWorkspaceGateway(paths.repos, config.temp, environment),
    pullRequestSource: new GitHubPullRequestSource(paths.repos, environment),
    launcher: new ProcessJobLauncher(config.root, paths.jobs, environment),
    now: () => new Date(),
  });
}

export function getServer() {
  server ??= createProductionServer();
  return server;
}
