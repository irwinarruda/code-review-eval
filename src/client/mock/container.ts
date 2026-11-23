import { TestBenchRepository } from '~/client/mock/repositories/TestBenchRepository';
import { storagePrefsGateway } from '~/client/shared/app/gateways/StoragePrefsGateway';
import { container } from '~/client/shared/container';

export function bootstrapMockContainer() {
  container.register('PrefsGateway', storagePrefsGateway);
  container.register('BenchRepository', new TestBenchRepository());
}
