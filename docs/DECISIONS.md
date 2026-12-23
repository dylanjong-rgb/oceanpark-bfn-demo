# Design decisions

Newest first. Each entry says what was decided and why. All entries were decided by the React Digi design team
during the demo build.

## 2026-12-23

**Event inner page (`event.html`).** Follows the order of Ocean Park's own event pages (oceanpark.com.hk, "All Events"):
breadcrumb, centred title and date, wide photo with a blue intro under it, then a soft panel with key facts, a
programme table with a blue header row, the meeting-point photo, notes and a terms button. Our tokens, type and
components; our own demo content (the beach clean-up from the homepage), not Ocean Park's text or photos.
Homepage-only scripts (hero, chart, survey, banner) now run only when the hero exists, so inner pages can share
`js/app.js`.
Visitors reach it from Activities > Conservation field days in the mega menu (tagged "Sample page"), from the
same item under Activities in the phone menu, and from the first activity card on the homepage. Other menu items
still say "Opens in the full site". To make another item a real link, add its page as the third value in `MEGA`.

**Header logo in a white card, centred on the nav line.** Larger logo; the card's centre lines up with the nav and the
buttons, and its left margin matches the right margin of the last button.

**Ocean Park + 50th anniversary logo back, on white.** The organiser asked for its logo. The dark blue "50" disappears
on the blue hero, and a CSS-whitened logo lost its detail, so the full-colour logo sits in a white card at the left of
the header, on the same centre line as the nav and buttons, and sits in an "Organised by" card in the footer. The header shows only this logo: the three-bar mark and the
"Business for Nature" text were removed from it. The brief named no header logo, and the mark was a demo placeholder,
not a client asset; it now appears only in the preloader.

**Phones made lighter.** On touch devices the cursor-dot canvas is removed, the dark blocks no longer tilt in 3D while
scrolling, the hero tint uses a plain overlay instead of a colour blend, canvases draw at 1.5x instead of 2x, and the
dot art only updates dots that change. Under a 4x CPU slow-down the slowest section went from 7 to about 20-30 fps.
Touch targets got larger hit areas. Desktop is unchanged.

**Cache-busting.** CSS and JS links carry `?v=` so GitHub Pages visitors get new versions.

## 2026-12-22

**Design system site and hand-over list added.**
`ds/` is a design system site with a side menu and one page per topic (foundations, components, motion, content).
Swatches and type specs are read from the live stylesheet so the docs cannot drift from the site. `docs/HANDOVER.md`
is the one-page do and don't list for whoever takes over.

**Everything unified to the system.** All pills are now the white `pill--light` (the glass and soft pills were
removed). Easing is three tokens (`--ease-out`, `--ease-in-out`, `--ease-pop`) with three durations; no raw
`cubic-bezier()` is left outside `:root`. Leftover raw radii now use radius tokens, and the hero photo tint is a
token. Keyboard focus has one ring everywhere: brand blue on light, lime on blue.

**About section rebuilt as a centred "growth" layout.**
Based on a React growth-hero component, rebuilt in plain HTML, CSS and JS because the demo has no React or
Tailwind. Four dot-matrix pictures grow from seed to tree, standing for the path through the scheme:
self-assessment, Supporter, Partner, Champion. They use the tier pictures' dot grid and get deeper in blue at
each stage. The section uses the same header as the others (dashed rule, pill, standard H2 with the line mask,
same spacing), centred; the stages rise one by one under the text, then the link.
Hovering a stage sends a ripple up its dots. The mangrove photo and the Ocean Park logo badge were removed from
About; the three goals are now one paragraph.

**Hero dot ring fades toward the edges; lighter blue filter on photos.**
The dot ring is strongest round the headline and fades out toward the hero edges, and the pulse waves fade with it.
The blue colour filter on the banner photos is about half as strong as before. Reason: the client wants the photos
behind the hero to read clearly. A version that blended the dots into the photo looked odd and was dropped.

**Roller banner changes every 5 seconds** (was 6.5 s). Each new slide sends a wave out from the centre, so the dots
and the banner move as one.

**Header mega menu on hover (desktop only).**
Each main menu item opens a full-width deep-navy panel: section title, four sub-pages, a photo. Sub-pages are a preview
and not clickable; a click shows "Opens in the full site". The sub-page list is our proposed sitemap and should be
replaced with the RFQ's sitemap if it names pages. Phones and tablets keep the full-screen menu.

**Tier illustrations show what each tier means.**
Supporter: hands holding a seedling (commitment). Partner: two hands clasping with a leaf growing from the handshake
(working together). Champion: a lighthouse with light beams (leading the way). On tablet and phone the illustration
scales down so the whole picture stays visible.

**Header keeps the scheme logo, not the Ocean Park logo.**
The header shows the three-bar mark, "Business for Nature" and "by Ocean Park Corporation". Reason: this is the
scheme's own site, not Ocean Park's main site, and a white Ocean Park logo plate did not fit the page. The Ocean Park
logo is not used on the page after the About rebuild.

**No sideways scroll on large screens.**
Wide decorative elements made the page wider than the screen, which pushed the layout off centre on 1920 px and
larger screens. Fixed by clipping horizontal overflow on the page wrappers.

**Hero roller banner, About section, scroll-up header bar.**
The hero uses five photos (Ocean Park, coral, coast, beach clean-up, turtle) toned blue to stay in the page's colour
family. An About section sits between the partner strip and Why join. A compact header bar appears when the visitor
scrolls up and hides when they scroll down.

**One blue family, lime as the single accent.**
The page is carried by Ocean Park's blues; lime `#DAFF60` is the only accent. Fonts: Poppins, Noto Sans TC / SC,
Bebas Neue for stamps. Recorded in the Figma design system page and `css/bfn.css`.
