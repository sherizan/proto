// Web target (#143): turn React 19 dev stacks from a Next.js (Turbopack) or Vite
// dev server into project source frames, reading the dev build's source maps
// from disk. Server Component frames arrive as
//   about://React/Server/file:///…/.next/dev/server/chunks/ssr/x.js?28:52:272
// and Client Component frames as
//   http://localhost:<port>/_next/static/chunks/x.js:120:9
// Both map back through `<chunk>.js.map` beside the chunk. Vite frames
//   http://localhost:<port>/src/App.tsx?t=1:30:5
// map through the inline source map of the module the dev server serves. Fails open: a frame
// that can't be mapped is dropped, never thrown.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SourceMapConsumer } from 'source-map';
import type { InspectFrame } from './prompt-server.js';

const MAX_FRAMES = 80;
// Parsed maps held between clicks; dev chunks are rebuilt often, so start over when full.
const MAX_CONSUMERS = 200;
// "    at Home (about://React/Server/file:///…js?28:52:272)" or "(http://…/x.js:1:2)"
const WEB_FRAME_RE = /at (\S+) \(((?:https?:\/\/|about:\/\/React\/Server\/file:\/\/)[^\s)]+?):(\d+):(\d+)\)/g;
// React's own bracketing frames carry no designer code.
const REACT_INTERNAL = /^(?:fakeJSXCallSite|Object\.react_stack_bottom_frame|react_stack_bottom_frame|initializeElement)$/;

export function parseWebStackFrames(stacks: string[]): InspectFrame[] {
  const frames: InspectFrame[] = [];
  for (const stack of stacks) {
    for (const m of stack.matchAll(WEB_FRAME_RE)) {
      const methodName = m[1] ?? '';
      if (REACT_INTERNAL.test(methodName)) continue;
      frames.push({ methodName, file: m[2] ?? '', lineNumber: Number(m[3]), column: Number(m[4]) });
      if (frames.length >= MAX_FRAMES) return frames;
    }
  }
  return frames;
}

/**
 * Where the chunk a frame points at lives on disk, or null. Frames come from
 * the page over :3001, so the answer must stay inside the project's `.next`:
 * anything else would let a request make the CLI open files of its choosing.
 */
export function chunkPathFor(url: string, root: string): string | null {
  let candidate: string | null = null;
  try {
    if (url.startsWith('about://React/Server/')) {
      candidate = fileURLToPath(url.slice('about://React/Server/'.length).replace(/\?\d+$/, ''));
    } else {
      const m = url.match(/^https?:\/\/[^/]+\/_next\/(.+)$/);
      if (m?.[1]) {
        candidate = path.join(root, '.next', 'dev', decodeURIComponent(m[1].split('?')[0] ?? ''));
      }
    }
  } catch {
    return null;
  }
  if (!candidate) return null;
  const resolved = path.resolve(candidate);
  const rel = path.relative(path.join(root, '.next'), resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return resolved;
}

/** A source-map `source` → absolute path under root, or null for deps/virtual modules. */
export function sourceToPath(source: string | null, root: string): string | null {
  if (!source) return null;
  let s = decodeURIComponent(source)
    .replace(/^turbopack:\/\/\/?/, '')
    .replace(/^\[project\]\//, '');
  if (s.startsWith('file://')) {
    try {
      s = fileURLToPath(s);
    } catch {
      return null;
    }
  }
  if (s.startsWith('[')) return null; // [turbopack] runtime, [externals]
  return path.isAbsolute(s) ? s : path.join(root, s);
}

/**
 * A Vite dev frame (`http://host/src/App.tsx?t=…`) → the project file it names
 * and the URL to read its transformed module from. Always the project's own
 * dev server: the host in the frame is ignored, so a crafted stack can't make
 * the CLI fetch anything else.
 */
export function viteModuleFor(
  url: string,
  root: string,
  devOrigin: string,
): { file: string; fetchUrl: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  let rel: string;
  try {
    rel = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  if (rel.startsWith('/@') || rel.startsWith('/node_modules/') || rel.startsWith('/_next/')) return null;
  const file = path.resolve(root, `.${rel}`);
  const inside = path.relative(root, file);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return null;
  return { file, fetchUrl: `${devOrigin}${u.pathname}${u.search}` };
}

const INLINE_MAP_RE = /\/\/[#@] sourceMappingURL=data:application\/json[^,]*;base64,([A-Za-z0-9+/=]+)\s*$/;

export type WebSymbolicateOptions = {
  /** The project's dev server (Vite serves its source maps inline, not on disk). */
  devOrigin?: string;
  fetchText?: (url: string) => Promise<string>;
};

const defaultFetchText = async (url: string): Promise<string> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
};

export function makeWebSymbolicate(root: string, options: WebSymbolicateOptions = {}) {
  const fetchText = options.fetchText ?? defaultFetchText;
  const consumers = new Map<string, SourceMapConsumer | null>();
  const remember = (key: string, c: SourceMapConsumer | null) => {
    if (consumers.size >= MAX_CONSUMERS) {
      for (const old of consumers.values()) old?.destroy();
      consumers.clear();
    }
    consumers.set(key, c);
    return c;
  };
  const consumerFor = async (chunk: string) => {
    if (consumers.has(chunk)) return consumers.get(chunk) ?? null;
    let c: SourceMapConsumer | null = null;
    const mapPath = `${chunk}.map`;
    if (existsSync(mapPath)) {
      try {
        c = await new SourceMapConsumer(JSON.parse(readFileSync(mapPath, 'utf8')));
      } catch {
        c = null;
      }
    }
    return remember(chunk, c);
  };
  const inlineConsumerFor = async (fetchUrl: string) => {
    if (consumers.has(fetchUrl)) return consumers.get(fetchUrl) ?? null;
    let c: SourceMapConsumer | null = null;
    try {
      const b64 = (await fetchText(fetchUrl)).match(INLINE_MAP_RE)?.[1];
      if (b64) c = await new SourceMapConsumer(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')));
    } catch {
      c = null;
    }
    return remember(fetchUrl, c);
  };
  // Same length out as in (the /links handler slices per link). An unmapped
  // frame points inside node_modules so pickProjectFrame always skips it.
  const unmapped = (f: InspectFrame): InspectFrame => ({
    ...f,
    file: path.join(root, 'node_modules', '.prototo-unmapped'),
  });
  return async (frames: InspectFrame[]): Promise<InspectFrame[]> => {
    const out: InspectFrame[] = [];
    for (const f of frames) {
      const chunk = chunkPathFor(f.file, root);
      const vite = !chunk && options.devOrigin ? viteModuleFor(f.file, root, options.devOrigin) : null;
      let file: string | null = null;
      let pos: { line: number | null; column: number | null; source: string | null } | undefined;
      if (chunk) {
        const c = existsSync(chunk) ? await consumerFor(chunk) : null;
        pos = c?.originalPositionFor({ line: f.lineNumber, column: Math.max(0, f.column - 1) });
        file = pos ? sourceToPath(pos.source, root) : null;
      } else if (vite) {
        const c = await inlineConsumerFor(vite.fetchUrl);
        pos = c?.originalPositionFor({ line: f.lineNumber, column: Math.max(0, f.column - 1) });
        file = pos?.line ? vite.file : null;
      }
      out.push(
        file && pos?.line
          ? { methodName: f.methodName, file, lineNumber: pos.line, column: (pos.column ?? 0) + 1 }
          : unmapped(f),
      );
    }
    return out;
  };
}
