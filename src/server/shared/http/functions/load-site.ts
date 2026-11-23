import { getServer } from '~/server/production';

export function loadSite() {
  return getServer().services.results.site();
}
