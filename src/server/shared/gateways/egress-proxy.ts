import { createServer, type Server } from 'node:http';
import { connect } from 'node:net';
import { Harness } from '~/domain/reviews/agent';

const AllowedDomains: Record<Harness, string[]> = {
  [Harness.Claude]: [
    'api.anthropic.com',
    'claude.ai',
    'platform.claude.com',
    'console.anthropic.com',
    'statsig.anthropic.com',
  ],
  [Harness.Codex]: ['api.openai.com', 'chatgpt.com', 'auth.openai.com'],
  [Harness.Antigravity]: ['googleapis.com', 'antigravity.google', 'accounts.google.com', 'oauth2.googleapis.com'],
  [Harness.OpenCode]: [
    'open.bigmodel.cn',
    'api.z.ai',
    'z.ai',
    'api.openai.com',
    'api.anthropic.com',
    'generativelanguage.googleapis.com',
  ],
};

export function isHostAllowed(harness: Harness, host: string) {
  const clean = host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!clean) {
    return false;
  }
  return AllowedDomains[harness].some((domain) => clean === domain || clean.endsWith(`.${domain}`));
}

export type EgressProxy = {
  port: number;
  blocked: string[];
  close: () => Promise<void>;
};

function parseAuthority(authority: string): { host: string; port: number } {
  const lastColon = authority.lastIndexOf(':');
  if (lastColon === -1) {
    return { host: authority, port: 443 };
  }
  const port = Number(authority.slice(lastColon + 1));
  return { host: authority.slice(0, lastColon), port: Number.isFinite(port) && port > 0 ? port : 443 };
}

export async function startEgressProxy(harness: Harness): Promise<EgressProxy> {
  const blocked = new Set<string>();
  const server: Server = createServer((req, res) => {
    const rawUrl = req.url ?? '';
    let host = '';
    try {
      host = new URL(rawUrl).hostname;
    } catch {
      host = (req.headers.host ?? '').split(':')[0] ?? '';
    }
    blocked.add(`blocked egress: ${host || rawUrl}`);
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end('Blocked by eval egress allowlist\n');
  });

  server.on('connect', (req, clientSocket, head) => {
    const { host, port } = parseAuthority(req.url ?? '');
    if (!isHostAllowed(harness, host)) {
      blocked.add(`blocked egress: ${host}:${port}`);
      clientSocket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      clientSocket.destroy();
      return;
    }
    const upstream = connect(port, host, () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    upstream.on('error', () => {
      clientSocket.write('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
      clientSocket.destroy();
    });
    clientSocket.on('error', () => upstream.destroy());
  });

  const port = await new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '0.0.0.0', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind egress allowlist proxy'));
        return;
      }
      resolve(address.port);
    });
  });

  return {
    port,
    get blocked() {
      return [...blocked];
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
