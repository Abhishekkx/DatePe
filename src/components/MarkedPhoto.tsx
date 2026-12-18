import { useState } from "react";
import type { Box } from "@/lib/scoring/types";
import styles from "./MarkedPhoto.module.css";

type Props = { url: string; face: Box | null; crop: Box | null; showCrop: boolean; caption: string };

/** The print with pencil marks: a loop around the face and, when it helps, a better crop. */
export function MarkedPhoto({ url, face, crop, showCrop, caption }: Props) {
  const [ratio, setRatio] = useState<number>();
  const height = ratio ? 1000 / ratio : 0;

  const loop = (box: Box, grow: number, tilt: number) => {
    const cx = (box.x + box.width / 2) * 1000;
    const cy = (box.y + box.height * 0.46) * height;
    const rx = (box.width / 2) * 1000 * grow;
    const ry = (box.height / 2) * height * grow;
    return <ellipse pathLength="1" cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${tilt} ${cx} ${cy})`} />;
  };
  const rect = crop && {
    x: crop.x * 1000,
    y: crop.y * height,
    width: crop.width * 1000,
    height: crop.height * height,
  };

  return (
    <figure className={styles.print}>
      <div className={styles.frame}>
        <img
          src={url}
          alt="Your photo"
          className={styles.image}
          onLoad={(event) => setRatio(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)}
        />
        {ratio && (
          <svg viewBox={`0 0 1000 ${height}`} className={styles.marks} aria-hidden="true">
            {rect && (
              <path
                className={styles.shade}
                data-on={showCrop || undefined}
                fillRule="evenodd"
                d={`M0 0H1000V${height}H0ZM${rect.x} ${rect.y}h${rect.width}v${rect.height}h${-rect.width}Z`}
              />
            )}
            {face && (
              <g className={styles.loop}>
                {loop(face, 1.22, -4)}
                {loop(face, 1.27, 3)}
              </g>
            )}
            {rect && <rect {...rect} className={styles.crop} />}
          </svg>
        )}
      </div>
      <figcaption className={styles.caption}>{caption}</figcaption>
    </figure>
  );
}
