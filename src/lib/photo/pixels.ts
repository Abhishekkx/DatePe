import type { Box } from "@/lib/scoring/types";

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const luma = (data: Uint8ClampedArray, i: number) =>
  0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;

/** The brightness that only the brightest 5% of the photo exceeds. */
export function brightestLevel({ data }: Pixels): number {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) histogram[Math.round(luma(data, i))]!++;
  let remaining = (data.length / 4) * 0.05;
  for (let level = 255; level > 0; level--) {
    remaining -= histogram[level]!;
    if (remaining <= 0) return level;
  }
  return 0;
}

/**
 * Edge detail (Laplacian variance) divided by the overall contrast of the same area.
 * Dividing by contrast means a darker face is not read as a blurrier one.
 */
export function detailLevel({ data, width, height }: Pixels): number {
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = luma(data, i * 4);

  let edges = 0;
  let sum = 0;
  let squares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const centre = grey[i]!;
      const edge = 4 * centre - grey[i - 1]! - grey[i + 1]! - grey[i - width]! - grey[i + width]!;
      edges += edge * edge;
      sum += centre;
      squares += centre * centre;
      count++;
    }
  }
  const contrast = squares / count - (sum / count) ** 2;
  return contrast < 1 ? 0 : edges / count / contrast;
}

/** Share of an area that is burnt out to pure white. */
export function burntOutShare({ data, width, height }: Pixels, box: Box): number {
  let burnt = 0;
  let count = 0;
  const x1 = Math.min(width, Math.ceil((box.x + box.width) * width));
  const y1 = Math.min(height, Math.ceil((box.y + box.height) * height));
  for (let y = Math.max(0, Math.floor(box.y * height)); y < y1; y++) {
    for (let x = Math.max(0, Math.floor(box.x * width)); x < x1; x++) {
      if (luma(data, (y * width + x) * 4) >= 250) burnt++;
      count++;
    }
  }
  return count === 0 ? 0 : burnt / count;
}

/** Average brightness of small patches around the given points (fractions of the photo). */
export function patchBrightness(
  { data, width, height }: Pixels,
  points: { x: number; y: number }[],
  radius: number,
): number {
  let sum = 0;
  let count = 0;
  const r = Math.max(1, Math.round(radius * width));
  for (const point of points) {
    const cx = Math.round(point.x * width);
    const cy = Math.round(point.y * height);
    for (let y = Math.max(0, cy - r); y <= Math.min(height - 1, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(width - 1, cx + r); x++) {
        sum += luma(data, (y * width + x) * 4);
        count++;
      }
    }
  }
  return count === 0 ? 0 : sum / count;
}
