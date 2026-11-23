import { create } from 'zustand';
import { computed } from 'zustand-computed-state';
import { type BenchService, createBenchService } from '~/client/modules/bench/app/services/BenchService';
import { createRunService, type RunService } from '~/client/modules/bench/app/services/RunService';
import { createPrefsService, type PrefsService } from '~/client/shared/app/services/PrefsService';
import { composeServices } from '~/client/shared/stores/composeServices';

export type AppServices = PrefsService & BenchService & RunService;

export const useApp = create<AppServices>()(
  computed((...args) =>
    composeServices(createPrefsService(...args), createBenchService(...args), createRunService(...args))
  )
);
