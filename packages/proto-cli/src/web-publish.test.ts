import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { type WebPublishDeps, collectWebFiles, publishWeb, webContentType } from './web-publish.js';

function outDir(files: Record<string, string>) {
  const dir = mkdtempSync(path.join(tmpdir(), 'web-out-'));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

describe('collecting a static build (#143)', () => {
  it('lists every file with its size and spots the not-found page', () => {
    const dir = outDir({
      'index.html': '<h1>Hi</h1>',
      'pricing.html': 'p',
      '404.html': 'nope',
      '_next/static/chunks/app-1a2b.js': 'x'.repeat(10),
      '.DS_Store': 'junk',
    });
    const got = collectWebFiles(dir);
    expect(got).toEqual({
      ok: true,
      notFound: '404.html',
      totalBytes: 26,
      files: [
        { path: '404.html', bytes: 4 },
        { path: '_next/static/chunks/app-1a2b.js', bytes: 10 },
        { path: 'index.html', bytes: 11 },
        { path: 'pricing.html', bytes: 1 },
      ],
    });
  });

  it('refuses a build with no home page', () => {
    expect(collectWebFiles(outDir({ 'about.html': 'a' }))).toEqual({ ok: false, error: 'no-index' });
    expect(collectWebFiles(path.join(tmpdir(), 'does-not-exist-proto'))).toEqual({
      ok: false,
      error: 'no-index',
    });
  });

  it('refuses a file name the share host cannot serve, and says which', () => {
    const got = collectWebFiles(outDir({ 'index.html': 'a', 'img/my photo.png': 'b' }));
    expect(got).toEqual({ ok: false, error: 'bad-path', path: 'img/my photo.png' });
  });

  it('refuses a build over the size or file caps', () => {
    const dir = outDir({ 'index.html': 'a', 'big.js': 'x'.repeat(200) });
    expect(collectWebFiles(dir, { maxBytes: 100 })).toEqual({ ok: false, error: 'too-big' });
    expect(collectWebFiles(dir, { maxFiles: 1 })).toEqual({ ok: false, error: 'too-many' });
  });

  it('knows the content type of what it uploads', () => {
    expect(webContentType('index.html')).toBe('text/html; charset=utf-8');
    expect(webContentType('_next/static/a.JS')).toBe('text/javascript; charset=utf-8');
    expect(webContentType('font.woff2')).toBe('font/woff2');
    expect(webContentType('mystery.bin')).toBe('application/octet-stream');
  });
});

describe('publishing a web prototype (#143)', () => {
  const project = { root: '/proj', framework: 'next' as const };

  function harness(over: Partial<WebPublishDeps> = {}, files: Record<string, string> = { 'index.html': '<h1>Hi</h1>', 'a.js': 'x' }) {
    const out = outDir(files);
    const posted: unknown[] = [];
    const uploaded: { url: string; contentType: string; body: string }[] = [];
    const deps: WebPublishDeps = {
      runBuild: async () => ({ code: 0, outDir: out }),
      fetch: (async (_url: string, init: { body: string }) => {
        const body = JSON.parse(init.body) as { paths: string[]; source?: boolean };
        posted.push(body);
        return new Response(
          JSON.stringify({
            uploads: Object.fromEntries(body.paths.map((p) => [p, `https://up/${p}`])),
            ...(body.source ? { sourceUpload: 'https://up/source.tgz' } : {}),
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch,
      uploadFile: async (url, body, contentType) => {
        uploaded.push({ url, contentType, body: Buffer.from(body).toString() });
        return 200;
      },
      ...over,
    };
    return { deps, posted, uploaded };
  }

  it('uploads the build under web/, then the manifest last', async () => {
    const { deps, posted, uploaded } = harness();
    const res = await publishWeb(
      { project, token: 'AB12CD34EF56', accountToken: 'proto_x', preview: Buffer.from('png') },
      deps,
    );
    expect(res).toEqual({ ok: true, hasSource: false, hasPreview: true });
    expect(posted).toEqual([
      {
        token: 'AB12CD34EF56',
        target: 'web',
        paths: ['web/a.js', 'web/index.html', 'preview.png', 'web-manifest.json'],
      },
    ]);
    expect(uploaded.at(-1)?.url).toBe('https://up/web-manifest.json');
    expect(JSON.parse(uploaded.at(-1)?.body ?? '')).toEqual({
      v: 1,
      files: [
        { path: 'a.js', bytes: 1 },
        { path: 'index.html', bytes: 11 },
      ],
    });
    expect(uploaded.find((u) => u.url.endsWith('web/index.html'))?.contentType).toBe(
      'text/html; charset=utf-8',
    );
  });

  it('marks a Vite build as a single-page app unless it ships its own not-found page', async () => {
    const vite = { root: '/proj', framework: 'vite' as const };
    const a = harness();
    await publishWeb({ project: vite, token: 'AB12CD34EF56', accountToken: 't' }, a.deps);
    expect(JSON.parse(a.uploaded.at(-1)?.body ?? '').spa).toBe(true);
    const b = harness({}, { 'index.html': 'a', '404.html': 'b' });
    await publishWeb({ project: vite, token: 'AB12CD34EF56', accountToken: 't' }, b.deps);
    const manifest = JSON.parse(b.uploaded.at(-1)?.body ?? '');
    expect(manifest.spa).toBeUndefined();
    expect(manifest.notFound).toBe('404.html');
  });

  it('sends the source archive so teammates can remix', async () => {
    const { deps, uploaded } = harness();
    const res = await publishWeb(
      { project, token: 'AB12CD34EF56', accountToken: 't', source: Buffer.from('tgz') },
      deps,
    );
    expect(res).toMatchObject({ ok: true, hasSource: true });
    expect(uploaded.some((u) => u.url === 'https://up/source.tgz')).toBe(true);
  });

  it('reports a failed build and a build that made no pages', async () => {
    const failed = harness({ runBuild: async () => ({ code: 1, outDir: '/nope' }) });
    expect(await publishWeb({ project, token: 'T', accountToken: 't' }, failed.deps)).toEqual({
      ok: false,
      error: 'build-failed',
    });
    const empty = harness({}, { 'readme.txt': 'x' });
    expect(await publishWeb({ project, token: 'T', accountToken: 't' }, empty.deps)).toEqual({
      ok: false,
      error: 'no-index',
    });
    expect(empty.posted).toEqual([]);
  });

  it('maps the server answers the designer can act on', async () => {
    const answer = (status: number, body: object = {}) =>
      harness({
        fetch: (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch,
      }).deps;
    const run = (deps: WebPublishDeps) => publishWeb({ project, token: 'T', accountToken: 't' }, deps);
    expect(await run(answer(401))).toEqual({ ok: false, error: 'unauthorized' });
    expect(await run(answer(403, { code: 'trial_expired' }))).toEqual({ ok: false, error: 'trial-expired' });
    expect(await run(answer(409))).toEqual({ ok: false, error: 'owner-mismatch' });
    expect(await run(answer(503, { code: 'web_unavailable' }))).toEqual({ ok: false, error: 'web-unavailable' });
    expect(await run(answer(400))).toEqual({ ok: false, error: 'web-unavailable' });
  });
});
