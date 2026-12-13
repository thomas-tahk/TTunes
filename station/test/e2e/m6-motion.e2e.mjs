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
const rest = (loc) => Promise.all([css(loc, "backgroundColor"), css(loc, "boxShadow"), css(loc, "paddingRight")]);

async function open(ctxOptions) {
  const ctx = await browser.newContext(ctxOptions);
  await ctx.addCookies(cookie);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on("response", (r) => r.status() === 404 && !/favicon|ytimg|youtube/.test(r.url()) && errors.push(`404 ${r.url()}`));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE);
  await page.getByTestId("now-title").waitFor();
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
    check((await css(tab, "boxShadow")) !== before.tab[1], `${l}: .drawer-tab hover changes box-shadow`);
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
    const segRest = await css(seg, "boxShadow");
    await seg.hover(); await page.waitForTimeout(250);
    check((await css(seg, "boxShadow")) !== segRest, `${l}: .seg hover changes box-shadow`);
    await shot(page, `${l}-seg-hover`);
    await page.mouse.move(5, 5);
    await page.locator(".drawer-tab").click();
    await page.waitForTimeout(100);
    check((await css(page.locator(".drawer"), "transform")) !== "none", `${l}: drawer closing at 100ms is still moving`);
    await page.waitForTimeout(350);
    check(!(await page.locator(".drawer").isVisible()), `${l}: drawer hidden after close`);
  }
  check(errors.length === 0, `no console errors (${errors.join(" | ")})`);
  await ctx.close();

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
  await rm.ctx.close();

  // touch: a tap leaves no hover look behind
  const tc = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const stuck = await tc.page.evaluate(() => ({ hoverMedia: matchMedia("(hover: hover)").matches, finePointer: matchMedia("(pointer: fine)").matches }));
  check(!stuck.hoverMedia || !stuck.finePointer, `touch: (hover: hover) and (pointer: fine) do not both match, so no hover rule applies (${JSON.stringify(stuck)})`);
  const tbtn = tc.page.locator(".drawer-tab");
  const tBefore = await rest(tbtn);
  await tbtn.tap(); await tc.page.waitForTimeout(300);
  check((await rest(tbtn)).join() === tBefore.join(), "touch: .drawer-tab looks the same after a tap");
  check(await noHScroll(tc.page), "touch 375: no horizontal scroll");
  await tc.ctx.close();
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
