import type { Observations } from "@/lib/vision/observations";
import { LIMITS, POINTS } from "./config";
import { gradeFaceSize, gradeFraming, gradePlacement, gradeResolution, gradeShape, suggestCrop } from "./framing";
import type { Check, Fix, Measurements } from "./types";

/**
 * Turns measurements and observations into ledger lines.
 * One function per factor. Where the pixels and the AI disagree, the rule says who wins and records it.
 */

const FIX = {
  showFace: {
    id: "show-face",
    title: "Show your whole face",
    how: "Move hair, hands, phone or shadow away so both eyes and your mouth are visible.",
    kind: "retake",
  },
  sunglasses: {
    id: "sunglasses",
    title: "Take the sunglasses off",
    how: "Same spot, same pose, eyes visible. Keep the sunglasses photo for later in your profile if you love it.",
    kind: "retake",
  },
  solo: {
    id: "solo",
    title: "Use a photo of only you",
    how: "Nobody should have to guess which one you are. Crop the others out, or save the group photo for a later slot.",
    kind: "retake",
  },
  light: {
    id: "light",
    title: "Turn to face a window",
    how: "Stand a step or two from a window or in open shade with the light in front of you. Switch the ceiling light off.",
    kind: "retake",
  },
  brighten: {
    id: "brighten",
    title: "Brighten the photo",
    how: "Raise exposure in your phone’s editor until the scene looks like daylight. If it turns grainy, retake it in better light.",
    kind: "edit",
  },
  focus: {
    id: "focus",
    title: "Get the focus on your eyes",
    how: "Wipe the lens, tap your face on the screen, then hold still or use the timer.",
    kind: "retake",
  },
  resolution: {
    id: "resolution",
    title: "Upload the original file",
    how: "Photos forwarded on chat apps or screenshotted lose detail. Use the one from your camera roll.",
    kind: "edit",
  },
  expression: {
    id: "expression",
    title: "Try one with a real smile",
    how: "Think of someone who makes you laugh and take ten in a row. The fourth or fifth usually looks least posed.",
    kind: "retake",
  },
  eyes: {
    id: "eyes",
    title: "Look into the lens",
    how: "Look at the camera itself, not at yourself on the screen.",
    kind: "retake",
  },
  crop: {
    id: "crop",
    title: "Crop to the pencil frame",
    how: "The dashed frame on your photo is a 4:5 crop with your face at a readable size.",
    kind: "crop",
  },
  stepBack: {
    id: "reframe",
    title: "Move the camera further away",
    how: "Hold it at least an arm’s length away, or prop it up and use the timer. Leave space above your head.",
    kind: "retake",
  },
  stepCloser: {
    id: "reframe",
    title: "Fill more of the frame",
    how: "Take it again from the chest or waist up, with your face near the middle and space above your head.",
    kind: "retake",
  },
  pose: {
    id: "pose",
    title: "Open up the pose",
    how: "Camera at eye height, shoulders slightly turned, arms relaxed.",
    kind: "retake",
  },
  background: {
    id: "background",
    title: "Simplify what is behind you",
    how: "Move two steps away from the clutter, or turn so a plain wall, trees or a street fills the background.",
    kind: "retake",
  },
  unfiltered: {
    id: "unfiltered",
    title: "Use the version without filters",
    how: "Light colour edits are fine. Anything that smooths skin or changes your face will show when you meet.",
    kind: "edit",
  },
  clean: {
    id: "clean",
    title: "Use the clean original",
    how: "Choose the photo without text, logos, app buttons or a second screen in it.",
    kind: "edit",
  },
  recent: {
    id: "recent",
    title: "Pick something from this year",
    how: "Your match should recognise you at the door.",
    kind: "retake",
  },
} satisfies Record<string, Fix>;

type Draft = Omit<Check, "reach"> & { reach?: number };

/** A line at full points needs no fix; otherwise its fix takes it to the maximum unless stated. */
function line(draft: Draft): Check {
  const full = draft.earned >= draft.max;
  return { ...draft, reach: draft.reach ?? draft.max, fix: full ? undefined : draft.fix };
}

