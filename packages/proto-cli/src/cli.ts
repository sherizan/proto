import { runAdd } from './commands/add.js';
import { runDesign, runDesignUpdate } from './commands/design.js';
import { runFlow } from './commands/flow.js';
import { runLogin } from './commands/login.js';
import type { TemplateName } from './commands/new-screen-templates.js';
import { runNewScreen } from './commands/new-screen.js';
import { runRecord } from './commands/record.js';
import { runOpen } from './commands/open.js';
import { runRemix } from './commands/remix.js';
import { runReset } from './commands/reset.js';
import { runShare } from './commands/share.js';
import { runShot } from './commands/shot.js';
import { runStart } from './commands/start.js';
import { runUpgrade } from './commands/upgrade.js';
import { findConfig } from './find-config.js';
import { messages } from './messages.js';
import { webFlowDeps, webShareDeps } from './web-commands.js';
import { profileCss, webProfileIds } from './web-design.js';
import { detectWebProject } from './web-target.js';

const KNOWN_TEMPLATES: TemplateName[] = ['empty', 'home', 'list', 'detail', 'form', 'modal'];

const HELP = `Prototo — design native iOS and web prototypes from the terminal.

Usage:
  proto <command>

Commands:
  start                          Open your prototype in the live preview
  add <package...>               Add a library to your prototype, the safe way
  login                          Sign in so your shares are saved to your account
  share [--as <name>] [--private]  Publish your prototype and get a shareable link
                                 (on Plus or Team, --private keeps it off your team page)
  flow [--as <name>]             Export every screen and how they link to a flow link
  record                         Record your prototype and open it in Prototo Studio
  remix <link> [folder]          Get your own copy of a teammate's prototype
  open <link>                    Open a share link in the Simulator
  upgrade                        Update Prototo and this project to the latest
  reset                          Clear the project’s caches and start fresh
  design                         Set up your theme, accent, and component library
  design update                  Get a hint for updating your design system with Claude Code
  help                           Show this message

Examples:
  proto start
  proto share
  proto design
  proto reset

Learn more: https://github.com/sherizan/proto
`;

const IOS_ONLY = new Set(['new-screen', 'open', 'record', 'reset', 'upgrade', 'add', 'shot']);

function flagValue(args: string[], flag: string): string | undefined {
  const at = args.indexOf(flag);
  const value = at >= 0 ? args[at + 1] : undefined;
  return value && !value.startsWith('--') ? value : undefined;
}

export async function dispatch(argv: string[]): Promise<void> {
  const command = argv[2];

  if (command === '--help' || command === '-h' || command === 'help') {
    console.log(HELP);
    return;
  }

  if (command === 'start' || command === undefined) {
    const flags = new Set(argv.slice(3));
    await runStart({ verbose: flags.has('--verbose') });
    return;
  }

  if (command === 'share') {
    const rest = argv.slice(3);
    const asIdx = rest.indexOf('--as');
    const cliOverride =
      asIdx >= 0 && typeof rest[asIdx + 1] === 'string' ? rest[asIdx + 1] : undefined;
    // Team plans: --private keeps it off the team page, --team puts it there.
    const visibility = rest.includes('--private')
      ? 'private'
      : rest.includes('--team')
        ? 'team'
        : undefined;
    // Web target (#143): the desktop passes the picture it took of the pane.
    const web = detectWebProject(process.cwd());
    if (web) {
      await runShare({ cliOverride, visibility }, webShareDeps(web, { preview: flagValue(rest, '--preview') }));
      return;
    }
    await runShare({ cliOverride, visibility });
    return;
  }

  if (command === 'flow') {
    const rest = argv.slice(3);
    const asIdx = rest.indexOf('--as');
    const cliOverride =
      asIdx >= 0 && typeof rest[asIdx + 1] === 'string' ? rest[asIdx + 1] : undefined;
    const web = detectWebProject(process.cwd());
    if (web) {
      await runFlow({ cliOverride }, webFlowDeps(web, { shots: flagValue(rest, '--shots') }));
      return;
    }
    await runFlow({ cliOverride });
    return;
  }

  // Web target (#143): these work on the Simulator or the iOS scaffold.
  if (IOS_ONLY.has(command) && detectWebProject(process.cwd())) {
    console.error(messages.webOnlyIos);
    process.exit(1);
  }

  // Hidden from `proto help`: Claude Code writes screen files directly, so the
  // manual scaffolder is vestigial. Kept functional for anything that still calls it.
  if (command === 'new-screen') {
    const rawName = argv[3] ?? '';
    const rest = argv.slice(4);
    const templateIdx = rest.indexOf('--template');
    let template: TemplateName = 'empty';
    if (templateIdx >= 0) {
      const candidate = rest[templateIdx + 1];
      if (candidate && (KNOWN_TEMPLATES as string[]).includes(candidate)) {
        template = candidate as TemplateName;
      }
    }
    await runNewScreen({ rawName, template });
    return;
  }

  if (command === 'open') {
    if (!(await runOpen({ target: argv[3] }))) process.exit(1);
    return;
  }

  if (command === 'remix') {
    await runRemix({ target: argv[3], folder: argv[4] });
    return;
  }

  if (command === 'login') {
    await runLogin();
    return;
  }

  if (command === 'record') {
    await runRecord();
    return;
  }

  if (command === 'reset') {
    await runReset();
    return;
  }

  if (command === 'upgrade') {
    const rest = argv.slice(3);
    const rootAt = rest.indexOf('--root');
    await runUpgrade({}, {
      json: rest.includes('--json'),
      root: rootAt >= 0 ? rest[rootAt + 1] : undefined,
    });
    return;
  }

  if (command === 'add') {
    const config = findConfig(process.cwd());
    if (!config.ok) {
      console.error(config.reason);
      process.exit(1);
    }
    const result = await runAdd({
      packages: argv.slice(3),
      cwd: config.root,
      deps: { log: (m) => console.log(m) },
    });
    if (result.ok) return;
    console.error(result.reason);
    process.exit(1);
  }

  // Hidden from `proto help`: superseded by the MCP get_simulator_screenshot tool.
  // Kept functional as the no-MCP fallback that template/AGENTS.md still documents.
  if (command === 'shot') {
    const result = await runShot({ cwd: process.cwd() });
    if (result.ok) {
      console.log(result.path);
      return;
    }
    console.error(result.reason);
    process.exit(1);
  }

  if (command === 'design') {
    const sub = argv[3];
    // Web target (#143): profiles come out as CSS variables for the agent to place.
    if (detectWebProject(process.cwd())) {
      const css = sub === 'css' ? profileCss(argv[4] ?? '') : null;
      if (css) {
        console.log(css);
        return;
      }
      console.error(messages.webDesignUsage(webProfileIds()));
      process.exit(1);
    }
    if (sub === 'update') {
      runDesignUpdate();
      return;
    }
    await runDesign();
    return;
  }

  console.error(`Unknown command: ${command}\n`);
  console.error(HELP);
  process.exit(1);
}
