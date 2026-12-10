// Web target (#143): the design brain for a web project. The guide is handed
// to the designer's agent at launch from `.prototo/AGENTS.md` (the team's own
// instruction files are never edited), and the shared design profiles render
// as the CSS variables the web starter and shadcn-style projects use.
import { existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { accentForeground } from './design/contrast.js';
import { type ProtoConfig, listProfiles, resolveDesign } from './design/profiles.js';
import { WEB_DESIGN_GUIDANCE } from './web-design-guidance-source.js';
import { ensureWebState, webStatePath } from './web-target.js';

/** Refresh `.prototo/AGENTS.md`. Never throws: guidance must not stop a preview. */
export function ensureWebGuidance(root: string): void {
  try {
    ensureWebState(root);
    const file = webStatePath(root, 'AGENTS.md');
    if (existsSync(file)) {
      if (lstatSync(file).isSymbolicLink()) return;
      if (readFileSync(file, 'utf8') === WEB_DESIGN_GUIDANCE) return;
    }
    writeFileSync(file, WEB_DESIGN_GUIDANCE);
  } catch {
    /* fail open */
  }
}

export function webProfileIds(): string[] {
  return listProfiles().map((p) => p.id);
}

function tokens(config: ProtoConfig, isDark: boolean): string[] {
  const { theme, accent } = resolveDesign(config, isDark);
  const lines = [
    `--background: ${theme.surface.primary};`,
    `--foreground: ${theme.text.primary};`,
    `--card: ${theme.surface.card};`,
    `--card-foreground: ${theme.text.primary};`,
    `--primary: ${accent};`,
    `--primary-foreground: ${accentForeground(accent) ?? '#FFFFFF'};`,
    `--secondary: ${theme.surface.secondary};`,
    `--secondary-foreground: ${theme.text.primary};`,
    `--muted: ${theme.surface.secondary};`,
    `--muted-foreground: ${theme.text.secondary};`,
    `--border: ${theme.border.default};`,
    `--input: ${theme.border.default};`,
    `--ring: ${accent};`,
  ];
  if (!isDark) lines.push(`--radius: ${theme.radius.button / 16}rem;`);
  return lines;
}

/** A shared profile as a `:root` block (light) plus its dark-scheme override. */
export function profileCss(id: string): string | null {
  const profile = listProfiles().find((p) => p.id === id.toLowerCase());
  if (!profile) return null;
  const config = profile.defaults as ProtoConfig;
  const block = (lines: string[], pad: string) => lines.map((l) => `${pad}${l}`).join('\n');
  return [
    `/* Prototo design profile: ${profile.name} ${profile.version} */`,
    ':root {',
    block(tokens(config, false), '  '),
    '}',
    '',
    '@media (prefers-color-scheme: dark) {',
    '  :root {',
    block(tokens(config, true), '    '),
    '  }',
    '}',
    '',
  ].join('\n');
}
