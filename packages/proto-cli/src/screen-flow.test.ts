import assert from 'node:assert';
import { expect, it } from 'vitest';
import { buildFlow, buildWebFlow, matchesRoute, routeOf } from './screen-flow';

// Same fixtures as Prototo Desktop's electron/screenFlow.check.ts (the vendored copy).
it('scans routes, screens, tab groups, edges and the start screen', () => {
  assert.equal(routeOf('app/index.tsx'), '/');
  assert.equal(routeOf('app/(tabs)/feed.tsx'), '/feed');
  assert.equal(routeOf('app/story/[user].tsx'), '/story/[user]');

  assert.ok(matchesRoute('/feed', '/feed'));
  assert.ok(matchesRoute('/feed?x=1', '/feed'));
  assert.ok(matchesRoute('/story/${encodeURIComponent(a ?? b)}', '/story/[user]'));
  assert.ok(!matchesRoute('/story/${id}', '/story/new')); // interpolation only fills dynamic segments
  assert.ok(!matchesRoute('/story', '/story/[user]'));
  assert.ok(matchesRoute('/', '/'));
  assert.ok(!matchesRoute('/', '/feed'));

  const route = (name: string, depth = 1) =>
    `import ${name} from '${'../'.repeat(depth)}screens/${name}';\nexport default function R() { return <${name} />; }`;

  // shaped like ~/Prototo/review-sample
  const g = buildFlow({
    'proto.config.js': "module.exports = { screens: { initial: 'ProfileCard' } };",
    'app/_layout.tsx': '<Stack><Stack.Screen name="index" /></Stack>',
    'app/(tabs)/_layout.tsx': '<NativeTabs><NativeTabs.Trigger name="feed" /></NativeTabs>',
    'app/index.tsx': route('ProfileCard'),
    'app/(tabs)/feed.tsx': route('Feed', 2),
    'app/(tabs)/search.tsx': route('Search', 2),
    'app/story/[user].tsx': route('Story', 2),
    'app/+not-found.tsx': 'x',
    'screens/ProfileCard.tsx': "onPress={() => router.replace('/feed')}",
    'screens/Feed.tsx':
      "router.replace('/'); <Link href={`/story/${encodeURIComponent(label)}`} asChild>",
    'screens/Search.tsx': '<Link href="/nowhere">',
    'screens/Story.tsx': 'onPress={() => router.back()}',
  });

  assert.deepEqual(
    g.nodes.map((n) => n.route),
    ['/feed', '/search', '/', '/story/[user]'], // sorted by file; _layout and +not-found dropped
  );
  const byLabel = Object.fromEntries(g.nodes.map((n) => [n.label, n]));
  assert.equal(byLabel.Feed.file, 'screens/Feed.tsx');
  assert.equal(byLabel.Feed.group, 'app/(tabs)');
  assert.equal(byLabel.Search.group, 'app/(tabs)');
  assert.equal(byLabel.ProfileCard.group, undefined);
  assert.equal(byLabel.Story.back, true);
  assert.equal(g.initial, 'app/index.tsx');

  const edge = (a: string, b: string) =>
    g.edges.some((e) => e.from === byLabel[a].id && e.to === byLabel[b].id);
  assert.ok(edge('ProfileCard', 'Feed'));
  assert.ok(edge('Feed', 'ProfileCard'));
  assert.ok(edge('Feed', 'Story'));
  assert.equal(g.edges.length, 3); // /nowhere matches nothing

  // no proto.config → the "/" route starts; a route file without a screen import is its own file
  const h = buildFlow({ 'app/index.tsx': "router.push('/about')", 'app/about.tsx': 'x' });
  assert.equal(h.initial, 'app/index.tsx');
  assert.equal(h.nodes[1].file, 'app/index.tsx');
  assert.equal(h.edges.length, 1);
  expect(true).toBe(true);
});

it('reads layouts (#89): a link in a <Stack.Screen> block belongs to that screen, one outside to every screen under it', () => {
  const route = (name: string) =>
    `import ${name} from '../../screens/${name}';\nexport default function R() { return <${name} />; }`;
  const g = buildFlow({
    'app/_layout.tsx': '<Stack><Stack.Screen name="(home)" /><Stack.Screen name="about" /></Stack>',
    // shaped like ~/Prototo/nasma: the gear in the header goes to Settings
    'app/(home)/_layout.tsx': [
      '<Banner><Link href="/about">About</Link></Banner>',
      '<Stack>',
      '  <Stack.Screen name="index" options={{ headerRight: () => (',
      '    <Link href="/settings" asChild><Pressable /></Link>) }} />',
      '  <Stack.Screen name="example" options={{ title: "Example" }} />',
      '  <Stack.Screen name="settings" options={{ headerRight: () => <Pressable onPress={() => router.push(\'/example\')} /> }} />',
      '</Stack>',
    ].join('\n'),
    'app/(home)/index.tsx': route('Home'),
    'app/(home)/example.tsx': route('ExampleDetail'),
    'app/(home)/settings.tsx': route('Settings'),
    'app/about/index.tsx': route('About'),
    'screens/Home.tsx': 'x',
    'screens/ExampleDetail.tsx': 'x',
    'screens/Settings.tsx': 'x',
    'screens/About.tsx': 'x',
  });
  const id = (label: string) => g.nodes.find((n) => n.label === label)?.id;
  const from = (label: string) =>
    g.edges
      .filter((e) => e.from === id(label))
      .map((e) => e.to)
      .sort();
  expect(from('Home')).toEqual([id('About'), id('Settings')].sort()); // header gear + the banner
  expect(from('Settings')).toEqual([id('About'), id('ExampleDetail')].sort());
  expect(from('ExampleDetail')).toEqual([id('About')]); // only the banner
  expect(from('About')).toEqual([]); // the banner is under (home), not about
});

