# M6 frontend glowup: design audit

Scope: refining the two incumbent looks (Afterglow, The Set) and the shared layouts (Side drawer, Stacked) of the hosted station listener and owner UI (`station/src/listener/*`). This is not a new visual world. Source was read-only; the only files written were this audit, `station/PRODUCT.md` and `station/DESIGN.md`.

> **DEGRADED: single-context (delegated run).**
> - The impeccable launcher was missing, so context was read directly.
> - The critique ran in one context with no independent Assessment A.
> - `audit-storage` was not saved, and no snapshot was persisted.
> - better-interface ran with all 7 domain skills loaded.

## Method

| | |
|---|---|
| Rendered capture | Playwright (Chromium) against the running dev server `localhost:5173`. 80 shots: 2 looks × 2 layouts × 1280×800 / 390×844 / 320×568 × idle, playing, Settings open, drawer open, owner, full page. Plus loading, error and off-air (both looks, desk and phone) and all 5 Afterglow panels. |
| Screenshots + metrics | `/private/tmp/claude-501/-Users-tnt-Projects-TTunes/1c711755-26c8-4f44-b7e0-378e2bd39b8a/scratchpad/audit/` (`metrics.json` holds the box of player, Play, titles, up next, tab and tip, plus scrollWidth, for every shot) |
| Capture script | `.../scratchpad/audit.cjs` (`node audit.cjs <outdir> [name-filter]`) |
| Owner view | `/api/auth/me`, `/api/owner/*` and `/api/requests/feed` were mocked with `page.route`. No `SESSION_SECRET` is set on 5173. |
| States | `/api/now` mocked to hang (loading), return 500 (error), or return `current: null` (off-air) |
| Detector | `npx -y impeccable@4.13.2 detect --json`: source scan of `station/src/listener`, plus a rendered scan over CDP (headless Chromium on `127.0.0.1:9333`/`9461`) |

**Verified for all 80 shots (from `metrics.json`):**
- No horizontal scroll at 320 or 390, in any state.
- Player is 16:9 at 390 (390×219) and at desk (784×441; 656×369 with the drawer open; 761×428 stacked).
- Player is 320×200 (1.6:1) at 320 wide. This is the known M5 exception: 16:9 and ≥200px tall cannot both hold below 356px.
- Play is on the first screen in every idle shot. It is not when Settings is open (see F3).

## Detector results

**Source scan** (`detect --json station/src/listener`): exit 2, 3 warnings.

| Rule | Where | Verdict |
|---|---|---|
| border-accent-on-rounded | afterglow.css:100 | False positive. Drawer inputs are radius 0 with an underline rule, not a side stripe on a rounded card. |
| overused-font (Instrument Serif) | afterglow.css:138, theset.css:150 | Keep. A deliberate shared dedication voice; the brief wins. |

**Rendered scan** (`detect --cdp --json`, Afterglow default, 1280×800): exit 2.

| Rule | Sev | Snippet | Verdict |
|---|---|---|---|
| pulsing-dot | error | `.on-air i` infinite `set-glow` / `blink` | **Real.** See F2. The LIVE dot pulses during loading, error and off-air too (theset.css:34, afterglow.css:40). |
| dark-glow | warning | zero-offset glow `#ff4a3d` | Keep. The Set's lamp glow is material, not a neon accent (theset.css:34, 55). |
| kicker-above-heading | warning | "Now playing" above h1 | Keep. A functional radio label, used as the listener's anchor, not a generated eyebrow. |
| ai-color-palette | warning | "Cyan gradient background" | False positive. The per-song wash from a teal thumbnail. |
| repeating-stripes-gradient | advisory | stripes | Keep. The Set's speaker grille and dial ticks (theset.css:62, 72) are the look. |

A URL-mode scan (`detect <url>`) timed out on navigation after 30s; the CDP scan replaced it. Note: `127.0.0.1:9334` is the owner's own Chrome. It was listed by the detector (page titles only) and was not touched further. Future runs should pick a port that `lsof` shows as free.

