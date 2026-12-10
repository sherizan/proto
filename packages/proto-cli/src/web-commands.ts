// Web target (#143): `proto share` and `proto flow` in a web project. The same
// orchestrators as iOS run (login, trial gate, messages the desktop parses);
// only the target-specific ends are swapped. The CLI has no browser, so the
// pictures come from Prototo Desktop: `--preview <png>` and `--shots <dir>`
// (CONTRACTS-web.md "Desktop → CLI args").
import fs from 'node:fs';
import path from 'node:path';
import type { FlowOrchestratorDeps } from './commands/flow.js';
import type { ShareOrchestratorDeps } from './commands/share.js';
import { readRemixOrigin } from './remix-origin.js';
import { matchesRoute, scanFlow } from './screen-flow.js';
import { type ShareCreateResponse, type WebShareCreateInput, createShare } from './share-api.js';
import { type FlowFile, anchorEdges, slugOf } from './share-flow.js';
import { getOrCreateToken } from './share-token.js';
import { archiveProjectBytes } from './source-archive.js';
import { type WebPublishInput, type WebPublishResult, publishWeb } from './web-publish.js';
import { type WebProject, ensureWebState } from './web-target.js';

const STATE_DIR = '.prototo';
const PREVIEW_MAX_BYTES = 1024 * 1024;
const SHOT_MAX_BYTES = 4 * 1024 * 1024;
const MAX_SHOTS = 40;

/** package.json `name` as a title ("lumen-site" → "Lumen site"), else the folder name. */
export function webAppName(root: string): string {
  let name = '';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { name?: unknown };
    if (typeof pkg.name === 'string') name = pkg.name.replace(/^@[^/]+\//, '').trim();
  } catch {
    /* fall through to the folder name */
  }
  if (!name) return path.basename(root).slice(0, 60) || 'Prototype';
  const words = name.replace(/[-_.]+/g, ' ').trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 60);
}

function token(root: string): string {
  ensureWebState(root);
  return getOrCreateToken(root, { dir: STATE_DIR });
}

function common(project: WebProject) {
  return {
    findConfig: () => ({
      ok: true as const,
      root: project.root,
      configPath: path.join(project.root, 'package.json'),
    }),
    gatherProject: () => ({
      screens: [],
      config: { name: webAppName(project.root), initialScreen: 'Home' },
    }),
    getOrCreateToken: token,
  };
}

export type WebShareSeams = {
  /** A screenshot the desktop took of the preview pane. */
  preview?: string;
  publish?: (input: WebPublishInput) => Promise<WebPublishResult>;
  register?: (input: WebShareCreateInput, accountToken: string) => Promise<ShareCreateResponse>;
  archiveSource?: ShareOrchestratorDeps['archiveSource'];
};

export function webShareDeps(
  project: WebProject,
  seams: WebShareSeams = {},
): Partial<ShareOrchestratorDeps> {
  const publish = seams.publish ?? ((input) => publishWeb(input));
  const register =
    seams.register ?? ((input, accountToken) => createShare(input, { token: accountToken }));
  return {
    ...common(project),
    ensureShareConfig: () => false,
    // No runtime on the web: nothing to be behind on.
    currentRuntime: async () => null,
    readSdkMajor: () => null,
    readOrigin: (root) => readRemixOrigin(root, STATE_DIR),
    archiveSource: seams.archiveSource ?? ((root) => archiveProjectBytes(root)),
    capturePreview: async () => {
      if (!seams.preview) return { ok: false };
      try {
        const bytes = fs.readFileSync(seams.preview);
        return bytes.length > 0 && bytes.length <= PREVIEW_MAX_BYTES ? { ok: true, bytes } : { ok: false };
      } catch {
        return { ok: false };
      }
    },
    publishUpdate: async (input) => {
      const res = await publish({
        project,
        token: input.token,
        accountToken: input.accountToken,
        ...(input.source ? { source: input.source } : {}),
        ...(input.preview ? { preview: input.preview } : {}),
      });
      if (!res.ok) {
        return { ok: false, error: res.error === 'bad-path' ? `bad-path:${res.path ?? ''}` : res.error };
      }
      return {
        ok: true,
        deepLink: '',
        runtimeVersion: '',
        hasSource: res.hasSource,
        hasPreview: res.hasPreview,
      };
    },
    createShare: (input, accountToken) =>
      register(
        {
          token: input.token,
          designerName: input.designerName,
          appName: input.appName,
          target: 'web',
          hasSource: input.hasSource,
          hasPreview: input.hasPreview,
          ...(input.remixedFrom ? { remixedFrom: input.remixedFrom } : {}),
          ...(input.visibility ? { visibility: input.visibility } : {}),
        },
        accountToken,
      ),
  };
}

