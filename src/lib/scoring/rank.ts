import { FACTORS } from "./config";
import { factorIds, factorTotal } from "./explain";
import type { FactorId, Report, Result } from "./types";

export type Scored = { report: Report; result: Result };

const earned = (s: Scored, factor: FactorId) => factorTotal(s.report.checks, factor).earned;
const blocker = (s: Scored) => s.report.caps.find((c) => c.blocks);

/** Most likeable first. Usable photos beat blocked ones; ties go to the clearer face, then better light. */
export function compareScored(a: Scored, b: Scored): number {
  return (
    Number(Boolean(blocker(a))) - Number(Boolean(blocker(b))) ||
    b.result.points - a.result.points ||
    earned(b, "face") - earned(a, "face") ||
    earned(b, "lighting") - earned(a, "lighting")
  );
}

/** Explains why `winner` is placed above `other`, using the largest differences in the ledger. */
export function whyAhead(winner: Scored, other: Scored): string {
  const otherBlocker = blocker(other);
  if (otherBlocker && !blocker(winner)) return `The next photo can’t be used. ${otherBlocker.reason}`;

  if (winner.result.points === other.result.points) {
    const decider = (["face", "lighting"] as const).find((f) => earned(winner, f) > earned(other, f));
    return decider
      ? `Same rating as the next photo, placed first for better ${FACTORS[decider].label.toLowerCase()}.`
      : "Same rating as the next photo, so either can go first.";
  }

  const gaps = factorIds
    .map((id) => ({ label: FACTORS[id].label.toLowerCase(), gap: earned(winner, id) - earned(other, id) }))
    .sort((a, b) => b.gap - a.gap);
  const wins = gaps.filter((d) => d.gap > 0).slice(0, 2);
  const loss = gaps.at(-1);
  const limit = other.result.cap;

  return [
    wins.length > 0 && `It gains on ${wins.map((w) => `${w.label} (+${w.gap})`).join(" and ")}.`,
    limit && `The next photo is limited to ${limit.limit / 10}. ${limit.reason}`,
    loss && loss.gap < 0 && `The next photo is better on ${loss.label} (+${-loss.gap}).`,
  ]
    .filter(Boolean)
    .join(" ");
}
