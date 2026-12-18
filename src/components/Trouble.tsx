"use client";

import { useEffect, useRef } from "react";
import styles from "./Trouble.module.css";

export function Trouble({ message, onRetry, onReset }: { message: string; onRetry: () => void; onReset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <main className={styles.page}>
      <div role="alert" className={styles.words}>
        <h1 ref={heading} tabIndex={-1}>
          This one didn’t develop
        </h1>
        <p>{message}</p>
      </div>
      <div className={styles.actions}>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
        <button type="button" className="button button-quiet" onClick={onReset}>
          Choose another photo
        </button>
      </div>
    </main>
  );
}
