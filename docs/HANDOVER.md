# Handover: what to do, what not to do

For anyone (person or AI) taking over this project. Short on purpose.
Details live in the design system: open `ds/index.html` (run `python -m http.server 8765`, then go to http://127.0.0.1:8765/ds/).

## What this is

- A clickable pitch demo for Ocean Park's Business for Nature website (RFQ PR1010076538).
- Homepage only. Plain HTML, CSS and JS. No build step, no backend.
- Three languages: English, 繁體, 简体.

## Before you start

1. Read `README.md`, then this file, then `docs/DECISIONS.md`.
2. Open the design system (`ds/`) and skim Rules in one page.
3. Run the site locally and click through it in all three languages.

## Do

- Use tokens from `css/bfn.css` `:root`: colours, gradients, radius, easing, duration.
- Start every section with the section header: dashed rule → white pill → H2.
- Use `pill pill--light` for every pill, on light and on blue.
- Use `SPRING.calm`, `SPRING.slow` or `SPRING.quick` for JS motion.
- Put motion start states under `.js-motion`, and skip motion when `REDUCED` is true.
- Put English in the HTML with `data-i18n`, and add both Chinese versions to `js/i18n.js`.
- Check 390 px and 1440 px, in all three languages, with no sideways scroll.
- Keep phones light: heavy effects are switched off with `TOUCH` in `js/app.js`. New canvas or 3D effects must do the same.
- `event.html` copies the header and footer of `index.html`. Change one, change the other.
- Bump `?v=` on the CSS and JS links in `index.html` and `event.html` when you change them, or visitors keep the old cached files.
- After changing pixel art in `js/app.js`, run `python tools/build-art-data.py .`.
- Write each design change in `docs/DECISIONS.md` (newest first), and update `ds/` if a rule changed.
- Keep the repo private. Commit in small steps with clear messages.

## Don't

- Don't add colours outside the blue family. Lime is the only accent.
- Don't use lime text on white or the page tint.
- Don't write raw hex, px radius or `cubic-bezier()` in components. Use the tokens.
- Don't bring back `pill--glass` or `pill--soft`.
- Don't add font sizes, fonts or weights outside the type scale. 600 only for small labels; never 700.
- Don't cover the hero photos with heavy effects or a strong tint.
- Don't add looping or bouncing motion for attention, or scroll-jacking.
- Don't recolour, crop or put the Ocean Park + 50th logo (`img/op-logo-50.webp`) straight on blue. It always sits on white:
  the white card at the left of the header (centred on the nav line), the "Organised by" card in the footer.
- Don't commit the RFQ or any tender file (`tender/` is ignored for a reason).
- Don't copy or CC Ocean Park staff on anything from this repo.
- Don't present sample figures, members or stories as real.
- Don't add React, Tailwind or a build step for the demo.

## Not built (on purpose)

- Sub-pages (the mega menu only previews them).
- Log-in, member dashboard data, forms that send anything, CMS.
- Real photos from Ocean Park (Unsplash stand-ins, see `img/CREDITS.txt`).

## If you are unsure

Ask the project lead before you change the look. Small fixes are fine; new patterns need a yes first.
