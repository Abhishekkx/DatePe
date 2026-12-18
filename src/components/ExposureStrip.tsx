import type { Box } from "@/lib/scoring/types";
import styles from "./ExposureStrip.module.css";

type Props = { url: string; face: Box | null; points: number; small?: boolean };

/** The rating as a darkroom test strip: ten steps of your own photo, developed as far as the score. */
export function ExposureStrip({ url, face, points, small }: Props) {
  const focus = face ? Math.round((face.y + face.height / 2) * 100) : 40;
  return (
    <div className={styles.strip} data-small={small || undefined} aria-hidden="true">
      <img src={url} alt="" className={styles.image} style={{ objectPosition: `50% ${focus}%` }} />
      <span className={styles.blank} style={{ transform: `scaleX(${1 - points / 100})` }} />
      <span className={styles.steps} />
    </div>
  );
}