export function faceChecks(m: Measurements, ai: Observations): Check[] {
  const sunglasses = ai.faceCovering === "sunglasses";
  let visibility: keyof typeof POINTS.faceClear =
    ai.faceVisibility === "clear" ? "clear" : ai.faceVisibility === "partly_covered" ? "partly" : "hidden";
  let correction: string | undefined;
  if (sunglasses) {
    visibility = "sunglasses";
  } else if (visibility === "hidden" && m.face) {
    visibility = "partly";
    correction = "The AI saw no clear face, but our face reader found one. Scored as partly covered.";
  }

  const people = ai.foregroundPeople;
  const several = people >= 2 || m.faceCount >= 2;
  const nobody = !several && people < 1 && !m.face;
  const onePerson = several ? "several" : nobody ? "nobody" : "one";

  return [
    line({
      id: "faceClear",
      factor: "face",
      label: "Face is clear",
      max: POINTS.faceClear.clear,
      earned: POINTS.faceClear[visibility],
      finding: {
        clear: "Your face is fully visible.",
        partly: "Something covers part of your face.",
        sunglasses: "Sunglasses hide your eyes.",
        hidden: "Your face can’t be seen.",
      }[visibility],
      basis: "Measured + AI",
      correction,
      fix: sunglasses ? FIX.sunglasses : FIX.showFace,
    }),
    line({
      id: "onePerson",
      factor: "face",
      label: "Only you in the photo",
      max: POINTS.onePerson.one,
      earned: POINTS.onePerson[onePerson],
      finding: {
        one: "You are the only person in focus.",
        several: `${Math.max(people, m.faceCount)} people share the photo, so it’s unclear which one is you.`,
        nobody: "We couldn’t find a person in this photo.",
      }[onePerson],
      basis: "Measured + AI",
      correction:
        several && (people >= 2) !== (m.faceCount >= 2) && m.faceReader === "ready"
          ? `The AI counted ${people} and our face reader counted ${m.faceCount}. We used the higher number.`
          : undefined,
      fix: FIX.solo,
    }),
  ];
}

export function lightingChecks(m: Measurements, ai: Observations): Check[] {
  const { good, low } = LIMITS.brightness;
  const brightness = m.brightest >= good ? "good" : m.brightest >= low ? "low" : "dark";

  let light: keyof typeof POINTS.lightOnFace = ai.lighting;
  let correction: string | undefined;
  const turned = m.face !== null && m.face.turn > 25;
  const uneven = m.face !== null && !turned && m.face.sideDifference > LIMITS.sideDifference.uneven;
  const burnt = m.face !== null && m.face.burntOut > LIMITS.burntOut;

  if (light === "dim" && brightness === "good") {
    light = "even";
    correction =
      "The AI called the light dim, but the scene measures bright enough. We ignored the AI, because this mistake is more likely with darker skin.";
  } else if ((light === "even" || light === "soft_directional") && (uneven || burnt)) {
    light = "uneven";
    correction = burnt
      ? "The AI called the light good, but part of your face measures as burnt out to white."
      : "The AI called the light good, but one side of your face measures much darker than the other.";
  } else if (light === "harsh" && m.face && !turned && !burnt && m.face.sideDifference < LIMITS.sideDifference.even) {
    light = "uneven";
    correction = "The AI called the light harsh, but both sides of your face measure about the same. Scored between the two.";
  }

  return [
    line({
      id: "brightness",
      factor: "lighting",
      label: "Scene is bright enough",
      max: POINTS.brightness.good,
      earned: POINTS.brightness[brightness],
      finding: {
        good: "The scene has enough light.",
        low: "The whole photo is a little dark.",
        dark: "The whole photo is too dark.",
      }[brightness],
      basis: "Measured",
      fix: FIX.brighten,
    }),
    line({
      id: "lightOnFace",
      factor: "lighting",
      label: "Light on your face",
      max: POINTS.lightOnFace.even,
      earned: POINTS.lightOnFace[light],
      finding: {
        even: "Light falls evenly on your face.",
        soft_directional: "Soft light from one side gives your face shape.",
        colour_cast: "Coloured light tints the photo.",
        uneven: "The light on your face is uneven.",
        harsh: "Hard light makes strong shadows or bright patches.",
        dim: "Your face is in low light.",
        backlit: "The light is behind you, so your face is in shadow.",
      }[light],
      basis: "Measured + AI",
      correction,
      fix: FIX.light,
    }),
  ];
}

const FOCUS_LEVELS = ["blurry", "soft", "sharp"] as const;

