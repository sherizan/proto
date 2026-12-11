import { describe, expect, it } from 'vitest';
import { ensureWebGuidance, profileCss, webProfileIds } from './web-design.js';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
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
  it('writes the guide to Prototo’s own folder, never into the project', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'web-guide-home-'));
    const file = ensureWebGuidance(home);
    expect(file).toBe(path.join(home, '.prototo', 'guides', 'web.md'));
    const guide = readFileSync(file ?? '', 'utf8');
    expect(guide).toContain('Generated from prototo-design web');
    expect(guide).toContain('# Design for the web with Prototo');
    expect(guide).not.toContain('—');
  });

  it('replaces a guide someone swapped for a link', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'web-guide-home-'));
    const elsewhere = path.join(home, 'elsewhere.md');
    writeFileSync(elsewhere, 'keep me');
    mkdirSync(path.join(home, '.prototo', 'guides'), { recursive: true });
    symlinkSync(elsewhere, path.join(home, '.prototo', 'guides', 'web.md'));
    ensureWebGuidance(home);
    expect(readFileSync(elsewhere, 'utf8')).toBe('keep me');
    expect(lstatSync(path.join(home, '.prototo', 'guides', 'web.md')).isSymbolicLink()).toBe(false);
  });
});
