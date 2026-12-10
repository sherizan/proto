// Web target (#143 spike): detect a Next.js project and run its own dev server
// so Prototo Desktop can show it in the preview pane. No Simulator, dev client
// or runtime version on this target.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export type WebProject = { root: string; framework: 'next' };

/** Nearest package.json (walking up) whose deps include next and not expo. */
export function detectWebProject(start: string): WebProject | null {
  let dir = path.resolve(start);
  for (;;) {
    const pkgPath = path.join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (deps.next && !deps.expo) return { root: dir, framework: 'next' };
      } catch {
        /* unreadable package.json: keep walking */
      }
      return null; // the nearest package.json decides
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function packageManagerFor(root: string): 'pnpm' | 'yarn' | 'bun' | 'npm' {
  if (existsSync(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(path.join(root, 'yarn.lock'))) return 'yarn';
  if (existsSync(path.join(root, 'bun.lockb')) || existsSync(path.join(root, 'bun.lock'))) return 'bun';
  return 'npm';
}

export function freePort(from: number, to = from + 50): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (p: number) => {
      if (p > to) return reject(new Error('no free port'));
      const srv = net.createServer();
      srv.once('error', () => tryPort(p + 1));
      srv.once('listening', () => srv.close(() => resolve(p)));
      srv.listen(p, '127.0.0.1');
    };
    tryPort(from);
  });
}

export async function waitForHttp(url: string, timeoutMs = 120_000, intervalMs = 300): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

/** Run the project's own `dev` script on `port` (Next reads PORT). */
export function spawnWebDev(root: string, port: number): ChildProcess {
  const pm = packageManagerFor(root);
  return spawn(pm, ['run', 'dev'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), BROWSER: 'none' },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}
