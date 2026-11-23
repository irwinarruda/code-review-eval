import { expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const Root = join(import.meta.dir, '..');
const Source = join(Root, 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return files(path);
    }
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function imports(path: string) {
  return [...readFileSync(path, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
}

function offenders(folder: string, isForbidden: (specifier: string, path: string) => boolean) {
  return files(join(Source, folder)).flatMap((path) =>
    imports(path)
      .filter((specifier) => isForbidden(specifier, path))
      .map((specifier) => `${relative(Root, path)} -> ${specifier}`)
  );
}

test('no parent imports anywhere', () => {
  expect(offenders('', (specifier) => specifier.startsWith('../'))).toEqual([]);
});

test('the domain imports only zod and the domain', () => {
  expect(offenders('domain', (specifier) => specifier !== 'zod' && !specifier.startsWith('~/domain/'))).toEqual([]);
});

test('contracts import only zod, the domain and contracts', () => {
  expect(
    offenders('contracts', (specifier) => specifier !== 'zod' && !/^~\/(domain|contracts)\//.test(specifier))
  ).toEqual([]);
});

test('server services never touch node, a gateway implementation or a controller', () => {
  expect(
    offenders(
      'server/modules',
      (specifier, path) =>
        path.includes('/services/') &&
        (specifier.startsWith('node:') ||
          /\/gateways\/[a-z-]+\.[a-z-]+$/.test(specifier) ||
          specifier.includes('/controllers/'))
    )
  ).toEqual([]);
});

test('a server module imports only lower modules', () => {
  const levels = ['dataset', 'reviews', 'judging', 'results', 'bench'];
  expect(
    offenders('server/modules', (specifier, path) => {
      const from = levels.findIndex((module) => path.includes(`/modules/${module}/`));
      const to = levels.findIndex((module) => specifier.startsWith(`~/server/modules/${module}/`));
      return to > from;
    })
  ).toEqual([]);
});

test('only production.ts reads the environment, and only the edge imports it', () => {
  const readers = files(join(Source, 'server'))
    .filter((path) => readFileSync(path, 'utf8').includes('process.env'))
    .map((path) => relative(Source, path));
  expect(readers).toEqual(['server/production.ts']);
  expect(
    offenders(
      'server',
      (specifier, path) =>
        specifier === '~/server/production' && !path.includes('/controllers/') && !path.includes('/shared/http/')
    )
  ).toEqual([]);
});

test('the client reaches the server only through server functions', () => {
  expect(
    offenders(
      'client',
      (specifier) => specifier.startsWith('~/server/') && !specifier.startsWith('~/server/shared/http/functions/')
    )
  ).toEqual([]);
});

test('everything under a client app folder is free of React and Next', () => {
  expect(
    offenders('client', (specifier, path) => path.includes('/app/') && /^(react|react-dom|next)(\/|$)/.test(specifier))
  ).toEqual([]);
});
