---
name: TTunes station
description: Two listener-selectable looks (Afterglow, The Set) over one shared layout model (Side drawer, Stacked)
looks:
  afterglow:
    colors:
      wash-hot: "#C93C00"   # fallback; set per song from the thumbnail (wash.ts), AA vs white
      wash-mid: "#C2185B"
      wash-deep: "#3D0B5C"   # fallback only
      page: "#3D0B5C"        # fallback only; the page follows the per-song deep (see the wash note below)
      on-wash: "#FFFFFF"
      panel-yellow: "#FFE600"
      ink: "#1A0630"
      ink-soft: "#4A2F5F"
      ok: "#0B5D2A"
      bad: "#A8001E"
      panel-black: "#101013"
    typography:
      display: { family: Anton, use: wordmark, titles, drawer headings }
      body: { family: Archivo, weights: [500, 600, 700, 800] }
      dedication: { family: Instrument Serif, style: italic }
      label: { size: 0.8rem, weight: 800, tracking: 0.1em, case: upper }
    rounded: { bezel: 0, frame: 0, tab: 10px, buttons: pill, on-air: 3px }
    components:
      play: 112px white disc (96px under 1000px), wash-hot triangle
      buttons: white pills on the wash; flat ink blocks in the drawer
      inputs: underline only, 4px ink rule, radius 0
      panel: Dark tinted (default) | Neutral black | Frosted | Cream | Yellow
  theset:
    colors:
      table: "#2A1A12"
      red: "#A3171F"
      red-dark: "#6E0D13"
      red-hi: "#C93038"
      button: "#C40E1A"
      brass: "#E8B437"
      brass-dark: "#9C6F0E"
      gold: "#FFD15C"
      ink: "#1D0F08"
      ink-soft: "#5A3A2A"
      paper: "#FFF6D8"
      slip: "#FFFDF2"
    typography:
      brand: { family: Bungee Shade, use: wordmark }
      display: { family: Bungee, use: labels, chips, Play }
      body: { family: Barlow Condensed, size: 1.15rem, weights: [500, 600, 700] }
      dedication: { family: Instrument Serif, style: italic }
    rounded: { shell: "46px 46px 22px 22px", bezel: 18px, frame: 8px, tab: 12px, button: 8px, dial: 14px, grille: 16px }
    components:
      play: brass knob, radial gold gradient, 5px dark rim, presses down 3px
      titles: speaker grille (repeating stripes) with a dark "on air" plate
      up-next: tuning dial (brass gradient, tick strip)
      drawer: paper; feed rows are slightly rotated slips; chips are rubber stamps
---

# Design

> Scan of the incumbent code (`src/listener/themes/*.css`, `index.html`), written in a delegated M6 audit run. The `.impeccable/design.json` sidecar was not generated. Refinement work keeps everything here; M6 elevates it, it does not replace it.

## Overview

A personal radio station. One page: header (wordmark, LIVE pill, Settings), the YouTube player, Play, now playing, up next, and requests. Two looks share identical markup and layout; only palette, type and finish differ.

- **Afterglow** (default): the page is lit by the current song. A radial wash (hot top-right, mid, deep bottom-left) is taken from the song's thumbnail and crossfades over 1.4s when the song changes. Anton display type, white pills, a hard-edged player frame. Requests live on a coloured panel (Dark tinted by default; Neutral black, Frosted, Cream, Yellow).
- **The Set**: a red bakelite tabletop radio on a dark wood table. The player sits in a brass bezel; now playing is a speaker grille with a dark plate; up next is a tuning dial; Play is a brass knob; the drawer is paper and requests arrive as slips with rubber-stamp chips.

Layouts (`html[data-layout]`): **Side** has a two-column desktop with a fixed right-edge drawer tab, and one column in DOM order on phones. **Stacked** is a single column (max 960px) with requests in page flow. `html[data-look|layout|panel]` is set before first paint from `localStorage` (`ttunes.look`, `ttunes.layout`, `ttunes.panel`).

## Colors

- Afterglow text on the wash is always white. `wash.ts` darkens extracted colours until white reaches 4.6:1. The drawer palette is per panel; the panel variables are scoped to `.drawer` and `.drawer-tab`; `--accent-on-wash` (the stripe, notice and up-next bar on the page) lives on `.shell` per panel.
- Afterglow wash, per song (wash.ts): `hot` is the cover colour (yellows 70-120 degrees turn burnt orange, yellow-greens 120-135 turn green, so nothing lands on olive); `mid` is its hue moved about 75 degrees toward magenta (greens go toward blue), and both are darkened to 4.85:1, so the blend between them stays above 4.5:1, `mid` holding chroma 0.16 (or the most the screen allows) at its final lightness. `deep` keeps the cover hue at the darkest OKLCH lightness in 0.26-0.34 that reaches chroma 0.08 (up to 0.12); cyan and teal hues cannot get that much chroma in sRGB, so they land near 0.05 at L 0.34. The html background and the 24px frame wear `deep`, so there is no fixed purple except as the fallback. Gradients interpolate in OKLCH.
- The Set: white or gold on red and dark; dark brown ink on brass and paper. Status uses `--ok` #0B5D2A and `--bad` #A8001E in both looks.
- No pastel or low-contrast surfaces (owner taste). The yellow panel exists but is not the default.

