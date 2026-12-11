import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

type ThemeName = 'dark' | 'light';
type ShotName = 'hero' | 'leaderboard' | 'effort' | 'council' | 'change';

type SiteProblem = {
  id: string;
  title: string;
  verdict: string;
  votes: Array<{ judge: string; verdict: string }>;
};

type SiteChange = {
  id: string;
  repo: string;
  number: number;
  title: string;
  url: string;
  additions: number;
  deletions: number;
  problems: SiteProblem[];
  runs: Array<{ contestant: string; isScored: boolean }>;
};

type SiteData = {
  generatedAt: string;
  council: string[];
  problems: number;
  unanimous?: number;
  scores: Array<{
    contestant: string;
    changes: number;
    runs: number;
    issues: number;
    confirmed: number;
    precision?: number;
    recall?: number;
    f1?: number;
  }>;
  history: Array<{ at: string; changes: number; runs: number }>;
  changes: SiteChange[];
};

type CliOptions = {
  root: string;
  outDir: string;
  width: number;
  scale: number;
  themes: ThemeName[];
  shots: ShotName[];
  changeId?: string;
  skipBuild: boolean;
  url?: string;
};

type Rect = { x: number; y: number; width: number; height: number; bottom: number };

type CapturedShot = {
  shot: ShotName;
  theme: ThemeName;
  path: string;
  route: string;
  cssWidth: number;
  cssHeight: number;
  pixelWidth: number;
  pixelHeight: number;
  bytes: number;
};

class CdpClient {
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  private readonly listeners = new Map<string, Array<(params: any) => void>>();

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = (event) => {
      const payload = JSON.parse(String(event.data));
      if (typeof payload.id === 'number') {
        const entry = this.pending.get(payload.id);
        if (!entry) return;
        this.pending.delete(payload.id);
        if (payload.error) {
          entry.reject(new Error(`CDP ${payload.error.code}: ${payload.error.message}`));
        } else {
          entry.resolve(payload.result);
        }
      } else if (typeof payload.method === 'string') {
        const handlers = this.listeners.get(payload.method);
        if (!handlers) return;
        for (const handler of [...handlers]) {
          handler(payload.params);
        }
      }
    };
  }

  static connect(wsUrl: string): Promise<CdpClient> {
    return new Promise((resolveClient, rejectClient) => {
      const socket = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        socket.close();
        rejectClient(new Error(`Timed out connecting to Chrome DevTools at ${wsUrl}`));
      }, 10_000);
      socket.onopen = () => {
        clearTimeout(timer);
        resolveClient(new CdpClient(socket));
      };
      socket.onerror = () => {
        clearTimeout(timer);
        rejectClient(new Error(`Failed to connect to Chrome DevTools at ${wsUrl}`));
      };
    });
  }

  send<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId++;
    return new Promise((resolveResult, rejectResult) => {
      this.pending.set(id, { resolve: resolveResult, reject: rejectResult });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(method: string, timeoutMs = 20_000): Promise<any> {
    return new Promise((resolveEvent, rejectEvent) => {
      const timer = setTimeout(() => {
        off();
        rejectEvent(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const handler = (params: any) => {
        clearTimeout(timer);
        off();
        resolveEvent(params);
      };
      const list = this.listeners.get(method) ?? [];
      list.push(handler);
      this.listeners.set(method, list);
      const off = () => {
        const current = this.listeners.get(method);
        if (!current) return;
        const index = current.indexOf(handler);
        if (index >= 0) current.splice(index, 1);
      };
    });
  }

  async evaluate<T>(expression: string): Promise<T> {
    const result = await this.send<{ result?: { value?: T }; exceptionDetails?: { text?: string } }>(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      }
    );
    if (result.exceptionDetails) {
      throw new Error(`Page evaluation failed: ${result.exceptionDetails.text ?? 'unknown error'}`);
    }
    return result.result?.value as T;
  }

  close() {
    this.socket.close();
  }
}

function parseArgs(argv: string[]): CliOptions {
  const getValue = (flag: string) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const root = resolve(getValue('--root') ?? process.cwd());
  const outDir = resolve(root, getValue('--out') ?? 'docs/screenshots');
  const width = Number(getValue('--width') ?? 1280);
  const scale = Number(getValue('--scale') ?? 2);
  const rawThemes = (getValue('--themes') ?? 'dark,light').split(',').filter(Boolean);
  const themes = rawThemes.filter((value): value is ThemeName => value === 'dark' || value === 'light');
  const rawShots = (getValue('--shots') ?? 'hero,leaderboard,council,change').split(',').filter(Boolean);
  const shots = rawShots.filter(
    (value): value is ShotName =>
      value === 'hero' || value === 'leaderboard' || value === 'effort' || value === 'council' || value === 'change'
  );
  const changeId = getValue('--change');
  const url = getValue('--url');
  const skipBuild = argv.includes('--skip-build') || Boolean(url);
  if (!Number.isFinite(width) || width < 640 || width > 2560) {
    throw new Error(`Invalid --width "${width}". Expected a number between 640 and 2560.`);
  }
  if (!Number.isFinite(scale) || scale < 1 || scale > 4) {
    throw new Error(`Invalid --scale "${scale}". Expected a number between 1 and 4.`);
  }
  if (themes.length === 0) {
    throw new Error('At least one valid theme (dark, light) is required.');
  }
  if (shots.length === 0) {
    throw new Error('At least one valid shot (hero, leaderboard, effort, council, change) is required.');
  }
  return { root, outDir, width, scale, themes, shots, changeId, skipBuild, url };
}

function findPlaywrightChrome(): string[] {
  const roots = [join(homedir(), 'Library', 'Caches', 'ms-playwright'), join(homedir(), '.cache', 'ms-playwright')];
  const found: string[] = [];
  for (const cacheRoot of roots) {
    if (!existsSync(cacheRoot)) continue;
    const entries = readdirSync(cacheRoot)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const entry of entries) {
      const candidates = [
        join(
          cacheRoot,
          entry,
          'chrome-mac-arm64',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        ),
        join(
          cacheRoot,
          entry,
          'chrome-mac',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        ),
        join(cacheRoot, entry, 'chrome-linux', 'chrome'),
      ];
      for (const candidate of candidates) {
        if (existsSync(candidate)) found.push(candidate);
      }
    }
  }
  return found;
}

function findChromeBinary(): string {
  const explicit = process.env.CHROME_PATH;
  if (explicit && existsSync(explicit)) return explicit;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...findPlaywrightChrome(),
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Arc.app/Contents/MacOS/Arc',
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const resolved = Bun.which(name);
    if (resolved) return resolved;
  }
  throw new Error(
    'No Chrome/Chromium binary found. Install Google Chrome or Playwright Chromium, or set CHROME_PATH.'
  );
}

function getFreePort(): number {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: () => new Response(''),
  });
  const port = server.port ?? 0;
  server.stop(true);
  if (port === 0) throw new Error('Could not reserve a free loopback port.');
  return port;
}

