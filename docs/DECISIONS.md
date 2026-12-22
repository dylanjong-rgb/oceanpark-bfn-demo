# Design decisions

Newest first. Each entry says what was decided and why. All entries were decided by the React Digi design team
during the demo build.

## 2026-12-22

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
logo appears only in the About photo badge.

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
