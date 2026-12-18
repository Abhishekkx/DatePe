/** 7 stays "7", 6.4 stays "6.4". */
export const formatRating = (rating: number) => String(Math.round(rating * 10) / 10);

/** Points out of 100 shown on the 10-point scale. */
export const formatGain = (points: number) => `+${formatRating(points / 10)}`;
