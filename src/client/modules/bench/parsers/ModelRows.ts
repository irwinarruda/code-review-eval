import { harnessLabel } from '~/client/shared/utils/Contestant';
import type { ContestantDTO, ModelDTO } from '~/contracts/http/bench/bench';

export type EffortChoice = {
  effort: string;
  slug: string;
  isSelected: boolean;
};

export type ModelRow = {
  key: string;
  harness: string;
  model: string;
  efforts: EffortChoice[];
  defaultSlug?: string;
  isSelected: boolean;
};

export function buildModelRows(models: ModelDTO[], contestants: ContestantDTO[], selectedSlugs: string[]): ModelRow[] {
  return models.map((option) => {
    const efforts = option.efforts.flatMap((effort): EffortChoice[] => {
      const contestant = contestants.find(
        (item) => item.harness === option.harness && item.model === option.model && item.effort === effort
      );
      return contestant ? [{ effort, slug: contestant.slug, isSelected: selectedSlugs.includes(contestant.slug) }] : [];
    });
    return {
      key: `${option.harness}:${option.model}`,
      harness: option.harness,
      model: option.model,
      efforts,
      defaultSlug: (efforts.find((choice) => choice.effort === option.defaultEffort) ?? efforts[0])?.slug,
      isSelected: efforts.some((choice) => choice.isSelected),
    };
  });
}

export function filterModelRows(rows: ModelRow[], harness: string | undefined, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (harness && row.harness !== harness) return false;
    const text = `${row.model} ${harnessLabel(row.harness)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function toggleModelRow(row: ModelRow, selectedSlugs: string[]) {
  const own = row.efforts.map((choice) => choice.slug);
  if (row.isSelected) return selectedSlugs.filter((slug) => !own.includes(slug));
  return row.defaultSlug ? [...selectedSlugs, row.defaultSlug] : selectedSlugs;
}

export function defaultSlugs(rows: ModelRow[]) {
  return rows.flatMap((row) => (row.isSelected || !row.defaultSlug ? [] : [row.defaultSlug]));
}

export function effortSlugs(rows: ModelRow[]) {
  return rows.flatMap((row) => row.efforts.map((choice) => choice.slug));
}