type Rect = { x: number; y: number; w: number; h: number };
type Shots = {
  viewport?: { w: number; h: number };
  screens: { route: string; image?: string; links: { href: string; frame: Rect }[] }[];
};

const isFraction = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 1;
const isRect = (r: unknown): r is Rect => {
  const v = r as Rect | null;
  return !!v && isFraction(v.x) && isFraction(v.y) && isFraction(v.w) && isFraction(v.h);
};

function readShots(dir: string | undefined): Shots | null {
  if (!dir) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'shots.json'), 'utf8')) as {
      viewport?: { w?: unknown; h?: unknown };
      screens?: unknown;
    };
    const { w, h } = raw.viewport ?? {};
    const screens = (Array.isArray(raw.screens) ? raw.screens : [])
      .filter((s): s is Shots['screens'][number] => !!s && typeof s.route === 'string')
      .map((s) => ({
        route: s.route,
        ...(typeof s.image === 'string' ? { image: s.image } : {}),
        links: (Array.isArray(s.links) ? s.links : []).filter(
          (l) => !!l && typeof l.href === 'string' && isRect(l.frame),
        ),
      }));
    return {
      ...(typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0 ? { viewport: { w, h } } : {}),
      screens,
    };
  } catch {
    return null;
  }
}

/**
 * The project's pages as flow.json (+ screen-*.png), from the scan and the
 * desktop's screenshots. No screenshots still exports the graph.
 */
export function webFlowFiles(
  root: string,
  shotsDir: string | undefined,
): { files: FlowFile[]; screenCount: number } | null {
  const graph = scanFlow(root, 'web');
  if (graph.nodes.length === 0) return null;
  const shots = readShots(shotsDir);
  const files: FlowFile[] = [];
  const images = new Map<string, string>();
  const anchors: { from: string; to: string; at: Rect }[] = [];
  for (const screen of shots?.screens ?? []) {
    const node = graph.nodes.find((n) => n.route === screen.route);
    if (!node) continue;
    // Only a file name inside the shots folder: never a path the JSON makes up.
    if (shotsDir && screen.image && path.basename(screen.image) === screen.image && images.size < MAX_SHOTS) {
      try {
        const bytes = fs.readFileSync(path.join(shotsDir, screen.image));
        if (bytes.length > 0 && bytes.length <= SHOT_MAX_BYTES) {
          const name = `screen-${slugOf(node.route)}.png`;
          images.set(node.id, name);
          files.push({ uploadPath: name, bytes, contentType: 'image/png' });
        }
      } catch {
        /* no picture for this page */
      }
    }
    for (const link of screen.links) {
      if (!link.href.startsWith('/')) continue;
      const to = graph.nodes.find((n) => matchesRoute(link.href, n.route));
      if (to && to.id !== node.id) anchors.push({ from: node.id, to: to.id, at: link.frame });
    }
  }
  const routeOf = new Map(graph.nodes.map((n) => [n.id, n.route]));
  const flow = {
    v: 1,
    target: 'web',
    ...(shots?.viewport ? { viewport: shots.viewport } : {}),
    initial: graph.initial ? (routeOf.get(graph.initial) ?? null) : null,
    nodes: graph.nodes.map((n) => ({
      id: n.route,
      route: n.route,
      label: n.label,
      ...(n.back ? { back: true } : {}),
      ...(images.has(n.id) ? { image: images.get(n.id) } : {}),
    })),
    edges: anchorEdges(graph.edges, anchors).map((e) => ({
      from: routeOf.get(e.from),
      to: routeOf.get(e.to),
      ...(e.at ? { at: e.at } : {}),
    })),
  };
  files.push({
    uploadPath: 'flow.json',
    bytes: Buffer.from(JSON.stringify(flow)),
    contentType: 'application/json',
  });
  return { files, screenCount: graph.nodes.length };
}

export function webFlowDeps(
  project: WebProject,
  seams: { shots?: string } = {},
): Partial<FlowOrchestratorDeps> {
  return {
    ...common(project),
    captureFlow: async (root) => webFlowFiles(root, seams.shots),
  };
}
