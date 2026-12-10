import { describe, expect, it } from 'vitest';
import { ensureWebGuidance, profileCss, webProfileIds } from './web-design.js';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

describe('design profiles as CSS variables (#143)', () => {
  it('offers the same profiles as iOS', () => {
    expect(webProfileIds()).toEqual(['warm', 'utility', 'editorial', 'expressive']);
  });

  it('renders a profile as the starter’s tokens, light and dark', () => {
    const css = profileCss('warm');
    expect(css).not.toBeNull();
    const [light, dark] = (css ?? '').split('@media (prefers-color-scheme: dark)');
    expect(light).toContain(':root {');
    expect(light).toContain('--background: #FAF7F2;');
    expect(light).toContain('--card: #FFFFFF;');
    expect(light).toContain('--primary: #9D4328;');
    expect(light).toContain('--primary-foreground: #FFFFFF;');
    expect(light).toContain('--radius: 0.875rem;');
    expect(dark).toContain('--background: #191715;');
    expect(dark).toContain('--primary: #F7AA89;');
    // a light accent in dark mode needs dark text on it
    expect(dark).toMatch(/--primary-foreground: #(?!FFFFFF)/);
  });

  it('answers nothing for a profile that does not exist', () => {
    expect(profileCss('neon')).toBeNull();
  });
});

describe('web guidance for the agent (#143)', () => {
  it('writes the guide into .prototo and leaves the team’s own files alone', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'web-guide-'));
    writeFileSync(path.join(root, 'AGENTS.md'), '# Team rules\n');
    mkdirSync(path.join(root, '.prototo'));
    ensureWebGuidance(root);
    const guide = readFileSync(path.join(root, '.prototo', 'AGENTS.md'), 'utf8');
    expect(guide).toContain('Generated from prototo-design web');
    expect(guide).toContain('# Design for the web with Prototo');
    expect(guide).not.toContain('—');
    expect(readFileSync(path.join(root, 'AGENTS.md'), 'utf8')).toBe('# Team rules\n');
  });
});
