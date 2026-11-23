import type { NextConfig } from 'next';

const MockAliases = {
  '~/client/main': './src/client/mock/main.tsx',
  '~/server/shared/http/functions/load-site': './src/client/mock/functions/load-site.ts',
  '~/server/shared/http/functions/load-mode': './src/client/mock/functions/load-mode.ts',
};

const isMock = Boolean(process.env.EVAL_MOCK);

const nextConfig: NextConfig = {
  distDir: isMock ? '.cache/next-mock' : '.next',
  devIndicators: isMock ? false : undefined,
  turbopack: {
    resolveAlias: isMock ? MockAliases : {},
  },
};

export default nextConfig;