## Audit health score (impeccable audit)

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | Feed names and titles are truncated with no full value (F1). Live regions, 44px targets and focus rings are otherwise solid. |
| 2 | Performance | 3 | 6 Google font families, one CSS request. Wash read from one canvas; `@property` crossfade. Nothing janky seen. |
| 3 | Theming | 3 | Look-scoped vars are clean, but the panel vars are scoped to `.drawer`, so Afterglow's yellow accent leaks onto the page (F8). The Set repeats `#1b0c06` as a literal about 10 times. |
| 4 | Responsive | 3 | No hscroll anywhere. But Settings pushes Play off the first screen (F3), and at 320 Side hides the song name (F4). |
| 5 | Implementation integrity | 3 | A coherent two-look system on one markup. The one dishonest signal is the LIVE pill (F2). |
| **Total** | | **15/20** | **Good**: refinement, not overhaul |

**Integrity verdict: pass.** The looks are product-specific (wash-from-thumbnail; radio-as-interface). They are not template output. The detector's hits are mostly the looks' own materials.

**Issue count:** P0 0, P1 4 (F1–F4), P2 8, P3 3.

## Critique (impeccable critique, condensed)

**Working:**
- The Set is a confident, specific object: bezel, grille, dial, knob, paper slips.
- Afterglow's per-song wash makes the page feel live without faking audio.
- Play is huge and unmissable.
- The song indicator is honest: real player state, progress and clock.
- The error and off-air copy names a recovery.

**Weakest moments:**

1. **The before-Play first screen on phones.** It is a black rectangle, an empty indicator band, and Play. Nothing says what is on air until you scroll (Side at 320) or read below.
2. **Afterglow's composition at desk.** A purple frame clashes with the song's wash. A tall empty dark box sits in the right column. With yellow/orange covers the wash goes muddy olive.
3. **The drawer.** Heading collisions, truncated names, and the owner's moderation queue buried under the listener form.
4. **No pointer life.** There are no hover states anywhere, no press feedback in Afterglow, and the drawer snaps open.

Heuristic scores (0–4):

| Heuristic | Score |
|---|---|
| Visibility of status | 3 (LIVE pill lies in error states) |
| Match to real world | 4 |
| User control | 3 |
| Consistency | 3 (tab "Request a song" vs heading "Queue & requests"; yellow accent with non-yellow panels) |
| Error prevention | 3 |
| Recognition | 3 |
| Flexibility | 3 |
| Aesthetic / minimal | 2 (dead space, frame clash, idle black box) |
| Error recovery | 4 |
| Help | 3 |

## Ranked findings (better-interface)

**Scope:** listener and owner UI, both looks, both layouts, 1280/390/320, all page states. **Project docs found:** `docs/questions/M4.md`, `docs/questions/M5.md`, `station/README.md`, `docs/chief/vision.md`, and the in-file comments in `layout.css`, `App.tsx` and `Drawer.tsx`. No design-system doc before this run.

**Legend:**
- Sev: H / M / L (escalation triggers first).
- Size: S ≤ half a day, M about a day, L more.
- Pkg: the work package below.

