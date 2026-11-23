import type { ContestantDTO } from '~/contracts/http/bench/bench';

export type HarnessGroup = {
  harness: string;
  slugs: string[];
  selected: number;
};

export function groupByHarness(contestants: ContestantDTO[], selectedSlugs: string[]): HarnessGroup[] {
  const harnesses = [...new Set(contestants.map((contestant) => contestant.harness))];
  return harnesses.map((harness) => {
    const slugs = contestants.filter((contestant) => contestant.harness === harness).map((item) => item.slug);
    return { harness, slugs, selected: slugs.filter((slug) => selectedSlugs.includes(slug)).length };
  });
}
