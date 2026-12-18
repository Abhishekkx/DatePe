import { z } from "zod";

/**
 * Everything Gemini is allowed to tell us. Fixed choices only, and no score:
 * the points are decided in lib/scoring.
 */
const note = z.string().describe("One short sentence (max 20 words) naming something visible in this photo.");

export const observationsSchema = z.object({
  foregroundPeople: z
    .number()
    .min(0)
    .max(20)
    .describe("People who share the foreground. Do not count small passers-by in the background."),
  faceVisibility: z.enum(["clear", "partly_covered", "mostly_hidden", "none"]),
  faceCovering: z
    .enum(["none", "sunglasses", "mask", "hand_or_object", "hair", "shadow"])
    .describe(
      "What hides the FACE itself. Turbans, hijabs, caps, prescription glasses, beards and medical devices that leave the face visible are 'none'.",
    ),
  eyes: z.enum(["to_camera", "looking_away", "closed", "not_visible"]),
  expression: z
    .enum(["warm", "relaxed", "tense", "not_readable"])
    .describe("'relaxed' includes calm, serious or neutral faces at ease. 'tense' means visibly uncomfortable."),
  lighting: z.enum(["even", "soft_directional", "harsh", "backlit", "dim", "colour_cast"]).describe(
    "Judge the light in the scene, never the person's skin tone.",
  ),
  focus: z.enum(["sharp", "slightly_soft", "blurry"]).describe("Focus on the main person."),
  framing: z.enum(["close_up", "head_and_shoulders", "waist_up", "full_body", "far_away"]),
  pose: z.enum(["open", "neutral", "awkward"]).describe("Disability or use of a mobility aid is never 'awkward'."),
  cameraAngle: z.enum(["eye_level", "slightly_off", "extreme"]),
  background: z.enum(["clean", "adds_context", "busy", "messy", "distracting_people"]),
  editing: z.enum(["none", "light", "heavy"]).describe("Visible beauty filters, stickers or heavy retouching."),
  overlays: z
    .enum(["none", "text_or_logo", "screenshot", "photo_of_photo"])
    .describe("Text, watermarks or app interface on top of the photo."),
  realPhoto: z
    .enum(["yes", "unsure", "no"])
    .describe("'no' only when it is obviously a drawing, cartoon, render or an object instead of a photo."),
  safety: z
    .array(
      z.enum(["sexual_content", "violence", "weapon", "drugs", "hate_symbol", "child_in_focus", "private_information"]),
    )
    .describe(
      "Only clear cases. 'private_information' is a readable phone number, address, ID card or social handle. Empty when there is nothing.",
    ),
  notes: z.object({
    face: note,
    lighting: note,
    sharpness: note,
    expression: note,
    framing: note,
    background: note,
    authenticity: note,
  }),
});

export type Observations = z.infer<typeof observationsSchema>;
export type SafetyFlag = Observations["safety"][number];