| # | Sev | Domain | What / where (look · size) | Fix (exact) | Files | Size | Pkg |
|---|---|---|---|---|---|---|---|
| F1 | H (trigger: truncation, no full value) | typography | **Where:** request feed names and titles are cut, e.g. "Jonathan Featherstonehaugh-S…" and "…for Long Evenings…". Both looks, all sizes (shots `*-drawer`, `panel-*`).<br>**Cause:** `.feed-name` is `white-space: nowrap; text-overflow: ellipsis` (afterglow.css:137, theset.css:149). `.feed-title` has a 2-line clamp (layout.css:112). | **Delete** the nowrap, ellipsis and clamp. Then:<br>• `.feed-name { overflow-wrap: anywhere; }`. Names are at most 30 characters (RequestBox.tsx:132), so 2 lines at most.<br>• `.feed-title { display: block; }` and delete `-webkit-line-clamp` and `-webkit-box-orient` (layout.css:112).<br>• Keep `.feed-body p { overflow-wrap: anywhere }`. | layout.css:110–112; afterglow.css:137; theset.css:149 | S | D (layout.css), F (look files) |
| F2 | H (misleads: dishonest state) | accessibility / writing | **What:** the header "● LIVE" pill (App.tsx:182–184) shows, with a pulsing dot, during "Tuning in", "Can't reach the station" and "Off air". Both looks, all sizes (shots `*-error`, `*-offair`, `*-loading`).<br>**Detector:** `pulsing-dot` error. | **App.tsx:** render `<span className="on-air">` only when `view.status === "ready" && view.playing.current`. Otherwise render `<span className="on-air off">Off air</span>` with no `<i>`.<br>**CSS: delete** the pulse: afterglow.css:40 `animation: blink …` and :176 `@keyframes blink`; theset.css:34 `animation: set-glow …` and :175. Keep the static dot (The Set keeps its lamp glow).<br>**Off style:** Afterglow `.on-air.off { background: transparent; color: #fff; box-shadow: inset 0 0 0 2px #fff; }`. The Set `.on-air.off { color: #d9c9a0; }`. Neither is a contrast risk. | App.tsx:180–186; afterglow.css:40,170–176; theset.css:34,175–178 | S | C (App), F (CSS) |
| F3 | H (hard constraint: Play on first screen) | layout | **Where it fails** (Settings open, before Play):<br>• Afterglow at 320×568: Play bottom 704 (side and stacked), because the 5-option Panel row wraps to 3 rows. Settings panel is 264px tall vs 120 in The Set.<br>• Stacked at 1280×800: Play bottom 878 (Afterglow) and 820 (The Set).<br>Shots: `afterglow-*-small-settings`, `*-stacked-desk-settings`. | **(a) Phone:** at `max-width: 480px`, SettingsMenu renders Look, Layout and Panel as three native `<select>`s in one row: `.settings-panel.compact { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }`, label above each (0.75rem, 800, uppercase), `select { min-height: 44px; font-size: 1rem; }`. Pick the variant with `matchMedia("(max-width: 480px)")` in SettingsMenu. Target: panel ≤ 90px tall, Play bottom ≤ 540 at 320×568.<br>**(b) Stacked desk:** in layout.css stacked `@media (min-width: 1000px)` add `.shell:has(#settings-panel) .player-stage { width: min(100%, max(384px, calc((100dvh - 372px - 140px) * 16 / 9 + 28px))); }`. | SettingsMenu.tsx, LookSwitch.tsx, LayoutSwitch.tsx, PanelSwitch.tsx, layout.css:26–27,151–157,229–231 | M | B |
| F4 | H (hides content on first screen) | layout / ui | **What:** the before-Play first screen is a blank black 16:9 box plus an empty indicator band (28px of nothing; at 320 a ~40px empty brass band in The Set). There is no song identity.<br>**Side phone:** DOM order puts the request bar and tip between Play and "Now playing". At 320×568 the title is at y=602 (below the fold); at 390×844 it is at y=633. All looks.<br>Shots: `*-side-small-idle`, `*-side-phone-idle`. | **(a) Idle frame** (App.tsx:166–168): inside `.player-host`, render `<img className="idle-art" src={`https://i.ytimg.com/vi/${current.videoId}/hqdefault.jpg`} alt="" />`. The h1 carries the name. This is the same host useWash already reads. Styles go in states.css: `.idle-art { width: 100%; height: 100%; object-fit: cover; display: block; filter: brightness(.7); }`. The real player replaces it on Play; nothing covers the real player.<br>**(b) Idle band:** replace the empty `.song-indicator` with `<p className="song-indicator idle"><span>Press Play to tune in</span></p>` (static, honest; no fake progress).<br>**(c) Side order** (App.tsx:173): `["player", "play", "title", "requests", "hint", "upnext"]`. Target: title box fully inside 568 at 320×568. Tab order still follows the picture on phones; the desk grid places items explicitly, so it is unchanged. | App.tsx:160–174; new themes/states.css | M | C |
| F5 | M | colors | **Afterglow wash goes muddy.** wash.ts:22–26 darkens by scaling RGB × 0.94, which turns yellow and orange covers into olive or brown (`afterglow-stacked-desk-*`). The page frame is fixed `#3D0B5C` (afterglow.css:29), so a 24px purple border clashes with teal, olive or red washes (every Afterglow desk shot; also the strip beside the open drawer). | **wash.ts:**<br>• Darken in OKLCH: hold hue, lower L in 0.02 steps until `whiteContrast ≥ 4.6`, with chroma floor `C ≥ 0.10`.<br>• Yellow band (h 70°–115°): rotate to h 55° before darkening, which reads as burnt orange, not olive.<br>• If the first bucket's chroma is < 0.06, return null so FALLBACK_WASH applies.<br>• `deep` = first at L 0.18, C min(C, 0.08).<br>**useWash.ts:** also set the three vars on `document.documentElement.style`.<br>**afterglow.css:29:** `& { background: var(--wash-deep); transition: --wash-deep 1.4s ease; }`, and gate it in the existing reduced-motion block.<br>**App.tsx:176–179:** drop `washStyle` once html carries the vars. | wash.ts, useWash.ts, test/wash.test.ts, afterglow.css:29 & :172, App.tsx:102,176–179 | M | A |
| F6 | M | layout | **Stacked desk wastes the width and pushes the song below the fold.** The player is left-aligned in a 960px column (199px dead on the right). Play sits alone in a 112px row. "Now playing" is at y=768 of 800, and up next is below the fold. Both looks (`*-stacked-desk-idle`). | In layout.css stacked `@media (min-width: 1000px)`:<br>`main { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 24px; align-items: center; }`<br>`.player-stage, .up-next, .hint-bubble, .drawer { grid-column: 1 / -1; justify-self: stretch; }`<br>`.player-stage { justify-self: center; }`<br>`.play { grid-column: 1; }` `.titles { grid-column: 2; }`<br>After Play: `.titles { grid-column: 1 / -1 }` via `.play` absence (`main:not(:has(.play)) .titles`). Target: title top ≤ 640 at 1280×800 before Play. | layout.css:215–231 | M | B |
| F7 | M | layout | **Side desk right column is a tall empty box** (Afterglow). `.titles` sits in grid row 2 of `auto 1fr auto` beside a player spanning rows 1–2, so it stretches to 340×365 (idle) and 340×477 (playing). The dark fill and the 8px stripe run the full height with the title pinned at the bottom (`afterglow-side-desk-*`). The Set's full-height grille is the look; keep it. | afterglow.css:45: add `align-self: end;` so the plate hugs its content and its bottom aligns with the player's bottom. Layout and The Set are unchanged. | afterglow.css:45 | S | F |
| F8 | M | colors / theming | **The Afterglow accent ignores the panel choice.** `.titles` stripe (afterglow.css:45), `.up-next b` (:69) and `.notice` (:53) use `--drawer-bg`, but panel overrides are scoped to `.drawer, .drawer-tab` (afterglow-panels.css:5, 26, …). So with the default Dark panel the page still shows `#FFE600` yellow, which the owner rejected as a default (`panel-black`, `panel-cream` shots). | afterglow-panels.css: define `--accent-on-wash` on `html[data-look="afterglow"][data-panel=X]`:<br>• dark: `color-mix(in srgb, var(--wash-hot) 55%, #fff)`<br>• black: same as `--accent`<br>• frosted: `#fff`<br>• cream: `#F3E6D2`<br>• yellow: `#FFE600`<br>afterglow.css:45/53/69: use `var(--accent-on-wash, var(--drawer-bg))`. It is non-text (≥3:1 vs wash); the lightest mix passes on every AA-darkened wash. | afterglow.css:45,53,69; afterglow-panels.css | S | F |
| F9 | M | layout / writing | **Owner drawer puts moderation last.** The Requests tab order is mode control, then the full listener request form, then the feed. The waiting request needing a decision is below the fold at desk and on phones (`*-owner`). | App.tsx:121–127: for `owner`, render `RequestSettings`, then `RequestFeed` (with moderation), then `RequestBox`. Listener order is unchanged. In RequestFeed, sort `waiting` first for the owner (they already carry Approve/Deny). | App.tsx:117–131, RequestFeed.tsx | S | D |
| F10 | M | typography / layout | **Drawer heading collision and naming drift.**<br>• The h2 "Queue & requests" (2.9rem, Afterglow) is followed at 0px gap by h2 "Request a song" (2rem). The intro hint sits tight against the "YOUR NAME" label. Both looks, all sizes.<br>• The tab and bar say "Request a song" while the drawer says "Queue & requests". | **Listener:** the drawer h2 reads `label` (the same text as the tab: "Request a song" / "Requests"). **Delete** RequestBox's own `<h2 id="req-h">` and point `aria-labelledby` at the drawer heading. The owner keeps "Queue & requests".<br>**Spacing** (layout.css): `.drawer-panel { padding-top: 24px; }` (was 10); `.request-box .hint { margin-bottom: 8px; }`; `.drawer label { margin-top: 20px; }` (look files currently set 14px; move into layout.css). | Drawer.tsx:70–73, RequestBox.tsx:119, layout.css:88 | S | D |
| F11 | M | ui / motion | **No pointer feedback.** There are zero `:hover` rules and no `(hover: hover)` query. Afterglow has no press state; only The Set's knob presses. Desk users get no affordance on pills, tab, chips or segmented controls. | New motion.css, all rules inside `@media (hover: hover) and (pointer: fine)`:<br>• Afterglow `.btn:hover { background: color-mix(in srgb, #fff 86%, var(--wash-hot)); }`<br>• The Set `.btn:hover { background: #D61A26; }`<br>• `.drawer-tab:hover { padding-right: 20px; }` (tab grows 6px)<br>• `.seg:hover:not(.on), .look-switch label:hover:not(.on) { box-shadow: inset 0 0 0 3px currentColor; }`<br>Press, all pointers: `.btn:active { transform: scale(.97); }` with `.btn { transition: transform 120ms cubic-bezier(.2,.8,.2,1), background-color 120ms; }`; The Set keeps `.play:active` translateY.<br>All transitions sit under `@media (prefers-reduced-motion: no-preference)`. | new themes/motion.css | S | E |
| F12 | M | motion | **The drawer snaps open and shut** (`hidden` toggled, Drawer.tsx:70). With the drawer open, the shell jumps: padding 30→8, left edge x=20→8, and the player 784→656 (`*-side-desk-drawer`). | **motion.css** (≥1000px, side, reduced-motion gated):<br>`.drawer { transition: transform 260ms cubic-bezier(.32,.72,0,1), display 260ms allow-discrete; }`<br>`.drawer[hidden] { display: none; transform: translateX(100%); }`<br>`@starting-style { .drawer:not([hidden]) { transform: translateX(100%); } }`<br>The tab moves with it: `.drawer-tab { transition: right 260ms cubic-bezier(.32,.72,0,1); }`.<br>**layout.css:189:** `margin-left: max(8px, calc((100vw - 1240px) / 2));` keeps the left edge still. **layout.css:185:** add `overscroll-behavior: contain`. | themes/motion.css; layout.css:185,189 | S | E (motion), B (layout lines) |
| F13 | L | typography | **Small chip and hint type.** The Set `.chip` is 0.7rem (11.2px) Bungee rotated −3° (theset.css:152). Afterglow `.chip` and `.seg small` are 0.78rem (afterglow.css:140,149). Feed durations are proportional figures. | Raise both chips to `0.8125rem` (13px) and Afterglow `.seg small` to `0.875rem`. Add `.feed-len, .up-next .dur { font-variant-numeric: tabular-nums; }`. | theset.css:152; afterglow.css:140,149 | S | F |
| F14 | L | ui | **Disabled "Look up" is a muddy grey slab** (afterglow `opacity: .5` at :65; The Set `#d9c9a0` at :105). It reads broken, not waiting. | `.btn:disabled { opacity: 1; background: transparent; color: var(--ink-soft); box-shadow: inset 0 0 0 3px currentColor; cursor: not-allowed; }`. This is per look, and the drawer variant uses the drawer `--ink-soft`. | afterglow.css:65; theset.css:105; afterglow-panels.css (per-panel `--ink-soft` already set) | S | F |
| F15 | L | layout | **Loading to ready jumps.** "Tuning in" shows with no player frame reserved, then the whole layout appears. Afterglow's 150px display h1 dwarfs The Set's centred plate (`*-loading`). | App.tsx loading branch: render `PlayerStage` with the idle frame (no image yet) plus `Message` in the title slot, so the frame is reserved. states.css: `.message h1` in the loading state `font-size: clamp(2.6rem, 6vw, 4.5rem)` for Afterglow (currently uncapped). | App.tsx:151–153; states.css | S | C |

