import type { JobLauncher } from '~/server/modules/bench/gateways/job-launcher';

export class TestJobLauncher implements JobLauncher {
  readonly launched: string[] = [];
  readonly stopped: number[] = [];
  alive = new Set<number>();

  launch(jobId: string) {
    this.launched.push(jobId);
    const pid = 1000 + this.launched.length;
    this.alive.add(pid);
    return pid;
  }

  isAlive(pid: number) {
    return this.alive.has(pid);
  }

  stop(pid: number) {
    this.stopped.push(pid);
    return this.alive.delete(pid);
  }
}
