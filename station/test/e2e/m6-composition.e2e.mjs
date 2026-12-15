// M6 package B: the song is on the first screen in every layout; Settings never pushes Play off it; Stacked desk uses its width;
// the drawer does not move the player's left edge. Run from station/ with a FRESH local database (see README "Tests").
// Optional: SHOTS_DIR=<dir/> (trailing slash) writes the screenshots.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import pg from "pg";
import { chromium } from "playwright";
import { freePort, startDevServer } from "./devServer.mjs";
import { openDrawer, openSettings } from "./drawer.mjs";

const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}/`;
const DB_URL = process.env.DATABASE_URL;
const SHOTS = process.env.SHOTS_DIR;
const check = (ok, msg) => { if (!ok) throw new Error(`E2E FAIL: ${msg}`); console.log(`ok  ${msg}`); };
if (!DB_URL || !/^postgres:\/\/[^/]*(localhost|127\.0\.0\.1)/.test(DB_URL) || /ttunes_station$/.test(DB_URL)) {
  throw new Error("set DATABASE_URL to a fresh local database (not the shared ttunes_station)");
}
const env = { ...process.env, DATABASE_URL: DB_URL, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123", YOUTUBE_API_KEY: "stub", YOUTUBE_API_BASE_URL: "http://127.0.0.1:1/youtube/v3" };
await new Promise((ok, bad) => spawn("npm", ["run", "db:migrate"], { env, stdio: "ignore" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("migrate failed")))));
const db = new pg.Pool({ connectionString: DB_URL });
await db.query("truncate queue, station_state, play_history, activity_log, songs, requests, request_attempts cascade");
await db.query("insert into songs (video_id, title, duration_sec) values ('seedSong001','Sunrise',300),('seedSong002','Golden Hour',300)");
const server = await startDevServer(PORT, env);
const browser = await chromium.launch();
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const open = async (look, layout, [w, h]) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(([l, k]) => { localStorage.setItem("ttunes.look", l); localStorage.setItem("ttunes.layout", k); }, [look, layout]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/youtube|ERR_|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE);
  await page.getByTestId("now-title").waitFor();
  await page.waitForTimeout(400);
  return { page, ctx, errors };
};
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}${name}.png` });
// G1 (no horizontal scroll) and G2 (player >= 200px tall, 16:9 once wide enough)
const invariants = (page, label) => page.evaluate((label) => {
  const out = [];
  if (document.documentElement.scrollWidth !== innerWidth) out.push(`G1 hscroll ${document.documentElement.scrollWidth} vs ${innerWidth}`);
  const h = document.querySelector(".player-host").getBoundingClientRect();
  if (h.height < 199.5) out.push(`G2 player ${h.height}px tall`);
  if (h.width >= 356 && h.height > 200.5 && Math.abs(h.width / h.height - 16 / 9) >= 0.02) out.push(`G2 ratio ${(h.width / h.height).toFixed(3)}`);
  return out.map((m) => `${label}: ${m}`);
}, label);
const playBottom = (page) => page.locator(".play").evaluate((e) => e.getBoundingClientRect().bottom);
const dataset = (page, key) => page.evaluate((k) => document.documentElement.dataset[k], key);

// 320x568, Afterglow: the compact panel is short, its selects are tappable and they still switch panel / layout / look.
async function checkPhoneSettings(page, tag) {
  const panel = await page.locator("#settings-panel").boundingBox();
  check(panel.height <= 90, `${tag}: Settings panel ${Math.round(panel.height)}px <= 90`);
  const sels = page.locator("#settings-panel select");
  check((await sels.count()) === 3, `${tag}: three selects`);
  for (const s of await sels.all()) check((await s.boundingBox()).height >= 44, `${tag}: select >= 44px tall`);
  const was = await dataset(page, "layout");
  await page.locator("select[name=panel]").selectOption("cream");
  check((await dataset(page, "panel")) === "cream", `${tag}: Panel select switches panel`);
  await page.locator("select[name=layout]").selectOption(was === "side" ? "stacked" : "side");
  check((await dataset(page, "layout")) !== was, `${tag}: Layout select switches layout`);
  await page.locator("select[name=look]").selectOption("theset");
  check((await dataset(page, "look")) === "theset", `${tag}: Look select switches look`);
  const bad = await invariants(page, `${tag} after switching`);
  check(bad.length === 0, `${tag}: still G1/G2 ${bad.join("; ")}`);
}

