// M6 package E: pointer feedback (hover, press) and the drawer slide, both looks, plus reduced motion and touch.
// Run from station/ with a FRESH local database:
//   docker compose exec -T db createdb -U ttunes <name>
//   DATABASE_URL=postgres://ttunes:ttunes@localhost:55432/<name> node test/e2e/m6-motion.e2e.mjs
// Optional: SHOTS_DIR=<dir/> (trailing slash) writes the before-Play screenshots.
import { spawn } from "node:child_process";
import { SignJWT } from "jose";
import pg from "pg";
import { chromium } from "playwright";
import { openDrawer } from "./drawer.mjs";
import { freePort, startDevServer } from "./devServer.mjs";

const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}/`;
const DB_URL = process.env.DATABASE_URL;
const check = (ok, msg) => { if (!ok) throw new Error(`E2E FAIL: ${msg}`); console.log(`ok  ${msg}`); };
if (!DB_URL || !/^postgres:\/\/[^/]*(localhost|127\.0\.0\.1)/.test(DB_URL) || /ttunes_station$/.test(DB_URL)) {
  throw new Error("set DATABASE_URL to a fresh local database (not the shared ttunes_station)");
}
// No YouTube Data API: the seeded songs are all this test needs.
const env = { ...process.env, DATABASE_URL: DB_URL, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123", YOUTUBE_API_KEY: "stub", YOUTUBE_API_BASE_URL: "http://127.0.0.1:1/youtube/v3" };
await new Promise((ok, bad) => spawn("npm", ["run", "db:migrate"], { env, stdio: "ignore" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("migrate failed")))));
const db = new pg.Pool({ connectionString: DB_URL });
await db.query("truncate queue, station_state, play_history, activity_log, songs, requests, request_attempts cascade");
// A one-line title: how many lines a long title wraps to depends on the font, so it can not be compared between looks.
await db.query("insert into songs (video_id, title, duration_sec) values ('seedSong001','Sunrise',300),('seedSong002','Golden Hour',300)");
const server = await startDevServer(PORT, env);
const browser = await chromium.launch();
const { rows: [{ session_version: ver }] } = await db.query("select session_version from auth_state where id = 1");
const ownerToken = await new SignJWT({ ver }).setProtectedHeader({ alg: "HS256" }).setSubject("10647431").setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(env.SESSION_SECRET));

const SHOTS = process.env.SHOTS_DIR ?? "";
const cookie = [{ name: "ttunes_session", value: ownerToken, url: BASE, httpOnly: true }];
const css = (loc, prop) => loc.evaluate((el, p) => getComputedStyle(el)[p], prop);
const look = (page, l) => page.evaluate((v) => { document.documentElement.dataset.look = v; }, l);
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}m6-motion-${name}.png` }) : null);
const clip = (loc) => loc.boundingBox().then((b) => ({ x: Math.max(0, b.x - 20), y: Math.max(0, b.y - 20), width: b.width + 40, height: b.height + 40 }));
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth === innerWidth);
const rest = (loc) => Promise.all([css(loc, "backgroundColor"), css(loc, "boxShadow"), css(loc, "paddingRight"), css(loc, "backgroundImage")]);


const contrastOf = (loc) => loc.evaluate((el) => {
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = "#000"; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => { const a = t[3] + b[3] * (1 - t[3]); return [0, 1, 2].map((i) => (t[i] * t[3] + b[i] * b[3] * (1 - t[3])) / (a || 1)).concat(a); };
  const layers = [];
  for (let n = el; n; n = n.parentElement) {
    const cs = getComputedStyle(n);
    const img = cs.backgroundImage.match(/(rgba?\([^)]*\)|color\([^)]*\))/);
    if (img) layers.push(px(img[1]));
    const c = px(cs.backgroundColor);
    layers.push(c);
    if (c[3] === 1) break;
  }
  const bg = layers.reduceRight((acc, l) => over(l, acc), [255, 255, 255, 1]);
  const fg = over(px(getComputedStyle(el).color), bg);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
});
const PROBE = `<div id="probe"><button class="btn small" id="p-solid">Solid</button> <button class="btn small ghost" id="p-ghost">Ghost</button>
  <div class="song-card-body"><button class="btn" id="p-card">Pick</button> <button class="btn ghost" id="p-card-ghost">Ghost</button></div></div>`;
