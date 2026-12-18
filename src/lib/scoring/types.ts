export type FactorId =
  | "face"
  | "lighting"
  | "sharpness"
  | "expression"
  | "framing"
  | "background"
  | "authenticity";

/** A rectangle in fractions of the photo: 0 is left/top, 1 is right/bottom. */
export type Box = { x: number; y: number; width: number; height: number };

/** What the browser measured from the pixels. `null` means it could not be measured. */
export type Measurements = {
  width: number;
  height: number;
  /** Brightness (0-255) that only the brightest 5% of the photo exceeds. */
  brightest: number;
  /** Detail on the main person, adjusted for contrast so skin tone does not change it. */
  detail: number | null;
  faceReader: "ready" | "unavailable";
  /** Faces at least half as tall as the main one. */
  faceCount: number;
  face: FaceReading | null;
  /** Years since the camera says the photo was taken. */
  ageYears: number | null;
};

export type FaceReading = {
  box: Box;
  /** 0 = left and right halves equally bright, 1 = one side far darker. */
  sideDifference: number;
  /** Share of the face that is burnt out to white. */
  burntOut: number;
  /** Degrees turned away from the camera. */
  turn: number;
  smile: number;
  eyesClosed: number;
};

export type Fix = {
  id: string;
  title: string;
  how: string;
  /** `crop` can be done now; `retake` needs a new photo. */
  kind: "crop" | "edit" | "retake";
};

/** One line of the points ledger. */
export type Check = {
  id: string;
  factor: FactorId;
  label: string;
  earned: number;
  max: number;
  /** Points this line would have once its fix is done. */
  reach: number;
  finding: string;
  basis: "Measured" | "AI" | "Measured + AI";
  /** Set when our measurement and the AI disagreed: says which we used and why. */
  correction?: string;
  fix?: Fix;
};

/** A hard limit on the total, for problems that good light cannot make up for. */
export type Cap = { id: string; limit: number; reason: string; blocks: boolean; liftedBy: string | null };

export type Verdict = "use" | "fix" | "dont";

export type Report = {
  checks: Check[];
  caps: Cap[];
  fixes: FixGroup[];
  /** Where the face is, for the pencil marks. */
  face: Box | null;
  crop: Box | null;
  notes: Partial<Record<FactorId, string>>;
};

export type FixGroup = Fix & { checkIds: string[] };

export type Result = {
  /** Points out of 100 before limits. */
  raw: number;
  /** Points out of 100 after limits. */
  points: number;
  /** Rating out of 10. */
  rating: number;
  verdict: Verdict;
  /** The limit that is holding the score down, if any. */
  cap: Cap | null;
};
