# Project log

Everything done on Anuj's GitHub presence and portfolio, newest first, plus what is still open.
Update this file whenever something is done, decided or planned.

**Live site:** https://anujpal.vercel.app (old `anuj-portfolio-seven-lake.vercel.app` redirects here)
**Repo:** https://github.com/Anujpal-15th/anuj-portfolio (every push to `main` redeploys on Vercel)

---

## Open / next

- [ ] Pin repos on GitHub: `codesense-ai`, `mentorlens`, `virtual-study-cafe`, `anuj-portfolio` (manual: "Customize your pins")
- [ ] Decide which of `campus-connect`, `Gallery`, `Online-Exam-System`, `taskmanager`, `GradeCalculator`, `Protfolio-website` go in the vibe-coded section
- [ ] Fix the résumé: summary says Razorpay, the e-commerce project says PayU
- [ ] Optional: link preview image (Open Graph), Vercel Analytics, own domain

**Decided against (for now):** project case studies, public stand-in repo for the e-commerce work, technical article.

---

## History

### 2026-12-05 — New photo with the background removed
- Owner supplied a new photo (the selfie). Background removed locally with rembg (`u2net_human_seg` model, run on this computer, nothing uploaded), with alpha matting for the hair.
- Placed on a soft paper backdrop in the site's tones, slightly brightened; cropped head-and-shoulders at 1000 × 884 with room above the hair.
- Card photo frame matched to that shape (588 × 520 units); name, role, degree and the navy band re-spaced to fit.

### 2026-12-05 — Photo fixed on the ID card
- Head was cut: the photo frame was wide (1.4:1) while the photo was square, and it was nudged down. Re-cropped from the original as a 5:4 head-and-shoulders portrait with room above the hair.
- Light grade (a touch brighter, more contrast, slightly less saturated) and a soft vignette that calms the background and pulls focus to the face.
- Card photo frame now matches the photo's 5:4 shape, so nothing is cropped; text below rebalanced to fit.

### 2026-12-05 — Card sharpness and composition
- Blur cause: the card texture was ~6x its on-screen size, so the GPU down-sampled it heavily. Now it is printed at 2x the card's real on-screen size (scaled by screen density), so it samples near 1:1.
- Card 15% bigger (about 258 × 383 px on desktop); page space for it raised (840px desktop, 700px phone).
- Re-composed on one grid: 56-unit margins, one left edge for all text, no type under 34 units (~12px on screen). Front: logo + "ID 2026", photo, "Anuj Pal" 92, cobalt role with amber marker, one muted line, navy band with amber stack. Back: footer headline, SAY HELLO, three contacts, logo and address. Dropped the tiny labels that could never be sharp.
- Ribbon print enlarged (~15px on screen), strap slightly wider.

### 2026-12-05 — First card design refined to match the site; new ribbon
- Card now uses the site's own tokens: paper #F9F8F5, graphite text, cobalt #2D4FA8, amber #C98A2B, hairline #E7E5DF, navy footer #1C2133 with amber #F0B866.
- Front set like the home page: "anuj." logo (Archivo, cobalt, amber dot) in a light header, framed photo, amber-dash eyebrow "HEY, I'M ANUJ", "Anuj Pal" in Inter 700 with tight tracking, "Java Backend Developer" in cobalt with the amber marker under it, degree in muted grey, footer band in navy with amber stack.
- Back is the site's footer: "Let's build something reliable." (amber "reliable."), SAY HELLO eyebrow, contacts in amber, logo.
- New ribbon: cobalt woven strap, shaded edges, amber piping, white "anuj." logo and tracked "JAVA BACKEND DEVELOPER / ANUJPAL.VERCEL.APP", true proportions; slightly wider.

### 2026-12-05 — Back to the first ID card design
- Owner preferred the first design after trying four reference styles (dark holographic, Gravitee, black holder, charcoal).
- Restored `lanyard.js` and `index.html` exactly as in commit `c8b7d08`: light card, navy header with "anuj.", large framed photo, ANUJ PAL, role, degree, navy stack strip, metal clip and ring, navy band with amber edges.
- Removed the QR library (`vendor/qrcode.js`), no longer used. The other designs stay in git history (commits 2c693a9, 742b1e5, cb823a8, ddd54bf) if wanted later.

