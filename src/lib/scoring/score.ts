import type { Observations, SafetyFlag } from "@/lib/vision/observations";
import { CAPS, FACTORS, VERDICT_AT, WEAK_FACTOR_LIMITS } from "./config";
import {
  authenticityChecks,
  backgroundChecks,
  expressionChecks,
  faceChecks,
  framingChecks,
  lightingChecks,
  sharpnessChecks,
} from "./rules";
import type { Cap, Check, FactorId, FixGroup, Measurements, Report, Result, Verdict } from "./types";

const SAFETY_REASON: Record<Exclude<SafetyFlag, "private_information">, string> = {
  sexual_content: "It contains nudity or sexual content.",
  violence: "It shows violence.",
  weapon: "It shows a weapon.",
  drugs: "It shows drugs.",
  hate_symbol: "It shows a hate symbol.",
  child_in_focus: "A child is in focus. Keep children out of dating photos.",
};

function findCaps(m: Measurements, ai: Observations, checks: Check[]): Cap[] {
  const earned = (id: string) => checks.find((c) => c.id === id)?.earned ?? 0;
  const cap = (id: keyof typeof CAPS, reason: string, liftedBy: string | null): Cap => ({
    id,
    reason,
    liftedBy,
    ...CAPS[id],
  });

  const caps: Cap[] = [];
  for (const flag of ai.safety) {
    caps.push(
      flag === "private_information"
        ? cap("privateInfo", "It shows private information such as a phone number or address.", "original")
        : cap("unsafe", SAFETY_REASON[flag], null),
    );
  }
  if (ai.realPhoto === "no") caps.push(cap("notAPhoto", "It isn’t a real photo of a person.", "original"));
  if (earned("faceClear") === 0) {
    const nobody = ai.faceVisibility === "none" && !m.face;
    caps.push(
      nobody
        ? cap("noFace", "There is no visible face.", "faceClear")
        : cap("faceHidden", "Your face is mostly hidden.", "faceClear"),
    );
  }
  if (earned("eyes") === 0) {
    const reason = ai.faceCovering === "sunglasses" ? "Sunglasses hide your eyes." : "Your eyes can’t be seen.";
    caps.push(cap("eyesHidden", reason, "eyes"));
  }
  if (checks.some((c) => c.id === "onePerson" && c.earned > 0 && c.earned < c.max)) {
    caps.push(cap("severalPeople", "It’s unclear which person is you.", "onePerson"));
  }
  if (earned("focus") === 0) caps.push(cap("blurry", "Your face is blurry.", "focus"));
  if (earned("brightness") === 0) caps.push(cap("tooDark", "The whole photo is too dark.", "brightness"));
  const size = checks.find((c) => c.id === "faceSize");
  if (size && size.earned <= 1) caps.push(cap("faceSize", size.finding, "faceSize"));
  return caps;
}

function weakFactorCap(checks: Check[], fixed: ReadonlySet<string>): Cap | null {
  const weak = (Object.keys(FACTORS) as FactorId[]).filter((factor) => {
    const own = checks.filter((c) => c.factor === factor);
    const points = own.reduce((sum, c) => sum + (fixed.has(c.id) ? c.reach : c.earned), 0);
    return points < own.reduce((sum, c) => sum + c.max, 0) / 2;
  });
  if (weak.length === 0) return null;
  const names = weak.map((f) => FACTORS[f].label.toLowerCase());
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return {
    id: "weak",
    limit: WEAK_FACTOR_LIMITS[Math.min(weak.length, WEAK_FACTOR_LIMITS.length - 1)]!,
    reason: `${list.charAt(0).toUpperCase()}${list.slice(1)} got less than half of the available points.`,
    blocks: false,
    liftedBy: null,
  };
}

/** Adds up the ledger, as it stands or with some checks fixed. */
export function settle(checks: Check[], caps: Cap[], fixed: ReadonlySet<string> = new Set()): Result {
  const raw = checks.reduce((sum, c) => sum + (fixed.has(c.id) ? c.reach : c.earned), 0);
  const active = caps.filter((c) => c.liftedBy === null || !fixed.has(c.liftedBy));
  const weak = weakFactorCap(checks, fixed);
  if (weak) active.push(weak);
  const lowest = active.reduce<Cap | null>((low, c) => (!low || c.limit < low.limit ? c : low), null);
  const points = lowest ? Math.min(raw, lowest.limit) : raw;

  let verdict: Verdict = points >= VERDICT_AT.use ? "use" : points >= VERDICT_AT.fix ? "fix" : "dont";
  if (active.some((c) => c.blocks)) verdict = "dont";

  return { raw, points, rating: points / 10, verdict, cap: lowest && raw > lowest.limit ? lowest : null };
}

export const checkIdsOf = (fixes: FixGroup[], ids: ReadonlySet<string>) =>
  new Set(fixes.filter((f) => ids.has(f.id)).flatMap((f) => f.checkIds));

/** One entry per fix, ordered so that each next step adds the most points. */
function planFixes(checks: Check[], caps: Cap[]): FixGroup[] {
  const groups = new Map<string, FixGroup>();
  for (const check of checks) {
    if (!check.fix) continue;
    const group = groups.get(check.fix.id) ?? { ...check.fix, checkIds: [] };
    group.checkIds.push(check.id);
    groups.set(check.fix.id, group);
  }

  const left = [...groups.values()];
  const plan: FixGroup[] = [];
  const done = new Set<string>();
  // Compare by final points first, then by raw points, because a limit can hide the gain of a fix.
  const value = (fix: FixGroup) => {
    const after = settle(checks, caps, new Set([...done, ...fix.checkIds]));
    return after.points * 1000 + after.raw;
  };
  while (left.length > 0) {
    left.sort((a, b) => value(b) - value(a));
    const next = left.shift()!;
    next.checkIds.forEach((id) => done.add(id));
    plan.push(next);
  }
  return plan;
}

export function buildReport(m: Measurements, ai: Observations): Report {
  const framing = framingChecks(m, ai);
  const checks = [
    ...faceChecks(m, ai),
    ...lightingChecks(m, ai),
    ...sharpnessChecks(m, ai),
    ...expressionChecks(m, ai),
    ...framing.checks,
    ...backgroundChecks(m, ai),
    ...authenticityChecks(m, ai),
  ];

  // A tighter crop has fewer pixels. Charge that to the crop so its gain is honest.
  const resolution = checks.find((c) => c.id === "resolution");
  const cropCostsPixels = framing.crop && resolution && framing.crop.grades.resolution < resolution.earned;
  if (cropCostsPixels) resolution.reach = framing.crop!.grades.resolution;

  const caps = findCaps(m, ai, checks);
  const fixes = planFixes(checks, caps);
  if (cropCostsPixels) fixes.find((f) => f.id === "crop")?.checkIds.push("resolution");

  return { checks, caps, fixes, face: m.face?.box ?? null, crop: framing.crop?.box ?? null, notes: ai.notes };
}
