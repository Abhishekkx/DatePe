"use client";

import { useEffect, useId, useState, type DragEvent } from "react";
import { warmUp } from "@/lib/photo/measure";
import styles from "./Upload.module.css";

export function Upload({ onFiles }: { onFiles: (files: File[]) => void }) {
  const inputId = useId();
  const [over, setOver] = useState(false);

  useEffect(() => {
    // Load the face reader once the page is idle, so it never slows the first paint.
    const timer = setTimeout(warmUp, 1200);
    return () => clearTimeout(timer);
  }, []);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    onFiles([...event.dataTransfer.files]);
  };

  return (
    <main
      className={styles.page}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={drop}
    >
      <div className={styles.words}>
        <h1>Is this the one?</h1>
        <p className={styles.lead}>
          Add the photo you want on your DatePe profile. You’ll get a clear yes or no, a rating out of 10, and exactly
          what to change.
        </p>
        <p>
          Can’t decide? Add up to three photos of yourself and we’ll put them in order.
        </p>
        <p className={styles.privacy}>
          We shrink your photo, remove its location data and send it to Google Gemini to be described. We don’t save it.
          On Gemini’s free plan, Google may use it to improve its products.
        </p>
      </div>

      <div className={styles.stack} data-over={over || undefined}>
        <span className={styles.spare} aria-hidden="true" />
        <span className={styles.spare} aria-hidden="true" />
        <label htmlFor={inputId} className={styles.print}>
          <svg className={styles.guide} viewBox="0 0 400 500" aria-hidden="true">
            <path pathLength="1" d="M201 112c-52-3-78 38-76 91 2 55 34 92 74 93 42 1 77-38 78-94 1-51-25-88-79-91-9-1-17 1-24 4" />
            <path pathLength="1" d="M166 290c-3 30-12 42-45 53-34 10-56 22-71 43M234 289c3 31 14 43 47 54 34 11 55 23 70 42" />
            <path pathLength="1" d="M152 190c10-7 22-7 31 0M217 190c10-7 23-7 32 1M172 244c17 14 39 14 55-1" />
            <path pathLength="1" d="M200 26l1 66M190 80l11 14 10-15" />
          </svg>
          <span className={`${styles.hint} ${styles.hintTop}`} aria-hidden="true">
            leave some space
          </span>
          <span className={`${styles.hint} ${styles.hintSide}`} aria-hidden="true">
            face
            <br />
            this big
          </span>
          <span className={styles.action}>
            <span className={`button ${styles.choose}`}>{over ? "Drop to check" : "Choose a photo"}</span>
            <span className={styles.formats}>
              <span className={styles.drop}>or drop it here. </span>JPG, PNG or WebP
            </span>
          </span>
        </label>
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(event) => {
            onFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </div>
    </main>
  );
}
