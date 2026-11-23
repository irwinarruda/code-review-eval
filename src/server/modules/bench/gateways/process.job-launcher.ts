import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import type { JobLauncher } from '~/server/modules/bench/gateways/job-launcher';

export class ProcessJobLauncher implements JobLauncher {
  constructor(
    private readonly root: string,
    private readonly jobsDir: string,
    private readonly environment: NodeJS.ProcessEnv
  ) {}

  launch(jobId: string) {
    mkdirSync(this.jobsDir, { recursive: true });
    const log = openSync(join(this.jobsDir, `${jobId}.log`), 'a');
    const child = spawn('bun', ['src/cli/main.ts', 'job', jobId], {
      cwd: this.root,
      env: this.environment,
      detached: true,
      stdio: ['ignore', log, log],
    });
    child.unref();
    return child.pid ?? 0;
  }

  isAlive(pid: number) {
    try {
      if (pid <= 0) {
        return false;
      }
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  stop(pid: number) {
    if (pid <= 0) {
      return false;
    }
    try {
      process.kill(-pid, 'SIGTERM');
      return true;
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
        return true;
      } catch {
        return false;
      }
    }
  }
}
