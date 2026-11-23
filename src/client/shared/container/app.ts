import { apiBenchRepository } from '~/client/modules/bench/app/repositories/ApiBenchRepository';
import { storagePrefsGateway } from '~/client/shared/app/gateways/StoragePrefsGateway';
import { container } from '~/client/shared/container';

export function bootstrapAppContainer() {
  container.register('PrefsGateway', storagePrefsGateway);
  container.register('BenchRepository', apiBenchRepository);
}
