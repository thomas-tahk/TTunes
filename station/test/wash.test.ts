import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { darkenForWhiteText, FALLBACK_WASH, oklchToLinear, oklchToRgb, rgbToOklch, washFromPixels, whiteContrast, type Rgb } from "../src/listener/wash.ts";

const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const solid = (rgb: Rgb, n = 16) => Array.from({ length: n }, () => [...rgb, 255]).flat();

describe("wash", () => {
  it("fallback colours all pass AA with white text", () => {
    for (const hex of Object.values(FALLBACK_WASH)) expect(whiteContrast(rgbOf(hex))).toBeGreaterThanOrEqual(4.5);
  });

  it("darkens a light orange until white text passes AA", () => {
    expect(whiteContrast([255, 79, 0])).toBeLessThan(4.5);
    expect(whiteContrast(darkenForWhiteText([255, 79, 0]))).toBeGreaterThanOrEqual(4.5);
  });

  it("returns AA colours from a bright picture", () => {
    const wash = washFromPixels([...solid([255, 230, 0]), ...solid([0, 200, 255], 8)])!;
    for (const hex of Object.values(wash)) expect(whiteContrast(rgbOf(hex))).toBeGreaterThanOrEqual(4.5);
  });

  it("gives null for a grey picture so the caller falls back", () => {
    expect(washFromPixels(solid([120, 120, 120]))).toBeNull();
  });

  it.each([["yellow", "#F2D21B"], ["orange", "#F08A00"], ["olive-prone", "#B5A642"]])("%s cover gives a rich burnt-orange hot colour, not olive", (_n, hex) => {
    const hot = rgbToOklch(rgbOf(washFromPixels(solid(rgbOf(hex)))!.hot));
    expect(hot.h).toBeGreaterThanOrEqual(40);
    expect(hot.h).toBeLessThanOrEqual(65);
    expect(hot.C).toBeGreaterThanOrEqual(0.1);
  });

  it("passes AA with white text on every colour for a 216-swatch grid", () => {
    const steps = [10, 60, 110, 160, 210, 250];
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const wash = washFromPixels(solid([r, g, b]));
      if (wash) for (const hex of Object.values(wash)) expect(whiteContrast(rgbOf(hex)), `${[r, g, b]} -> ${hex}`).toBeGreaterThanOrEqual(4.6);
    }
  });

  // The page paints the blend between the colours, which can be lighter than both ends. The browser clips what the screen cannot show.
  it("white text passes AA all along the gradient, for the 216-swatch grid and a green cover", () => {
    const steps = [10, 60, 110, 160, 210, 250];
    const covers: Rgb[] = [rgbOf("#158400"), ...steps.flatMap((r) => steps.flatMap((g) => steps.map((b): Rgb => [r, g, b])))];
    const lowest = { ratio: Infinity, at: "" };
    for (const cover of covers) {
      const wash = washFromPixels(solid(cover));
      if (!wash) continue;
      const [hot, mid, deep] = [wash.hot, wash.mid, wash.deep].map((hex) => rgbToOklch(rgbOf(hex)));
      for (const [from, to] of [[hot, mid], [mid, deep]]) for (let t = 0; t <= 1; t += 0.05) {
        const turn = ((to.h - from.h + 540) % 360) - 180;
        const [r, g, b] = oklchToLinear({ L: from.L + (to.L - from.L) * t, C: from.C + (to.C - from.C) * t, h: (from.h + turn * t + 360) % 360 }).map((v) => Math.min(1, Math.max(0, v)));
        const ratio = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
        if (ratio < lowest.ratio) Object.assign(lowest, { ratio, at: `${cover} at ${t.toFixed(2)}` });
      }
    }
    expect(lowest.ratio, lowest.at).toBeGreaterThanOrEqual(4.5);
  });

  it("gives null for a tinted grey", () => {
    expect(washFromPixels(solid(rgbOf("#7A7060")))).toBeNull();
  });

  it.each([["yellow", "#F2D21B"], ["orange", "#F08A00"], ["red", "#DC1E28"], ["teal", "#0096A0"], ["blue", "#2050E0"], ["green", "#1EC83C"], ["lime", "#A0E020"], ["forest", "#1E7A32"], ["yellow-green", "#A0B000"], ["olive-drab", "#6B8E23"], ["chartreuse", "#8DB600"]])("%s: hot to mid to deep stays saturated and never crosses olive", (_n, hex) => {
    const wash = washFromPixels(solid(rgbOf(hex)))!;
    const a = rgbToOklch(rgbOf(wash.hot));
    const b = rgbToOklch(rgbOf(wash.mid));
    expect(a.C).toBeGreaterThanOrEqual(0.08);
    expect(b.C).toBeGreaterThanOrEqual(0.08);
    const dh = ((b.h - a.h + 540) % 360) - 180;
    expect(Math.abs(dh)).toBeLessThanOrEqual(120);
    const d = rgbToOklch(rgbOf(wash.deep));
    const dd = ((d.h - b.h + 540) % 360) - 180;
    for (let t = 0; t <= 1; t += 0.1) {
      for (const h of [(a.h + dh * t + 360) % 360, (b.h + dd * t + 360) % 360]) expect(h < 90 || h > 120, `t=${t} hue ${h}`).toBe(true);
    }
  });

  it("mid keeps chroma 0.15+ even when the cover is light (yellow)", () => {
    const mid = rgbToOklch(rgbOf(washFromPixels(solid(rgbOf("#F2D21B")))!.mid));
    expect(mid.C).toBeGreaterThanOrEqual(0.15);
  });

  it("deep keeps a visible tint (C >= 0.05, L <= 0.34) at every hue", () => {
    for (let h = 0; h < 360; h += 15) {
      const wash = washFromPixels(solid(oklchToRgb({ L: 0.7, C: 0.15, h })))!;
      const deep = rgbToOklch(rgbOf(wash.deep));
      expect(deep.C, `hue ${h} deep ${wash.deep}`).toBeGreaterThanOrEqual(0.05);
      expect(deep.L).toBeLessThanOrEqual(0.345);
      expect(whiteContrast(rgbOf(wash.deep))).toBeGreaterThanOrEqual(4.6);
    }
  });

  it("the shell gradient still interpolates in oklch", () => {
    expect(readFileSync("src/listener/themes/afterglow.css", "utf8")).toContain("in oklch");
  });
});