const MESSAGE = `<div class="message" id="probe-msg" style="grid-row:9;grid-column:1"><button class="btn" id="p-msg">Retry</button></div>`;
const PROBES = { "solid (drawer)": "#p-solid", "ghost (drawer)": "#p-ghost", "song-card solid": "#p-card", "song-card ghost": "#p-card-ghost", "message button": "#p-msg" };

async function contrastCheck(page, label, loc) {
  const el = loc.first();
  if (!(await loc.count())) throw new Error(`E2E FAIL: ${label} is not on the page`);
  await page.mouse.move(2, 2); await page.waitForTimeout(200);
  const atRest = await contrastOf(el);
  await el.hover(); await page.waitForTimeout(250);
  const hovered = await contrastOf(el);
  check(atRest >= 4.5 && hovered >= 4.5, `${label}: contrast rest ${atRest.toFixed(2)}, hover ${hovered.toFixed(2)} (>= 4.5)`);
  await page.mouse.move(2, 2);
}
const REAL = { "settings button": ".settings-btn", "drawer tab": ".drawer-tab", "drawer close": ".drawer-close", "drawer section tab": ".drawer-tab-btn:not(.on)", "paste/search tab": ".tab:not(.on)", "request-mode option": ".seg:not(.on)", "real song-card solid": "[data-testid=preview] .song-card-body .btn:not(.ghost)" };
const CARD = { videoId: "seedSong002", title: "Golden Hour", durationSec: 300, thumbnail: "https://i.ytimg.com/vi/seedSong002/hqdefault.jpg", channelTitle: "Seed" };

async function open(ctxOptions, setup) {
  const ctx = await browser.newContext(ctxOptions);
  await ctx.addCookies(cookie);
  await setup?.(ctx);
  const page = await ctx.newPage();
  const errors = [];
  const seedCover = (url) => /ytimg\.com|favicon/.test(url); // the seeded songs' covers do not exist: expected 404s
  page.on("console", (m) => m.type() === "error" && !seedCover(m.location().url) && errors.push(`${m.text()} (${m.location().url})`));
  page.on("response", (r) => r.status() >= 400 && !seedCover(r.url()) && errors.push(`${r.status()} ${r.url()}`));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE);
  if (!setup) await page.getByTestId("now-title").waitFor();
  await page.waitForTimeout(500);
  return { ctx, page, errors };
}

