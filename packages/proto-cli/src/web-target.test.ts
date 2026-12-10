import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectWebProject,
  devCommand,
  ensureWebState,
  freePort,
  packageManagerFor,
  webStatePath,
} from './web-target.js';

function project(pkg: object, files: string[] = []) {
  const root = mkdtempSync(path.join(tmpdir(), 'web-target-'));
  writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
  for (const f of files) writeFileSync(path.join(root, f), '');
  return root;
}

describe('web target detection (#143)', () => {
  it('detects a Next project from a nested folder', () => {
    const root = project({ dependencies: { next: '16.4.2', react: '19.3.1' } });
    mkdirSync(path.join(root, 'app', 'pricing'), { recursive: true });
    expect(detectWebProject(path.join(root, 'app', 'pricing'))).toEqual({ root, framework: 'next' });
  });

  it('leaves Expo projects (iOS target) and plain packages alone', () => {
    expect(detectWebProject(project({ dependencies: { next: '16', expo: '57' } }))).toBeNull();
    expect(detectWebProject(project({ dependencies: { react: '19' } }))).toBeNull();
  });

  it('picks the package manager from the lockfile', () => {
    expect(packageManagerFor(project({}, ['pnpm-lock.yaml']))).toBe('pnpm');
    expect(packageManagerFor(project({}, ['yarn.lock']))).toBe('yarn');
    expect(packageManagerFor(project({}))).toBe('npm');
  });

  it('finds a free port', async () => {
    const p = await freePort(43100);
    expect(p).toBeGreaterThanOrEqual(43100);
  });

  it('detects a Vite project', () => {
    const root = project({ devDependencies: { vite: '^7.0.0' }, dependencies: { react: '19' } });
    expect(detectWebProject(root)).toEqual({ root, framework: 'vite' });
  });

  it('prefers Next when a project lists both', () => {
    const root = project({ dependencies: { next: '16' }, devDependencies: { vite: '7' } });
    expect(detectWebProject(root)?.framework).toBe('next');
  });

  it('runs the project dev script so a phone on the same Wi-Fi can reach it', () => {
    const next = project({ dependencies: { next: '16' } }, ['pnpm-lock.yaml']);
    expect(devCommand({ root: next, framework: 'next' }, 3004)).toEqual({
      cmd: 'pnpm',
      args: ['run', 'dev'],
      env: { PORT: '3004', BROWSER: 'none' },
    });
    const vite = project({ devDependencies: { vite: '7' } });
    expect(devCommand({ root: vite, framework: 'vite' }, 5180)).toEqual({
      cmd: 'npm',
      args: ['run', 'dev', '--', '--host', '--port', '5180', '--strictPort'],
      env: { PORT: '5180', BROWSER: 'none' },
    });
  });

  it('keeps its own files in a folder that ignores itself', () => {
    const root = project({ dependencies: { next: '16' } });
    ensureWebState(root);
    expect(readFileSync(path.join(root, '.prototo', '.gitignore'), 'utf8')).toBe('*\n');
    expect(webStatePath(root, 'share.json')).toBe(path.join(root, '.prototo', 'share.json'));
    expect(existsSync(path.join(root, '.gitignore'))).toBe(false);
  });

  it('skips a port something already answers on, on either loopback address', async () => {
    const net = await import('node:net');
    const busy = net.createServer();
    await new Promise<void>((resolve) => busy.listen(43210, '::1', resolve));
    try {
      expect(await freePort(43210)).toBeGreaterThan(43210);
    } finally {
      busy.close();
    }
  });
});
