import { spawnSync } from 'node:child_process';

type ExecOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export function exec(command: string, args: string[], options: ExecOptions = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: options.env,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed\n${(result.stderr ?? String(result.error ?? '')).trim()}`);
  }
  return result.stdout.trim();
}
