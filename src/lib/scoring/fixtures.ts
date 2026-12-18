import type { Observations } from "@/lib/vision/observations";
import type { Measurements } from "./types";

/** A photo with nothing wrong. Tests change one thing at a time. */
export const goodMeasurements: Measurements = {
  width: 1200,
  height: 1500,
  brightest: 210,
  detail: 0.3,
  faceReader: "ready",
  faceCount: 1,
  face: {
    box: { x: 0.35, y: 0.2, width: 0.28, height: 0.34 },
    sideDifference: 0.1,
    burntOut: 0,
    turn: 5,
    smile: 0.8,
    eyesClosed: 0.1,
  },
  ageYears: 0.5,
};

export const goodObservations: Observations = {
  foregroundPeople: 1,
  faceVisibility: "clear",
  faceCovering: "none",
  eyes: "to_camera",
  expression: "warm",
  lighting: "even",
  focus: "sharp",
  framing: "head_and_shoulders",
  pose: "open",
  cameraAngle: "eye_level",
  background: "clean",
  editing: "none",
  overlays: "none",
  realPhoto: "yes",
  safety: [],
  notes: { face: "", lighting: "", sharpness: "", expression: "", framing: "", background: "", authenticity: "" },
};
