import { FACTORS } from "./config";
import type { Check, FactorId, Report, Result } from "./types";

export const factorIds = Object.keys(FACTORS) as FactorId[];

export function factorTotal(checks: Check[], factor: FactorId, fixed: ReadonlySet<string> = new Set()) {
  const own = checks.filter((c) => c.factor === factor);
  return {
    earned: own.reduce((sum, c) => sum + (fixed.has(c.id) ? c.reach : c.earned), 0),
    max: own.reduce((sum, c) => sum + c.max, 0),
  };
}

const byMax = (a: Check, b: Check) => b.max - a.max;
const lost = (c: Check) => c.max - c.earned;

export const strengths = (checks: Check[]) => checks.filter((c) => lost(c) === 0).sort(byMax);
export const weaknesses = (checks: Check[]) =>
  checks.filter((c) => lost(c) > 0).sort((a, b) => lost(b) - lost(a));

export const VERDICT_TEXT = {
  use: { stamp: "Use this photo", line: "It’s suitable for your DatePe profile." },
  fix: { stamp: "Fix it first", line: "It’s not ready for your DatePe profile yet." },
  dont: { stamp: "Don’t use this photo", line: "It isn’t suitable for a DatePe profile." },
} as const;

/** Answers "why this number and not a higher one?" in one or two sentences. */
export function whyThisRating(report: Report, result: Result): string {
  const blocking = report.caps.find((c) => c.blocks && c.limit === Math.min(...report.caps.map((x) => x.limit)));
  if (blocking) return `${blocking.reason} That limits any photo to ${blocking.limit / 10}, however good the rest is.`;
  if (result.cap) {
    return `${result.cap.reason} The points add up to ${result.raw / 10}, but this limits the rating to ${result.cap.limit / 10}.`;
  }
  const gaps = factorIds
    .map((id) => ({ label: FACTORS[id].label.toLowerCase(), ...factorTotal(report.checks, id) }))
    .filter((f) => f.earned < f.max)
    .sort((a, b) => b.max - b.earned - (a.max - a.earned))
    .slice(0, 2)
    .map((f) => `${f.label} (−${f.max - f.earned})`);
  if (gaps.length === 0) return "Every check is at full points. There is nothing left to fix.";
  return `It lost ${100 - result.raw} of 100 points. The biggest ${gaps.length > 1 ? "gaps are" : "gap is"} ${gaps.join(" and ")}.`;
}