// Web target (#143): shaped like create-proto's web starter.
it('scans a Next project: pages, groups, params and links from shared components', () => {
  const g = buildWebFlow({
    'app/layout.tsx': "import { SiteHeader } from '@/components/site-header';\nexport default function L({ children }) { return <body><SiteHeader />{children}</body>; }",
    'components/site-header.tsx':
      '<nav><Link href="/">Lumen</Link><Link href="/pricing">Pricing</Link><Link href="/settings">Settings</Link></nav>',
    'components/ui/button.tsx': 'export function Button() {}',
    'app/page.tsx': '<Button asChild><Link href="/pricing">See plans</Link></Button>',
    'app/pricing/page.tsx': "import { Plans } from './plans';\nexport default function P() { return <Plans />; }",
    'app/pricing/plans.tsx': "const r = useRouter(); r.push('/settings'); router.push(`/blog/${post.slug}`);",
    'app/(account)/settings/page.tsx': '<a href="/">Back home</a>',
    'app/blog/[slug]/page.tsx': "redirect('/pricing')",
    'app/api/hello/route.ts': 'export function GET() {}',
  });
  expect(g.nodes.map((n) => [n.id, n.route, n.label])).toEqual([
    ['app/(account)/settings/page.tsx', '/settings', 'Settings'],
    ['app/blog/[slug]/page.tsx', '/blog/[slug]', 'Blog'],
    ['app/page.tsx', '/', 'Home'],
    ['app/pricing/page.tsx', '/pricing', 'Pricing'],
  ]);
  expect(g.nodes.every((n) => n.file === n.id)).toBe(true);
  expect(g.initial).toBe('app/page.tsx');
  const edge = (from: string, to: string) => g.edges.some((e) => e.from === from && e.to === to);
  // the page's own link
  expect(edge('app/page.tsx', 'app/pricing/page.tsx')).toBe(true);
  // the header in the root layout links every page to the others
  expect(edge('app/pricing/page.tsx', 'app/(account)/settings/page.tsx')).toBe(true);
  expect(edge('app/blog/[slug]/page.tsx', 'app/page.tsx')).toBe(true);
  // a component the page imports, a template literal into a dynamic route, a redirect
  expect(edge('app/pricing/page.tsx', 'app/blog/[slug]/page.tsx')).toBe(true);
  expect(edge('app/blog/[slug]/page.tsx', 'app/pricing/page.tsx')).toBe(true);
  // never a page to itself
  expect(g.edges.some((e) => e.from === e.to)).toBe(false);
});

it('scans a Next project kept under src/', () => {
  const g = buildWebFlow({
    'src/app/page.tsx': '<Link href="/about">About</Link>',
    'src/app/about/page.jsx': '<Link href="/">Home</Link>',
  });
  expect(g.nodes.map((n) => n.route)).toEqual(['/about', '/']);
  expect(g.edges).toEqual([
    { from: 'src/app/about/page.jsx', to: 'src/app/page.tsx' },
    { from: 'src/app/page.tsx', to: 'src/app/about/page.jsx' },
  ]);
});

it('scans a Vite project with file-based pages, else a single screen', () => {
  const g = buildWebFlow({
    'src/pages/index.tsx': '<Link to="/pricing">Plans</Link>',
    'src/pages/pricing.tsx': "navigate('/')",
    'src/main.tsx': '',
  });
  expect(g.nodes.map((n) => [n.route, n.label])).toEqual([
    ['/', 'Home'],
    ['/pricing', 'Pricing'],
  ]);
  expect(g.edges).toHaveLength(2);

  const single = buildWebFlow({ 'src/App.tsx': '<h1>Hi</h1>', 'src/main.tsx': '' });
  expect(single.nodes).toEqual([{ id: 'src/App.tsx', route: '/', label: 'Home', file: 'src/App.tsx' }]);
  expect(single.initial).toBe('src/App.tsx');
});
