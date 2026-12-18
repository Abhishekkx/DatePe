import type { FactorId } from "./types";

/**
 * Every number that decides a score lives in this file.
 * Change one and the app, the scoring page and the live fix preview all follow.
 * A test checks that the maximums still add up to 100.
 */

export const FACTORS: Record<FactorId, { label: string; why: string }> = {
  face: {
    label: "Face visibility",
    why: "People need to see who they would be meeting. Sunglasses lowered results in both the Photofeeler and the Hinge data.",
  },
  lighting: {
    label: "Lighting",
    why: "Photos that are too dark were rated less likeable in Photofeeler’s analysis of 800 profile photos.",
  },
  sharpness: {
    label: "Sharpness",
    why: "A soft or tiny photo hides the face and looks old on a modern phone screen.",
  },
  expression: {
    label: "Expression and eyes",
    why: "Smiling and looking at the camera work together. Studies disagree on how much, so a calm face keeps most of its points.",
  },
  framing: {
    label: "Framing and pose",
    why: "The face must read at thumbnail size, but a lens held too close lowers how trustworthy people look.",
  },
  background: {
    label: "Background",
    why: "It should say something about you or stay out of the way. Evidence here is thin, so it carries less weight.",
  },
  authenticity: {
    label: "Authenticity",
    why: "Filters and old photos set up a disappointing first date. No tool can prove a photo is real, so this carries the least.",
  },
};

/** Points for each outcome. The first value in each row is the maximum. */
export const POINTS = {
  // Face visibility: 25
  faceClear: { clear: 15, partly: 8, sunglasses: 4, hidden: 0 },
  onePerson: { one: 10, several: 2, nobody: 0 },
  // Lighting: 15
  brightness: { good: 6, low: 2, dark: 0 },
  lightOnFace: { even: 9, soft_directional: 9, colour_cast: 5, uneven: 4, harsh: 2, dim: 2, backlit: 1 },
  // Sharpness: 15
  focus: { sharp: 10, soft: 4, blurry: 0 },
  resolution: { high: 5, medium: 4, low: 2, tiny: 0 },
  // Expression and eyes: 15
  expression: { warm: 8, relaxed: 6, tense: 2, not_readable: 0 },
  eyes: { to_camera: 7, looking_away: 4, closed: 1, not_visible: 0 },
  // Framing and pose: 15
  faceSize: { ideal: 6, near: 3, poor: 1, bad: 0 },
  placement: { good: 4, off: 1, cut: 0 },
  shape: { portrait: 2, wide: 1, banner: 0 },
  pose: { good: 3, neutral: 1, awkward: 0 },
  // Background: 10
  background: { clean: 10, adds_context: 10, busy: 5, distracting_people: 3, messy: 1 },
  // Authenticity: 5
  editing: { none: 2, light: 1, heavy: 0 },
  original: { yes: 2, no: 0 },
  recent: { yes: 1, old: 0 },
} as const;

/** Limits in points out of 100. `blocks` forces "Don’t use this photo". */
export const CAPS = {
  unsafe: { limit: 10, blocks: true },
  noFace: { limit: 20, blocks: true },
  notAPhoto: { limit: 30, blocks: true },
  faceHidden: { limit: 40, blocks: true },
  privateInfo: { limit: 45, blocks: true },
  blurry: { limit: 40, blocks: false },
  severalPeople: { limit: 60, blocks: false },
  tooDark: { limit: 60, blocks: false },
  eyesHidden: { limit: 65, blocks: false },
  faceSize: { limit: 70, blocks: false },
} as const;

/**
 * Strong areas can't hide weak ones. A factor with less than half its points is weak,
 * and the number of weak factors sets a limit: none, one, two, three or more.
 */
export const WEAK_FACTOR_LIMITS = [100, 65, 55, 40] as const;

/** Rating out of 100 needed for each verdict. Anything lower is "don’t use". */
export const VERDICT_AT = { use: 70, fix: 45 } as const;

export const LIMITS = {
  /** Brightest 5% of the photo. Uses the whole scene, so a darker face is never "bad light". */
  brightness: { good: 150, low: 105 },
  /** Set by blurring one portrait step by step: crisp 0.67, 1px blur 0.06, 2px 0.012, 4px 0.004. */
  detail: { sharp: 0.08, soft: 0.01 },
  shortSide: { high: 1080, medium: 720, low: 480 },
  /** Face height (chin to forehead) as a share of photo height. */
  faceSize: { ideal: [0.18, 0.5], near: [0.12, 0.62], poor: [0.07, 0.75] },
  /** Centre of the face, left to right. */
  centre: { good: [0.28, 0.72], off: [0.15, 0.85] },
  sideDifference: { uneven: 0.45, even: 0.15 },
  burntOut: 0.08,
  smile: { clear: 0.5, none: 0.08 },
  eyesClosed: 0.6,
  oldPhotoYears: 2,
} as const;
