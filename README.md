# Business for Nature: Homepage Demo

Clickable homepage demo prepared by React Digi for Ocean Park Corporation's request for quotation
**PR1010076538, Business for Nature website development**. The quotation is due **23 Dec 2026, 3:30 pm**.
This is a pitch demo, not the production website. Nothing here is awarded yet.

The demo shows the look, the content structure and the interactions we propose. It is front end only: there is no
backend, no CMS and no real member data. Forms, log-in and sub-pages are shown but do not submit or open.

Read in this order:

1. This README: what the demo is, how to run it, what is real and what is sample.
2. [`docs/HANDOVER.md`](docs/HANDOVER.md): what to do and what not to do when you take over. One page.
3. The design system site: [`ds/index.html`](ds/index.html). Run the site locally, then open
   http://127.0.0.1:8765/ds/. Side menu, one page per topic: colour, type, spacing, every component and all motion
   (with replayable demos). Values are read live from `css/bfn.css`.
4. [`docs/DECISIONS.md`](docs/DECISIONS.md): design decisions made during the demo, with dates and reasons.
5. The design system in Figma: file [`tDMR7kyx2IAOnMMwyIrgvn`](https://www.figma.com/design/tDMR7kyx2IAOnMMwyIrgvn),
   page "Design System". Colours, type and components there match `css/bfn.css`.

## The demo in one table

| Item | Status |
|---|---|
| Pages | Homepage only (one long page). Sub-pages appear in the header menu as a preview and are not clickable. |
| Languages | English, Traditional Chinese, Simplified Chinese. Switch in the header, or add `?lang=en`, `?lang=zh-Hant` or `?lang=zh-Hans`. |
| Screens | Responsive. Checked at 390, 768, 1440, 1920 and 2560 px wide. |
| Accessibility | Keyboard reachable, visible focus, `prefers-reduced-motion` respected (motion turns off). |
| Backend | None. Self-assessment, newsletter, log-in and "Join" are UI only. |
| Content | Sample copy, figures, member names and stories written for the demo. Not verified, not from Ocean Park. |
| Images | Stock photos for the demo (see [Images and licences](#images-and-licences)). |

## Run it locally

Plain HTML, CSS and JavaScript. No build step, no dependencies to install.

```
python -m http.server 8765
```

Then open http://127.0.0.1:8765/. Opening `index.html` directly from disk also works, but a local server is closer to
how the page is served.

Google Fonts (Poppins, Bebas Neue, Noto Sans TC, Noto Sans SC) load from the internet, so the page needs a connection
to look right.

## What is on the page

| Section | Anchor | What it shows |
|---|---|---|
| Header | | Logo, main menu with a hover mega menu (desktop), language switch, log-in, "Join the scheme". A compact bar appears when you scroll up. |
| Hero | `#top` | Headline over a photo roller banner (5 photos, 5 s each) with a dot ring that fades toward the edges. |
| Member dashboard | (in hero) | A tilted sample member score and chart at the bottom of the hero, to show what members see after log-in. |
| Partner strip | | "An initiative of Ocean Park Corporation", with placeholder partner logos. |
| About | `#about` | Centred intro: a growth row (seed, sprout, sapling, tree = self-assessment and the three tiers) drawn in dots, then title, two paragraphs and a link. |
| Why join | `#why` | Member benefits. |
| Scheme | `#tiers` | The three tiers: Supporter, Partner, Champion, each with its own pixel illustration. |
| How to join | `#join` | Steps from sign-up to first recognition. |
| Member stories | `#stories` | Sample stories. |
| Members | `#directory` | Member directory preview. |
| Activities | `#activities` | Upcoming member activities. |
| Newsletter | `#newsletter` | Sign-up form (UI only). |
| Footer | | Links and credits. |

A short TNFD survey pop-up appears once per browser session. To hide it while testing, run
`sessionStorage.setItem("bfn-survey", "1")` in the browser console.

## Repository layout

```
index.html        the page; English text is in the markup
css/bfn.css       all styles; design tokens are at the top (:root)
js/app.js         motion and interactions (vanilla JS, no framework)
js/i18n.js        Traditional and Simplified Chinese strings, keyed by data-i18n
img/              demo photos, Ocean Park logo, CREDITS.txt
ds/               design system site (index.html, ds.css, ds.js; art-data.js is generated)
tools/            build-art-data.py: copies the pixel-art maps from js/app.js into ds/art-data.js
docs/HANDOVER.md  do and don't list for whoever takes over
docs/DECISIONS.md design decision log
```

### How the code is organised

- **Text and translation.** Every translatable element has a `data-i18n="key"` attribute. English stays in the HTML;
  `js/i18n.js` maps each key to `[Traditional, Simplified]`. Strings built in JavaScript (mega menu, banner captions)
  hold all three languages inline and read `window.BFN_LANG`.
- **Motion.** `js/app.js` is one file with small helpers at the top (`$`, `$$`, `make`, a `Spring` class, a shared
  frame ticker) and one function per feature below them (`rollerBanner`, `megaMenu`, `heroHalftone`, `tierArt`, `aboutGrowth`,
  `headerScrollBar` and so on). The init list at the bottom of the file shows what runs and in what order.
- **Breakpoints.** Desktop above 1024 px. Tablet 769 to 1024 px. Phone 768 px and below. Hover effects only run on
  devices with a real pointer.

## Design system

| Token | Value | Use |
|---|---|---|
| Ink | `#1F2126` | Body text |
| Blue 600 / 700 / 900 | `#1A5EDB` / `#0055B2` / deep navy | One blue family carries the page |
| Lime | `#DAFF60` | The single accent: primary buttons, active states |
| Type | Poppins; Noto Sans TC / SC for Chinese; Bebas Neue for stamps | |

Rule: one blue family for the whole page, lime as the only accent. Do not add other colours unless they carry meaning.
The full set is in `css/bfn.css` `:root` (colours, gradients, radius, `--ease-*` and `--dur-*` motion tokens) and is
documented page by page in the design system site, [`ds/`](ds/index.html).

## Images and licences

Listed in [`img/CREDITS.txt`](img/CREDITS.txt).

- Six photos are from Unsplash under the Unsplash License. They stand in for Ocean Park's own photo library, which
  the RFQ says Ocean Park will supply for production (up to 50 stock photos).
- `op-logo-50.webp` is Ocean Park's logo with the 50th anniversary mark, taken from oceanpark.com.hk. It is a client
  asset, used here only for the pitch.

## Not in this demo

- Sub-pages (shown as a preview in the header menu only).
- Member accounts, the self-assessment scoring logic, the directory search, newsletter sign-up, CMS and analytics.
- Final copy and translations from Ocean Park. All text here is written for the demo.

## Confidential material

The RFQ documents and any Ocean Park correspondence stay **out of this repository**. Keep them in the project Drive
folder or in a local `tender/` folder, which git ignores. Do not copy Ocean Park staff on internal threads about this
quotation.

## Working together

- This repository is private. Branch from `main`, one branch per change, and open a pull request.
- Record any change to design direction (colours, layout, motion, logo use) in `docs/DECISIONS.md` in the same pull
  request.
- Before pushing, check the page at 390 px and 1440 px in all three languages and confirm there is no sideways scroll.
