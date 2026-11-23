export interface JobLauncher {
  launch(jobId: string): number;
  isAlive(pid: number): boolean;
  stop(pid: number): boolean;
}
