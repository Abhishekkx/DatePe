import { measurePhoto } from "@/lib/photo/measure";
import { buildReport } from "@/lib/scoring/score";
import type { Report } from "@/lib/scoring/types";
import { AnalysisError, ERRORS, type ErrorCode } from "@/lib/vision/errors";
import { observationsSchema, type Observations } from "@/lib/vision/observations";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE = 20 * 1024 * 1024;

async function observe(upload: Blob, signal: AbortSignal): Promise<Observations> {
  let response: Response;
  try {
    response = await fetch("/api/analyze", { method: "POST", body: upload, signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AnalysisError("offline");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = (body as { error?: string } | null)?.error;
    throw new AnalysisError(code && code in ERRORS ? (code as ErrorCode) : "failed");
  }
  const parsed = observationsSchema.safeParse(body);
  if (!parsed.success) throw new AnalysisError("failed");
  return parsed.data;
}

export type Stage = "developing" | "looking" | "adding";

/** File in, report out. The AI request starts while the browser is still measuring. */
export async function analyzePhoto(
  file: File,
  signal: AbortSignal,
  on: { preview: (photo: Blob) => void; stage: (stage: Stage) => void },
): Promise<Report> {
  if (!TYPES.includes(file.type)) throw new AnalysisError("wrong_type");
  if (file.size > MAX_FILE) throw new AnalysisError("too_big");

  const { prepared, measured } = measurePhoto(file);
  const upload = await prepared;
  signal.throwIfAborted();
  on.preview(upload);
  on.stage("looking");

  const [measurements, observations] = await Promise.all([measured, observe(upload, signal)]);
  signal.throwIfAborted();
  on.stage("adding");
  return buildReport(measurements, observations);
}
