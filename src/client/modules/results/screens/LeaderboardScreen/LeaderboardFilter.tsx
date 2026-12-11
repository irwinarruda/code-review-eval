'use client';

import { BestEffort, type ScoreFilter } from '~/client/modules/results/parsers/Leaderboard';
import { NativeSelect, NativeSelectOption } from '~/client/shared/components/ui/native-select';
import { harnessLabel } from '~/client/shared/utils/Contestant';

export function LeaderboardFilter({
  efforts,
  filter,
  harnesses,
  onChange,
}: {
  efforts: string[];
  filter: ScoreFilter;
  harnesses: string[];
  onChange: (filter: ScoreFilter) => void;
}) {
  return (
    <div className="mb-2 flex shrink-0 items-center gap-2">
      {harnesses.length > 1 && (
        <NativeSelect
          aria-label="Filter by CLI"
          onChange={(event) => onChange({ ...filter, harness: event.target.value || undefined })}
          size="sm"
          value={filter.harness ?? ''}
        >
          <NativeSelectOption value="">All CLIs</NativeSelectOption>
          {harnesses.map((harness) => (
            <NativeSelectOption key={harness} value={harness}>
              {harnessLabel(harness)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {efforts.length > 1 && (
        <NativeSelect
          aria-label="Filter by effort"
          onChange={(event) => onChange({ ...filter, effort: event.target.value || undefined })}
          size="sm"
          value={filter.effort ?? ''}
        >
          <NativeSelectOption value="">All efforts</NativeSelectOption>
          <NativeSelectOption value={BestEffort}>Best effort per model</NativeSelectOption>
          {efforts.map((effort) => (
            <NativeSelectOption key={effort} value={effort}>
              {effort}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </div>
  );
}
