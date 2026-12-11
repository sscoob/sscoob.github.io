# Design

Pixel space: a dark night sky drawn in big pixels, cold and calm, with purple and blue light.

## Colour (tokens in `style.css` `:root`)

| Token | Hex | Use |
|---|---|---|
| `--void` | #04040c | page ground |
| `--deep` / `--deep-2` | #0b0c22 / #12143a | panels, bars |
| `--line` / `--line-hi` | #2a2e66 / #4a4fa8 | pixel borders |
| `--ink` / `--dim` | #eef0ff / #aab0dc | text, secondary text |
| `--violet` | #9d6bff | main accent, main button |
| `--blue` | #4d7cff | second accent |
| `--ice` | #7fe3ff | links, focus, highlights |
| `--mint` / `--amber` | #6dffb0 / #ffc95e | status lights only |

## Type

- Display and labels: **Silkscreen** (700/400), uppercase.
- Body: **Pixelify Sans**. Self-hosted in `assets/fonts`.

## Shapes

- `--px` = 4px is one UI pixel. Boxes get notched pixel borders from four stepped shadows, no radius.
- Icons and sprites are pixel grids (SVG rects, `shape-rendering: crispEdges`).
- The More on GitHub list sits below the featured builds. Each project uses a single desktop row with a pixel arrow and a static version tag. On phones, the description wraps below the name and tag. The whole row is a link with the site's ice keyboard outline.

## Motion

- The scrolled header uses solid `--void` with a 4px `--line` edge. The mobile menu hides scroll progress while open. Its button keeps its normal border on touch and shows an ice outline on keyboard focus.
- The contact radar stays within its section. Footer spacing includes the bottom safe area.
- Small UI motion uses `steps()` for an 8-bit feel. Canvas motion (sky, planet) runs at about 60fps so it stays smooth.
- **Focal moment:** the planet is the main visual. It fades in from big pixels while the name prints and decodes, then the hero line types out.
- **Sky, always moving:** a drifting nebula, three slowly turning spiral galaxies, twinkling stars, four-point star flares, tumbling rocks, a comet with a dust tail (every 15 to 24 s), shooting stars (every 2 to 4 s) and a meteor shower (every 22 to 32 s). Pointer sparkles, and a burst on click.
- **Planet:** bands spin at different speeds by latitude, plus a storm, an aurora cap and lightning on the night side. The ring particles orbit and glint, the planet's shadow falls on the ring, and a breathing atmosphere surrounds it. Two moons, a satellite with a blinking light and a dotted orbit. Hover speeds up the spin; a click flares the glow.
- **Scroll:** stars streak in proportion to scroll speed, the hero planet drifts and tilts while the hero text fades, a progress bar runs under the header, blocks materialize with a stepped wipe and flicker, headings print in and decode, and section intros type out.
- **Text:** a scramble-decode (random glyphs resolving left to right) on the name, headings, hover labels, method keys and status.log values. The name and "Send a signal" glitch every few seconds.
- **Buttons and cards:** a pixel glint sweeps the buttons, ghost borders pulse, and labels decode on hover. Arrows nudge, and clicking throws pixel bits. Cards show target-lock corners on hover and on keyboard focus, and screenshots glitch.
- **Contact helpers:** Copy email (shows "Copied!", or the address itself if copying is blocked; announced to screen readers) and a "My time now" line in Asia/Manila time. Both are hidden without JS.
- **Text effects never change saved content.** They only swap text-node contents and always restore them, including removing their inline style (read the attribute before removing it: Chrome otherwise brings back `style=""`). Edit mode calls `pixelFX.settle()` first.
- **Print:** sky, planet, menu and helpers hide; everything shows in black on white with link URLs.
- **`prefers-reduced-motion`:** a gentle version. The sky keeps its slow drift, twinkle and galaxy spin, and the planet keeps turning. Flashes, streaks, parallax, text effects, reveals and the CSS loops are off, and everything stays visible.
- Note: Windows "Animation effects" off = browsers report reduced motion.
- **Performance rules:** the sky draws pixels in colour/alpha batches; off-screen sections pause their CSS loops (`.is-off`); the planet runs at ~30fps on phones; the sky height uses `100lvh` and only rebuilds on a width change (the phone address bar must not reshuffle it); nothing may be wider than the screen (`overflow-x: clip` on html, body, hero, contact).
- **Layers:** `#sky` is z-index 0, and `main` / `.foot` are z-index 1 above it. No negative z-index for the sky (iOS Safari drew it over text).
- **Phone menu:** a full-screen drawer under the header bar that fades and slides (opacity + transform only). While open, `main` and the footer are `inert`, so Tab stays in the menu.

## Files

- `index.html` content, `style.css` look, `main.js` sky, planet, text effects, reveals, sprites and the rest.
