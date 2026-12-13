import { describe, expect, it } from "vitest";
import { darkenForWhiteText, FALLBACK_WASH, rgbToOklch, washFromPixels, whiteContrast, type Rgb } from "../src/listener/wash.ts";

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

  it("passes AA with white text on every colour for 200 random swatches", () => {
    for (let i = 0; i < 200; i++) {
      const rgb = [0, 0, 0].map(() => Math.floor(Math.random() * 256)) as Rgb;
      const wash = washFromPixels(solid(rgb));
      if (wash) for (const hex of Object.values(wash)) expect(whiteContrast(rgbOf(hex)), `${rgb} -> ${hex}`).toBeGreaterThanOrEqual(4.6);
    }
  });
});