export function sharpnessChecks(m: Measurements, ai: Observations): Check[] {
  const aiLevel = { blurry: 0, slightly_soft: 1, sharp: 2 }[ai.focus];
  const measured =
    m.detail === null ? aiLevel : m.detail >= LIMITS.detail.sharp ? 2 : m.detail >= LIMITS.detail.soft ? 1 : 0;
  // One step apart: take the stricter. Two steps apart: one of them is wrong, so meet in the middle.
  const level = Math.abs(measured - aiLevel) === 2 ? 1 : Math.min(measured, aiLevel);
  const focus = FOCUS_LEVELS[level] ?? "soft";
  const resolution = gradeResolution(m.width, m.height);

  return [
    line({
      id: "focus",
      factor: "sharpness",
      label: "Face is in focus",
      max: POINTS.focus.sharp,
      earned: POINTS.focus[focus],
      finding: {
        sharp: "Your face is in focus.",
        soft: "Your face is slightly soft.",
        blurry: "Your face is blurry.",
      }[focus],
      basis: m.detail === null ? "AI" : "Measured + AI",
      correction:
        measured !== aiLevel
          ? `We measured "${FOCUS_LEVELS[measured]}" and the AI said "${FOCUS_LEVELS[aiLevel]}". Scored as "${focus}".`
          : undefined,
      fix: FIX.focus,
    }),
    line({
      id: "resolution",
      factor: "sharpness",
      label: "Enough pixels",
      max: POINTS.resolution.high,
      earned: POINTS.resolution[resolution],
      finding: `${m.width} × ${m.height} pixels. ${
        {
          high: "Plenty for any phone.",
          medium: "Fine, with little room to crop.",
          low: "It will look soft on newer phones.",
          tiny: "Too small for a profile photo.",
        }[resolution]
      }`,
      basis: "Measured",
      fix: FIX.resolution,
    }),
  ];
}

export function expressionChecks(m: Measurements, ai: Observations): Check[] {
  const eyesHidden = ai.faceCovering === "sunglasses" || ai.eyes === "not_visible";

  let expression: keyof typeof POINTS.expression = ai.expression;
  let expressionFix: string | undefined;
  if (m.face && expression === "warm" && m.face.smile < LIMITS.smile.none) {
    expression = "relaxed";
    expressionFix = "The AI saw a smile, but we measured almost none. Scored as relaxed.";
  } else if (m.face && expression === "tense" && m.face.smile > LIMITS.smile.clear) {
    expression = "relaxed";
    expressionFix = "The AI read the face as tense, but we measured a clear smile. Scored as relaxed.";
  }

  let eyes: keyof typeof POINTS.eyes = eyesHidden ? "not_visible" : ai.eyes;
  let eyesCorrection: string | undefined;
  if (eyes === "to_camera" && m.face && m.face.turn > 40) {
    eyes = "looking_away";
    eyesCorrection = `The AI said you face the camera, but your head measures ${Math.round(m.face.turn)}° turned away.`;
  } else if (eyes === "closed" && m.face && m.face.eyesClosed < 0.3) {
    eyes = "looking_away";
    eyesCorrection = "The AI said your eyes are closed, but they measure open. This protects naturally narrow eyes.";
  }

  return [
    line({
      id: "expression",
      factor: "expression",
      label: "Expression",
      max: POINTS.expression.warm,
      earned: POINTS.expression[expression],
      finding: {
        warm: "Your expression looks warm and natural.",
        relaxed: "You look calm. That’s a good photo; a smile is an easy extra.",
        tense: "The expression looks a bit stiff.",
        not_readable: "Your expression can’t be read.",
      }[expression],
      basis: m.face ? "Measured + AI" : "AI",
      correction: expressionFix,
      fix: expression === "not_readable" ? FIX.showFace : FIX.expression,
    }),
    line({
      id: "eyes",
      factor: "expression",
      label: "Eye contact",
      max: POINTS.eyes.to_camera,
      earned: POINTS.eyes[eyes],
      finding: {
        to_camera: "You are looking at the camera.",
        looking_away: "You are looking away. It can work, but it connects less.",
        closed: "Your eyes are closed.",
        not_visible: "Your eyes can’t be seen.",
      }[eyes],
      basis: m.face ? "Measured + AI" : "AI",
      correction: eyesCorrection,
      fix: ai.faceCovering === "sunglasses" ? FIX.sunglasses : eyes === "not_visible" ? FIX.showFace : FIX.eyes,
    }),
  ];
}

/** Used only when the face reader could not give us a size. */
const SIZE_FROM_AI = {
  close_up: "near",
  head_and_shoulders: "ideal",
  waist_up: "ideal",
  full_body: "poor",
  far_away: "bad",
} as const;

