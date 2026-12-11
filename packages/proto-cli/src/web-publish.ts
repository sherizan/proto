// Web target (#143): publish a web prototype. Run the project's own static
// build, upload the output under `web/` through the same signed-URL route as
// iOS (`POST /api/publish`, `target: "web"`), then `web-manifest.json` last so
// the share never points at files that aren't up yet. Shapes: prototo-shared
// CONTRACTS-web.md "Publish".
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defaultUploadFile } from './publish-update.js';
import { type WebProject, packageManagerFor, webStatePath } from './web-target.js';

const API_BASE_DEFAULT = 'https://prototo.app';
export const WEB_MAX_FILES = 2000;
export const WEB_MAX_BYTES = 50 * 1024 * 1024;
const WEB_MAX_PATH = 512;
const SEGMENT_RE = /^[A-Za-z0-9._~()[\]@+-]+$/;
const SKIP = new Set(['.DS_Store', 'Thumbs.db']);
const UPLOADS_AT_ONCE = 8;

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  map: 'application/json',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  wasm: 'application/wasm',
};
export function webContentType(rel: string): string {
  const ext = rel.slice(rel.lastIndexOf('.') + 1).toLowerCase();
  return TYPES[ext] ?? 'application/octet-stream';
}

export type WebFile = { path: string; bytes: number };
export type CollectResult =
  | { ok: true; files: WebFile[]; totalBytes: number; notFound?: string }
  | { ok: false; error: 'no-index' | 'too-big' | 'too-many' }
  | { ok: false; error: 'bad-path'; path: string };

/** Every file of a static build, as the share host will serve it. */
export function collectWebFiles(
  outDir: string,
  caps: { maxFiles?: number; maxBytes?: number } = {},
): CollectResult {
  const maxFiles = caps.maxFiles ?? WEB_MAX_FILES;
  const maxBytes = caps.maxBytes ?? WEB_MAX_BYTES;
  const files: WebFile[] = [];
  let totalBytes = 0;
  let bad: string | null = null;
  const walk = (rel: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(path.join(outDir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (SKIP.has(e.name)) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else if (e.isFile()) {
        if (!SEGMENT_RE.test(e.name) || child.length > WEB_MAX_PATH || !child.split('/').every((seg) => SEGMENT_RE.test(seg) && seg !== '.' && seg !== '..')) {
          bad ??= child;
          continue;
        }
        const bytes = fs.statSync(path.join(outDir, child)).size;
        totalBytes += bytes;
        files.push({ path: child, bytes });
      }
    }
  };
  walk('');
  if (!files.some((f) => f.path === 'index.html')) return { ok: false, error: 'no-index' };
  if (bad) return { ok: false, error: 'bad-path', path: bad };
  if (files.length > maxFiles) return { ok: false, error: 'too-many' };
  if (totalBytes > maxBytes) return { ok: false, error: 'too-big' };
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const notFound = files.some((f) => f.path === '404.html') ? '404.html' : undefined;
  return { ok: true, files, totalBytes, ...(notFound ? { notFound } : {}) };
}

export type WebPublishInput = {
  project: WebProject;
  token: string;
  accountToken: string;
  baseUrl?: string;
  source?: Uint8Array;
  preview?: Uint8Array;
};
export type WebPublishError =
  | 'build-failed'
  | 'no-index'
  | 'too-big'
  | 'too-many'
  | 'bad-path'
  | 'unauthorized'
  | 'trial-expired'
  | 'owner-mismatch'
  | 'web-unavailable'
  | 'network'
  | 'upload-failed';
export type WebPublishResult =
  | { ok: true; hasSource: boolean; hasPreview: boolean }
  | { ok: false; error: WebPublishError; path?: string };

export type WebPublishDeps = {
  /** Run the project's static build; resolves the exit code and where the pages landed. */
  runBuild: (project: WebProject) => Promise<{ code: number; outDir: string }>;
  fetch: typeof fetch;
  uploadFile: (url: string, body: Uint8Array, contentType: string) => Promise<number>;
};

function resolveBase(baseUrl?: string): string {
  if (baseUrl) return baseUrl;
  const env = process.env.PROTO_SHARE_API_BASE;
  return env && env.length > 0 ? env : API_BASE_DEFAULT;
}

export async function publishWeb(
  input: WebPublishInput,
  deps: WebPublishDeps = defaultWebPublishDeps,
): Promise<WebPublishResult> {
  const built = await deps.runBuild(input.project);
  if (built.code !== 0) return { ok: false, error: 'build-failed' };
  const collected = collectWebFiles(built.outDir);
  if (!collected.ok) {
    return collected.error === 'bad-path'
      ? { ok: false, error: 'bad-path', path: collected.path }
      : { ok: false, error: collected.error };
  }

  const manifest = {
    v: 1,
    files: collected.files,
    ...(collected.notFound ? { notFound: collected.notFound } : {}),
    ...(input.project.framework === 'vite' && !collected.notFound ? { spa: true } : {}),
  };
  type Upload = { uploadPath: string; read: () => Uint8Array; contentType: string };
  const uploads: Upload[] = collected.files.map((f) => ({
    uploadPath: `web/${f.path}`,
    read: () => fs.readFileSync(path.join(built.outDir, f.path)),
    contentType: webContentType(f.path),
  }));
  if (input.preview) {
    const preview = input.preview;
    uploads.push({ uploadPath: 'preview.png', read: () => preview, contentType: 'image/png' });
  }
  const manifestUpload: Upload = {
    uploadPath: 'web-manifest.json',
    read: () => Buffer.from(JSON.stringify(manifest)),
    contentType: 'application/json',
  };

  let urls: Record<string, string>;
  let sourceUpload: string | undefined;
  try {
    const res = await deps.fetch(`${resolveBase(input.baseUrl)}/api/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${input.accountToken}` },
      body: JSON.stringify({
        token: input.token,
        target: 'web',
        paths: [...uploads.map((u) => u.uploadPath), manifestUpload.uploadPath],
        ...(input.source ? { source: true } : {}),
      }),
    });
    if (res.status === 401) return { ok: false, error: 'unauthorized' };
    if (res.status === 403) return { ok: false, error: 'trial-expired' };
    if (res.status === 409) return { ok: false, error: 'owner-mismatch' };
    // 503 web_unavailable, or a server from before the web target (400 on the paths).
    if (res.status === 503 || res.status === 400) return { ok: false, error: 'web-unavailable' };
    if (!res.ok) return { ok: false, error: 'network' };
    const json = (await res.json()) as { uploads?: Record<string, string>; sourceUpload?: string };
    if (!json.uploads) return { ok: false, error: 'network' };
    urls = json.uploads;
    sourceUpload = json.sourceUpload;
  } catch {
    return { ok: false, error: 'network' };
  }

  const put = async (u: Upload): Promise<boolean> => {
    const url = urls[u.uploadPath];
    if (!url) return false;
    try {
      const status = await deps.uploadFile(url, u.read(), u.contentType);
      return status >= 200 && status < 300;
    } catch {
      return false;
    }
  };
  let failed = false;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(UPLOADS_AT_ONCE, uploads.length) }, async () => {
      while (!failed && next < uploads.length) {
        const u = uploads[next++];
        if (u && !(await put(u))) failed = true;
      }
    }),
  );
  if (failed) return { ok: false, error: 'upload-failed' };

  let hasSource = false;
  if (input.source && sourceUpload) {
    try {
      const status = await deps.uploadFile(sourceUpload, input.source, 'application/gzip');
      hasSource = status >= 200 && status < 300;
    } catch {
      hasSource = false;
    }
  }
  if (!(await put(manifestUpload))) return { ok: false, error: 'upload-failed' };
  return { ok: true, hasSource, hasPreview: !!input.preview };
}

