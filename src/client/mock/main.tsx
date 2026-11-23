'use client';

import type { ReactNode } from 'react';
import { bootstrapMockContainer } from '~/client/mock/container';

bootstrapMockContainer();

export function AppEntry({ children }: { children: ReactNode }) {
  return children;
}
