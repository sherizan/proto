// Screen flow (#25): the prototype's screens as a graph, from a static scan of
// the project (expo-router files + the screens they render). Regex-level on
// purpose: scaffolds follow AGENTS.md's conventions, and a miss only drops an
// arrow. Fails open: unreadable files mean fewer nodes/edges, never a throw.
// OWNER copy. Prototo Desktop vendors it as electron/screenFlow.ts (check-contracts diffs them).
import { type Dirent, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export type FlowNode = {
  id: string; // project-relative route file, e.g. app/(tabs)/feed.tsx
  route: string; // URL path, e.g. /feed, /story/[user]
  label: string; // screen name, e.g. Feed
  file: string; // what a click pastes, e.g. screens/Feed.tsx
  group?: string; // tab-group folder, e.g. app/(tabs)
  back?: boolean; // calls router.back()
};
export type FlowGraph = {
  nodes: FlowNode[];
  edges: { from: string; to: string }[];
  initial: string | null;
};

const STR = String.raw`(['"\x60])((?:(?!\1).)*)\1`; // a '…', "…" or `…` literal
const NAV_RE = new RegExp(String.raw`router\.(?:push|replace|navigate)\(\s*` + STR, 'g');
const HREF_RE = new RegExp(String.raw`href=\{?\s*` + STR, 'g');
const SCREEN_IMPORT_RE = /import\s+\w+\s+from\s+['"](?:\.\.?\/)+screens\/([\w.-]+)['"]/;
const TABS_RE = /<(?:NativeTabs|Tabs)\b/;
const SCREEN_START_RE = /<\w+\.(?:Screen|Trigger)\b/g; // <Stack.Screen …>, <NativeTabs.Trigger …>
const NAV_CLOSE_RE = /<\/(?:Stack|Tabs|NativeTabs)>/;

// app/(tabs)/feed.tsx → /feed · app/index.tsx → / · app/story/[user].tsx → /story/[user]
export function routeOf(relPath: string): string {
  const segs = relPath
    .replace(/^app\//, '')
    .replace(/\.tsx$/, '')
    .split('/')
    .filter((s) => !/^\(.*\)$/.test(s) && s !== 'index');
  return `/${segs.join('/')}`;
}

// does a navigation target (from source) land on this route pattern?
export function matchesRoute(target: string, route: string): boolean {
  const path =
    target
      .replace(/\$\{[^}]*\}/g, ':') // interpolation → one wildcard segment
      .split(/[?#]/)[0] ?? '';
  const t = path.split('/').filter(Boolean);
  const r = route.split('/').filter(Boolean);
  for (let i = 0; i < r.length; i++) {
    const seg = r[i] ?? '';
    if (/^\[\.\.\./.test(seg)) return i < t.length; // catch-all takes the rest
    if (i >= t.length) return false;
    if (/^\[.*\]$/.test(seg)) continue; // dynamic segment takes anything
    if ((t[i] ?? '').includes(':') || t[i] !== seg) return false;
  }
  return t.length === r.length;
}

export function buildFlow(files: Record<string, string>): FlowGraph {
  const paths = Object.keys(files);
  const tabDirs = new Set(
    paths
      .filter((p) => /^app\/(.+\/)?_layout\.tsx$/.test(p) && TABS_RE.test(files[p] ?? ''))
      .map((p) => p.replace(/\/_layout\.tsx$/, '')),
  );
  const nodes: FlowNode[] = paths
    .filter((p) => /^app\/.*\.tsx$/.test(p) && !/(^|\/)[_+][^/]*$/.test(p))
    .sort()
    .map((p) => {
      const screen = (files[p] ?? '').match(SCREEN_IMPORT_RE)?.[1];
      const dir = p.slice(0, p.lastIndexOf('/'));
      const route = routeOf(p);
      return {
        id: p,
        route,
        label: screen ?? (route === '/' ? 'Index' : (route.split('/').pop() ?? '')),
        file: screen ? `screens/${screen}.tsx` : p,
        ...(tabDirs.has(dir) ? { group: dir } : {}),
      };
    });

  const edges: FlowGraph['edges'] = [];
  const link = (from: FlowNode, target: string) => {
    if (!target.startsWith('/')) return; // relative hrefs: skipped
    const to = nodes.find((t) => matchesRoute(target, t.route));
    if (to && to.id !== from.id && !edges.some((e) => e.from === from.id && e.to === to.id)) {
      edges.push({ from: from.id, to: to.id });
    }
  };
  const linksIn = (src: string, owners: FlowNode[]) => {
    for (const re of [NAV_RE, HREF_RE]) {
      for (const m of src.matchAll(re)) for (const o of owners) link(o, m[2] ?? '');
    }
  };
  for (const n of nodes) {
    const src = files[n.file] ?? files[n.id] ?? '';
    if (/router\.back\(\)/.test(src)) n.back = true;
    linksIn(src, [n]);
  }
  // Layouts link too (#89): a header button in app/(home)/_layout.tsx. A link
  // inside a <Stack.Screen name="x" …> block belongs to that screen; one
  // outside every block (a custom header above the navigator) to every
  // screen under the layout.
  for (const p of paths.filter((p) => /^app\/(.+\/)?_layout\.tsx$/.test(p))) {
    const dir = p.replace(/\/_layout\.tsx$/, '');
    const under = nodes.filter((n) => n.id.startsWith(`${dir}/`));
    const src = files[p] ?? '';
    const navEnd = src.search(NAV_CLOSE_RE);
    const close = navEnd >= 0 ? navEnd : src.length;
    const starts = [...src.matchAll(SCREEN_START_RE)]
      .map((m) => m.index ?? 0)
      .filter((at) => at < close);
    const rest = (starts.length ? src.slice(0, starts[0]) : src.slice(0, close)) + src.slice(close);
    starts.forEach((at, i) => {
      const block = src.slice(at, starts[i + 1] ?? close);
      const name = block.match(/\bname=(['"])([^'"]+)\1/)?.[2];
      linksIn(
        block,
        under.filter((n) => n.id === `${dir}/${name}.tsx` || n.id === `${dir}/${name}/index.tsx`),
      );
    });
    linksIn(rest, under);
  }

  const initialName = files['proto.config.js']?.match(/initial:\s*['"]([\w.-]+)['"]/)?.[1];
  const initial =
    nodes.find((n) => n.label === initialName)?.id ??
    nodes.find((n) => n.route === '/')?.id ??
    null;
  return { nodes, edges, initial };
}

// --- Web target (#143): Next app router pages, or Vite file-based pages --------

const WEB_NAV_RE = new RegExp(
  String.raw`(?:\.(?:push|replace)|\bnavigate|\bredirect)\(\s*` + STR,
  'g',
);
const WEB_HREF_RE = new RegExp(String.raw`\b(?:href|to)=\{?\s*` + STR, 'g');
const IMPORT_RE = /from\s+['"]((?:@\/|\.\.?\/)[^'"]+)['"]/g;
const CODE_EXT = ['.tsx', '.jsx', '.ts', '.js'];
const NEXT_PAGE_RE = /^(?:src\/)?app\/(?:.+\/)?page\.(?:tsx|jsx)$/;
const NEXT_LAYOUT_RE = /^(?:src\/)?app\/(?:.+\/)?layout\.(?:tsx|jsx)$/;
const VITE_PAGE_RE = /^src\/(?:pages|routes)\/.+\.(?:tsx|jsx)$/;

const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

function webRouteOf(relPath: string): string {
  const segs = relPath
    .replace(/^(?:src\/)?(?:app|pages|routes)\//, '')
    .replace(/\.(?:tsx|jsx)$/, '')
    .split('/')
    .filter((seg) => !/^\(.*\)$/.test(seg) && seg !== 'index' && seg !== 'page');
  return `/${segs.join('/')}`;
}

function webLabelOf(route: string): string {
  const name = route.split('/').filter((seg) => seg && !seg.startsWith('[')).pop();
  if (!name) return 'Home';
  return name.charAt(0).toUpperCase() + name.slice(1).replace(/[-_]+/g, ' ');
}

export function buildWebFlow(files: Record<string, string>): FlowGraph {
  const paths = Object.keys(files).sort();
  let pages = paths.filter((p) => NEXT_PAGE_RE.test(p));
  const isNext = pages.length > 0;
  if (!isNext) pages = paths.filter((p) => VITE_PAGE_RE.test(p) && !/(^|\/)[_+][^/]*$/.test(p));
  const single = !pages.length ? ['src/App.tsx', 'src/App.jsx'].find((p) => p in files) : undefined;
  const nodes: FlowNode[] = (single ? [single] : pages).map((p) => {
    const route = single ? '/' : webRouteOf(p);
    return { id: p, route, label: webLabelOf(route), file: p };
  });

  const resolve = (from: string, spec: string): string | undefined => {
    let base: string[];
    if (spec.startsWith('@/')) base = [spec.slice(2), `src/${spec.slice(2)}`];
    else {
      const out = dirOf(from).split('/').filter(Boolean);
      for (const seg of spec.split('/')) {
        if (seg === '..') out.pop();
        else if (seg !== '.') out.push(seg);
      }
      base = [out.join('/')];
    }
    for (const b of base) {
      for (const cand of [b, ...CODE_EXT.map((e) => b + e), ...CODE_EXT.map((e) => `${b}/index${e}`)]) {
        if (cand in files) return cand;
      }
    }
    return undefined;
  };
  // A page's links include those of the components it renders (a header, a
  // plan card): follow its imports, skipping other pages and the ui kit.
  const sourceWithImports = (entry: string): string => {
    const seen = new Set<string>([entry]);
    let out = '';
    const visit = (file: string, depth: number) => {
      const src = files[file] ?? '';
      out += `\n${src}`;
      if (depth >= 3) return;
      for (const m of src.matchAll(IMPORT_RE)) {
        const next = resolve(file, m[1] ?? '');
        if (!next || seen.has(next) || /(^|\/)components\/ui\//.test(next)) continue;
        if (NEXT_PAGE_RE.test(next) || NEXT_LAYOUT_RE.test(next)) continue;
        seen.add(next);
        visit(next, depth + 1);
      }
    };
    visit(entry, 0);
    return out;
  };

  const edges: FlowGraph['edges'] = [];
  const linksIn = (src: string, owners: FlowNode[]) => {
    for (const re of [WEB_NAV_RE, WEB_HREF_RE]) {
      for (const m of src.matchAll(re)) {
        const target = m[2] ?? '';
        if (!target.startsWith('/')) continue;
        const to = nodes.find((t) => matchesRoute(target, t.route));
        if (!to) continue;
        for (const from of owners) {
          if (to.id !== from.id && !edges.some((e) => e.from === from.id && e.to === to.id)) {
            edges.push({ from: from.id, to: to.id });
          }
        }
      }
    }
  };
  for (const n of nodes) {
    const src = sourceWithImports(n.id);
    if (/router\.back\(\)|navigate\(-1\)/.test(src)) n.back = true;
    linksIn(src, [n]);
  }
  for (const p of paths.filter((p) => NEXT_LAYOUT_RE.test(p))) {
    const dir = dirOf(p);
    linksIn(
      sourceWithImports(p),
      nodes.filter((n) => n.id.startsWith(`${dir}/`)),
    );
  }
  edges.sort((x, y) => x.from.localeCompare(y.from) || x.to.localeCompare(y.to));
  return { nodes, edges, initial: nodes.find((n) => n.route === '/')?.id ?? nodes[0]?.id ?? null };
}

export function scanFlow(projectDir: string, target: 'ios' | 'web' = 'ios'): FlowGraph {
  const files: Record<string, string> = {};
  const read = (rel: string) => {
    try {
      files[rel] = readFileSync(join(projectDir, rel), 'utf8');
    } catch {
      /* fail open */
    }
  };
  const walk = (rel: string) => {
    let entries: Dirent[] = [];
    try {
      entries = readdirSync(join(projectDir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name !== 'node_modules' && !e.name.startsWith('.')) walk(child);
      }
      else if (target === 'web' ? /\.(?:tsx|jsx|ts|js)$/.test(e.name) : e.name.endsWith('.tsx')) read(child);
    }
  };
  if (target === 'web') {
    for (const dir of ['app', 'src', 'components', 'lib']) walk(dir);
    return buildWebFlow(files);
  }
  walk('app');
  walk('screens');
  read('proto.config.js');
  return buildFlow(files);
}
