// Web target (#143 spike): turn React 19 dev stacks from a Next.js (Turbopack)
// dev server into project source frames, reading the dev build's source maps
// from disk. Server Component frames arrive as
//   about://React/Server/file:///…/.next/dev/server/chunks/ssr/x.js?28:52:272
// and Client Component frames as
//   http://localhost:<port>/_next/static/chunks/x.js:120:9
// Both map back through `<chunk>.js.map` beside the chunk. Fails open: a frame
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

export function makeWebSymbolicate(root: string) {
  const consumers = new Map<string, SourceMapConsumer | null>();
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
    if (consumers.size >= MAX_CONSUMERS) {
      for (const old of consumers.values()) old?.destroy();
      consumers.clear();
    }
    consumers.set(chunk, c);
    return c;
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
      const c = chunk && existsSync(chunk) ? await consumerFor(chunk) : null;
      const pos = c?.originalPositionFor({ line: f.lineNumber, column: Math.max(0, f.column - 1) });
      const file = pos ? sourceToPath(pos.source, root) : null;
      out.push(
        file && pos?.line
          ? { methodName: f.methodName, file, lineNumber: pos.line, column: (pos.column ?? 0) + 1 }
          : unmapped(f),
      );
    }
    return out;
  };
}
