// Done check for M6 package C: the first screen shows what is on air; the markers tell the truth.
// Run from station/ with a FRESH local database (see README "Tests"):
//   DATABASE_URL=postgres://ttunes:ttunes@localhost:55432/<name> node test/e2e/m6-states.e2e.mjs
// Optional: SHOTS_DIR=<dir/> (trailing slash) writes the screenshots.
import { spawn } from "node:child_process";
import pg from "pg";
import { chromium } from "playwright";
import { freePort, startDevServer } from "./devServer.mjs";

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

// The test has no guaranteed route to i.ytimg.com: serve a local image instead (app code is untouched).
const FIXTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const stubImages = (page) => page.route("https://i.ytimg.com/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: FIXTURE, headers: { "access-control-allow-origin": "*" } }));
const open = async (look, layout, [width, height]) => {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addInitScript(([l, k]) => { localStorage.setItem("ttunes.look", l); localStorage.setItem("ttunes.layout", k); }, [look, layout]);
  const page = await ctx.newPage();
  await stubImages(page);
  return page;
};
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}${name}.png` });
const pill = async (page) => ({ text: (await page.locator(".on-air").textContent()).trim(), dots: await page.locator(".on-air i").count(), vis: await page.locator(".on-air").evaluate((e) => getComputedStyle(e).visibility), box: await page.locator(".on-air").boundingBox() });
// G2: player at least 200px tall, 16:9 within 2% once wide enough.
const g2 = async (page, label) => { const b = await box(page, ".player-host"); check(b.height >= 200 && (b.width < 356 || Math.abs(b.width / b.height - 16 / 9) < 0.02), `${label}: G2 player ${Math.round(b.width)}x${Math.round(b.height)}`); };
// G5: text colour on its (possibly transparent) background chain is at least 4.5:1.
const g5Pill = async (page, sel, label) => {
  const ratio = await page.locator(sel).first().evaluate((el) => {
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    let bg = null;
    for (let n = el; n && !bg; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.9) bg = c; }
    const hi = Math.max(lum(parse(getComputedStyle(el).color)), lum(bg || [255, 255, 255])) + 0.05;
    const lo = Math.min(lum(parse(getComputedStyle(el).color)), lum(bg || [255, 255, 255])) + 0.05;
    return hi / lo;
  });
  check(ratio >= 4.5, `${label}: G5 contrast ${ratio.toFixed(2)}`);
};
const lumOf = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratioOf = (a, b) => (Math.max(lumOf(a), lumOf(b)) + 0.05) / (Math.min(lumOf(a), lumOf(b)) + 0.05);
// G5 for the band: the colour behind the text is read from a real screenshot of the band with its text made transparent.
const g5Band = async (page, label) => {
  const span = page.locator(".song-indicator.idle span").first();
  const fg = await span.evaluate((e) => getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(Number));
  await span.evaluate((e) => { e.style.color = "transparent"; });
  const png = (await page.locator(".song-indicator.idle").screenshot()).toString("base64");
  await span.evaluate((e) => { e.style.color = ""; });
  const bg = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    return [...x.getImageData(Math.min(img.width - 1, 70), Math.floor(img.height / 2), 1, 1).data].slice(0, 3);
  }, png);
  check(ratioOf(fg, bg) >= 4.5, `${label}: G5 band text vs rendered pixel ${ratioOf(fg, bg).toFixed(2)}`);
  check((await span.innerText()).trim().length > 0, `${label}: band text is not empty`);
};
const box = (page, sel) => page.locator(sel).first().boundingBox();
const within = (a, b) => ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) <= 2);
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const SIZES = { 320: [320, 568], 375: [375, 667], 390: [390, 844], 1280: [1280, 800] };
const rounded = (b) => [b.x, b.y, b.width, b.height].map(Math.round).join(",");

try {
  // Idle, both looks x both layouts x three widths.
  for (const look of ["afterglow", "theset"]) for (const layout of ["side", "stacked"]) for (const [w, size] of Object.entries(SIZES)) {
    const page = await open(look, layout, size);
    await page.goto(BASE);
    await page.getByTestId("now-title").waitFor();
    await page.locator("img.idle-art").waitFor();
    await page.waitForTimeout(400);
    const label = `${look} ${layout} @${w}`;
    check(await page.locator(".player-host img.idle-art").evaluate((i) => i.complete && i.naturalWidth > 0), `${label}: idle art loaded`);
    check((await page.locator(".song-indicator.idle").innerText()).trim() === "Press Play to tune in", `${label}: indicator reads "Press Play to tune in"`);
    const p = await pill(page);
    check(/^live$/i.test(p.text) && p.dots === 1, `${label}: pill "${p.text}" with its dot`);
    check(await noHScroll(page), `${label}: no horizontal scroll`);
    await g2(page, label);
    await g5Band(page, `${label}`);
    await g5Pill(page, ".on-air", `${label} pill`);
    if (look === "afterglow") {
      const [pb, ib] = [await box(page, ".play"), await box(page, ".play-icon")];
      const dy = Math.abs(ib.y + ib.height / 2 - (pb.y + pb.height / 2));
      check(dy <= 3, `${label}: Play triangle centred (off by ${dy.toFixed(1)}px)`);
    }
    if (w === "320" && layout === "side") {
      const t = await box(page, ".titles");
      check(t.y + t.height <= 568, `${label}: title bottom ${Math.round(t.y + t.height)} <= 568`);
    }
    await shot(page, `idle-${look}-${layout}-${w}`);
    await page.context().close();
  }

  // After Play: no idle art; the YouTube iframe lives in .player-host (the player itself is untouched).
  {
    const page = await open("afterglow", "side", SIZES[1280]);
    await page.goto(BASE);
    await page.getByTestId("now-title").waitFor();
    await page.getByRole("button", { name: "Play" }).click();
    await page.locator(".player-host iframe").waitFor({ timeout: 20000 });
    check((await page.locator(".idle-art").count()) === 0, "after Play: no .idle-art");
    check((await page.locator(".player-host iframe").count()) === 1, "after Play: YouTube iframe is in .player-host");
    await page.context().close();
  }

  // Loading / error / off air, desk + phone, both looks.
  const nowEmpty = { current: null, startedAt: null, next: null, serverNow: Date.now() };
  for (const look of ["afterglow", "theset"]) for (const [tag, size] of [["desk", SIZES[1280]], ["phone", SIZES[390]]]) {
    const ready = await open(look, "side", size);
    await ready.goto(BASE);
    await ready.getByTestId("now-title").waitFor();
    await ready.waitForTimeout(400);
    const readyBox = await box(ready, ".player-stage");
    await ready.context().close();

    const loading = await open(look, "side", size);
    let release;
    const gate = new Promise((r) => { release = r; });
    await loading.route("**/api/now", async (r) => { await gate; await r.continue(); });
    await loading.goto(BASE);
    await loading.getByRole("heading", { name: "Finding out what's on air." }).waitFor();
    await loading.waitForTimeout(400);
    const lb = await box(loading, ".player-stage");
    check(!!lb && within(lb, readyBox), `${look} ${tag} loading: .player-stage matches ready box (${lb && rounded(lb)} vs ${rounded(readyBox)})`);
    let p = await pill(loading);
    check(p.dots === 0 && p.vis === "hidden" && p.box.width > 40 && p.box.height > 15, `${look} ${tag} loading: pill hidden but sized (${Math.round(p.box.width)}x${Math.round(p.box.height)})`);
    check((await loading.locator(".song-indicator.idle").innerText()).trim() === "Tuning in", `${look} ${tag} loading: band reads "Tuning in"`);
    await g2(loading, `${look} ${tag} loading`);
    await g5Band(loading, `${look} ${tag} loading`);
    const mb = await box(loading, ".message");
    check(tag === "phone" || mb.x > lb.x + lb.width - 2, `${look} ${tag} loading: message ${tag === "phone" ? "(phone, not asserted)" : "sits right of the frame"}`);
    check(mb.y + mb.height <= size[1], `${look} ${tag} loading: message inside the first screen`);
    check(await noHScroll(loading), `${look} ${tag} loading: no horizontal scroll`);
    await shot(loading, `loading-${look}-${tag}`);
    release();
    await loading.context().close();

  }

  // Error / off air: both looks x both layouts x three sizes. Side reserves the empty frame, Stacked is message-only; the recovery button is always above the fold.
  const states = [["error", "Can't reach the station", "No signal", (pg) => pg.route("**/api/now", (r) => r.abort())], ["offair", "Off air", "Off air", (pg) => pg.route("**/api/now", (r) => r.fulfill({ json: nowEmpty }))]];
  for (const look of ["afterglow", "theset"]) for (const layout of ["side", "stacked"]) for (const [w, size] of Object.entries(SIZES)) {
    const readyPage = await open(look, layout, size);
    await readyPage.goto(BASE);
    await readyPage.getByTestId("now-title").waitFor();
    await readyPage.waitForTimeout(300);
    const readyBox = await box(readyPage, ".player-stage");
    await readyPage.context().close();
    for (const [name, heading, band, stub] of states) {
      const label = `${look} ${layout} @${w} ${name}`;
      const pg = await open(look, layout, size);
      await stub(pg);
      await pg.goto(BASE);
      await pg.getByRole("heading", { name: heading }).waitFor();
      await pg.waitForTimeout(300);
      const p = await pill(pg);
      check(p.vis === "visible" && p.dots === 0 && /^off air$/i.test(p.text), `${label}: pill "${p.text}", no dot`);
      if (layout === "side") {
        const sb = await box(pg, ".player-stage");
        check(!!sb && within(sb, readyBox), `${label}: .player-stage matches ready box`);
        check((await pg.locator(".song-indicator.idle").innerText()).trim() === band, `${label}: band reads "${band}"`);
        await g5Band(pg, label);
      } else {
        check((await pg.locator(".player-stage").count()) === 0, `${label}: message only on Stacked`);
      }
      const btn = await box(pg, ".message .btn");
      check(btn.y + btn.height <= size[1], `${label}: recovery button bottom ${Math.round(btn.y + btn.height)} <= ${size[1]}`);
      check(await noHScroll(pg), `${label}: no horizontal scroll`);
      if (look === "theset") {
        const c = await pg.evaluate(() => {
          const n = (e, k) => getComputedStyle(e)[k].match(/[\d.]+/g).slice(0, 3).map(Number);
          const b = document.querySelector(".message .btn");
          return { fill: n(b, "backgroundColor"), ink: n(b, "color"), shell: n(document.querySelector(".shell"), "backgroundColor") };
        });
        check(ratioOf(c.fill, c.shell) >= 3 && ratioOf(c.ink, c.fill) >= 4.5, `${label}: button vs shell ${ratioOf(c.fill, c.shell).toFixed(2)}, label ${ratioOf(c.ink, c.fill).toFixed(2)}`);
      }
      if (look === "afterglow") {
        const fs = await pg.evaluate(() => [".message h1", ".drawer-head h2", ".drawer section h2"].map((q) => [...document.querySelectorAll(q)].reduce((m, e) => (e.offsetParent ? Math.max(m, parseFloat(getComputedStyle(e).fontSize)) : m), 0)));
        check(fs[0] >= 1.2 * Math.max(fs[1], fs[2]), `${label}: headline ${fs[0]}px leads panel headings ${fs[1]}/${fs[2]}px`);
      }
      await shot(pg, `${name}-${look}-${layout}-${w}`);
      if (layout === "side" && w === "1280") {
        await pg.locator(".drawer-tab").click();
        await pg.locator(".drawer").waitFor();
        await pg.waitForTimeout(500);
        await g2(pg, `${label} drawer open`);
        const cols = await pg.locator("main").evaluate((m) => getComputedStyle(m).gridTemplateColumns.split(" ").length);
        check(cols === 1, `${label} drawer open: main has one column (${cols})`);
        await shot(pg, `${name}-${look}-${layout}-${w}-drawer`);
      }
      await pg.context().close();
    }
  }
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
