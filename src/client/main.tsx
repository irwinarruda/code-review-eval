'use client';

import type { ReactNode } from 'react';
import { bootstrapAppContainer } from '~/client/shared/container/app';

bootstrapAppContainer();

export function AppEntry({ children }: { children: ReactNode }) {
  return children;
}
