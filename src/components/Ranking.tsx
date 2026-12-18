"use client";

import { useEffect, useMemo, useRef } from "react";
import { formatRating } from "@/lib/format";
import { VERDICT_TEXT } from "@/lib/scoring/explain";
import { compareScored, whyAhead } from "@/lib/scoring/rank";
import { settle } from "@/lib/scoring/score";
import type { Report } from "@/lib/scoring/types";
import { ExposureStrip } from "./ExposureStrip";
import styles from "./Ranking.module.css";
import { ReportSheet } from "./ReportSheet";
import type { Photo } from "./useAnalyzer";

type Props = {
  photos: Photo[];
  notice: string;
  openId: string | null;
  onOpen: (id: string) => void;
  onRetry: (id: string) => void;
  onReset: () => void;
};

const HEADING = {
  use: "Lead with the first one",
  fix: "The first one is closest",
  dont: "None of these yet",
} as const;
const PLACES = ["1st", "2nd", "3rd"];

/** Up to three photos of the same person, most likeable first. Each is scored on its own. */
export function Ranking({ photos, notice, openId, onOpen, onRetry, onReset }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const ranked = useMemo(
    () =>
      photos
        .filter((p): p is Photo & { report: Report; url: string } => Boolean(p.report && p.url))
        .map((p) => ({ ...p, result: settle(p.report.checks, p.report.caps) }))
        .sort(compareScored),
    [photos],
  );
  const failed = photos.filter((p) => p.error);
  const open = ranked.find((p) => p.id === openId) ?? ranked[0];

  return (
    <main>
      <div className={styles.page}>
        <h1 ref={heading} tabIndex={-1}>
          {ranked[0] ? HEADING[ranked[0].result.verdict] : "None of these developed"}
        </h1>
        <p className={styles.lead}>
          {ranked.length > 0 &&
            "Most likeable first. Each photo is scored on its own with the same 100 points. We take your word that they’re all you and never compare faces."}
          {notice && ` ${notice}`}
        </p>

        <ol className={styles.row}>
          {ranked.map((photo, i) => {
            const next = ranked[i + 1];
            return (
              <li key={photo.id}>
                <button
                  type="button"
                  className={styles.print}
                  aria-pressed={photo.id === open?.id}
                  onClick={() => onOpen(photo.id)}
                >
                  <span className={styles.place}>{PLACES[i]}</span>
                  <img
                    src={photo.url}
                    alt=""
                    className={styles.image}
                    style={{
                      objectPosition: photo.report.face
                        ? `${(photo.report.face.x + photo.report.face.width / 2) * 100}% ${photo.report.face.y * 100}%`
                        : undefined,
                    }}
                  />
                  <span className={styles.score}>
                    <strong>{formatRating(photo.result.rating)}/10</strong>
                    <span data-verdict={photo.result.verdict}>{VERDICT_TEXT[photo.result.verdict].stamp}</span>
                  </span>
                  <ExposureStrip small url={photo.url} face={photo.report.face} points={photo.result.points} />
                </button>
                <p className={styles.reason}>
                  {next
                    ? whyAhead(photo, next)
                    : ranked.length > 1 && "Last of the set. Open its report to see why."}
                </p>
              </li>
            );
          })}
          {failed.map((photo) => (
            <li key={photo.id} className={styles.failed}>
              <p>
                <strong>{photo.file.name}</strong>
              </p>
              <p>{photo.error}</p>
              <button type="button" className="button button-quiet" onClick={() => onRetry(photo.id)}>
                Try again
              </button>
            </li>
          ))}
        </ol>
        {ranked.length === 0 && (
          <button type="button" className={`button ${styles.again}`} onClick={onReset}>
            Choose other photos
          </button>
        )}
      </div>
      {open && <ReportSheet key={open.id} embedded url={open.url} report={open.report} onReset={onReset} />}
    </main>
  );
}
