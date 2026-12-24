# Chief state
Vision: docs/chief/vision.md (hosted shared station; Mac app = Part 1, done)
Phase: Build — M6 frontend glowup (branch m6-glowup, off main = M5). PAUSED 2026-12-19: he moved to the Claude app.
Live: https://t-tunes-navy.vercel.app (main = M5, untouched)
His ask (2026-12-10): frontend glowup; he reviews end-user experience at the PR and merges. Updates: short, plain, one-line progress map after each merge.
Merged into m6-glowup: F #60, A #55, C #57, E #59, B #56 (+ chief fixes: phone settings strip, drawer-open edge).
Left: D #58 request drawer — branch m6-d-drawer, round 3 half done (399b6a9 WIP, unreviewed). Builder rounds used up → chief finishes it himself. To-do list for D:
  1. feed rows clipped at 320 → drop .feed-list max-height ≤480px + e2e assert no row clipped
  2. listener sees "Request a song" twice → form h3 owner-only; listener section aria-labelledby="drawer-h"; Off mode drop duplicate "Requests" h3
  3. owner "Requests" tab + same heading → drop heading, keep waiting badge
  4. ~60px gap under owner tabs → close it
  5. owner tabs wrap at 320 Afterglow → fit one row ≤360px + e2e assert
  6. Afterglow form label spacing; label margin 20px must live in afterglow.css/theset.css (layout.css override loses on specificity), same for h3 margin-bottom
  7. theset.e2e:172 expects "Queue & requests" → update; settings.e2e chip checks >=1 → ===1
  8. cream ghost test → drive a real "Add to queue" card (YouTube stubbed like addlink)
  9. DESIGN.md:113 drawer heading/order; package.json "e2e:m6-drawer"
Then: merge D → full e2e suite (10-min cap per run) → qa done-gate phone+desktop → whole-diff reviews (code-reviewer, thermo-nuclear, codex review --base main) → docs/milestones/M6.md + docs/questions/M6.md → PR "👉 You: try the glow-up and merge" with Vercel preview, label needs-you, squash merge.
Waiting on him: nothing
Open questions: docs/questions/M6.md
Updated: 2026-12-19