**Not reported (deliberate project choices):**
- The Set's grille and dial stripes.
- The lamp glow.
- Instrument Serif dedications.
- The "Now playing" label.
- Underline inputs.
- The phone drawer scrolling the player to the top (Drawer.tsx:42, an M5 decision).
- The 320×200 player (known exception).

**Coverage:**

| Domain | Status | Evidence |
|---|---|---|
| Accessibility | Reviewed | Live regions (SongIndicator.tsx:42, RequestFeed.tsx:56–58, Player.tsx:48), focus rules (afterglow.css:43,85; theset.css:45,94), target sizes (layout.css:30,76,152), input font ≥16px (no iOS zoom), F1, F2 |
| Layout | Reviewed | `metrics.json` boxes for 80 shots; F3, F4, F6, F7 |
| Writing | Reviewed | Messages (App.tsx:150–157), drawer naming F10; error copy names a recovery (pass) |
| Typography | Reviewed | F1, F10, F13; title scale layout.css:58–61,120–123 |
| Colors | Reviewed | wash.ts maths, panels, F5, F8; AA darkening of the wash verified in source (`AA = 4.6`) |
| UI polish | Reviewed | F11, F14, idle states F4 |
| Motion | Reviewed | Reduced-motion blocks afterglow.css:170–173, theset.css:176–178; F2, F11, F12 |

