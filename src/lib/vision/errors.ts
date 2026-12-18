export const ERRORS = {
  wrong_type: "This file isn’t a JPG, PNG or WebP photo. Choose a different one.",
  too_big: "This photo is over 20 MB. Choose a smaller one.",
  unreadable: "This photo couldn’t be opened. Save it as a JPG and try again.",
  not_configured: "The analyzer has no working Gemini key. Add GEMINI_API_KEY to .env.local and restart.",
  busy: "The free analysis limit is used up for now. Wait a minute, then try again.",
  blocked: "Gemini’s safety filter refused this photo, so we can’t approve it. Choose a different one.",
  failed: "The analysis didn’t finish. Try again.",
  offline: "No connection to the analyzer. Check your internet and try again.",
} as const;

export type ErrorCode = keyof typeof ERRORS;

export class AnalysisError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(ERRORS[code]);
  }
}
