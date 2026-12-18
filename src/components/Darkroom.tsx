"use client";

import { useEffect, useRef } from "react";
import styles from "./Darkroom.module.css";
import type { Photo } from "./useAnalyzer";

const STAGE_TEXT = {
  developing: "Measuring light and sharpness",
  looking: "Looking at expression, framing and background",
  adding: "Adding up the points",
} as const;

/** The wait: photos develop under red light as real steps finish. */
export function Darkroom({ photos, onCancel }: { photos: Photo[]; onCancel: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const current = photos.find((p) => !p.report && !p.error);
  const done = photos.filter((p) => p.report || p.error).length;

  return (
    <main className={styles.room}>
      <div className={styles.trays} data-count={photos.length}>
        {photos.map((photo) => (
          <div key={photo.id} className={styles.tray} data-done={Boolean(photo.report || photo.error) || undefined}>
            {photo.url && (
              <img src={photo.url} alt="" className={styles.image} />
            )}
          </div>
        ))}
      </div>
      <div className={styles.status}>
        <h1 ref={heading} tabIndex={-1}>
          Developing
        </h1>
        <p role="status">
          {current ? STAGE_TEXT[current.stage] : "Done"}
          {photos.length > 1 && `. ${done} of ${photos.length} ready`}
        </p>
        <p className={styles.small}>This usually takes a few seconds.</p>
        <button type="button" className={`button button-quiet ${styles.cancel}`} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </main>
  );
}
