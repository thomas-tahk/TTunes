// M6 package A: the whole page (html background, 24px frame) wears the song's wash, never the fixed purple.
// Run from station/ with a FRESH local database (see README "Tests"):
//   DATABASE_URL=postgres://ttunes:ttunes@localhost:55432/<name> node test/e2e/m6-wash.e2e.mjs
// SHOTS_DIR=<dir/> (trailing slash) writes the screenshots.
import { spawn } from "node:child_process";
import pg from "pg";
import { chromium } from "playwright";
import { deflateSync } from "node:zlib";
import { freePort, startDevServer } from "./devServer.mjs";

const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}/`;
const DB_URL = process.env.DATABASE_URL;
const SHOTS = process.env.SHOTS_DIR ?? "";
const check = (ok, msg) => { if (!ok) throw new Error(`E2E FAIL: ${msg}`); console.log(`ok  ${msg}`); };
if (!DB_URL || !/^postgres:\/\/[^/]*(localhost|127\.0\.0\.1)/.test(DB_URL) || /ttunes_station$/.test(DB_URL)) {
  throw new Error("set DATABASE_URL to a fresh local database (not the shared ttunes_station)");
}
const env = { ...process.env, DATABASE_URL: DB_URL, SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123", YOUTUBE_API_KEY: "stub", YOUTUBE_API_BASE_URL: "http://127.0.0.1:1/youtube/v3" };
await new Promise((ok, bad) => spawn("npm", ["run", "db:migrate"], { env, stdio: "ignore" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("migrate failed")))));
const db = new pg.Pool({ connectionString: DB_URL });

const COVERS = { yellow: [242, 210, 27], teal: [0, 150, 160], red: [220, 30, 40] };
const crc = (buf) => { let c, crcv = ~0; for (const b of buf) { c = (crcv ^ b) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcv = (crcv >>> 8) ^ c; } return ~crcv >>> 0; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); t.copy(out, 4); out.writeUInt32BE(crc(t), 8 + data.length); return out; };
const solidPng = ([r, g, b]) => {
  const w = 8, row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(w, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(Array(w).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
};
const names = Object.keys(COVERS);
const idOf = (n) => `wash${n.padEnd(7, "x")}`.slice(0, 11);

const washes = {};
const server = await startDevServer(PORT, env);
const browser = await chromium.launch();

async function seedOnly(name) {
  await db.query("truncate queue, station_state, play_history, activity_log, songs, requests, request_attempts cascade");
  await db.query("insert into songs (video_id, title, duration_sec) values ($1,$2,300)", [idOf(name), `${name} cover`]);
}

async function verify(page, label) {
  await page.waitForTimeout(2200); // the 1.4s colour transition
  const r = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const probe = document.createElement("i"); probe.style.color = cs.getPropertyValue("--wash-deep").trim(); document.body.append(probe);
    const deep = getComputedStyle(probe).color; probe.remove();
    return { bg: cs.backgroundColor, deep, hot: cs.getPropertyValue("--wash-hot").trim(), noH: document.documentElement.scrollWidth <= innerWidth };
  });
  check(r.bg === r.deep, `${label}: html background ${r.bg} equals resolved --wash-deep ${r.deep}`);
  check(r.noH, `${label}: no horizontal scroll`);
  check(r.deep !== "rgb(61, 11, 92)", `${label}: deep is not the CSS default purple`);
  return r;
}

try {
  for (const name of names) {
    await seedOnly(name);
    for (const [tag, vp] of [["desk", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]) {
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript(() => { localStorage.setItem("ttunes.look", "afterglow"); });
      await ctx.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: solidPng(COVERS[name]) }));
      const page = await ctx.newPage();
      await page.goto(BASE);
      await page.getByTestId("now-title").waitFor();
      const idle = await verify(page, `${name} ${tag} idle`);
      washes[name] ??= await page.evaluate(() => Object.fromEntries(["hot", "mid", "deep"].map((k) => [k, document.documentElement.style.getPropertyValue(`--wash-${k}`)])));
      check(idle.hot.toLowerCase() !== "#c93c00", `${name} ${tag}: wash came from the cover (hot ${idle.hot})`);
      if (tag === "desk") {
        const png = await page.screenshot({ clip: { x: 10, y: 400, width: 1, height: 1 } });
        const px = await page.evaluate(async (b64) => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode(); const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }, png.toString("base64"));
        const want = idle.deep.match(/\d+/g).map(Number);
        check(px.every((v, i) => Math.abs(v - want[i]) <= 1), `${name} desk: frame pixel (10,400) rgb(${px}) equals --wash-deep rgb(${want})`);
      }
      if (SHOTS) await page.screenshot({ path: `${SHOTS}wash-${name}-${tag}-idle.png` });
      if (tag === "phone") for (const w of [320, 375, 390]) {
        await page.setViewportSize({ width: w, height: 700 });
        check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} @${w}: no horizontal scroll`);
      }
      await page.setViewportSize(vp);
      await page.getByRole("button", { name: /play/i }).first().click();
      await verify(page, `${name} ${tag} playing`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}wash-${name}-${tag}-playing.png` });
      await ctx.close();
    }
  }
  // A song change teal -> red: the same custom properties useWash sets, caught 700ms into the 1.4s transition.
  await seedOnly("teal");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => localStorage.setItem("ttunes.look", "afterglow"));
  await ctx.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: solidPng(COVERS.teal) }));
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.getByTestId("now-title").waitFor();
  await page.waitForTimeout(2200);
  await page.evaluate((w) => { for (const k of ["hot", "mid", "deep"]) document.documentElement.style.setProperty(`--wash-${k}`, w[k]); }, washes.red);
  await page.waitForTimeout(700);
  const both = await page.evaluate(() => [document.documentElement, document.querySelector(".shell")].map((e) => getComputedStyle(e).getPropertyValue("--wash-deep").trim()));
  check(both[0] === both[1], `700ms after a change html and .shell --wash-deep match (${both})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}wash-transition-teal-red-700ms.png` });
  await ctx.close();
  console.log("E2E PASS");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