## Work packages

**Pre-step (chief, before dispatch, about 15 min).** This is so packages never touch the same lines:

1. Create empty `station/src/listener/themes/states.css` and `themes/motion.css`. Import them in `src/main.tsx` after `theset.css` (states, then motion).
2. Commit a shared harness `station/test/e2e/m6-matrix.mjs`, ported from the scratch `audit.cjs`. It should follow `layout.e2e.mjs`: fresh DB, real owner JWT instead of mocks, seeded songs. It exports `capture(page, plan)` and the invariant checks below. Each package adds its own `test/e2e/m6-<pkg>.e2e.mjs` using it.

**Shared invariants.** Every package's done check runs these over its screenshot set:

- **G1:** `document.documentElement.scrollWidth === innerWidth` at 320×568, 375×667 and 390×844, in every state captured.
- **G2:** `.player-host` height ≥ 200, and `|w/h − 16/9| < 0.02` whenever width ≥ 356.
- **G3:** before Play, `.play` bottom ≤ `innerHeight` at 320×568, 390×844 and 1280×800, in both looks and both layouts.
- **G4:** the existing e2e scripts still pass: `layout`, `settings`, `afterglow`, `theset`, `stacked`, `indicator`, `moderation`, `request`.
- **G5:** no rendered text pair < 4.5:1. Compute it from `getComputedStyle` color/background for the elements the package changed.