async function runCommand(cmd: string[], cwd: string, env: Record<string, string | undefined>): Promise<void> {
  const proc = Bun.spawn(cmd, { cwd, env, stdout: 'pipe', stderr: 'pipe' });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    const detail = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n');
    throw new Error(`Command failed (${cmd.join(' ')}, exit ${exitCode}):\n${detail}`);
  }
}

async function waitForHttp(url: string, timeoutMs = 25_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // keep polling until ready
    }
    await Bun.sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function pickFeaturedChange(site: SiteData, requestedId?: string): SiteChange | undefined {
  if (requestedId) {
    const exact = site.changes.find((change) => change.id === requestedId);
    if (!exact) {
      throw new Error(
        `Change "${requestedId}" not found in results/site.json. Available: ${site.changes.map((c) => c.id).join(', ')}`
      );
    }
    return exact;
  }
  const scored = [...site.changes].sort((first, second) => {
    const problemDiff = second.problems.length - first.problems.length;
    if (problemDiff !== 0) return problemDiff;
    const firstDiverse = new Set(first.problems.map((p) => p.verdict)).size;
    const secondDiverse = new Set(second.problems.map((p) => p.verdict)).size;
    if (secondDiverse !== firstDiverse) return secondDiverse - firstDiverse;
    return second.runs.length - first.runs.length;
  });
  return scored[0];
}

function buildCleanEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.EVAL_LOCAL;
  delete env.EVAL_MOCK;
  return env;
}