### 2026-12-05 — ID card in the style of the "ID card design" Dribbble shot (MD Rahat)
- Owner picked https://dribbble.com/shots/27063995-ID-card-design (by MD Rahat). Took its style and grey palette, not its company branding; left out a phone number.
- Front: charcoal speckled card, photo over faint arcs, lighter curve across the bottom, name "Anuj / Pal" in light Inter, "Java Backend Developer" pill, two-line "anujpal / .vercel.app", our own AP monogram, oval slot.
- Back: name and role, icon rows (website, email, GitHub), dividers, "Based In" Meerut, "Card Information" (Developer ID, stack, issued), QR code, light curve with the monogram.
- Lobster clasp through the slot again, white woven strap with grey print. Replaces the black-holder version from earlier the same day.

### 2026-12-05 — ID card in the style of the "Id Card Design" Dribbble shot
- Owner picked https://dribbble.com/shots/27631679-Id-Card-Design (by Alamgir Brands) as the look. Took its style and palette (black #0C0C0C, greys, orange #EB3E08), not its "letter" branding.
- Black hard-plastic holder modelled in 3D (frame round the card, tab with two strap slots); the strap threads through the slots, no clasp.
- Front: grey top with big black curves, photo in a black circle with a white ring, "Anuj Pal" with an orange check, JAVA BACKEND DEVELOPER, tagline, address and GitHub handle, black band with a huge orange "anuj." running off the edge.
- Back: same layout with the QR code, "If found, please hire." and details.
- Strap: black with white "anuj." (orange dot) and JAVA BACKEND print.
- Replaces the Gravitee-style version from earlier the same day.

