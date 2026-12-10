import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SourceMapGenerator } from 'source-map';
import { describe, expect, it } from 'vitest';
import { pickProjectFrame } from './prompt-server.js';
import { chunkPathFor, makeWebSymbolicate, parseWebStackFrames, sourceToPath } from './web-symbolicate.js';

// Captured from a Next 16.4 (Turbopack) dev server, React 19.3: the h1 in app/page.tsx.
const SERVER_STACK = (chunkUrl: string) =>
  [
    'Error: react-stack-top-frame',
    '    at fakeJSXCallSite (http://localhost:3333/_next/static/chunks/node_modules_next_dist_compiled_react-server-dom-turbopack_164kp-67asdr9._.js:2093:21)',
    `    at Home (about://React/Server/${chunkUrl}?28:3:5)`,
    '    at Object.react_stack_bottom_frame (http://localhost:3333/_next/static/chunks/node_modules_next_dist_compiled_react-server-dom-turbopack_164kp-67asdr9._.js:2859:93)',
    '    at initializeElement (http://localhost:3333/_next/static/chunks/node_modules_next_dist_compiled_react-server-dom-turbopack_164kp-67asdr9._.js:1216:154)',
  ].join('\n');

function writeChunk(root: string, rel: string, source: string, line: number) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, '// chunk\n'.repeat(5));
  const gen = new SourceMapGenerator({ file: path.basename(file) });
  gen.addMapping({ generated: { line: 3, column: 4 }, original: { line, column: 6 }, source });
  writeFileSync(`${file}.map`, gen.toString());
  return file;
}

