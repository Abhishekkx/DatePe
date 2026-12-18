import { formatRating } from "@/lib/format";
import { FACTORS } from "@/lib/scoring/config";
import { factorIds, factorTotal } from "@/lib/scoring/explain";
import type { Report, Result } from "@/lib/scoring/types";
import styles from "./Ledger.module.css";

/** Every one of the 100 points, where it went, and who said so. */
export function Ledger({ report, result }: { report: Report; result: Result }) {
  return (
    <section>
      <h2>Where all 100 points went</h2>
      <p className={styles.lead}>
        “Measured” comes from the pixels in your browser. “AI” is what Gemini described. Our own rules turn both into
        points.
      </p>
      <table className={styles.table}>
        <thead className="visually-hidden">
          <tr>
            <th scope="col">Check</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        {factorIds.map((factor) => {
          const total = factorTotal(report.checks, factor);
          const note = report.notes[factor];
          return (
            <tbody key={factor}>
              <tr className={styles.factor}>
                <th scope="rowgroup">
                  {FACTORS[factor].label}
                  {note && <span className={styles.note}>{note}</span>}
                </th>
                <td>
                  {total.earned}/{total.max}
                </td>
              </tr>
              {report.checks
                .filter((c) => c.factor === factor)
                .map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      <span className={styles.label}>{c.label}</span> <span className={styles.basis}>{c.basis}</span>
                      <span className={styles.finding}>{c.finding}</span>
                      {c.correction && <span className={styles.correction}>{c.correction}</span>}
                    </th>
                    <td data-lost={c.earned < c.max || undefined}>
                      {c.earned}/{c.max}
                    </td>
                  </tr>
                ))}
            </tbody>
          );
        })}
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{result.raw}/100</td>
          </tr>
          {result.cap && (
            <tr>
              <th scope="row">
                Limit
                <span className={styles.finding}>{result.cap.reason}</span>
              </th>
              <td>{result.cap.limit} at most</td>
            </tr>
          )}
          <tr className={styles.final}>
            <th scope="row">Rating</th>
            <td>{formatRating(result.rating)}/10</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
