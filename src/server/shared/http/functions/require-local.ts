import { getServer } from '~/server/production';
import { NotFoundException } from '~/server/shared/errors/application-errors';

export function requireLocal() {
  const server = getServer();
  if (!server.config.isLocal) {
    throw new NotFoundException('The bench only runs on the machine that owns it');
  }
  return server.services;
}
