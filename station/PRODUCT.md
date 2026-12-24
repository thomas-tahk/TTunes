# Product

<!-- impeccable:product-schema 1 -->

> Written in a delegated M6 audit run with no interview. Every fact is taken from `docs/chief/vision.md`, `station/README.md` and `docs/questions/M4.md` / `M5.md`; lines marked *(inferred)* are the auditor's reading of that evidence and need the owner's confirmation.

## Platform

web

## Users

- **Listeners**: anyone with the link. They open the page, press Play once (browsers block autoplay), and hear the same song at the same moment as everyone else. Often on a phone, often at work on a desktop. They may request one song with their name and an optional dedication.
- **The owner** (one person, signed in with GitHub): curates the library, adds songs by YouTube link or search, skips, reorders, trashes, moderates requests and sets requests to Open / Approve first / Off. He uses the same page as listeners, with the owner tools in the request drawer.
- **Portfolio visitors** *(inferred)*: people arriving from his portfolio site who judge the craft in the first few seconds.

## Product Purpose

A personal radio station on a public URL. It plays his library by itself, from any browser, on one shared schedule (no server streams audio; every player seeks to the current offset). Listeners can request songs that play without him lifting a finger. Success: someone opens the link, presses Play and is listening within seconds; a request they make plays to everyone.

## Positioning

One shared live stream, not a playlist page: everyone hears the same moment, and listener dedications appear in a public feed. The station never stops (requests, then his queue, then a shuffle of the library).

## Operating Context

- Public page, no listener accounts. Settings (look, layout, Afterglow panel) live in `localStorage`.
- Playback runs only through YouTube's embedded IFrame player.
- On phones playback usually stops when the screen locks; desktop background tabs keep playing.
- YouTube may play ads; out of the product's control.

## Capabilities and Constraints

- **YouTube ToS:** the player stays visible and unmodified, at least 200px tall, 16:9. No hidden, audio-only or covered player.
- Play is on the first screen at every supported size (320×568 up to desktop).
- No fake audio-reactive visualizer (the page cannot read the audio).
- Requests: one queued per listener; non-Music requests wait for approval; owner can deny with one tap; modes Open / Approve first / Off.
- Owner damage control: sign out everywhere, trash with undo, daily export, activity log.
- Listener search uses strict SafeSearch; age-restricted songs are refused or skipped.

## Brand Commitments

- Name: **TTunes**.
- Two listener-selectable looks are part of the product: **Afterglow** and **The Set** (see DESIGN.md). Two layouts: **Side** (drawer) and **Stacked**.
- Owner taste (docs/questions/M4.md, M5.md): dislikes pale/pastel low-contrast looks and generic shadcn/Tailwind defaults; disliked the yellow Afterglow panel as default; wants Afterglow's title/video balance to match The Set's; focus outlines must never cover labels.

## Evidence on Hand

- The live station and its seeded songs; the public request feed (real listener names and dedications only).
- No testimonials, listener counts or play statistics exist; do not fabricate them.

## Product Principles

1. Tune in first: Play and the live player win every first screen.
2. Everyone hears the same moment: never imply per-listener control.
3. Requests are social: names and dedications are content, not metadata.
4. The owner runs the station from the same page, without a separate admin app.
5. Honest signals only: every state marker reflects real player state.

## Accessibility & Inclusion

WCAG 2.2 AA: text contrast at least 4.5:1, no horizontal scroll at 320px, visible focus rings that never cover neighbouring text, `prefers-reduced-motion` honored.
