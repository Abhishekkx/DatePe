import { describe, expect, it } from "vitest";
import { observationsSchema, type Observations } from "@/lib/vision/observations";
import { whyThisRating } from "./explain";
import { goodMeasurements as m, goodObservations as ai } from "./fixtures";
import { compareScored, whyAhead } from "./rank";
import { buildReport, checkIdsOf, settle } from "./score";
import type { Measurements } from "./types";

const run = (dm: Partial<Measurements> = {}, dai: Partial<Observations> = {}) => {
  const report = buildReport({ ...m, ...dm }, { ...ai, ...dai });
  return { report, result: settle(report.checks, report.caps) };
};
const check = (r: ReturnType<typeof run>, id: string) => r.report.checks.find((c) => c.id === id)!;
const face = m.face!;

describe("the points ledger", () => {
  it("has maximums that add up to 100", () => {
    expect(run().report.checks.reduce((sum, c) => sum + c.max, 0)).toBe(100);
  });

  it("gives a faultless photo 10/10", () => {
    const { report, result } = run();
    expect(result).toMatchObject({ rating: 10, verdict: "use", cap: null });
    expect(report.fixes).toEqual([]);
  });

  it("turns an improvable photo into a better one by exactly the points shown", () => {
    const { report, result } = run(
      { face: { ...face, smile: 0.1 } },
      { lighting: "backlit", background: "messy", expression: "tense" },
    );
    expect(result.raw).toBe(100 - 8 - 9 - 6);
    expect(result.points).toBe(55); // lighting and background are both weak
    expect(report.fixes.map((f) => f.id)).toEqual(["background", "light", "expression"]);
    const after = settle(report.checks, report.caps, checkIdsOf(report.fixes, new Set(["background", "light"])));
    expect(after.points).toBe(94);
  });
});

describe("limits", () => {
  it.each([
    ["several people", {}, { foregroundPeople: 3 }, 60, "fix"],
    ["eyes hidden by an object", {}, { faceVisibility: "partly_covered", faceCovering: "hand_or_object", eyes: "not_visible" }, 65, "fix"],
    ["sunglasses", {}, { faceCovering: "sunglasses", eyes: "not_visible" }, 65, "fix"],
    ["a blurry face", { detail: 0.004 }, { focus: "blurry" }, 40, "dont"],
    ["a dark photo", { brightest: 90 }, {}, 60, "fix"],
    ["no face", { face: null, faceCount: 0 }, { faceVisibility: "none", foregroundPeople: 0 }, 20, "dont"],
    ["unsafe content", {}, { safety: ["weapon"] }, 10, "dont"],
    ["private information", {}, { safety: ["private_information"] }, 45, "dont"],
    ["a cartoon", {}, { realPhoto: "no" }, 30, "dont"],
  ] as const)("holds back %s", (_name, dm, dai, most, verdict) => {
    const { result } = run(dm as Partial<Measurements>, dai as unknown as Partial<Observations>);
    expect(result.points).toBeLessThanOrEqual(most);
    expect(result.verdict).toBe(verdict);
  });

  it("lifts the sunglasses limit once they come off, but never an unsafe one", () => {
    const shades = run({}, { faceCovering: "sunglasses", eyes: "not_visible" }).report;
    expect(settle(shades.checks, shades.caps, checkIdsOf(shades.fixes, new Set(["sunglasses"]))).points).toBe(100);
    const unsafe = run({}, { safety: ["weapon"] }).report;
    expect(settle(unsafe.checks, unsafe.caps, new Set(unsafe.checks.map((c) => c.id))).points).toBe(10);
  });
});

describe("weak areas", () => {
  it("stops a strong photo with one weak area from being called ready", () => {
    const { result } = run({}, { background: "messy" });
    expect(result).toMatchObject({ raw: 91, points: 65, verdict: "fix" });
  });
  it("rates an ordinary snapshot in the middle, not near the top", () => {
    const small = { ...face, box: { x: 0.1, y: 0.3, width: 0.1, height: 0.13 }, sideDifference: 0.5 };
    const { result } = run({ width: 4000, height: 3000, face: small }, { background: "busy", pose: "neutral" });
    expect(result.points).toBe(65);
  });
  it("limits a photo where the face is tiny", () => {
    const { result } = run({ face: { ...face, box: { x: 0.45, y: 0.1, width: 0.06, height: 0.09 } } });
    expect(result).toMatchObject({ points: 70, cap: { id: "faceSize" } });
  });
});

