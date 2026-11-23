export async function runQueues<T>(items: T[], queueOf: (item: T) => string, work: (item: T) => Promise<void>) {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    queues.set(queueOf(item), [...(queues.get(queueOf(item)) ?? []), item]);
  }
  await Promise.all(
    [...queues.values()].map(async (queue) => {
      for (const item of queue) {
        await work(item);
      }
    })
  );
}
