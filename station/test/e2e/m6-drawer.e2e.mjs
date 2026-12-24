// Done check for M6 package D (#58): the drawer is one titled place, requests show in full, the owner sees waiting requests first.
// Run from station/ with a FRESH local database (see README "Tests"):
//   DATABASE_URL=postgres://ttunes:ttunes@localhost:55432/<name> SHOTS_DIR=<dir/> node test/e2e/m6-drawer.e2e.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { SignJWT } from "jose";
import pg from "pg";
import { chromium } from "playwright";
import { freePort, startDevServer } from "./devServer.mjs";
import { openDrawer } from "./drawer.mjs";

const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}/`;
const DB_URL = process.env.DATABASE_URL;
const SHOTS = process.env.SHOTS_DIR ?? new URL("./screens/", import.meta.url).pathname;
const check = (ok, msg) => { if (!ok) throw new Error(`E2E FAIL: ${msg}`); console.log(`ok  ${msg}`); };
if (!DB_URL || !/^postgres:\/\/[^/]*(localhost|127\.0\.0\.1)/.test(DB_URL) || /ttunes_station$/.test(DB_URL)) {
  throw new Error("set DATABASE_URL to a fresh local database (not the shared ttunes_station)");
}
const NAME = "Jonathan Featherstonehaugh-Smy"; // 30 characters, the longest a name can be
const TITLE = "A Very Long Song Title for Long Evenings by the Sea (Remastered Deluxe Anniversary Edition) 1999 Liv"; // 100 characters
check(NAME.length === 30 && TITLE.length === 100, "seeded name is 30 characters and title is 100");
// A local YouTube stub so the owner can look a link up and get a real song card.
const youtubeStub = createServer((req, res) => {
  const ids = (new URL(req.url, "http://x").searchParams.get("id") ?? "").split(",");
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ items: ids.filter((id) => id === "stubVid0001").map((id) => ({ id, snippet: { title: "Stub Song", categoryId: "10", channelTitle: "Chan" }, contentDetails: { duration: "PT3M" }, status: { embeddable: true } })) }));
});
await new Promise((r) => youtubeStub.listen(0, "127.0.0.1", r));
const env = { ...process.env, DATABASE_URL: DB_URL, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123", YOUTUBE_API_KEY: "stub", YOUTUBE_API_BASE_URL: `http://127.0.0.1:${youtubeStub.address().port}/youtube/v3` };
await new Promise((ok, bad) => spawn("npm", ["run", "db:migrate"], { env, stdio: "ignore" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("migrate failed")))));
const db = new pg.Pool({ connectionString: DB_URL });
await db.query("truncate queue, station_state, play_history, activity_log, songs, requests, request_attempts cascade");
await db.query("update settings set value = 'open' where key = 'request_mode'");
await db.query("insert into songs (video_id, title, duration_sec) values ('seedSong001','Sunrise',300),('seedSong002','Golden Hour',300)");
// The waiting request is OLDER than the long queued one, so a plain newest-first feed would put it second.
await db.query("insert into requests (video_id, title, duration_sec, name, status, listener_id, created_at) values ('waitVid0001','Needs A Decision',900,'Wanda','waiting','l1', now() - interval '10 minutes')");
await db.query("insert into requests (video_id, title, duration_sec, name, status, listener_id, queued_at, created_at) values ('longVid0001',$1,200,$2,'queued','l2', now(), now() - interval '1 minute')", [TITLE, NAME]);

const server = await startDevServer(PORT, env);
const browser = await chromium.launch();
const { rows: [{ session_version: ver }] } = await db.query("select session_version from auth_state where id = 1");
const ownerToken = await new SignJWT({ ver }).setProtectedHeader({ alg: "HS256" }).setSubject("10647431").setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(env.SESSION_SECRET));
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const errors = [];

