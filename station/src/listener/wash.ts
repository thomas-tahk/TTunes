// Colours for the page background, pulled from the current song's thumbnail. Pure maths here; the canvas read is in useWash.ts.
export type Rgb = [number, number, number];
export interface Wash {
  hot: string;
  mid: string;
  deep: string;
}

/** The look when extraction fails: magenta -> orange -> violet, already darkened to pass AA with white text. */
export const FALLBACK_WASH: Wash = { hot: "#C93C00", mid: "#C2185B", deep: "#3D0B5C" };
const AA = 4.85; // 4.5 plus room for the gradient: the blend between two colours can be lighter than both (wash.test.ts)

const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
/** Contrast ratio of white text on this colour. */
export const whiteContrast = (rgb: Rgb) => 1.05 / (luminance(rgb) + 0.05);

type Lch = { L: number; C: number; h: number };
const delin = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp255 = (v: number) => Math.min(255, Math.max(0, Math.round(v)));

export function rgbToOklch([r, g, b]: Rgb): Lch {
  const [lr, lg, lb] = [channel(r), channel(g), channel(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

export const oklchToLinear = ({ L, C, h }: Lch): Rgb => {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
const inGamut = (rgb: Rgb) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);
/** sRGB for this OKLCH colour; lowers chroma (never hue) until it fits the screen. */
export function oklchToRgb(c: Lch): Rgb {
  let lch = c;
  for (let i = 0; i < 60 && !inGamut(oklchToLinear(lch)); i++) lch = { ...lch, C: lch.C - 0.005 };
  return oklchToLinear(lch).map((v) => clamp255(delin(Math.min(1, Math.max(0, v))))) as Rgb;
}

const CHROMA_FLOOR = 0.1;
const MIN_CHROMA = 0.06; // below this the picture is effectively grey
/** Yellow turns olive when darkened, so it is rotated to burnt orange first; yellow-green goes on to a clean green. */
const warm = (h: number) => (h >= 70 && h <= 120 ? 55 : h > 120 && h < 135 ? 140 : h);

/** Holds hue, steps lightness down 0.02 at a time until white text reaches AA, keeping chroma at `minChroma` or more (as far as the screen allows at each step). */
export function darkenForWhiteText(rgb: Rgb, minChroma = CHROMA_FLOOR): Rgb {
  const { L, C, h } = rgbToOklch(rgb);
  const hue = warm(h);
  const chroma = Math.max(C, minChroma);
  let out = rgb;
  for (let l = Math.min(L, 0.9); l > 0; l -= 0.02) {
    out = oklchToRgb({ L: l, C: chroma, h: hue });
    if (whiteContrast(out) >= AA) break;
  }
  return out;
}

export const toHex = (rgb: Rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function hueOf([r, g, b]: Rgb): { hue: number; sat: number; val: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let hue = 0;
  if (d > 0) {
    if (max === r) hue = ((g - b) / d + 6) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
  }
  return { hue: hue * 60, sat: max === 0 ? 0 : d / max, val: max / 255 };
}

const BUCKETS = 12;

const MID_SHIFT = 75; // degrees from the song's hue toward magenta
const MAGENTA = 330;
/** The second colour: the hue moved along the shortest arc toward magenta, so the blend stays saturated (an opposite hue crosses olive/grey).
 *  Greens (100-150 degrees) go toward blue instead: the short way round runs through olive. */
export function midHue(hue: number): number {
  if (hue >= 100 && hue <= 150) return hue + 80;
  const arc = ((MAGENTA - hue + 540) % 360) - 180; // signed shortest arc to magenta
  if (Math.abs(arc) < 20) return (hue - Math.sign(arc || 1) * 60 + 360) % 360; // already magenta: step away instead
  return (hue + Math.sign(arc) * Math.min(MID_SHIFT, Math.abs(arc)) + 360) % 360;
}

const MID_CHROMA = 0.16;
const DEEP_L = [0.26, 0.28, 0.3, 0.32, 0.34];
function maxChroma(L: number, h: number): number {
  let c = 0.3;
  while (c > 0 && !inGamut(oklchToLinear({ L, C: c, h }))) c -= 0.005;
  return Math.max(c, 0);
}
/** Darkest lightness in 0.26-0.34 where the hue can reach chroma 0.08; otherwise 0.34 at the most chroma the screen allows. */
function deepColour(hue: number, chroma: number): Rgb {
  const L = DEEP_L.find((l) => maxChroma(l, hue) >= 0.08) ?? DEEP_L[DEEP_L.length - 1];
  return oklchToRgb({ L, C: Math.min(Math.max(chroma, 0.08), 0.12, maxChroma(L, hue)), h: hue });
}

/** Strongest hue family of a flat RGBA picture, weighted by how vivid it is; null when nothing is vivid. */
function dominantColour(pixels: ArrayLike<number>): Rgb | null {
  const sums = Array.from({ length: BUCKETS }, () => ({ w: 0, rgb: [0, 0, 0] as Rgb }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const rgb: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const { hue, sat, val } = hueOf(rgb);
    const w = sat * sat * val;
    if (pixels[i + 3] < 128 || w < 0.02) continue;
    const slot = sums[Math.floor(hue / (360 / BUCKETS)) % BUCKETS];
    slot.w += w;
    rgb.forEach((v, c) => (slot.rgb[c] += v * w));
  }
  const top = sums.reduce((best, s) => (s.w > best.w ? s : best));
  return top.w > 0 ? (top.rgb.map((v) => Math.round(v / top.w)) as Rgb) : null;
}

/** `pixels` is flat RGBA; null when the picture is grey/black so the caller falls back. */
export function washFromPixels(pixels: ArrayLike<number>): Wash | null {
  const first = dominantColour(pixels);
  const f = first && rgbToOklch(first);
  if (!first || !f || f.C < MIN_CHROMA) return null;
  const h = warm(f.h);
  const mid = darkenForWhiteText(oklchToRgb({ L: f.L, C: f.C, h: midHue(h) }), MID_CHROMA);
  // Deep is far darker than AA needs; darkenForWhiteText would re-raise its chroma, so it is built directly.
  return { hot: toHex(darkenForWhiteText(first)), mid: toHex(mid), deep: toHex(deepColour(h, f.C)) };
}