async function startPublicServer(root: string, skipBuild: boolean) {
  const env = buildCleanEnv();
  if (!skipBuild) {
    await runCommand(['bun', 'run', 'build'], root, env);
  }
  const port = getFreePort();
  const nextBin = join(root, 'node_modules', '.bin', 'next');
  const child = spawn(nextBin, ['start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: root,
    env,
    stdio: 'ignore',
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForHttp(`${baseUrl}/`);
  } catch (error) {
    child.kill('SIGTERM');
    throw error;
  }
  return {
    baseUrl,
    stop: () => {
      child.kill('SIGTERM');
    },
  };
}

async function launchChrome(chromePath: string) {
  const cdpPort = getFreePort();
  const profileDir = mkdtempSync(join(tmpdir(), 'code-review-eval-shot-'));
  const child = spawn(
    chromePath,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );
  const listUrl = `http://127.0.0.1:${cdpPort}/json/list`;
  const deadline = Date.now() + 15_000;
  let wsUrl: string | undefined;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const response = await fetch(listUrl);
      if (response.ok) {
        const targets = (await response.json()) as Array<{ type: string; webSocketDebuggerUrl?: string }>;
        wsUrl = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl)?.webSocketDebuggerUrl;
      }
    } catch {
      // keep polling until CDP is ready
    }
    if (!wsUrl) await Bun.sleep(100);
  }
  if (!wsUrl) {
    child.kill('SIGKILL');
    rmSync(profileDir, { recursive: true, force: true });
    throw new Error('Timed out waiting for Chrome DevTools Protocol target.');
  }
  const client = await CdpClient.connect(wsUrl);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  return {
    client,
    stop: async () => {
      try {
        await client.send('Browser.close');
      } catch {
        // ignore
      }
      client.close();
      child.kill('SIGTERM');
      await Bun.sleep(150);
      rmSync(profileDir, { recursive: true, force: true });
    },
  };
}

async function prepareTheme(client: CdpClient, theme: ThemeName, width: number, height: number, scale: number) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: false,
  });
  await client.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-color-scheme', value: theme },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ],
  });
  const added = await client.send<{ identifier: string }>('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('code-review-eval-theme', ${JSON.stringify(theme)}); } catch {}
document.documentElement.dataset.theme = ${JSON.stringify(theme)};`,
  });
  return added.identifier;
}

async function navigateAndSettle(client: CdpClient, url: string, theme: ThemeName) {
  await Promise.all([client.waitForEvent('Page.loadEventFired'), client.send('Page.navigate', { url })]);
  await client.evaluate(`(async () => {
    try { localStorage.setItem('code-review-eval-theme', ${JSON.stringify(theme)}); } catch {}
    document.documentElement.dataset.theme = ${JSON.stringify(theme)};
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const images = Array.from(document.images);
    await Promise.all(images.map((img) => img.complete ? Promise.resolve() : new Promise((r) => {
      img.addEventListener('load', r, { once: true });
      img.addEventListener('error', r, { once: true });
    })));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  })()`);
  await Bun.sleep(350);
}

async function showBestEffortPerModel(client: CdpClient) {
  const chosen = await client.evaluate<boolean>(`(() => {
    const select = document.querySelector('select[aria-label="Filter by effort"]');
    if (!select || !Array.from(select.options).some((option) => option.value === 'best')) return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'best');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!chosen) {
    throw new Error('The leaderboard has no "Best effort per model" option to capture the hero from.');
  }
  await Bun.sleep(350);
}

async function measureShot(client: CdpClient, shot: ShotName): Promise<{ y: number; height: number } | undefined> {
  const metrics = await client.evaluate<{
    docHeight: number;
    leaderboard?: Rect;
    effort?: Rect;
    history?: Rect;
    council?: Rect;
    problems?: Rect[];
    runs?: Rect;
    shellBottom?: number;
  }>(`(() => {
    const rect = (el) => {
      if (!el) return undefined;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top + window.scrollY, width: r.width, height: r.height, bottom: r.bottom + window.scrollY };
    };
    const sectionFor = (id) => {
      const heading = document.getElementById(id);
      return heading ? heading.closest('section') : null;
    };
    const problemSection = sectionFor('problems-heading');
    const problemItems = problemSection ? Array.from(problemSection.querySelectorAll(':scope > ul > li')).map(rect) : [];
    const main = document.querySelector('main');
    return {
      docHeight: document.documentElement.scrollHeight,
      leaderboard: rect(sectionFor('leaderboard-heading')),
      effort: rect(sectionFor('effort-heading')),
      history: rect(sectionFor('history-heading')),
      council: rect(sectionFor('council-heading')),
      problems: problemItems,
      runs: rect(sectionFor('runs-heading')),
      shellBottom: main ? main.getBoundingClientRect().bottom + window.scrollY : document.documentElement.scrollHeight,
    };
  })()`);

  if (shot === 'hero') {
    return { y: 0, height: Math.ceil((metrics.leaderboard?.bottom ?? 900) + 32) };
  }

  if (shot === 'leaderboard') {
    const maxHeroHeight = 1550;
    const candidates = [metrics.history?.bottom, metrics.effort?.bottom, metrics.leaderboard?.bottom].filter(
      (value): value is number => value !== undefined
    );
    const targetBottom = candidates.find((bottom) => bottom + 24 <= maxHeroHeight) ?? metrics.leaderboard?.bottom ?? 900;
    return { y: 0, height: Math.ceil(targetBottom + 24) };
  }

  if (shot === 'effort') {
    if (!metrics.effort) return undefined;
    const top = Math.max(0, Math.floor(metrics.effort.y - 24));
    const height = Math.ceil(metrics.effort.height + 48);
    return { y: top, height };
  }

  if (shot === 'council') {
    if (!metrics.council) return undefined;
    const top = Math.max(0, Math.floor(metrics.council.y - 24));
    const height = Math.ceil(metrics.council.height + 48);
    return { y: top, height };
  }

  const maxChangeHeight = 1480;
  const items = metrics.problems ?? [];
  if (items.length > 0) {
    const fullHeight = Math.ceil((metrics.shellBottom ?? metrics.docHeight) + 24);
    if (fullHeight <= maxChangeHeight) {
      return { y: 0, height: fullHeight };
    }
    const lastFittingIndex = items.reduce((best, item, index) => (item.bottom <= maxChangeHeight ? index : best), -1);
    const chosenIndex = lastFittingIndex >= 0 ? lastFittingIndex : 0;
    const chosen = items[chosenIndex] as Rect;
    const hasMoreBelow = chosenIndex < items.length - 1;
    return { y: 0, height: hasMoreBelow ? Math.floor(chosen.bottom) : Math.ceil(chosen.bottom + 24) };
  }
  return { y: 0, height: Math.min(maxChangeHeight, Math.ceil((metrics.shellBottom ?? metrics.docHeight) + 24)) };
}

