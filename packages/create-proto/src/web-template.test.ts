import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseArgs } from './cli.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '../template-web');
const read = (rel: string) => fs.readFileSync(path.join(web, rel), 'utf8');

describe('create-proto --web (#143)', () => {
  it('reads the name and the target from the arguments in any order', () => {
    expect(parseArgs(['node', 'create-proto', 'shop'])).toEqual({ name: 'shop', web: false });
    expect(parseArgs(['node', 'create-proto', 'shop', '--web'])).toEqual({ name: 'shop', web: true });
    expect(parseArgs(['node', 'create-proto', '--web', 'shop'])).toEqual({ name: 'shop', web: true });
    expect(parseArgs(['node', 'create-proto', '--web'])).toEqual({ name: undefined, web: true });
  });

  it('ships the web starter in the package', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(here, '../package.json'), 'utf8'));
    expect(pkg.files).toContain('template-web');
  });

  it('takes the project name and the current CLI', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.name).toBe('{{name}}');
    expect(pkg.scripts).toMatchObject({ dev: 'next dev', build: 'next build', proto: 'proto' });
    const cli = JSON.parse(
      fs.readFileSync(path.resolve(here, '../../proto-cli/package.json'), 'utf8'),
    ).version as string;
    const [major, minor, patch] = cli.split('.');
    expect(pkg.devDependencies['@sherizan/proto-cli']).toBe(`^${major}.${minor}.${patch}`);
    expect(pkg.dependencies.expo).toBeUndefined();
  });

  it('publishes as a static site and keeps build output out of git', () => {
    expect(read('next.config.ts')).toContain('output: "export"');
    // npm drops .gitignore from packages: the scaffold restores it from `gitignore`
    expect(fs.existsSync(path.join(web, '.gitignore'))).toBe(false);
    const ignore = read('gitignore').split('\n');
    for (const line of ['node_modules', '.next', 'out', '.prototo', '.env*']) expect(ignore).toContain(line);
  });

  it('keeps designer-facing files free of em dashes', () => {
    for (const rel of ['AGENTS.md', 'README.md', 'app/page.tsx', 'app/pricing/page.tsx', 'app/settings/page.tsx'])
      expect(read(rel), rel).not.toContain('—');
  });
});
