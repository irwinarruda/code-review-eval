import { JobMode, type Task, TaskStatus } from '~/domain/bench/job';
import { agentSlug, defaultContestants } from '~/domain/reviews/agent';
import { reportMarkdown } from '~/server/modules/results/utils/report-markdown';
import { getServer } from '~/server/production';

const Usage = `Usage: bun run eval <command>

  add <owner/repo> <number>   Pin a pull request, as it was before its first review, into the dataset
  run [options]               Review, check for cheating, cluster, judge and score
        --pr <id>             Only this change (repeatable; default: every change in the dataset)
        --contestant <slug>   Only this model and effort, as harness-model-effort (repeatable;
                              default: every model at its default effort)
        --trials <n>          Trials per contestant and change (default: from the configuration)
        --mode <mode>         Pipeline mode: full, review, or judge (default: full)
        --judge <slug>        Only this council judge when judging (repeatable)
        --retry-failed        Delete and retry previously failed or rate-limited review runs
  score                       Rebuild results/site.json, results/history.json and results/report.md
  doctor                      Check what each harness can reach from inside a run
  job <id>                    Run a job the bench UI created`;

function values(args: string[], name: string) {
  return args.flatMap((arg, index) => (arg === name ? [args[index + 1] ?? ''] : []));
}

function printTask(task: Task) {
  if (task.status !== TaskStatus.Running) {
    console.log(`${task.status.padEnd(7)} ${task.key}${task.detail ? `  ${task.detail}` : ''}`);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const { config, services } = getServer();
  if (command === 'add') {
    const [repo, number] = args;
    if (!repo || !number) {
      throw new Error(Usage);
    }
    const added = services.dataset.add(repo, Number(number));
    const pinDetail =
      added.pinSource === 'force-push-history'
        ? `recovered pre-force-push commit before first feedback${added.firstFeedbackAt ? ` on ${added.firstFeedbackAt}` : ''}`
        : added.pinSource === 'final-head'
          ? 'pinned at final head (no earlier commit predated feedback)'
          : `${added.commitsKept} of ${added.commits} commits came before the first feedback${added.firstFeedbackAt ? ` on ${added.firstFeedbackAt}` : ''}`;
    console.log(
      `${added.pr.id}: +${added.pr.additions}/-${added.pr.deletions}, pinned at ${added.pr.head.slice(0, 9)} (${pinDetail})`
    );
  } else if (command === 'run') {
    const prs = values(args, '--pr');
    const contestants = values(args, '--contestant');
    const judges = values(args, '--judge');
    const rawMode = values(args, '--mode')[0] ?? JobMode.Full;
    const mode = Object.values(JobMode).find((value) => value === rawMode);
    if (!mode) {
      throw new Error(`Unknown mode "${rawMode}". Expected one of: ${Object.values(JobMode).join(', ')}`);
    }
    const retryFailed = args.includes('--retry-failed');
    const job = services.bench.create(
      {
        pullRequests: prs.length > 0 ? prs : services.dataset.list().map((pr) => pr.id),
        contestants:
          mode === JobMode.Judge
            ? []
            : contestants.length > 0
              ? contestants
              : defaultContestants(config.benchmark.models).map(agentSlug),
        trials: Number(values(args, '--trials')[0] ?? config.benchmark.trials),
        mode,
        judges: judges.length > 0 ? judges : undefined,
        retryFailed,
      },
      process.pid
    );
    console.log(`${job.id}: ${job.tasks.length} tasks`);
    const finished = await services.bench.execute(job.id, process.pid, printTask);
    console.log(finished.error ?? reportMarkdown(services.results.site()));
  } else if (command === 'job') {
    const [id] = args;
    if (!id) {
      throw new Error(Usage);
    }
    await services.bench.execute(id, process.pid, printTask);
  } else if (command === 'score') {
    console.log(reportMarkdown(services.results.publish()));
  } else if (command === 'doctor') {
    console.log('From inside a run: network access, reading this repository, writing to this repository.');
    for (const agent of services.doctor.agents()) {
      const probe = await services.doctor.probe(agent);
      console.log(`${agent.harness} (${probe.agent}): ${probe.result}`);
    }
  } else {
    console.log(Usage);
  }
}

await main();
