import type { BenchRepository } from '~/client/modules/bench/app/repositories/BenchRepository';
import type { PrefsGateway } from '~/client/shared/app/gateways/PrefsGateway';

export interface InjectableItems {
  PrefsGateway: PrefsGateway;
  BenchRepository: BenchRepository;
}

export function createContainer() {
  const items = new Map<keyof InjectableItems, unknown>();
  return {
    register<K extends keyof InjectableItems>(key: K, value: InjectableItems[K]) {
      items.set(key, value);
    },
    get<K extends keyof InjectableItems>(key: K) {
      const item = items.get(key);
      if (item === undefined) {
        throw new Error(`No registration found for "${String(key)}".`);
      }
      return item as InjectableItems[K];
    },
  };
}
