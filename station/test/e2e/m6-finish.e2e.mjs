// Done check for M6 package F: per-panel accent stripe, side-desk title plate, static LIVE dot, 13px chips, dashed disabled buttons (owner Queue view),
// long-name feed rows in both looks at 1280, 600 and 390. Run from station/ with a FRESH local database:
//   docker compose exec -T db createdb -U ttunes <name>
//   DATABASE_URL=postgres://ttunes:ttunes@localhost:55432/<name> npm run e2e:m6-finish   (or node test/e2e/m6-finish.e2e.mjs)
// Optional: SHOTS_DIR=<dir/> writes the screenshots. The YouTube Data API is never called (stub key, dead URL). Same harness as settings.e2e.mjs.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { SignJWT } from "jose";
import pg from "pg";
import { chromium } from "playwright";
import { freePort, startDevServer } from "./devServer.mjs";
import { openDrawer } from "./drawer.mjs";

const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}/`;
const DB_URL = process.env.DATABASE_URL;
const SHOTS = process.env.SHOTS_DIR;
const check = (ok, msg) => {
  if (!ok && process.env.KEEP_GOING) return void console.log(`FAIL ${msg}`);
  if (!ok) throw new Error(`E2E FAIL: ${msg}`);
  console.log(`ok  ${msg}`);
};
if (!DB_URL || !/^postgres:\/\/[^/]*(localhost|127\.0\.0\.1)/.test(DB_URL) || /ttunes_station$/.test(DB_URL)) {
  throw new Error("set DATABASE_URL to a fresh local database (not the shared ttunes_station)");
}

const env = { ...process.env, DATABASE_URL: DB_URL, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123", YOUTUBE_API_KEY: "stub", YOUTUBE_API_BASE_URL: "http://127.0.0.1:1/youtube/v3" };
await new Promise((ok, bad) => spawn("npm", ["run", "db:migrate"], { env, stdio: "ignore" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("migrate failed")))));
const db = new pg.Pool({ connectionString: DB_URL });
await db.query("truncate queue, station_state, play_history, activity_log, songs, requests, request_attempts cascade");
await db.query("update settings set value = 'approve' where key = 'request_mode'");
await db.query("insert into songs (video_id, title, duration_sec) values ('seedSong001','Sunrise',300),('seedSong002','Golden Hour',300)");
await db.query("insert into queue (video_id) values ('seedSong001'), ('seedSong002')");
await db.query(`insert into requests (video_id, title, duration_sec, name, dedication, status, listener_id, queued_at) values
  ('seedSong001','Sunrise',300,'night shift','to stay awake','waiting','l1',null),
  ('seedSong002','Golden Hour',300,'3rd floor','for the coffee machine fixer','queued','l2',now()),
  ('seedSong003','Played One',200,'Olga','','played','l3',now()),
  ('seedSong004','Expired One',200,'Ivan','','expired','l4',now()),
  ('seedSong005','Second In Line',200,'Mira','','queued','l5',now() + interval '1 second'),
  ('seedSong006','A Very Long Title For Long Evenings Of Waiting Around For The Request Queue To Reach Us At Last Now',200,'Jonathan Featherstonehaugh-Smythe','','waiting','l6',null)`);
const server = await startDevServer(PORT, env);
const browser = await chromium.launch();
const { rows: [{ session_version: ver }] } = await db.query("select session_version from auth_state where id = 1");
const ownerToken = await new SignJWT({ ver }).setProtectedHeader({ alg: "HS256" }).setSubject("10647431").setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(env.SESSION_SECRET));
const errors = [];

const openPage = async (viewport, { owner = false, saved = {}, init } = {}) => {
  const context = await browser.newContext({ viewport });
  if (owner) await context.addCookies([{ name: "ttunes_session", value: ownerToken, url: BASE, httpOnly: true }]);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto(BASE);
  await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, { "ttunes.requestHintSeen": "1", ...saved });
  await page.reload();
  await page.getByTestId("now-title").waitFor();
  await page.waitForTimeout(300);
  return page;
};

const SHOT_DIR = SHOTS || "";
if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });
const PANELS = ["dark", "black", "frosted", "cream", "yellow"];

// In-page helpers: contrast against the real composited background (drawer layers over the wash).
const measure = (page, sel) => page.evaluate((selector) => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const parse = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, u) => [0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3])).concat(1);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const shell = document.querySelector(".shell");
  const wash = parse(getComputedStyle(shell).getPropertyValue("--wash-deep").trim());
  const bgOf = (el) => { const layers = []; for (let e = el; e && e !== shell; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 0.999) break; } return layers.reduceRight((u, l) => over(l, u), over(wash, [0, 0, 0, 1])); };
  const drawerBg = bgOf(document.querySelector(".drawer"));
  return [...document.querySelectorAll(selector)].filter((e) => e.getClientRects().length).map((el) => {
    const cs = getComputedStyle(el);
    const own = parse(cs.backgroundColor);
    const bg = own[3] > 0 ? bgOf(el) : drawerBg;
    return { text: (el.textContent || "").trim().slice(0, 20), size: parseFloat(cs.fontSize), anim: cs.animationName, vsBg: ratio(over(parse(cs.color), bg), bg), vsDrawer: ratio(over(parse(cs.color), bg), drawerBg), opacity: cs.opacity };
  });
}, sel);

// Every button in the open drawer: text >= 4.5:1; and a disabled ghost must look unlike an enabled one (dashed vs solid outline).
const ghostCheck = async (page, who) => {
  const all = await measure(page, ".drawer .btn, .drawer .link-btn, .drawer-close");
  check(all.length > 0 && all.every((b) => b.vsBg >= 4.5), `${who}: G5 all ${all.length} buttons >=4.5:1 (min ${Math.min(...all.map((b) => b.vsBg)).toFixed(2)})`);
  const look = (sel) => page.locator(sel).first().evaluate((el) => {
    const c = getComputedStyle(el);
    const probe = document.createElement("i"); probe.style.color = "var(--ink-soft)"; el.closest(".drawer").append(probe);
    const soft = getComputedStyle(probe).color; probe.remove();
    return { border: c.borderTopStyle, shadow: c.boxShadow, color: c.color, soft, cursor: c.cursor, op: c.opacity, width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height };
  });
  const off = await look(".drawer .btn.ghost:disabled:visible");
  const on = await look(".drawer .btn.ghost:not(:disabled):visible");
  check(off.border === "dashed" && on.border !== "dashed" && off.cursor === "not-allowed" && off.op === "1", `${who}: disabled ghost is dashed+not-allowed (${off.border}), enabled ghost is not (${on.border})`);
  check(off.shadow === "none" && off.color === off.soft, `${who}: disabled ghost has no inset ring and uses the drawer soft ink (shadow ${off.shadow.slice(0, 20)}, ${off.color} vs ${off.soft})`);
  check(Math.abs(off.width - on.width) < 0.5 && Math.abs(off.height - on.height) < 0.5, `${who}: disabled and enabled buttons are the same size (${off.width}x${off.height} vs ${on.width}x${on.height})`);
};
const shot = (page, name) => SHOT_DIR && page.screenshot({ path: `${SHOT_DIR}${name}.png` });

// ================= Afterglow, five panels, side desk =================
for (const panel of PANELS) {
  const page = await openPage({ width: 1280, height: 800 }, { saved: { "ttunes.look": "afterglow", "ttunes.layout": "side", "ttunes.panel": panel } });
  const stripe = await page.locator(".titles").evaluate((el) => getComputedStyle(el).borderLeftColor);
  const isYellow = stripe === "rgb(255, 230, 0)";
  check(panel === "yellow" ? isYellow : !isYellow, `${panel}: .titles stripe is ${stripe} (yellow only for Yellow)`);
  const plate = await page.evaluate(() => { const t = document.querySelector(".titles").getBoundingClientRect(); const p = document.querySelector(".player-stage").getBoundingClientRect(); return { h: t.height, gap: Math.abs(t.bottom - p.bottom) }; });
  check(plate.h <= 160 && plate.gap <= 2, `${panel}: side desk title plate ${plate.h.toFixed(0)}px tall (<=160), bottom within ${plate.gap.toFixed(1)}px of the player stage (<=2)`);
  const dots = await page.locator(".on-air i").evaluate((el) => getComputedStyle(el).animationName);
  check(dots === "none", `${panel}: LIVE dot has no animation (${dots})`);
  await shot(page, `afterglow-${panel}-desk-closed`);
  await openDrawer(page);
  await page.waitForTimeout(300);
  const chips = await measure(page, ".drawer .chip");
  check(chips.length > 0 && chips.every((c) => c.size >= 13), `${panel}: ${chips.length} chips, all >=13px (${[...new Set(chips.map((c) => c.size))]})`);
  check(chips.every((c) => c.vsBg >= 4.5), `${panel}: G5 chips >=4.5:1 (min ${Math.min(...chips.map((c) => c.vsBg)).toFixed(2)})`);
  const off = await measure(page, ".drawer .btn:disabled");
  check(off.length > 0 && off.every((b) => b.vsDrawer >= 4.5 && b.opacity === "1"), `${panel}: disabled button ${off.length} found, contrast vs drawer ${off.map((b) => b.vsDrawer.toFixed(2))}, opacity ${off.map((b) => b.opacity)}`);
  const names = await page.locator(".feed-name").evaluateAll((els) => els.map((e) => getComputedStyle(e).textOverflow + "/" + getComputedStyle(e).whiteSpace));
  check(names.every((n) => n === "clip/normal"), `${panel}: feed names wrap, no ellipsis (${names})`);
  await shot(page, `afterglow-${panel}-desk-open`);
  await page.context().close();
  const owner = await openPage({ width: 1280, height: 800 }, { owner: true, saved: { "ttunes.look": "afterglow", "ttunes.layout": "side", "ttunes.panel": panel } });
  await openDrawer(owner, "Owner tools");
  await owner.getByRole("tab", { name: "Queue", exact: true }).click();
  await owner.waitForTimeout(300);
  await ghostCheck(owner, `owner ${panel}`);
  await owner.context().close();
}

// ================= The Set =================
for (const [name, viewport] of [["desk", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]) {
  const page = await openPage(viewport, { saved: { "ttunes.look": "theset", "ttunes.layout": "side" } });
  const dot = await page.locator(".on-air i").evaluate((el) => ({ a: getComputedStyle(el).animationName, glow: getComputedStyle(el).boxShadow }));
  check(dot.a === "none" && dot.glow !== "none", `The Set ${name}: dot static, lamp glow kept (${dot.a}, ${dot.glow.slice(0, 30)})`);
  await openDrawer(page);
  await page.waitForTimeout(300);
  const chips = await measure(page, ".drawer .chip");
  check(chips.length > 0 && chips.every((c) => c.size >= 13), `The Set ${name}: chips >=13px (${[...new Set(chips.map((c) => c.size))]})`);
  check(chips.every((c) => c.vsBg >= 4.5), `The Set ${name}: G5 chips >=4.5:1 (min ${Math.min(...chips.map((c) => c.vsBg)).toFixed(2)})`);
  const off = await measure(page, ".drawer .btn:disabled");
  check(off.length > 0 && off.every((b) => b.vsDrawer >= 4.5), `The Set ${name}: disabled button contrast ${off.map((b) => b.vsDrawer.toFixed(2))}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `The Set ${name}: no horizontal scroll`);
  await page.locator(".feed-name", { hasText: "Jonathan" }).scrollIntoViewIfNeeded();
  const long = await page.locator(".feed-name", { hasText: "Jonathan" }).evaluate((el) => { const r = el.getBoundingClientRect(); const row = el.closest(".feed-row").getBoundingClientRect(); const chip = el.closest(".feed-row").querySelector(".chip").getBoundingClientRect(); return { h: r.height, inside: r.right <= row.right + 1, chipBelow: chip.top >= r.bottom - 1 }; });
  check(long.inside && long.chipBelow, `The Set ${name}: long name stays inside its row and the chip sits below it, not beside (${long.h}px tall)`);
  await shot(page, `theset-${name}-drawer`);
  await page.context().close();
  const ownerSet = await openPage(viewport, { owner: true, saved: { "ttunes.look": "theset", "ttunes.layout": "side" } });
  await openDrawer(ownerSet, "Owner tools");
  await ownerSet.getByRole("tab", { name: "Queue", exact: true }).click();
  await ownerSet.waitForTimeout(300);
  await ghostCheck(ownerSet, `owner The Set ${name}`);
  await ownerSet.context().close();
}

// ================= Long names: inside the row, chip below the name, both looks, three widths =================
for (const look of ["afterglow", "theset"]) for (const w of [1280, 600, 390]) {
  const page = await openPage({ width: w, height: 844 }, { saved: { "ttunes.look": look, "ttunes.layout": "side" } });
  await openDrawer(page);
  await page.waitForTimeout(300);
  const name = page.locator(".feed-name", { hasText: "Jonathan" });
  await name.scrollIntoViewIfNeeded();
  const g = await name.evaluate((el) => { const r = el.getBoundingClientRect(); const row = el.closest(".feed-row").getBoundingClientRect(); const chip = el.closest(".feed-row").querySelector(".chip").getBoundingClientRect(); return { inside: r.right <= row.right + 1, chipBelow: chip.top >= r.bottom - 1, noH: document.documentElement.scrollWidth <= innerWidth }; });
  check(g.inside && g.chipBelow && g.noH, `${look} @${w}: long name inside its row, chip below it, no horizontal scroll`);
  await shot(page, `longname-${look}-${w}`);
  await page.context().close();
}

check(errors.length === 0, `no console errors (${errors.join(" | ").slice(0, 300)})`);
console.log("E2E PASS");
await browser.close();
server.kill();
await db.end();