/** Where a framework's static build lands. */
export function webOutDir(project: WebProject): string {
  return path.join(project.root, project.framework === 'vite' ? 'dist' : 'out');
}

// The build's own output is engineering detail: keep it out of the designer's
// terminal, and leave it in `.prototo/last-build.log` for their agent to read.
const defaultRunBuild: WebPublishDeps['runBuild'] = (project) =>
  new Promise((resolve) => {
    const startedAt = Date.now();
    const outDir = webOutDir(project);
    let log = '';
    const done = (code: number) => {
      try {
        fs.mkdirSync(webStatePath(project.root), { recursive: true });
        fs.writeFileSync(webStatePath(project.root, 'last-build.log'), log.slice(-200_000));
      } catch {
        /* best effort */
      }
      // A build that left an older folder in place made nothing new to publish.
      let fresh = false;
      try {
        fresh = fs.statSync(path.join(outDir, 'index.html')).mtimeMs >= startedAt - 2000;
      } catch {
        fresh = false;
      }
      resolve({ code, outDir: code === 0 && !fresh ? path.join(outDir, '.not-built') : outDir });
    };
    const child = spawn(packageManagerFor(project.root), ['run', 'build'], {
      cwd: project.root,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', CI: '1' },
    });
    child.stdout?.on('data', (d) => (log += d.toString()));
    child.stderr?.on('data', (d) => (log += d.toString()));
    child.on('exit', (code) => done(code ?? 1));
    child.on('error', () => done(1));
  });

export const defaultWebPublishDeps: WebPublishDeps = {
  runBuild: defaultRunBuild,
  fetch,
  uploadFile: defaultUploadFile,
};