const open = async ({ look, layout, w, h, owner, panel }) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  if (owner) await ctx.addCookies([{ name: "ttunes_session", value: ownerToken, url: BASE, httpOnly: true }]);
  await ctx.addInitScript(([l, k]) => { localStorage.setItem("ttunes.look", l); localStorage.setItem("ttunes.layout", k); }, [look, layout]);
  if (panel) await ctx.addInitScript((p) => localStorage.setItem("ttunes.panel", p), panel);
  await ctx.route("https://i.ytimg.com/**", (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(BASE);
  await page.getByTestId("now-title").waitFor();
  if (layout === "side") await openDrawer(page, owner ? "Requests" : undefined);
  await page.getByTestId("feed-row").first().waitFor();
  await page.waitForTimeout(500);
  return page;
};

/** Nothing clipped: the elements fit their own box and carry the full seeded text. Returns the problems. */
const clipped = (page) => page.evaluate(([name, title]) => {
  const fit = (sel, text) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text.slice(0, 12)));
    if (!el) return `${sel}: not found`;
    const own = sel === ".feed-title" ? el.firstChild.textContent.trim() : el.textContent;
    if (own !== text) return `${sel}: text "${own}" != seeded`;
    return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight ? "" : `${sel}: clipped (${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight})`;
  };
  return [fit(".feed-name", name), fit(".feed-title", title)].filter(Boolean);
}, [NAME, TITLE]);

/** Nothing cut off: every feed row ends inside the list, and the list needs no scrolling. */
const rowsFit = (page) => page.evaluate(() => {
  const el = document.querySelector(".feed-list");
  const list = el.getBoundingClientRect();
  const out = [...document.querySelectorAll(".feed-row")].filter((r) => r.getBoundingClientRect().bottom > list.bottom + 0.5).length;
  return { out, scrolls: el.scrollHeight > el.clientHeight + 1 };
});