**File ownership.** Line ranges are given where two packages share a file. Ranges are not adjacent, so merges are clean.

### A. Afterglow wash and page frame

- **Intent:** every song gives a rich, non-muddy wash, and the whole viewport, not just the shell, wears it.
- **Fixes:** F5.
- **Files:** `src/listener/wash.ts`, `src/listener/useWash.ts`, `test/wash.test.ts`, `themes/afterglow.css` lines 29 and 172 only, `App.tsx` lines 102 and 176–179 only.
- **Done check:**
  - Unit tests in `wash.test.ts`:
    - Pure yellow `#F2D21B`, orange `#F08A00` and olive-prone `#B5A642` swatches give `hot` with OKLCH hue in 40°–65° and C ≥ 0.10.
    - White contrast ≥ 4.6 for all three outputs on 200 random swatches.
    - A grey swatch returns null.
  - Playwright: Afterglow desk + phone `idle` and `playing` for 3 seeded songs with yellow, teal and red covers.
  - Assert `getComputedStyle(document.documentElement).backgroundColor` equals the resolved `--wash-deep`, and the 24px frame pixel (x=10, y=400) matches the wash, not `rgb(61, 11, 92)`.

### B. Composition and first-screen fit

- **Intent:** the song is on the first screen in every layout, and Settings never pushes Play away. Stacked desk uses its width.
- **Fixes:** F3, F6, and F12's layout lines.
- **Files:** `themes/layout.css` (all except lines 78–116), `SettingsMenu.tsx`, `LookSwitch.tsx`, `LayoutSwitch.tsx`, `PanelSwitch.tsx`.
- **Done check:**
  - Shots: `{afterglow, theset} × {side, stacked} × {1280×800, 390×844, 320×568} × {idle, settings}`, plus `side-desk-drawer`.
  - Assert G3 also holds with Settings open.
  - Stacked 1280×800 idle: `.titles` top ≤ 640, and `.play` and `.titles` share a row (`|play.y − titles.y| < 60`).
  - At 320×568 the settings panel height ≤ 90 with three `select`s, each ≥ 44px tall, and all three settings still switch look/layout/panel (`settings.e2e.mjs` passes).
  - Drawer open/close at 1280: `.shell` left edge moves ≤ 1px.

### C. First screen and honest states

