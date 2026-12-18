import { LIMITS, POINTS } from "./config";
import type { Box } from "./types";

const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;

export function gradeFaceSize(faceHeight: number): keyof typeof POINTS.faceSize {
  const { ideal, near, poor } = LIMITS.faceSize;
  if (within(faceHeight, ideal)) return "ideal";
  if (within(faceHeight, near)) return "near";
  return within(faceHeight, poor) ? "poor" : "bad";
}

export function gradePlacement(face: Box): keyof typeof POINTS.placement {
  const edge = 0.005;
  const cut =
    face.x < edge || face.y < edge || face.x + face.width > 1 - edge || face.y + face.height > 1 - edge;
  const centre = face.x + face.width / 2;
  if (cut || !within(centre, LIMITS.centre.off)) return "cut";
  return within(centre, LIMITS.centre.good) ? "good" : "off";
}

export function gradeShape(width: number, height: number): keyof typeof POINTS.shape {
  const ratio = width / height;
  if (ratio >= 0.5 && ratio <= 1.05) return "portrait";
  return ratio <= 1.6 ? "wide" : "banner";
}

export function gradeResolution(width: number, height: number): keyof typeof POINTS.resolution {
  const side = Math.min(width, height);
  const { high, medium, low } = LIMITS.shortSide;
  if (side >= high) return "high";
  if (side >= medium) return "medium";
  return side >= low ? "low" : "tiny";
}

export type FramingGrades = {
  faceSize: number;
  placement: number;
  shape: number;
  resolution: number;
};

export function gradeFraming(face: Box, width: number, height: number): FramingGrades {
  return {
    faceSize: POINTS.faceSize[gradeFaceSize(face.height)],
    placement: POINTS.placement[gradePlacement(face)],
    shape: POINTS.shape[gradeShape(width, height)],
    resolution: POINTS.resolution[gradeResolution(width, height)],
  };
}

const sum = (g: FramingGrades) => g.faceSize + g.placement + g.shape + g.resolution;

/** Finds a 4:5 crop that scores higher than the photo as it is, or null when cropping would not help. */
export function suggestCrop(
  face: Box,
  width: number,
  height: number,
): { box: Box; grades: FramingGrades } | null {
  const ratio = 4 / 5;
  const cropHeight = Math.min((face.height * height) / 0.34, height, width / ratio);
  const cropWidth = cropHeight * ratio;

  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  const left = clamp((face.x + face.width / 2) * width - cropWidth / 2, width - cropWidth);
  const top = clamp((face.y + face.height / 2) * height - cropHeight * 0.42, height - cropHeight);

  const box = { x: left / width, y: top / height, width: cropWidth / width, height: cropHeight / height };
  const grades = gradeFraming(
    {
      x: (face.x - box.x) / box.width,
      y: (face.y - box.y) / box.height,
      width: face.width / box.width,
      height: face.height / box.height,
    },
    cropWidth,
    cropHeight,
  );

  const stillSharp = Math.min(cropWidth, cropHeight) >= LIMITS.shortSide.medium;
  return stillSharp && sum(grades) > sum(gradeFraming(face, width, height)) ? { box, grades } : null;
}
