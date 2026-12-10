import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectWebProject, freePort, packageManagerFor } from './web-target.js';

function project(pkg: object, files: string[] = []) {
  const root = mkdtempSync(path.join(tmpdir(), 'web-target-'));
  writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
  for (const f of files) writeFileSync(path.join(root, f), '');
  return root;
}

describe('web target detection (#143 spike)', () => {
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
});