- **Intent:** before Play the screen shows what's on air, and every state marker tells the truth.
- **Fixes:** F2 (markup), F4, F15.
- **Files:** `App.tsx` (lines 26–90 and 132–175, plus the header block 180–186), `themes/states.css`, `PlayerStage.tsx`.
- **Done check:**
  - Shots: both looks × both layouts × 320/390/1280 `idle`, plus `loading`/`error`/`offair` desk + phone.
  - Assert:
    - Idle `.player-host img.idle-art` is loaded (`naturalWidth > 0`).
    - At 320×568 Side, the `.titles` bottom ≤ 568.
    - The `.song-indicator.idle` text is "Press Play to tune in".
    - After Play there is no `.idle-art` and the YouTube iframe is in `.player-host`.
    - In `error`/`offair`/`loading` there is no `.on-air i` and the pill text is "Off air".
    - In loading, `.player-stage` exists and its box equals the ready-state box within 2px (no jump).

### D. Drawer, feed and owner moderation

- **Intent:** the drawer reads as one titled place. Every request shows in full. The owner sees what needs a decision first.
- **Fixes:** F1 (layout.css part), F9, F10.
- **Files:** `Drawer.tsx`, `RequestFeed.tsx`, `RequestBox.tsx`, `RequestSettings.tsx`, `OwnerPanel.tsx`, `App.tsx` lines 117–131 only, `themes/layout.css` lines 78–116 only.
- **Done check:**
  - Shots: both looks × `side-desk-drawer`, `side-phone-drawer`, `side-small-drawer`, `*-owner` (real owner session), and stacked desk full page.
  - Feed seeded with a 30-character name and a 100-character title.
  - Assert:
    - `.feed-name` and `.feed-title` have `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight`, and their text equals the seeded values (nothing clipped).
    - The listener drawer has exactly one h2 at the top, with text equal to the tab label.
    - Owner: the first `.feed-row` has status `waiting` and sits before `.request-box` in DOM order.
    - Gap between `.drawer-head` bottom and the next heading ≥ 20px.

### E. Motion and interaction states

- **Intent:** pointer users feel every control. The drawer arrives instead of appearing. Reduced motion keeps every state change.
- **Fixes:** F11, F12 (motion).
- **Files:** `themes/motion.css` only.
- **Done check:**
  - Playwright at 1280×800, both looks:
    - Hover `.btn`, `.drawer-tab` and `.seg`: computed `background-color` or `box-shadow` differs from rest.
    - `mouse.down()` on `.btn`: computed transform matrix scale is 0.97.
    - Open the drawer: at 100ms the `.drawer` transform is not `none`; at 400ms it is `none`.
  - With `reducedMotion: 'reduce'`: transforms are `none` at 0ms, and there is no transition on `.drawer`.
  - Phone emulation (`hasTouch`, `isMobile`): no `:hover` rule applies after a tap.
  - Shots: rest / hover / pressed for `.btn` and the drawer mid-open in each look.

### F. Look finish and type

- **Intent:** each look's details are as deliberate as its big moves, with nothing yellow unless chosen, nothing tiny and nothing muddy.
- **Fixes:** F1 (look files), F2 (delete the pulse), F7, F8, F13, F14.
- **Files:**
  - `themes/afterglow.css` (all except lines 29 and 172)
  - `themes/theset.css`
  - `themes/afterglow-panels.css`
- **Done check:**
  - Shots: all 5 Afterglow panels at desk with the drawer open and closed, plus The Set desk and phone drawer.
  - Assert:
    - For each panel, `.titles` `border-left-color` ≠ `rgb(255, 230, 0)` unless panel is `yellow`.
    - In Afterglow side desk, `.titles` height ≤ 160 and its bottom is within 2px of `.player-stage` bottom.
    - `.chip` computed font-size ≥ 13px.
    - `.on-air i` `animation-name` is `none` in both looks.
    - Disabled `.btn` text contrast ≥ 4.5 against the drawer bg.
    - G5 on every chip and button.

## Needs owner input

None. Every fix refines the existing looks and stays within the recorded taste notes (no pastel, no yellow default, honest signals).

## Not checked

- **Real owner session:** owner views were API-mocked. Package D's done check uses a real JWT.
- **Real phones and iOS Safari:** Chromium emulation only, no touch gestures synthesized.
- **Screen reader pass:** NVDA/VoiceOver not run. Live regions were checked in source only.
- **200% zoom and text-only zoom.**
- **Landscape phones:** M5 documents a known exception.
- **Actual playback colours across many real covers:** only the 2 seeded songs' washes were seen (teal, olive).
- **Focus-ring overlap:** not re-measured this run. It was measured in M5 and source rules are unchanged.