try {
  mkdirSync(SHOTS, { recursive: true });
  const sizes = [["desk", 1280, 800], ["phone", 390, 844], ["small", 320, 568]];
  for (const look of ["afterglow", "theset"]) {
    for (const [tag, w, h] of sizes) {
      const label = `${look} side ${tag} @${w}`;
      const page = await open({ look, layout: "side", w, h });
      const heads = await page.locator("#drawer h2").allTextContents();
      const tabLabel = (await page.locator(".drawer-tab").textContent()).trim();
      check(heads.length === 1 && heads[0].trim() === tabLabel, `${label}: listener drawer has exactly one h2, "${heads[0]?.trim()}", equal to the tab label "${tabLabel}" (${heads.length} h2)`);
      check((await page.locator(".request-box").getAttribute("aria-labelledby")) === "drawer-h", `${label}: the form is named by the drawer heading`);
      check((await page.locator(".request-box h3").count()) === 0, `${label}: listener form has no second "Request a song" heading`);
      if (w === 320) { const f = await rowsFit(page); check(f.out === 0 && !f.scrolls, `${label}: every feed row is inside the list (${f.out} cut off, scrolls ${f.scrolls})`); }
      const bad = await clipped(page);
      check(bad.length === 0, `${label}: feed name and title are in full, nothing clipped ${bad.join("; ")}`);
      // Drawer head bottom to the next heading (the feed's h3 when the request box has none) and to the first label.
      const gap = await page.evaluate(() => {
        const head = document.querySelector(".drawer-head").getBoundingClientRect();
        const next = [...document.querySelectorAll("#drawer h2, #drawer h3, #drawer label")].filter((e) => !e.closest(".drawer-head") && e.offsetParent).map((e) => e.getBoundingClientRect().top - head.bottom).filter((d) => d >= 0);
        return Math.min(...next);
      });
      const labelMargin = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#drawer label")).marginTop));
      check(labelMargin >= 20, `${label}: drawer labels have a computed top margin of ${labelMargin}px (>= 20)`);
      check(gap >= 20, `${label}: drawer head to the next heading or label is ${Math.round(gap)}px (>= 20)`);
      check(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), `${label}: no horizontal scroll`);
      await page.screenshot({ path: `${SHOTS}${look}-side-${tag}-drawer.png`, fullPage: true });
      await page.context().close();
    }
    for (const [tag, w, h] of sizes) {
      const owner = await open({ look, layout: "side", w, h, owner: true });
      const order = await owner.evaluate(() => {
        const row = document.querySelector(".feed-row"); const box = document.querySelector(".request-box");
        return { waiting: !!row.querySelector(".status-waiting"), before: !!(row.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING), h2: document.querySelector("#drawer h2").textContent.trim(), feedHead: document.querySelectorAll(".feed-head, [data-testid=mode-chip]").length, boxHead: document.querySelector(".request-box h3")?.textContent };
      });
      const who = `${look} owner ${tag} @${w}`;
      check(order.waiting, `${who}: first .feed-row is waiting`);
      check(order.before, `${who}: first .feed-row comes before .request-box in DOM order`);
      check(order.h2 === "Queue & requests", `${who}: drawer heading stays "Queue & requests"`);
      check(order.feedHead === 0, `${who}: no feed heading or Open chip for the owner`);
      const visible = await owner.locator("#drawer").getByText("Requests", { exact: true }).evaluateAll((els) => els.filter((e) => !e.closest(".drawer-tabs") && !e.classList.contains("sr-only")).length);
      check(visible === 0, `${who}: the tab's "Requests" is not repeated as a visible heading`);
      const tabGap = await owner.evaluate(() => document.querySelector("[data-testid=waiting-badge]").getBoundingClientRect().top - document.querySelector(".drawer-tabs").getBoundingClientRect().bottom);
      check(tabGap >= 12 && tabGap <= 40, `${who}: tabs to the waiting count is ${Math.round(tabGap)}px (12-40)`);
      check(order.boxHead === "Request a song", `${who}: request form has its own "Request a song" heading`);
      if (w === 320) {
        const f = await rowsFit(owner);
        check(f.out === 0 && !f.scrolls, `${who}: every feed row is inside the list (${f.out} cut off, scrolls ${f.scrolls})`);
        const tops = await owner.locator(".drawer-tab-btn").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
        check(tops.length === 3 && new Set(tops).size === 1, `${who}: all three tabs share one row (tops ${tops})`);
        const acts = await owner.locator(".feed-row").first().locator(".mod-actions button").evaluateAll((els) => els.map((e) => e.offsetTop));
        check(acts.length === 3 && new Set(acts).size === 1, `${who}: Approve, Deny and Remove share one row (tops ${acts})`);
        for (const width of [341, 344, 360]) {
          await owner.setViewportSize({ width, height: h });
          const row = await owner.locator(".feed-row").first().locator(".mod-actions button").evaluateAll((els) => els.map((e) => e.offsetTop));
          check(new Set(row).size === 1, `${who}: the three decisions still share one row at ${width}px (tops ${row})`);
        }
        await owner.setViewportSize({ width: w, height: h });
      }
      const ownerBad = await clipped(owner);
      check(ownerBad.length === 0, `${who}: feed name and title not clipped ${ownerBad.join("; ")}`);
      await owner.screenshot({ path: `${SHOTS}${look}-owner-${tag}-drawer.png`, fullPage: true });
      await owner.context().close();
    }

    const stacked = await open({ look, layout: "stacked", w: 1280, h: 800 });
    const stackedBad = await clipped(stacked);
    check(stackedBad.length === 0, `${look} stacked desk: feed name and title not clipped ${stackedBad.join("; ")}`);
    await stacked.screenshot({ path: `${SHOTS}${look}-stacked-desk.png`, fullPage: true });
    await stacked.context().close();
  }
  // Cream panel: the song card's ghost button (Add to queue) is readable at rest, on a real card the owner opens from a pasted link.
  {
    const page = await open({ look: "afterglow", layout: "side", w: 1280, h: 800, owner: true, panel: "cream" });
    await page.getByRole("tab", { name: "Add song", exact: true }).click();
    await page.getByLabel("YouTube link").fill("https://youtu.be/stubVid0001");
    await page.getByRole("button", { name: "Look up" }).click();
    await page.getByTestId("preview").waitFor();
    const ghost = page.getByTestId("preview").getByRole("button", { name: "Add to queue" });
    await ghost.waitFor();
    const ratio = await ghost.evaluate((btn) => {
      const lum = (c) => { const scale = c.startsWith("color(") ? 255 : 1; const [r, g, b] = c.match(/[\d.]+/g).map(Number).slice(0, 3).map((v) => v * scale).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const fg = getComputedStyle(btn).color, bg = getComputedStyle(btn.closest(".song-card-body")).backgroundColor;
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return { fg, bg, ratio: (hi + 0.05) / (lo + 0.05) };
    });
    check(ratio.ratio >= 4.5, `cream panel: real song card "Add to queue" ${ratio.fg} on ${ratio.bg} is ${ratio.ratio.toFixed(2)}:1 (>= 4.5)`);
    await page.screenshot({ path: `${SHOTS}afterglow-cream-song-card.png` });
    await page.context().close();
  }
  // Deciding one of several waiting requests, above a long history: the next one to decide stays on screen.
  await db.query("insert into requests (video_id, title, duration_sec, name, status, listener_id, created_at) select 'moreWait0' || lpad(g::text, 2, '0'), 'Waiting ' || g, 900, 'Waiter ' || g, 'waiting', 'w' || g, now() - interval '20 minutes' from generate_series(1, 12) g");
  await db.query("insert into requests (video_id, title, duration_sec, name, status, listener_id) select 'playedVid' || g, 'Old ' || g, 200, 'Past ' || g, 'played', 'p' || g from generate_series(10, 24) g");
  for (const look of ["afterglow", "theset"]) for (const [w, h] of [[390, 844], [1280, 800]]) {
    const page = await open({ look, layout: "side", w, h, owner: true });
    const names = await page.locator(".feed-name").allTextContents();
    const rowOf = (name) => page.locator(".feed-row").filter({ has: page.getByText(name, { exact: true }) });
    await rowOf(names[0]).getByRole("button", { name: /^Approve/ }).click();
    await rowOf(names[0]).locator(".status-waiting").waitFor({ state: "detached" });
    await page.waitForTimeout(400);
    const next = await rowOf(names[1]).getByRole("button", { name: /^Approve/ }).boundingBox();
    check(next.y >= 0 && next.y + next.height <= h, `${look} @${w}: after approving, the next request's Approve is on screen (y ${Math.round(next.y)} of ${h})`);
    check((await page.evaluate(() => document.activeElement.querySelector(".feed-name")?.textContent)) === names[0], `${look} @${w}: focus stays on the approved row`);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await openDrawer(page, "Requests");
    const top = await page.getByTestId("feed-row").first().locator(".chip").textContent();
    check(top === "Waiting for approval", `${look} @${w}: reopened, the list starts with a waiting request (${top})`);
    await rowOf(names[1]).getByRole("button", { name: /^Approve/ }).click();
    await rowOf(names[1]).locator(".status-waiting").waitFor({ state: "detached" });
    await openDrawer(page, "Add song");
    await openDrawer(page, "Requests");
    const back = await page.getByTestId("feed-row").first().locator(".chip").textContent();
    check(back === "Waiting for approval", `${look} @${w}: back from Add song, the list starts with a waiting request (${back})`);
    await page.context().close();
  }
  // Stacked never closes its list: coming back to the browser tab starts the order over.
  {
    const page = await open({ look: "afterglow", layout: "stacked", w: 1280, h: 800, owner: true });
    const first = page.getByTestId("feed-row").first();
    const tabHidden = (hidden) => page.evaluate((h) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);
    // decided while the tab is away, as from another device
    await tabHidden(true);
    await first.getByRole("button", { name: /^Deny/ }).click();
    await first.locator(".status-denied").waitFor();
    await tabHidden(false);
    await page.waitForTimeout(100);
    check((await first.locator(".chip").textContent()) === "Waiting for approval", "stacked: back in the browser tab, the list starts with a waiting request");
    await page.context().close();
  }
  // The count is unknown until the list loads, so a failed load never claims "0 waiting".
  {
    const page = await open({ look: "afterglow", layout: "side", w: 390, h: 844, owner: true });
    await page.route("**/api/owner/requests", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "not json" }));
    await page.reload();
    await openDrawer(page, "Requests");
    await page.locator(".request-settings [role=alert]").waitFor();
    check((await page.getByText("waiting for approval", { exact: true }).count()) === 0 && (await page.getByTestId("waiting-badge").count()) === 0, "failed load: no waiting count shown");
    await page.context().close();
  }
  await db.query("update settings set value = 'off' where key = 'request_mode'");
  for (const look of ["afterglow", "theset"]) {
    const page = await open({ look, layout: "side", w: 390, h: 844 });
    const heads = await page.locator("#drawer :is(h2, h3)").allTextContents();
    check(heads.length === 1 && heads[0].trim() === "Requests", `${look}: requests off, one heading "Requests" (${heads})`);
    check(await page.evaluate(() => [...document.querySelectorAll("[aria-labelledby]")].every((e) => document.getElementById(e.getAttribute("aria-labelledby")))), `${look}: requests off, every aria-labelledby has a target`);
    await page.context().close();
  }
  check(errors.length === 0, `no console errors (${errors.join(" | ")})`);
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  youtubeStub.close();
  await db.end();
}
