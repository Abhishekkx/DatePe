"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatRating } from "@/lib/format";
import { strengths, VERDICT_TEXT, weaknesses, whyThisRating } from "@/lib/scoring/explain";
import { checkIdsOf, settle } from "@/lib/scoring/score";
import type { Report } from "@/lib/scoring/types";
import { ExposureStrip } from "./ExposureStrip";
import { FixList } from "./FixList";
import { Ledger } from "./Ledger";
import { MarkedPhoto } from "./MarkedPhoto";
import styles from "./ReportSheet.module.css";

type Props = { url: string; report: Report; onReset: () => void; embedded?: boolean };

/** The full answer for one photo: verdict, rating, why, how to improve, and every point. */
export function ReportSheet({ url, report, onReset, embedded }: Props) {
  const [applied, setApplied] = useState<ReadonlySet<string>>(new Set());
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!embedded) heading.current?.focus({ preventScroll: true });
  }, [embedded]);

  const now = useMemo(() => settle(report.checks, report.caps), [report]);
  const planned = useMemo(
    () => settle(report.checks, report.caps, checkIdsOf(report.fixes, applied)),
    [report, applied],
  );

  const good = strengths(report.checks);
  const bad = weaknesses(report.checks);
  const verdict = VERDICT_TEXT[now.verdict];
  const size = report.checks.find((c) => c.id === "faceSize");
  const Title = embedded ? "h2" : "h1";
  const Wrapper = embedded ? "section" : "main";

  return (
    <Wrapper className={styles.page}>
      <div className={styles.photo}>
        <MarkedPhoto
          url={url}
          face={report.face}
          crop={report.crop}
          showCrop={applied.has("crop")}
          caption={`${size?.finding ?? ""}${report.crop ? " The dashed frame is a better crop." : ""}`}
        />
        <div className={`${styles.actions} no-print`}>
          <button type="button" className="button" onClick={() => window.print()}>
            Save report as PDF
          </button>
          <button type="button" className="button button-quiet" onClick={onReset}>
            {embedded ? "Check other photos" : "Check another photo"}
          </button>
        </div>
      </div>

      <div className={styles.sheet}>
        <section className={styles.verdict}>
          <Title ref={heading} tabIndex={-1} className={styles.stamp} data-verdict={now.verdict}>
            {verdict.stamp}
          </Title>
          <p className={styles.rating}>
            <span className={styles.number}>{formatRating(now.rating)}</span>
            <span className={styles.outOf}> out of 10</span>
          </p>
          <div className={styles.strip}>
            <ExposureStrip url={url} face={report.face} points={now.points} />
          </div>
          <p className={styles.why}>
            {verdict.line} {whyThisRating(report, now)}
          </p>
        </section>

        <section className={styles.reasons}>
          <h2 className="visually-hidden">Why it got {formatRating(now.rating)}</h2>
          {bad.length > 0 && (
            <div>
              <h3>What holds it back</h3>
              <ul>
                {bad.map((c) => (
                  <li key={c.id}>
                    <span className={styles.minus}>−{c.max - c.earned}</span>
                    {c.finding}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {good.length > 0 && (
            <div>
              <h3>What works</h3>
              <ul>
                {good.map((c) => (
                  <li key={c.id}>
                    <span className={styles.plus}>+{c.max}</span>
                    {c.finding}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <FixList
          report={report}
          now={now}
          planned={planned}
          applied={applied}
          onChange={setApplied}
          strip={<ExposureStrip small url={url} face={report.face} points={planned.points} />}
        />
        <Ledger report={report} result={now} />
      </div>
    </Wrapper>
  );
}