## Typography

| Role | Afterglow | The Set |
|---|---|---|
| Wordmark | Anton | Bungee Shade, gold, 2.6rem, hard 3px shadow |
| Song title (h1) | Anton, sized by length: 2.6 / 2.2 / 1.8 / 1.4rem (desktop), 2.1 / 1.8 / 1.5 / 1.25rem (<1000px) | Barlow Condensed 700, same scale |
| Labels | Archivo 800, 0.8rem, uppercase, 0.1em tracking | Bungee 0.8rem, uppercase |
| Body | Archivo 500–800 | Barlow Condensed 500, 1.15rem |
| Dedications | Instrument Serif italic | Instrument Serif italic |

Fonts load from Google Fonts with `display=swap`. `.song-indicator .clock` and `.feed-len` use tabular figures.

## Layout

- Player: always 16:9 with `min-height: 200px`. Desktop width is `min(100%, max(384px, (100dvh − 236px) × 16/9 + 28px))`. Phones get a full-bleed band. At 320px wide the 200px floor wins, giving 320×200 (1.6:1), a known exception.
- Side desktop grid: `minmax(0,1fr) 340px` by rows `auto 1fr auto`. Player in column 1 spanning rows 1–2, Play at the top of column 2, titles below it, up next full width. The drawer is fixed at 520px on the right. With the drawer open, the shell collapses to one column and keeps its padding, so the player's left edge does not move.
- Side phone (<1000px) order: player, Play, request bar, drawer, tip, titles, up next.
- Stacked: player, Play, titles, up next, tip, requests. From 1000px wide, Play sits beside the titles under the player, and the player width uses `100dvh − 372px` (140px less with Settings open) so both fit the first screen.
- Padding is `--pad`: 30px desktop, 14px phone. Gaps are 24px desktop, 16px phone.

## Elevation & Depth

- Afterglow is flat: a white 4px frame on the player and a drawer shadow of `-20px 0 50px rgba(0,0,0,.4)`.
- The Set uses physical depth: inset highlights and lowlights on the shell (`inset 0 -10px 0 red-dark`, `inset 0 6px 0 red-hi`), solid offset shadows (no blur) on the knob and slips, and a glow on the LIVE lamp.

## Shapes

- Afterglow: square player, underline inputs, pill buttons, 10px drawer tab.
- The Set: a 46/22px rounded radio body, an 18px brass bezel, 8px buttons, a circular knob, and slips rotated −0.8° and 0.7°.

## Components

- **Header**: wordmark, LIVE pill (static dot; The Set keeps its lamp glow), Settings button (gear-only below 480px) that opens an in-flow panel with Look, Layout and Panel choices: segmented buttons, or at ≤480px one full-bleed strip of selects (16px text, air before each caret).
- **Player stage**: bezel, frame and the YouTube host. After Play, the song indicator appears under it: the real player state marker (On air / Paused / Buffering / Between songs / Waiting), a progress bar and a clock. Before Play, and in loading, error and off-air, the same band is never empty: "Press Play to tune in" / "Tuning in" / "No signal" / "Off air". Loading shows the frame everywhere; error and off-air only on Side (Stacked keeps the recovery button above the fold).
- **Play**: one large round button, hidden once pressed.
- **Titles**: a "Now playing" label above the h1.
- **Up next**: a label, then the next title with a left rule.
- **Request bar/drawer**: the tab or bar label is "Request a song"; the drawer has one h2. For a listener it is the same text as the tab ("Request a song", or "Requests" when requests are off) and the form has no heading of its own; the owner's is "Queue & requests". Tabs for the owner are Requests / Add song / Owner tools. For the owner, Requests holds the waiting count and mode cards, then the feed with waiting requests first, a decided one keeping its place while the list is open (full names and titles, no truncation, no list cap on phones), then the request form under its own "Request a song" heading. A listener sees the form, then the feed with its mode chip.
- **Buttons**: a 3px transparent border on every `.btn` keeps size constant. Disabled = dashed outline, soft ink, not-allowed cursor (enabled ghosts are solid), so waiting reads differently from available.
- **Request feed rows**: the name wraps (never an ellipsis) and the status chip sits under it at every width.
- **Hint bubble**: "Got a song? Request it here." with a 44px close button.
- **Messages**: Finding out what's on air. (loading; "Tuning in" is the band) / Can't reach the station / Off air, using the display h1, body text and an optional action.

## Do's and Don'ts

- Do keep the player visible, unmodified, 16:9 and at least 200px tall. Never cover it.
- Do keep Play on the first screen at 320×568 and up.
- Do keep every state marker tied to real player state. No fake audio-reactive motion.
- Do keep text at 4.5:1 or better and focus rings outside the text they belong to.
- Don't introduce pastel or low-contrast surfaces, or default shadcn/Tailwind styling.
- Don't let one look's materials leak into the other. Afterglow has no skeuomorphism; The Set has no flat pills.
