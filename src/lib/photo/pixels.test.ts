import { describe, expect, it } from "vitest";
import { brightestLevel, burntOutShare, detailLevel, patchBrightness } from "./pixels";

function image(width: number, height: number, at: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([at(x, y), at(x, y), at(x, y), 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

describe("pixel measurements", () => {
  it("scores the same detail for the same texture on a darker face", () => {
    const texture = (x: number, y: number) => Math.sin(x * 1.3) * Math.cos(y * 1.1);
    const lighter = detailLevel(image(80, 80, (x, y) => 180 + 60 * texture(x, y)));
    const darker = detailLevel(image(80, 80, (x, y) => 70 + 25 * texture(x, y)));
    expect(darker / lighter).toBeCloseTo(1, 1);
  });

  it("reads smooth areas as less detailed than crisp ones", () => {
    const crisp = detailLevel(image(80, 80, (x, y) => ((x + y) % 2 ? 200 : 40)));
    const soft = detailLevel(image(80, 80, (x) => x * 2));
    expect(crisp).toBeGreaterThan(soft * 10);
  });

  it("finds brightness, burnt areas and patch averages", () => {
    const half = image(10, 10, (x) => (x < 5 ? 20 : 255));
    expect(brightestLevel(half)).toBe(255);
    expect(brightestLevel(image(10, 10, () => 60))).toBe(60);
    expect(burntOutShare(half, { x: 0, y: 0, width: 1, height: 1 })).toBeCloseTo(0.5);
    expect(patchBrightness(half, [{ x: 0.1, y: 0.5 }], 0.1)).toBeCloseTo(20);
  });
});
