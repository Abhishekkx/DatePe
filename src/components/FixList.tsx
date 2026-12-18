import type { ReactNode } from "react";
import { formatGain, formatRating } from "@/lib/format";
import { checkIdsOf, settle } from "@/lib/scoring/score";
import type { Report, Result } from "@/lib/scoring/types";
import styles from "./FixList.module.css";

const KIND_TEXT = { crop: "Crop it now", edit: "No retake needed", retake: "Needs a new photo" } as const;

type Props = {
  report: Report;
  now: Result;
  planned: Result;
  applied: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
  strip: ReactNode;
};

/** Tick a fix and the same scoring rules run again, so every gain shown is the real one. */
export function FixList({ report, now, planned, applied, onChange, strip }: Props) {
  const { fixes, checks, caps } = report;
  const unfixable = caps.find((c) => c.liftedBy === null);

  if (unfixable) {
    return (
      <section>
        <h2>Choose a different photo</h2>
        <p className={styles.lead}>{unfixable.reason} No edit can make this one suitable.</p>
      </section>
    );
  }
  if (fixes.length === 0) {
    return (
      <section>
        <h2>Nothing to fix</h2>
        <p className={styles.lead}>Put it first on your profile.</p>
      </section>
    );
  }

  const points = (ids: Iterable<string>) => settle(checks, caps, checkIdsOf(fixes, new Set(ids))).points;
  const best = points(fixes.map((f) => f.id));

  const toggle = (id: string) => {
    const next = new Set(applied);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };

  return (
    <section>
      <h2>
        How to get from {formatRating(now.rating)} to {formatRating(best / 10)}
      </h2>
      <p className={styles.lead}>
        Biggest gain first. <span className="no-print">Tick the ones you’d do and watch the rating change.</span>
      </p>

      <div className={`${styles.live} no-print`}>
        <p aria-live="polite">
          <strong>{formatRating(planned.rating)}</strong>
          <span>
            {applied.size === 0 ? "as it is now" : `with ${applied.size} ${applied.size === 1 ? "fix" : "fixes"}`}
          </span>
        </p>
        {strip}
      </div>

      <ul className={styles.list}>
        {fixes.map((fix, index) => {
          const others = [...applied].filter((id) => id !== fix.id);
          const gain = points([...others, fix.id]) - points(others);
          // On paper there is nothing to tick, so show the total as the list is followed in order.
          const inOrder = points(fixes.slice(0, index + 1).map((f) => f.id));
          return (
            <li key={fix.id}>
              <label className={styles.fix}>
                <input type="checkbox" checked={applied.has(fix.id)} onChange={() => toggle(fix.id)} />
                <span className={styles.text}>
                  <span className={styles.title}>{fix.title}</span>
                  <span>{fix.how}</span>
                  <span className={styles.kind}>{KIND_TEXT[fix.kind]}</span>
                </span>
                <span className={`${styles.gain} no-print`}>
                  {gain > 0 ? formatGain(gain) : <small>Counts once the limit is lifted</small>}
                </span>
                <span className={`${styles.gain} ${styles.paper}`}>then {formatRating(inOrder / 10)}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