export function framingChecks(
  m: Measurements,
  ai: Observations,
): { checks: Check[]; crop: ReturnType<typeof suggestCrop> } {
  const box = m.face?.box ?? null;
  const size = box ? gradeFaceSize(box.height) : SIZE_FROM_AI[ai.framing];
  const place = box ? gradePlacement(box) : ai.faceVisibility === "none" ? "cut" : "good";
  const shape = gradeShape(m.width, m.height);
  const crop = box ? suggestCrop(box, m.width, m.height) : null;
  const now = box ? gradeFraming(box, m.width, m.height) : null;

  const tooBig = box ? box.height > LIMITS.faceSize.ideal[1] : ai.framing === "close_up";
  const percent = box ? `Your face is ${Math.round(box.height * 100)}% of the photo’s height.` : "";
  const retake = tooBig ? FIX.stepBack : FIX.stepCloser;

  // Cropping is the fix for every framing line it improves; a retake covers the rest.
  const viaCrop = (id: "faceSize" | "placement" | "shape") =>
    crop && now && crop.grades[id] > now[id] ? { fix: FIX.crop, reach: crop.grades[id] } : { fix: retake };

  const poseLevel =
    ai.pose === "awkward" || ai.cameraAngle === "extreme"
      ? "awkward"
      : ai.pose === "open" && ai.cameraAngle === "eye_level"
        ? "good"
        : "neutral";

  return {
    crop,
    checks: [
      line({
        id: "faceSize",
        factor: "framing",
        label: "Face size",
        max: POINTS.faceSize.ideal,
        earned: POINTS.faceSize[size],
        finding: `${percent} ${
          size === "ideal" ? "Easy to read in a small preview." : tooBig ? "That’s too close." : "That’s hard to see in a small preview."
        }`.trim(),
        basis: box ? "Measured" : "AI",
        ...viaCrop("faceSize"),
      }),
      line({
        id: "placement",
        factor: "framing",
        label: "Position",
        max: POINTS.placement.good,
        earned: POINTS.placement[place],
        finding: {
          good: "Your face sits well in the frame.",
          off: "Your face is off to one side.",
          cut: "Your face touches or leaves the edge of the photo.",
        }[place],
        basis: box ? "Measured" : "AI",
        ...viaCrop("placement"),
      }),
      line({
        id: "shape",
        factor: "framing",
        label: "Photo shape",
        max: POINTS.shape.portrait,
        earned: POINTS.shape[shape],
        finding: {
          portrait: "The shape fits a profile card.",
          wide: "It’s wider than a profile card, so the sides will be cut.",
          banner: "It’s far too wide or tall for a profile card.",
        }[shape],
        basis: "Measured",
        ...viaCrop("shape"),
      }),
      line({
        id: "pose",
        factor: "framing",
        label: "Pose and camera height",
        max: POINTS.pose.good,
        earned: POINTS.pose[poseLevel],
        finding: {
          good: "Open pose with the camera at eye height.",
          neutral: "Pose and camera height are fine, not yet inviting.",
          awkward: "The pose or camera angle works against you.",
        }[poseLevel],
        basis: "AI",
        fix: FIX.pose,
      }),
    ],
  };
}

export function backgroundChecks(_m: Measurements, ai: Observations): Check[] {
  return [
    line({
      id: "background",
      factor: "background",
      label: "What is behind you",
      max: POINTS.background.clean,
      earned: POINTS.background[ai.background],
      finding: {
        clean: "A calm background keeps attention on you.",
        adds_context: "The background says something about you.",
        busy: "The background is busy and competes with you.",
        distracting_people: "Other people behind you pull attention away.",
        messy: "Clutter behind you is the first thing people notice.",
      }[ai.background],
      basis: "AI",
      fix: FIX.background,
    }),
  ];
}

export function authenticityChecks(m: Measurements, ai: Observations): Check[] {
  const exposesInfo = ai.safety.includes("private_information");
  const original = ai.overlays === "none" && ai.realPhoto !== "no" && !exposesInfo ? "yes" : "no";
  const old = m.ageYears !== null && m.ageYears >= LIMITS.oldPhotoYears;
  return [
    line({
      id: "editing",
      factor: "authenticity",
      label: "Filters",
      max: POINTS.editing.none,
      earned: POINTS.editing[ai.editing],
      finding: {
        none: "No obvious filter.",
        light: "It may have a light filter.",
        heavy: "It looks heavily filtered or retouched.",
      }[ai.editing],
      basis: "AI",
      fix: FIX.unfiltered,
    }),
    line({
      id: "original",
      factor: "authenticity",
      label: "A clean original photo",
      max: POINTS.original.yes,
      earned: POINTS.original[original],
      finding:
        ai.realPhoto === "no"
          ? "This looks like a drawing or an object, not a photo of you."
          : exposesInfo
            ? "Private information can be read in the photo."
            : {
              none: "No text, logos or screenshot marks.",
              text_or_logo: "There is text or a logo on the photo.",
              screenshot: "This looks like a screenshot.",
              photo_of_photo: "This looks like a photo of another photo.",
            }[ai.overlays],
      basis: "AI",
      fix: FIX.clean,
    }),
    line({
      id: "recent",
      factor: "authenticity",
      label: "Recent",
      max: POINTS.recent.yes,
      earned: POINTS.recent[old ? "old" : "yes"],
      finding:
        m.ageYears === null
          ? "The file has no date, so we took no points off."
          : old
            ? `Your camera dated this ${Math.floor(m.ageYears)} years ago.`
            : "Your camera dated this within the last two years.",
      basis: "Measured",
      fix: FIX.recent,
    }),
  ];
}