### 2026-12-05 — ID card in the style of the "Gravitee ID Cards" Dribbble shot
- Owner picked https://dribbble.com/shots/27717046-Gravitee-ID-Cards (by Daniel Ross Luft for Heyo) as the look. Took its style only, not its branding.
- Front: white card, photo full-bleed across the top, orange→red panel with a diagonal cut, big white two-line name "Anuj / Pal", mono role and address, our own "AP" monogram (not Gravitee's hexagon logo), punched hole.
- Back: same warm gradient, "If found, please hire.", details in mono, real QR code to the portfolio.
- Metal lobster clasp (hook through the hole, body, lever, swivel, ring) and a near-black woven strap with a quiet print.
- Replaced the dark holographic version from earlier the same day.

### 2026-12-05 — ID card and band redesign (modern, after Dribbble e-ID cards)
- Looked at dribbble.com "electronic ID card" shots for patterns: photo beside a QR code, label/value grid, validity badge.
- New card: dark ink with a cobalt glow and dot grid, holographic foil edge and a soft rainbow sheen that slides as the card tilts and turns.
- Front: "anuj." + DEVELOPER ID pill, photo next to a **real QR code** to anujpal.vercel.app (vendored `qrcode-generator` 1.4.4, MIT), OPEN TO WORK badge, ID AP-2027-JAVA, big expanded ANUJ PAL, amber role, grid (Stack, Database, Education, Graduates), `$ open anujpal.vercel.app` footer.
- Back: "If found, please hire.", a small Java `record` code block, contacts.
- Band: woven cobalt strap with stitched edges, mono print "ANUJPAL.VERCEL.APP ✦ OPEN TO WORK", true proportions. Clip: metal capsule, pin and ring.
- Added JetBrains Mono for the card's mono text.

### 2026-12-05 — Card details and photo clearly readable
- Card is 14% bigger on screen (about 225 × 330 px on desktop).
- Front redesigned for legibility: larger photo with a frame, name 80px, role and degree bolder and darker, stack on a navy strip in white, web address bold.
- Card faces now print in their exact colours (no lighting added on top, which washed them out), with a slight darkening as the card turns so it still looks 3D. Texture at 2x resolution.
- Removed the "Drag the card" tooltip that covered the photo.

### 2026-12-05 — Card swings over the text, words get knocked aside; crisper card
- The card was cut off at the edge of its own box ("hiding behind the text"). Now its canvas covers the whole hero at full page width, so the card can swing over the intro.
- Words the card touches are pushed out of its way, tilted, then spring back to their place (162 words; links stay whole so their underline survives). Off for "reduce motion".
- The canvas ignores the mouse, so links and text under it still work; the page only takes over when you press on the card. On phones the page scrolls normally unless you hold the card.
- Card looked washed out: removed filmic tone mapping, made the print matte with its own light, cut the gloss, and doubled the texture sharpness (1.5x). Photo and colours now show true.
- Phone layout: more room so the whole card is visible.

### 2026-12-04 — Photo on the ID card
- Added `assets/photo.jpg`: the front-facing photo, cropped to head and shoulders (760×796).
- Proposed next: let the card swing over the intro text and push the words aside where it touches.

### 2026-12-04 — Lanyard ID card
- Installed Three.js `0.170.0` into `vendor/three/` (copied from the npm package, MIT licence kept; loaded with an import map, no build step, no CDN).
- Built `lanyard.js`: an ID card on a neck band at the right of the home page (below the intro on phones). Drag it and the band stretches (about 1.5×), let go and it springs back, swings and spins; it turns back to face front. Verlet rope physics. Idea from the well-known Vercel conference badge.
- Card front: "anuj." header, photo (placeholder "AP" until `assets/photo.jpg` is added), name, role, degree, stack, barcode strip. Back: "If found, please hire." and contact links.
- Fixed two physics bugs found in testing: band not stretching, and an over-hard snap-back on release.
- Test hook: add `#badge-debug` to the URL to get `window.__badge` (run, grab, drop, state).
- Started this log and a repo `CLAUDE.md` rule to keep it updated.

### 2026-11-12 — Live on Vercel, GitHub profile
- Imported the repo into Vercel (account `anujpal-15th`), first deploy via an empty commit.
- Renamed the domain to `anujpal.vercel.app`, old address redirects (307).
- GitHub profile: bio "Final-year B.Tech CSE (AI & ML) · Java backend · Spring Boot, Docker, Azure, PostgreSQL", website, LeetCode social link.
- Profile README: portfolio and résumé links, separate "Vibe coded" section, LinkedIn and LeetCode.

### 2026-11-12 — Résumé, LeetCode, more motion
- `assets/Anuj-Pal-Resume.pdf`: copy of the résumé with the phone number truly removed (redacted, verified).
- LeetCode `leetcode.com/Anuj_15th` and résumé links in menu and footer; "Résumé ↓" button on home.
- Motion: page transitions (View Transitions), scroll progress bar, logo letter wave, magnetic buttons, decoding project names, footer headline that stretches on scroll.

### 2026-11-12 — Work split and motion
- `/work` split into **Engineering work** (CodeSense AI, e-commerce, MentorLens as AI-assisted, Virtual Study Cafe) and **Vibe coded** (Hummingtide, Resolve MCP, Lyric Video Engine, Storage Cleaner, Learn.it, Static Sessions, One Piece fan page).
- Motion: headline words settle and get heavier near the cursor, amber highlight sweep, scroll reveal, card tilt and spotlight, stack ticker that leans with scroll speed.

### 2026-11-12 — Palette and typography
- Removed dark mode (light only, by choice).
- Eye-friendly palette "paper & ink": off-white `#F9F8F5`, graphite text, cobalt `#2D4FA8`, muted amber; all text passes WCAG AA/AAA.
- Typography: 17–18px Inter with optical sizing, ~64-character lines.

### 2026-11-11 — Portfolio site built
- Explored three directions as previews: scrolling "systems" page, 3D drivable campus (Bruno Simon style), minimal reading page (olaolu.dev style). Chose the minimal one.
- Built it as plain HTML/CSS/JS (no framework) in `D:\Progrraming file\anuj-portfolio`, new public repo `anuj-portfolio`. Older `portfolio` folder and private repo left untouched.

### 2026-11-11 — GitHub cleanup
- Reviewed all public repos from a recruiter's view.
- Renamed: `ai-code-review-platform` → `mentorlens`, `RADIO-` → `static-sessions`, `Virtual-Study-Cafe` → `virtual-study-cafe`, `Learn.it` → `learn-it`, `davinci-resolve-mcp` → `resolve-creative-editor-mcp`.
- Descriptions and topics on all repos; Virtual Study Cafe README rewritten and `.env.example` cleaned up.
- Profile README repo `Anujpal-15th/Anujpal-15th` created.
