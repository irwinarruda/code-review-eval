import { getServer } from '~/server/production';

export function isLocalMode() {
  return getServer().config.isLocal;
}
