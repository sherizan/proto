// Web target (#143): detect a Next.js or Vite project and run its own dev
// server so Prototo Desktop can show it in the preview pane. No Simulator, dev
// client or runtime version on this target. Shapes: prototo-shared CONTRACTS-web.md.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export type WebFramework = 'next' | 'vite';
export type WebProject = { root: string; framework: WebFramework };

/** Nearest package.json (walking up) whose deps include next or vite, and not expo. */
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
        if (deps.expo) return null;
        if (deps.next) return { root: dir, framework: 'next' };
        if (deps.vite) return { root: dir, framework: 'vite' };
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

function answers(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (taken: boolean) => {
      socket.destroy();
      resolve(taken);
    };
    socket.setTimeout(300, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

function canBind(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });
}

/**
 * The first port from `from` nothing is using. A bind test alone is not
 * enough: a dev server on `*:5173` binds happily beside another on
 * `[::1]:5173`, and `localhost` then reaches the other one. So the port must
 * also be silent on both loopback addresses.
 */
export async function freePort(from: number, to = from + 50): Promise<number> {
  for (let port = from; port <= to; port++) {
    if ((await answers(port, '127.0.0.1')) || (await answers(port, '::1'))) continue;
    if (await canBind(port)) return port;
  }
  throw new Error('no free port');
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

/**
 * The project's own `dev` script on `port`, reachable from a phone on the same
 * Wi-Fi. Next reads PORT and already listens on every interface; Vite needs
 * the flags.
 */
export function devCommand(
  project: WebProject,
  port: number,
): { cmd: string; args: string[]; env: Record<string, string> } {
  const pm = packageManagerFor(project.root);
  const extra =
    project.framework === 'vite' ? ['--', '--host', '--port', String(port), '--strictPort'] : [];
  return {
    cmd: pm,
    args: ['run', 'dev', ...extra],
    env: { PORT: String(port), BROWSER: 'none' },
  };
}

export function spawnWebDev(project: WebProject, port: number): ChildProcess {
  const { cmd, args, env } = devCommand(project, port);
  return spawn(cmd, args, {
    cwd: project.root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}

/** Prototo's own files for a web project: `.prototo/`, never the repo root. */
export function webStatePath(root: string, ...parts: string[]): string {
  return path.join(root, '.prototo', ...parts);
}

/** Create `.prototo/` so that git ignores it without touching the team's .gitignore. */
export function ensureWebState(root: string): void {
  mkdirSync(webStatePath(root), { recursive: true });
  const ignore = webStatePath(root, '.gitignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '*\n');
}
