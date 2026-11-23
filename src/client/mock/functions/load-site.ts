import { demoSite, emptySite } from '~/client/mock/db';
import type { SiteResponseDTO } from '~/contracts/http/results/site';

export function loadSite(): SiteResponseDTO {
  return process.env.EVAL_MOCK === 'empty' ? emptySite : demoSite;
}
