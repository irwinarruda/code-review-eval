import { expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const Api = join(import.meta.dir, '..', '..', 'src', 'app', 'api');
const Methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return routes(path);
    }
    return name === 'route.ts' ? [path] : [];
  });
}

test('off the owner’s machine every API route answers 404 and does nothing', async () => {
  delete process.env.EVAL_LOCAL;
  process.env.EVAL_ROOT = mkdtempSync(join(tmpdir(), 'code-review-eval-public-'));
  const answers: string[] = [];

  for (const path of routes(Api)) {
    const route = (await import(path)) as Record<string, Handler | undefined>;
    for (const method of Methods) {
      const handler = route[method];
      if (!handler) {
        continue;
      }
      const request = new Request('http://localhost/', {
        method,
        body: method === 'GET' ? undefined : '{}',
        headers: { 'content-type': 'application/json' },
      });
      const response = await handler(request, {
        params: Promise.resolve({ pr: 'any', contestant: 'any', trial: '1' }),
      });
      answers.push(`${method} ${relative(Api, path)} ${response.status}`);
    }
  }

  expect(answers.length).toBeGreaterThan(0);
  expect(answers.filter((answer) => !answer.endsWith(' 404'))).toEqual([]);
});