try {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } });
  for (const l of ["afterglow", "theset"]) {
    await look(page, l);
    await page.waitForTimeout(300);
    await page.mouse.move(5, 5);
    const btn = page.locator(".btn:not(:disabled):visible").first();
    const tab = page.locator(".drawer-tab");
    const before = { btn: await rest(btn), tab: await rest(tab) };
    await shot(page, `${l}-rest`);
    await btn.hover(); await page.waitForTimeout(250);
    check((await rest(btn)).join() !== before.btn.join(), `${l}: .btn hover changes background or shadow`);
    await shot(page, `${l}-btn-hover`);
    await page.mouse.down(); await page.waitForTimeout(250);
    const pressed = await css(btn, "transform");
    check(l === "theset" ? pressed === "matrix(1, 0, 0, 1, 0, 3)" : pressed === "matrix(0.97, 0, 0, 0.97, 0, 0)", `${l}: first .btn (Play) pressed transform ${pressed}`);
    await shot(page, `${l}-btn-pressed`);
    await page.mouse.move(5, 5); await page.mouse.up();
    await tab.hover(); await page.waitForTimeout(250);
    check((await rest(tab)).join() !== before.tab.join(), `${l}: .drawer-tab hover changes shadow/padding`);
    check((await css(tab, "boxShadow")) !== before.tab[1] || (await css(tab, "backgroundImage")) !== before.tab[3], `${l}: .drawer-tab hover changes box-shadow or tint`);
    await page.mouse.move(5, 5);
    // drawer: slide in, mid-flight, settled, and out again
    await tab.click();
    await page.waitForTimeout(100);
    const mid = await css(page.locator(".drawer"), "transform");
    check(mid !== "none", `${l}: drawer transform at 100ms is ${mid}`);
    await shot(page, `${l}-drawer-mid-open`);
    await page.waitForTimeout(300);
    check((await css(page.locator(".drawer"), "transform")) === "none", `${l}: drawer transform none at 400ms`);
    check(await noHScroll(page), `${l}: no horizontal scroll with drawer open`);
    await page.getByRole("tab", { name: "Requests", exact: true }).click();
    const seg = page.locator(".seg:not(.on)").first();
    await seg.waitFor();
    await page.mouse.move(5, 5);
    const segRest = (await css(seg, "boxShadow")) + (await css(seg, "backgroundImage"));
    await seg.hover(); await page.waitForTimeout(250);
    check((await css(seg, "boxShadow")) + (await css(seg, "backgroundImage")) !== segRest, `${l}: .seg hover changes box-shadow or tint`);
    await shot(page, `${l}-seg-hover`);
    await page.mouse.move(5, 5);
    // The player widens the moment the drawer closes, so nothing may still be sliding out over it.
    const covered = await page.evaluate(async () => {
      const hits = [];
      document.querySelector(".drawer-tab").click();
      for (const start = performance.now(); performance.now() - start < 400; await new Promise(requestAnimationFrame)) {
        const player = document.querySelector(".player-host").getBoundingClientRect();
        for (const sel of [".drawer", ".drawer-tab"]) {
          const r = document.querySelector(sel).getBoundingClientRect();
          if (r.width && r.left < player.right && r.right > player.left && r.top < player.bottom && r.bottom > player.top) hits.push(sel);
        }
      }
      return [...new Set(hits)];
    });
    check(covered.length === 0, `${l}: nothing covers the player while the drawer closes (${covered.join(", ") || "clear"})`);
    check(!(await page.locator(".drawer").isVisible()), `${l}: drawer hidden after close`);
  }

  // G5: every hovered button type keeps text contrast >= 4.5:1, at rest and on hover, in both looks (every Afterglow panel)
  await page.evaluate(([probe, msg]) => { document.querySelector(".drawer").insertAdjacentHTML("afterbegin", probe); document.querySelector("main").insertAdjacentHTML("beforeend", msg); }, [PROBE, MESSAGE]);
  await page.locator(".drawer-tab").click(); // open the drawer so the probes can be hovered
  await page.locator("#p-solid").waitFor();
  await page.route("**/api/requests/preview**", (r) => r.fulfill({ json: CARD }));
  await page.locator("#req-link").fill("https://youtu.be/seedSong002");
  await page.getByRole("button", { name: "Look up" }).click();
  await page.locator("[data-testid=preview] .song-card-body").waitFor();
  for (const [l, panel] of [["afterglow", "dark"], ["afterglow", "black"], ["afterglow", "frosted"], ["afterglow", "cream"], ["afterglow", "yellow"], ["theset", "dark"]]) {
    await look(page, l);
    await page.evaluate((v) => { document.documentElement.dataset.panel = v; }, panel);
    await page.waitForTimeout(300);
    for (const [name, sel] of Object.entries(PROBES)) {
      const el = page.locator(sel);
      await page.mouse.move(5, 5); await page.waitForTimeout(200);
      const atRest = await contrastOf(el);
      await el.hover(); await page.waitForTimeout(250);
      const hovered = await contrastOf(el);
      check(atRest >= 4.5 && hovered >= 4.5, `${l}/${panel} ${name}: contrast rest ${atRest.toFixed(2)}, hover ${hovered.toFixed(2)} (>= 4.5)`);
      if (name === "solid (drawer)" && l === "theset") {
        await page.mouse.down(); await page.waitForTimeout(250);
        check((await css(el, "transform")) === "matrix(0.97, 0, 0, 0.97, 0, 0)", "theset: non-Play .btn pressed scale .97");
        await page.mouse.move(5, 5); await page.mouse.up();
      }
    }
    for (const [name, sel] of Object.entries(REAL)) await contrastCheck(page, `${l}/${panel} ${name}`, page.locator(sel));
    if (panel === "dark" || panel === "cream") {
      await page.locator("#p-ghost").hover(); await page.waitForTimeout(250);
      await shot(page, `${l}-${panel}-ghost-hover`);
      await page.mouse.move(5, 5);
    }
    await page.locator(".drawer-tab").hover(); await page.waitForTimeout(250);
    if (panel === "dark") await shot(page, `${l}-tab-hover`);
    await page.mouse.move(5, 5);
  }
  await page.evaluate(() => { document.documentElement.dataset.panel = "dark"; document.querySelector("#probe")?.remove(); document.querySelector("#probe-msg")?.remove(); });
  await look(page, "afterglow");
  await page.locator(".drawer-tab").click(); // close again
  await page.waitForTimeout(400);

  // a layout switch must not slide the drawer: Stacked -> Side shows it hidden at once
  await page.evaluate(() => localStorage.setItem("ttunes.layout", "stacked"));
  await page.reload(); await page.getByTestId("now-title").waitFor();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Side", exact: true }).check({ force: true });
  await page.waitForTimeout(30);
  check(!(await page.locator(".drawer").isVisible()), "Stacked -> Side: drawer is hidden at once, no slide-out");
  check(errors.length === 0, `no console errors (${errors.join(" | ")})`);
  await ctx.close();

  // a real message button: the schedule call fails, so the page shows "Try again"
  const msg = await open({ viewport: { width: 1280, height: 800 } }, async (c) => c.route("**/api/now**", (r) => r.abort()));
  for (const l of ["afterglow", "theset"]) {
    await look(msg.page, l);
    await msg.page.waitForTimeout(300);
    await contrastCheck(msg.page, `${l} real message button`, msg.page.locator("main .message .btn"));
  }
  await msg.ctx.close();

  // reduced motion: states change, nothing moves
  const rm = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  for (const l of ["afterglow", "theset"]) {
    await look(rm.page, l);
    await rm.page.waitForTimeout(300);
    await rm.page.locator(".drawer-tab").click();
    const d = rm.page.locator(".drawer");
    await d.waitFor({ state: "visible" });
    check((await css(d, "transform")) === "none" && (await css(d, "transitionDuration")) === "0s", `${l} reduced: drawer shows at once with no transform or transition`);
    const btn = rm.page.locator(".btn:not(:disabled):visible").first();
    const t0 = await css(btn, "boxShadow");
    await btn.hover(); await rm.page.mouse.down(); await rm.page.waitForTimeout(150);
    check((await css(btn, "transform")) === "none", `${l} reduced: pressed .btn has no transform`);
    check((await css(btn, "boxShadow")) !== t0, `${l} reduced: pressed .btn still changes state`);
    await rm.page.mouse.move(5, 5); await rm.page.mouse.up();
    await rm.page.locator(".drawer-tab").click();
    check(!(await d.isVisible()), `${l} reduced: drawer hides at once`);
  }
  check(rm.errors.length === 0, `reduced motion: no console errors (${rm.errors.join(" | ")})`);
  await rm.ctx.close();

  // G1 on the other phone widths
  for (const w of [320, 390]) {
    const ph = await open({ viewport: { width: w, height: 800 } });
    check(await noHScroll(ph.page), `${w}: no horizontal scroll`);
    check(ph.errors.length === 0, `${w}: no console errors (${ph.errors.join(" | ")})`);
    await ph.ctx.close();
  }

  // touch: a tap leaves no hover look behind
  const tc = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const stuck = await tc.page.evaluate(() => ({ hoverMedia: matchMedia("(hover: hover)").matches, finePointer: matchMedia("(pointer: fine)").matches }));
  check(!stuck.hoverMedia || !stuck.finePointer, `touch: (hover: hover) and (pointer: fine) do not both match, so no hover rule applies (${JSON.stringify(stuck)})`);
  const tbtn = tc.page.locator(".drawer-tab");
  const tBefore = await rest(tbtn);
  await tbtn.tap(); await tc.page.waitForTimeout(300);
  check((await rest(tbtn)).join() === tBefore.join(), "touch: .drawer-tab looks the same after a tap");
  check(await noHScroll(tc.page), "touch 375: no horizontal scroll");
  check(tc.errors.length === 0, `touch: no console errors (${tc.errors.join(" | ")})`);
  await tc.ctx.close();
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
