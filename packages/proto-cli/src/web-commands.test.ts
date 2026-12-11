import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runFlow } from './commands/flow.js';
import { runShare } from './commands/share.js';
import { messages } from './messages.js';
import { webAppName, webFlowDeps, webFlowFiles, webShareDeps } from './web-commands.js';

function webProject(files: Record<string, string> = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'web-cmd-'));
  const all = {
    'package.json': JSON.stringify({ name: 'lumen-site', dependencies: { next: '16.4.6' } }),
    'app/page.tsx': '<Link href="/pricing">See plans</Link>',
    'app/pricing/page.tsx': '<Link href="/">Home</Link>',
    ...files,
  };
  for (const [rel, body] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), body);
  }
  return { root, framework: 'next' as const };
}

const quiet = {
  getDesignerName: async () => 'Sheri',
  getCliToken: () => 'proto_x',
  preflightShare: async () => null,
  renderQr: () => '[qr]',
  openBrowser: () => {},
};

describe('proto share in a web project (#143)', () => {
  it('names the prototype after the project', () => {
    expect(webAppName(webProject().root)).toBe('Lumen site');
    const unnamed = webProject({ 'package.json': JSON.stringify({ dependencies: { vite: '7' } }) });
    expect(webAppName(unnamed.root)).toBe(path.basename(unnamed.root));
  });

  it('publishes the static build and registers a web share with no Viewer link', async () => {
    const project = webProject();
    const preview = path.join(project.root, 'shot.png');
    writeFileSync(preview, 'png-bytes');
    const lines: string[] = [];
    let published: { token: string; preview?: Uint8Array } | undefined;
    let registered: Record<string, unknown> | undefined;
    await runShare(
      { cliOverride: undefined },
      {
        ...webShareDeps(project, {
          preview,
          publish: async (input) => {
            published = input;
            return { ok: true, hasSource: true, hasPreview: true };
          },
          register: async (input) => {
            registered = input;
            return { url: 'https://prototo.app/p/AB12CD34EF56' };
          },
          archiveSource: async () => ({ ok: true, bytes: Buffer.from('tgz') }),
        }),
        ...quiet,
        log: (m) => lines.push(m),
      },
    );
    const token = JSON.parse(readFileSync(path.join(project.root, '.prototo', 'share.json'), 'utf8')).token;
    expect(published?.token).toBe(token);
    expect(Buffer.from(published?.preview ?? []).toString()).toBe('png-bytes');
    expect(registered).toEqual({
      token,
      designerName: 'Sheri',
      appName: 'Lumen site',
      target: 'web',
      hasSource: true,
      hasPreview: true,
    });
    expect(lines).toContain(messages.shareLive('https://prototo.app/p/AB12CD34EF56'));
    expect(readFileSync(path.join(project.root, '.prototo', '.gitignore'), 'utf8')).toBe('*\n');
  });

  it.each([
    ['build-failed', messages.webShareBuildFailed],
    ['no-index', messages.webShareNoPages],
    ['too-big', messages.webShareTooBig],
    ['web-unavailable', messages.webShareUnavailable],
  ] as const)('explains %s in plain words', async (error, expected) => {
    const lines: string[] = [];
    await runShare(
      { cliOverride: undefined },
      {
        ...webShareDeps(webProject(), {
          publish: async () => ({ ok: false, error }),
          archiveSource: async () => ({ ok: false, reason: 'failed' }),
        }),
        ...quiet,
        log: (m) => lines.push(m),
      },
    );
    expect(lines.at(-1)).toBe(expected);
  });
});

describe('proto flow in a web project (#143)', () => {
  function shots(project: { root: string }) {
    const dir = path.join(project.root, '.prototo', 'flow-shots');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'home.png'), 'home-png');
    writeFileSync(path.join(dir, 'pricing.png'), 'pricing-png');
    writeFileSync(
      path.join(dir, 'shots.json'),
      JSON.stringify({
        v: 1,
        viewport: { w: 1440, h: 900 },
        screens: [
          {
            route: '/',
            image: 'home.png',
            links: [
              { href: '/pricing', frame: { x: 0.1, y: 0.4, w: 0.1, h: 0.05 } },
              { href: 'https://example.com', frame: { x: 0, y: 0, w: 0.1, h: 0.1 } },
            ],
          },
          { route: '/pricing', image: '../../../etc/passwd', links: [] },
        ],
      }),
    );
    return dir;
  }

  it('turns the desktop’s screenshots into a web flow', () => {
    const project = webProject();
    const got = webFlowFiles(project.root, shots(project));
    expect(got?.screenCount).toBe(2);
    const flow = JSON.parse(got?.files.find((f) => f.uploadPath === 'flow.json')?.bytes.toString() ?? '');
    expect(flow).toEqual({
      v: 1,
      target: 'web',
      viewport: { w: 1440, h: 900 },
      initial: '/',
      nodes: [
        { id: '/', route: '/', label: 'Home', image: 'screen-index.png' },
        { id: '/pricing', route: '/pricing', label: 'Pricing' },
      ],
      edges: [
        { from: '/pricing', to: '/' },
        { from: '/', to: '/pricing', at: { x: 0.1, y: 0.4, w: 0.1, h: 0.05 } },
      ],
    });
    expect(got?.files.map((f) => f.uploadPath)).toEqual(['screen-index.png', 'flow.json']);
  });

  it('still exports the graph with no screenshots, and nothing for a project with no pages', () => {
    const project = webProject();
    const got = webFlowFiles(project.root, undefined);
    expect(got?.files.map((f) => f.uploadPath)).toEqual(['flow.json']);
    const empty = mkdtempSync(path.join(tmpdir(), 'web-empty-'));
    expect(webFlowFiles(empty, undefined)).toBeNull();
  });

  it('exports through the same flow command', async () => {
    const project = webProject();
    const lines: string[] = [];
    let uploaded: string[] = [];
    await runFlow(
      { cliOverride: undefined },
      {
        ...webFlowDeps(project, { shots: shots(project) }),
        getDesignerName: quiet.getDesignerName,
        getCliToken: quiet.getCliToken,
        preflightShare: quiet.preflightShare,
        openBrowser: quiet.openBrowser,
        publishFiles: async (input) => {
          uploaded = input.files.map((f) => f.uploadPath);
          return { ok: true };
        },
        createFlow: async (input) => {
          expect(input).toMatchObject({ appName: 'Lumen site', screenCount: 2 });
          return { url: 'https://prototo.app/f/AB12CD34EF56' };
        },
        log: (m) => lines.push(m),
      },
    );
    expect(uploaded).toEqual(['screen-index.png', 'flow.json']);
    expect(lines).toContain(messages.flowLive('https://prototo.app/f/AB12CD34EF56'));
  });
});