// every option of every compact select fits its box with air before the caret (judge: "Afterglow" touching its arrow read as cramped)
async function selectsFit(page, tag) {
  const bad = await page.evaluate(async () => {
    const out = [];
    const CARET_ZONE = 22; // the caret spans the right 14px; 8px of air before it
    const ctx = document.createElement("canvas").getContext("2d");
    for (const sel of document.querySelectorAll("#settings-panel select")) {
      const cs = getComputedStyle(sel);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = sel.clientWidth - parseFloat(cs.paddingLeft) - CARET_ZONE; // caret + air, so text never touches the arrow
      for (const o of sel.options) if (ctx.measureText(o.text).width > room) out.push(`${sel.name}=${o.text} ${Math.round(ctx.measureText(o.text).width)}>${Math.round(room)}`);
    }
    return out;
  });
  check(bad.length === 0, `${tag}: compact select text fits ${bad.join("; ")}`);
}

try {
  for (const w of [320, 375, 390]) for (const look of ["afterglow", "theset"]) {
    const { page, ctx } = await open(look, "side", [w, 800]);
    await openSettings(page);
    await selectsFit(page, `${look} ${w} fit`);
    await ctx.close();
  }
  for (const look of ["afterglow", "theset"]) for (const layout of ["side", "stacked"]) for (const size of [[1280, 800], [390, 844], [320, 568]]) {
    const [w, h] = size;
    const { page, ctx, errors } = await open(look, layout, size);
    const tag = `${look}-${layout}-${w}x${h}`;
    for (const state of ["idle", "settings"]) {
      if (state === "settings") await openSettings(page);
      const bottom = await playBottom(page);
      check(bottom <= h, `${tag} ${state}: Play bottom ${Math.round(bottom)} <= ${h} (G3)`);
      const bad = await invariants(page, `${tag} ${state}`);
      check(bad.length === 0, `${tag} ${state}: G1/G2 hold ${bad.join("; ")}`);
      if (layout === "stacked" && w === 1280 && state === "idle") {
        const r = await page.evaluate(() => { const p = document.querySelector(".play").getBoundingClientRect(), t = document.querySelector(".titles").getBoundingClientRect(); return { titleTop: t.top, sameRow: p.top < t.bottom && t.top < p.bottom && p.right <= t.left }; });
        check(r.titleTop <= 640, `${tag}: stacked desk .titles top ${Math.round(r.titleTop)} <= 640`);
        check(r.sameRow, `${tag}: Play and the title share a row`);
      }
      await shot(page, `${tag}-${state}`);
    }
    if (w === 320) {
      const panel = await page.locator("#settings-panel").boundingBox();
      if (look === "afterglow") await checkPhoneSettings(page, tag);
      else check(panel.height <= 90, `${tag}: Settings panel ${Math.round(panel.height)}px <= 90`);
    }
    check(errors.length === 0, `${tag}: no console/page errors ${errors.join("; ")}`);
    await ctx.close();
  }
  // 375x667 with Settings open: G1-G3
  for (const look of ["afterglow", "theset"]) for (const layout of ["side", "stacked"]) {
    const { page, ctx } = await open(look, layout, [375, 667]);
    await openSettings(page);
    const bad = await invariants(page, `${look}-${layout}-375x667 settings`);
    check(bad.length === 0 && (await playBottom(page)) <= 667, `${look}-${layout}-375x667 settings: G1-G3 ${bad.join("; ")}`);
    await ctx.close();
  }
  // Drawer open/close does not move the player's left edge (review: --pad 30->8 shifted it 28px at 1280; the shell moved at 1100/1240).
  for (const look of ["afterglow", "theset"]) for (const w of [1100, 1240, 1280]) {
    const { page, ctx } = await open(look, "side", [w, 800]);
    const left = () => page.evaluate(() => document.querySelector(".player-host").getBoundingClientRect().left);
    const before = await left();
    await openDrawer(page);
    await page.waitForTimeout(300);
    if (w === 1280) await shot(page, `${look}-side-desk-drawer`);
    check(Math.abs((await left()) - before) <= 1, `${look} ${w} drawer open: player left edge stays at ${Math.round(before)} (now ${Math.round(await left())})`);
    await page.getByRole("button", { name: /^(Request a song|Requests)$/ }).click();
    await page.waitForTimeout(300);
    check(Math.abs((await left()) - before) <= 1, `${look} ${w} drawer closed: player left edge stays`);
    await ctx.close();
  }
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
