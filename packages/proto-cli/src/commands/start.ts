import { ensureAgentFiles } from '../ensure-agent-files.js';
import { ensureDesignGuidance } from '../ensure-design-guidance.js';
import { ensurePrototoAppMatchesProject } from '../ensure-prototo-app.js';
import { ensureTouchDots } from '../ensure-touch-dots.js';
import { spawnExpo } from '../expo-spawn.js';
import { findConfig } from '../find-config.js';
import { makeKillPort } from '../kill-port.js';
import { messages } from '../messages.js';
import { createMetroScanner, persistErrors, resetErrorsFile } from '../metro-errors.js';
import { takeMetroReset } from '../metro-reset.js';
import { warnUnsupportedNativeModules } from '../native-modules.js';
import { excludeProtoFromReleaseAge, healIgnoredBuilds } from '../pnpm-builds.js';
import { type ServerHandle, startPromptServer } from '../prompt-server.js';
import { notifyUpdate } from '../update-check.js';
import { ensureWebGuidance } from '../web-design.js';
import { makeWebSymbolicate, parseWebStackFrames } from '../web-symbolicate.js';
import {
  type WebProject,
  detectWebProject,
  ensureWebState,
  freePort,
  spawnWebDev,
  waitForHttp,
} from '../web-target.js';

export type StartOptions = { verbose: boolean };

export async function runStart(_options: StartOptions): Promise<void> {
  // Web target (#143): a Next.js or Vite project has no proto.config.js.
  const web = detectWebProject(process.cwd());
  if (web) return runWebStart(web);

  const config = findConfig(process.cwd());
  if (!config.ok) {
    console.error(messages.noConfig);
    process.exit(1);
  }

  const killPort = makeKillPort();
  const cleared = await killPort(8081);
  if (cleared.killed > 0) {
    console.log(messages.stoppedPrevious);
  }

  let server: ServerHandle | null = null;
  try {
    server = await startPromptServer({ port: 3001, root: config.root });
  } catch (err) {
    if (err instanceof Error && /EADDRINUSE/.test(err.message)) {
      console.error(messages.portInUse);
      process.exit(1);
    }
    throw err;
  }

  await ensurePrototoAppMatchesProject({ cwd: config.root, deps: { log: (m) => console.log(m) } });

  // Pre-0.7.11 scaffolds lack AGENTS.md + .codex/config.toml (Codex support);
  // heal them in place so switching agents works on existing projects.
  ensureAgentFiles(config.root);
  ensureDesignGuidance(config.root);
  // Older scaffolds lack the dev overlay Prototo Desktop's point-and-edit
  // resolves taps through; add it (and mount it) in place.
  ensureTouchDots(config.root);
  // A project that gained a native library before proto-cli 0.8.7 still carries
  // pnpm's unflipped placeholder; heal it so its next install exits 0.
  healIgnoredBuilds(config.root);
  // …and let `proto upgrade` see a CLI release on the day it ships (#75).
  excludeProtoFromReleaseAge(config.root);

  await warnUnsupportedNativeModules({ cwd: config.root, deps: { log: (m) => console.log(m) } });

  // Non-blocking, fail-open: nudge if a newer Prototo is out (throttled to ~daily),
  // and if this project's runtime is behind the one the current Prototo ships.
  await notifyUpdate((m) => console.log(m), { root: config.root });

  // Capture Metro's error state for the get_metro_errors MCP tool. Reset at
  // startup so a previous session's errors never leak into this one.
  resetErrorsFile(config.root);
  const scanner = createMetroScanner({
    onChange: (errors) => persistErrors(config.root, errors),
  });

  // #94: after `proto upgrade` relinked node_modules, Metro's cached file map
  // still points at the old packages; one `--clear` rebuilds it.
  const expo = spawnExpo({
    cwd: config.root,
    clear: takeMetroReset(config.root),
    onLine: (line) => scanner.feed(line),
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await Promise.all([expo.kill(), server?.close()]);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await expo.waitUntilExit;
  await server?.close();
}

// Web target (#143): the project's own dev server + the prompt server with web
// symbolication. No Simulator, dev client, runtime or Metro.
async function runWebStart(project: WebProject): Promise<void> {
  const { root } = project;
  ensureWebState(root);
  ensureWebGuidance(root);
  const port = await freePort(project.framework === 'vite' ? 5173 : 3000);
  let server: ServerHandle | null = null;
  try {
    server = await startPromptServer({
      port: 3001,
      root,
      parseFrames: parseWebStackFrames,
      symbolicate: makeWebSymbolicate(root, { devOrigin: `http://127.0.0.1:${port}` }),
      managedDirs: ['components/ui', 'src/components/ui'],
    });
  } catch (err) {
    if (err instanceof Error && /EADDRINUSE/.test(err.message)) {
      console.error(messages.portInUse);
      process.exit(1);
    }
    throw err;
  }

  console.log(messages.startingWebPreview);
  const dev = spawnWebDev(project, port);
  const url = `http://localhost:${port}`;
  const exited = new Promise<number | null>((resolve) => {
    dev.once('exit', (code) => resolve(code));
    dev.once('error', () => resolve(1));
  });
  const ready = await Promise.race([waitForHttp(url), exited.then(() => false)]);
  if (!ready) {
    dev.kill('SIGTERM');
    console.error(messages.webPreviewFailed);
    await server.close();
    process.exit(1);
  }
  console.log(messages.webPreviewReady(url));

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    dev.kill('SIGTERM');
    await server?.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await exited;
  await server?.close();
}