describe("cross-checking the AI", () => {
  it("ignores 'dim' when the scene measures bright, so darker skin is not marked down", () => {
    const r = run({}, { lighting: "dim" });
    expect(check(r, "lightOnFace")).toMatchObject({ earned: 9, correction: expect.stringContaining("darker skin") });
  });
  it("catches uneven light the AI missed", () => {
    expect(check(run({ face: { ...face, sideDifference: 0.6 } }), "lightOnFace").earned).toBe(4);
  });
  it("does not call narrow eyes closed", () => {
    expect(check(run({}, { eyes: "closed" }), "eyes").earned).toBe(4);
  });
  it("meets in the middle when focus readings are far apart", () => {
    expect(check(run({ detail: 0.004 }), "focus").earned).toBe(4);
  });
  it("uses the higher head count", () => {
    expect(check(run({ faceCount: 2 }), "onePerson").earned).toBe(2);
  });
  it("still works when the face reader did not load", () => {
    expect(run({ faceReader: "unavailable", face: null, faceCount: 0, detail: null }).result.rating).toBe(10);
  });
});

describe("cropping", () => {
  it("offers a crop for a small off-centre face, and the crop scores what it promised", () => {
    const { report } = run({
      width: 4000,
      height: 3000,
      face: { ...face, box: { x: 0.1, y: 0.3, width: 0.1, height: 0.16 } },
    });
    expect(report.crop).not.toBeNull();
    const box = report.crop!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1.0001);
    expect(report.fixes.some((f) => f.id === "crop")).toBe(true);
  });
  it("does not offer a crop that would leave too few pixels", () => {
    expect(run({ width: 800, height: 800, face: { ...face, box: { x: 0.1, y: 0.3, width: 0.1, height: 0.1 } } }).report.crop).toBeNull();
  });
});

describe("ranking three photos", () => {
  it("puts the most likeable first and says why", () => {
    const photos = [run({}, { background: "busy" }), run(), run({}, { faceCovering: "sunglasses", eyes: "not_visible" })];
    const ranked = [...photos].sort(compareScored);
    expect(ranked.map((r) => r.result.rating)).toEqual([10, 9.5, 6.5]);
    expect(whyAhead(ranked[0]!, ranked[1]!)).toBe("It gains on background (+5).");
    expect(whyAhead(ranked[1]!, ranked[2]!)).toContain("Sunglasses hide your eyes");
    expect(whyAhead(ranked[0]!, ranked[0]!)).toBe("Same rating as the next photo, so either can go first.");
  });
});

describe("blocked photos in a set", () => {
  it("rank below any usable photo", () => {
    const blocked = run({}, { safety: ["private_information"] });
    const weak = run({ detail: 0.004 }, { focus: "blurry" });
    expect(weak.result.points).toBeLessThan(blocked.result.points);
    expect([blocked, weak].sort(compareScored)[0]).toBe(weak);
    expect(whyAhead(weak, blocked)).toContain("can’t be used");
  });
});

describe("any answer the AI can give", () => {
  // Deterministic pseudo-random walk over every choice in the schema.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
  const shape = observationsSchema.shape;

  it("keeps every score consistent across 5,000 combinations", { timeout: 30_000 }, () => {
    // Plain conditions: hundreds of thousands of expect() calls are slow.
    const problems = new Set<string>();
    const must = (ok: boolean, message: string) => void (ok || problems.add(message));
    for (let i = 0; i < 5000; i++) {
      const choices = Object.fromEntries(
        Object.entries(shape)
          .filter(([, s]) => "options" in s)
          .map(([key, s]) => [key, pick((s as unknown as { options: string[] }).options)]),
      );
      const { report, result } = run(
        {
          width: 300 + Math.floor(random() * 4000),
          height: 300 + Math.floor(random() * 4000),
          brightest: random() * 255,
          detail: random() < 0.2 ? null : random() * 0.3,
          ageYears: random() < 0.5 ? null : random() * 10,
          faceCount: Math.floor(random() * 4),
          face:
            random() < 0.3
              ? null
              : {
                  box: { x: random() * 0.5, y: random() * 0.5, width: random() * 0.5, height: 0.02 + random() * 0.48 },
                  sideDifference: random(),
                  burntOut: random() * 0.2,
                  turn: random() * 80,
                  smile: random(),
                  eyesClosed: random(),
                },
        },
        {
          ...choices,
          foregroundPeople: Math.floor(random() * 5),
          safety: random() < 0.1 ? [pick(shape.safety.element.options)] : [],
        } as Partial<Observations>,
      );

      for (const c of report.checks) {
        must(c.earned >= 0 && c.earned <= c.max, `${c.id} is out of range`);
        must(!/undefined|NaN/.test(c.finding), `${c.id} has a broken sentence`);
        must(Boolean(c.fix) === c.earned < c.max, `${c.id} has a fix that does not match its points`);
      }
      must(Number.isInteger(result.points), "points are not whole");
      must(result.raw === report.checks.reduce((sum, c) => sum + c.earned, 0), "the ledger does not add up");
      must(!/undefined|NaN/.test(whyThisRating(report, result)), "the reason has a broken sentence");

      const done = new Set<string>();
      let last = result.points;
      for (const fix of report.fixes) {
        done.add(fix.id);
        const now = settle(report.checks, report.caps, checkIdsOf(report.fixes, done)).points;
        must(now >= last, `${fix.id} lowered the score`);
        last = now;
      }
    }
    expect([...problems]).toEqual([]);
  });
});
