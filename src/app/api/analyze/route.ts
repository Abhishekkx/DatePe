import { AnalysisError, type ErrorCode } from "@/lib/vision/errors";
import { observePhoto } from "@/lib/vision/gemini";

export const maxDuration = 60;

const MAX_BYTES = 3 * 1024 * 1024;
const STATUS: Partial<Record<ErrorCode, number>> = {
  wrong_type: 415,
  too_big: 413,
  not_configured: 503,
  busy: 429,
  blocked: 422,
};

// shortcut: counts per server instance, so it only slows abuse down. Use a shared store if this goes public.
const PER_MINUTE = 12;
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 1000) recent.clear();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  times.push(now);
  recent.set(ip, times);
  return times.length > PER_MINUTE;
}

/** Takes one JPEG as the request body, returns what the AI observed. Nothing is stored. */
export async function POST(request: Request) {
  try {
    if (tooMany(request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local")) {
      throw new AnalysisError("busy");
    }
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) throw new AnalysisError("too_big");

    const photo = Buffer.from(await request.arrayBuffer());
    if (photo.length > MAX_BYTES) throw new AnalysisError("too_big");
    const isJpeg = photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff;
    if (!isJpeg) throw new AnalysisError("wrong_type");

    return Response.json(await observePhoto(photo.toString("base64")));
  } catch (error) {
    const code = error instanceof AnalysisError ? error.code : "failed";
    if (code === "failed") console.error(error);
    return Response.json({ error: code }, { status: STATUS[code] ?? 502 });
  }
}
