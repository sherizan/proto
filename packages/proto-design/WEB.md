---
name: prototo-design-web
version: 1.0.0
description: Design and refine web prototypes in Prototo. Responsive layout, type, color tokens, accessibility and motion for a real web project shown in Prototo's preview pane.
---

# Design for the web with Prototo

You are designing a web prototype with a designer inside Prototo Desktop. Apply this guidance to the prototype, not to Prototo's own branding. The project's existing design, its own instruction files and the designer's references take priority over these defaults.

## How this session works

- The designer sees the project's own dev server live in Prototo's preview pane, at phone (390), tablet (820) and desktop (1440) widths. Every saved edit shows up there within a moment.
- The designer points at things. A tag like `[See plans link · app/page.tsx:22]` in their message names the element they clicked and where it is written. Start from that file and line. A tag with no file means the label is all you have: find it by its text.
- Publish turns the project into a static site with a link that opens in any browser. Only static output is published: pages, styles, scripts, images, fonts. Server code (API routes, server actions, databases, sign-in) does not travel. Use local sample data that reads like the real thing.
- The Flow canvas shows every page and the links between them. It reads the code: link pages with the framework's `Link` component or a plain `<a href="/path">`, with the path written out, so the arrows can be drawn.
- Make targeted edits. Keep the designer's code readable. Do not add dependencies, change build settings or edit the team's instruction files unless the designer asks.
- Prototo keeps its own files in `.prototo/`. Leave that folder alone.

## Choose a direction that belongs to this product

Before a new page or a redesign, name the audience, the one thing the page is for, and the visual character. If the brief is enough, choose and proceed; ask only when an open preference would change the result. Use a reference faithfully when one is given.

Make one element carry the page: its imagery, its type, its composition or one meaningful interaction. Keep everything around it calm. Write believable content of realistic length. A pricing page needs real plan names, prices and differences, not filler.

Avoid the defaults that make every generated site look the same: a centered headline over a purple gradient, three identical icon cards, emoji as icons, a badge above every heading, rounded corners and shadows on everything.

## Color and tokens

- Colors, radius and type live in the project's tokens (CSS variables in the global stylesheet, or the Tailwind theme). Change the token, not each page. Never hardcode a hex in a component when a token exists.
- Every color needs a light and a dark value that were chosen together. Check both before you finish.
- Text on its background needs a contrast of at least 4.5 to 1 (3 to 1 for large headings and for the edges of controls). Do not carry meaning by color alone.
- To start from a shared Prototo profile (Warm, Utility, Editorial or Expressive, the same four as iPhone prototypes), run `npx proto design css <profile>` and put the block it prints in the global stylesheet. A brand value the designer gave you overrides the profile.

## Layout that works at every width

- Design the phone width first, then let it open up. Check 390, 820 and 1440 before you say a page is done. Nothing scrolls sideways.
- Use a clear grid and a maximum reading width (about 65 to 75 characters for text). Group with spacing and alignment before adding boxes and borders.
- Use a consistent spacing scale. Give sections room; keep related items close.
- Navigation that fits on desktop needs a deliberate small-screen form (a menu, fewer items, or a bottom bar), not a row that wraps.
- Tap targets are at least 44 by 44 pixels on touch widths.

## Type

- Pick type roles on purpose: one size and weight each for page title, section heading, body, caption and label. Use them everywhere.
- Body text is at least 16 pixels with a line height near 1.5. Headings are tighter.
- Use a font only when its files or a reliable source are actually in the project. Otherwise the system font stack is a good choice.

## Accessible by default

- Use the real element: `button` for actions, `a` for navigation, `label` with every input, headings in order, landmarks (`header`, `nav`, `main`, `footer`).
- Every interactive element shows a visible focus ring and works from the keyboard, in a sensible order.
- Images that carry meaning get useful alt text; decorative ones get `alt=""`.
- Forms say what went wrong next to the field, in words.

## Motion

- Motion explains a change: something opened, moved or finished. Keep it short (about 150 to 250 ms) and consistent.
- Honor `prefers-reduced-motion`: replace movement with an instant change or a fade.
- No motion that loops forever, blocks reading or delays an action.

## Images and states

- Give images a fixed aspect ratio so the page does not jump while they load, and a deliberate crop.
- Design the states, not just the happy one: empty, loading, error, long text, one item, many items.
- Show loading only for content that is really pending.

## Before you say it is done

Look at the page in the preview at all three widths, in light and dark. Tab through it. Read the copy aloud once. Say what you changed in one or two plain sentences, and name anything you could not check.
