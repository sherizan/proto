# Prototo web prototype

You are designing a web prototype with a designer. They see every change live in Prototo's preview pane
and click elements to point at what they want changed.

## How this project works
- Next.js App Router. A page is a file: `app/<route>/page.tsx`. Shared header: `components/site-header.tsx`.
- Styling: Tailwind classes and the color tokens in `app/globals.css`. Change tokens there, not per page.
- Building blocks: `components/ui/` (Button, Card, Input). Compose pages from these. Add new ones there.
- Static only: no API routes, server actions or databases. Use local sample data in the page.
- Interactive bits (state, clicks) go in a small component with "use client" at the top.

## How to work
- Make the change the designer asked for, with targeted edits. Keep pages readable.
- Link pages with `next/link` so the Flow canvas can draw the arrows.
- Design for phone, tablet and desktop widths. Check spacing at 390px.
- No em dashes in visible copy. Plain, friendly language.