async function capturePng(
  client: CdpClient,
  width: number,
  scale: number,
  y: number,
  height: number,
  outPath: string
) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height: Math.max(height + y, 900),
    deviceScaleFactor: scale,
    mobile: false,
  });
  await client.evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  await Bun.sleep(150);
  const result = await client.send<{ data: string }>('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y, width, height, scale: 1 },
  });
  const bytes = Buffer.from(result.data, 'base64');
  writeFileSync(outPath, bytes);
  return {
    cssWidth: width,
    cssHeight: height,
    pixelWidth: Math.round(width * scale),
    pixelHeight: Math.round(height * scale),
    bytes: statSync(outPath).size,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sitePath = join(options.root, 'results', 'site.json');
  if (!existsSync(sitePath)) {
    throw new Error(`Missing ${sitePath}. Run "bun run eval score" first.`);
  }
  const site = JSON.parse(readFileSync(sitePath, 'utf8')) as SiteData;
  const featuredChange = pickFeaturedChange(site, options.changeId);
  const chromePath = findChromeBinary();

  mkdirSync(options.outDir, { recursive: true });

  const server = options.url
    ? { baseUrl: options.url.replace(/\/$/, ''), stop: () => {} }
    : await startPublicServer(options.root, options.skipBuild);

  const browser = await launchChrome(chromePath);
  const captured: CapturedShot[] = [];

  try {
    for (const theme of options.themes) {
      for (const shot of options.shots) {
        if (shot === 'change' && !featuredChange) continue;
        if (shot === 'council' && site.council.length === 0) continue;

        const route = shot === 'change' && featuredChange ? `/changes/${encodeURIComponent(featuredChange.id)}` : '/';
        const targetUrl = `${server.baseUrl}${route}`;
        const scriptId = await prepareTheme(browser.client, theme, options.width, 1000, options.scale);
        try {
          await navigateAndSettle(browser.client, targetUrl, theme);
          if (shot === 'hero') {
            await showBestEffortPerModel(browser.client);
          }
          const frame = await measureShot(browser.client, shot);
          if (!frame) continue;
          const fileName = `${shot}-${theme}.png`;
          const filePath = join(options.outDir, fileName);
          const dims = await capturePng(browser.client, options.width, options.scale, frame.y, frame.height, filePath);
          captured.push({
            shot,
            theme,
            path: filePath,
            route,
            ...dims,
          });
        } finally {
          await browser.client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId });
        }
      }
    }
  } finally {
    await browser.stop();
    server.stop();
  }

  const totalRuns = site.changes.reduce((sum, change) => sum + change.runs.length, 0);
  const manifest = {
    generatedAt: site.generatedAt,
    chrome: chromePath,
    summary: {
      changes: site.changes.length,
      runs: totalRuns,
      contestants: site.scores.length,
      problems: site.problems,
      unanimous: site.unanimous,
      council: site.council,
    },
    featuredChange: featuredChange
      ? {
          id: featuredChange.id,
          repo: featuredChange.repo,
          number: featuredChange.number,
          title: featuredChange.title,
          url: featuredChange.url,
          problems: featuredChange.problems.length,
          confirmed: featuredChange.problems.filter((problem) => problem.verdict === 'fix').length,
          runs: featuredChange.runs.length,
        }
      : undefined,
    captured,
  };
  console.log(JSON.stringify(manifest, null, 2));
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