describe('web symbolication (#143)', () => {
  it('parses Server and Client Component frames and drops React bracket frames', () => {
    const frames = parseWebStackFrames([
      SERVER_STACK('file:///p/.next/dev/server/chunks/ssr/%5Broot-of-the-server%5D__x._.js'),
      '    at BillingToggle (http://localhost:3000/_next/static/chunks/components_b._.js:12:9)',
    ]);
    expect(frames.map((f) => f.methodName)).toEqual(['Home', 'BillingToggle']);
    expect(frames[0]).toMatchObject({ lineNumber: 3, column: 5 });
    expect(frames[1]).toMatchObject({ lineNumber: 12, column: 9 });
  });

  it('finds chunks on disk for both frame kinds', () => {
    expect(chunkPathFor('about://React/Server/file:///p/.next/dev/server/chunks/ssr/%5Bx%5D.js?3', '/p')).toBe(
      '/p/.next/dev/server/chunks/ssr/[x].js',
    );
    expect(chunkPathFor('http://localhost:3000/_next/static/chunks/a.js', '/p')).toBe('/p/.next/dev/static/chunks/a.js');
    expect(chunkPathFor('http://example.com/other.js', '/p')).toBeNull();
  });

  it('maps turbopack sources to project paths and rejects runtime modules', () => {
    expect(sourceToPath('turbopack:///[project]/app/page.tsx', '/p')).toBe('/p/app/page.tsx');
    expect(sourceToPath('turbopack:///[turbopack]/runtime.ts', '/p')).toBeNull();
    expect(sourceToPath(null, '/p')).toBeNull();
  });

  it('resolves a server stack to the JSX line, skipping components/ui, keeping frame count', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'web-sym-'));
    const ui = writeChunk(root, '.next/dev/static/chunks/ui.js', 'turbopack:///[project]/components/ui/button.tsx', 30);
    const page = writeChunk(root, '.next/dev/server/chunks/ssr/[root-of-the-server]__x._.js', 'turbopack:///[project]/app/page.tsx', 24);
    const hostStack = `Error: react-stack-top-frame\n    at Button (http://localhost:3000/_next/static/chunks/ui.js:3:5)`;
    const ownerStack = SERVER_STACK(pathToFileURL(page).href);
    const frames = parseWebStackFrames([hostStack, ownerStack]);
    const mapped = await makeWebSymbolicate(root)(frames);
    expect(mapped).toHaveLength(frames.length);
    expect(path.relative(root, mapped[0]?.file ?? '')).toBe(path.join('components', 'ui', 'button.tsx'));
    expect(pickProjectFrame(mapped, root, ['components/ui'])).toEqual({ file: 'app/page.tsx', line: 24 });
    expect(ui).toBeTruthy();
  });

  it('fails open: an unmapped frame is never picked', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'web-sym-'));
    const frames = parseWebStackFrames(['    at X (http://localhost:3000/_next/static/chunks/missing.js:1:1)']);
    const mapped = await makeWebSymbolicate(root)(frames);
    expect(mapped).toHaveLength(1);
    expect(pickProjectFrame(mapped, root, ['components/ui'])).toBeNull();
  });

  it('only reads chunks inside the project build folder', () => {
    const root = path.join(tmpdir(), 'proto-web-root');
    const outside = path.join(tmpdir(), 'elsewhere', 'x.js');
    expect(chunkPathFor(`about://React/Server/${pathToFileURL(outside).href}?3`, root)).toBeNull();
    expect(chunkPathFor('http://localhost:3000/_next/..%2F..%2F..%2Fx.js', root)).toBeNull();
    expect(chunkPathFor('http://localhost:3000/_next/static/%E0%A4%A.js', root)).toBeNull();
    const inside = path.join(root, '.next', 'dev', 'server', 'chunks', 'ssr', 'x.js');
    expect(chunkPathFor(`about://React/Server/${pathToFileURL(inside).href}?3`, root)).toBe(inside);
    expect(chunkPathFor('http://localhost:3000/_next/static/chunks/x.js', root)).toBe(
      path.join(root, '.next', 'dev', 'static', 'chunks', 'x.js'),
    );
  });

  describe('Vite dev server', () => {
    const root = path.join(tmpdir(), 'proto-vite-root');
    const moduleWithMap = (line: number) => {
      const gen = new SourceMapGenerator({ file: 'App.tsx' });
      gen.addMapping({ generated: { line: 30, column: 4 }, original: { line, column: 6 }, source: 'App.tsx' });
      const b64 = Buffer.from(gen.toString()).toString('base64');
      return `// transformed\n//# sourceMappingURL=data:application/json;base64,${b64}`;
    };

    it('maps a frame through the module the dev server serves', async () => {
      const asked: string[] = [];
      const symbolicate = makeWebSymbolicate(root, {
        devOrigin: 'http://127.0.0.1:5199',
        fetchText: async (url) => {
          asked.push(url);
          return moduleWithMap(12);
        },
      });
      const frames = parseWebStackFrames([
        '    at App (http://localhost:5199/src/App.tsx?t=1765000000000:30:5)',
      ]);
      const mapped = await symbolicate(frames);
      expect(asked).toEqual(['http://127.0.0.1:5199/src/App.tsx?t=1765000000000']);
      expect(pickProjectFrame(mapped, root, ['components/ui'])).toEqual({ file: 'src/App.tsx', line: 12 });
    });

    it('asks only the project dev server, whatever host the frame names', async () => {
      const asked: string[] = [];
      const symbolicate = makeWebSymbolicate(root, {
        devOrigin: 'http://127.0.0.1:5199',
        fetchText: async (url) => {
          asked.push(url);
          return moduleWithMap(3);
        },
      });
      await symbolicate(
        parseWebStackFrames(['    at App (http://169.254.169.254/src/App.tsx:30:5)']),
      );
      expect(asked).toEqual(['http://127.0.0.1:5199/src/App.tsx']);
    });

    it('skips dependencies and files outside the project', async () => {
      const symbolicate = makeWebSymbolicate(root, {
        devOrigin: 'http://127.0.0.1:5199',
        fetchText: async () => moduleWithMap(3),
      });
      const mapped = await symbolicate(
        parseWebStackFrames([
          '    at Button (http://localhost:5199/node_modules/.vite/deps/react.js?v=1:30:5)',
          '    at Outside (http://localhost:5199/@fs/etc/passwd.tsx:30:5)',
        ]),
      );
      expect(mapped).toHaveLength(2);
      expect(pickProjectFrame(mapped, root, ['components/ui'])).toBeNull();
    });
  });
});
