import { z } from "zod";
import { AnalysisError } from "./errors";
import { observationsSchema, type Observations } from "./observations";
import { PROMPT } from "./prompt";

// Lite first: on the free plan the bigger Flash models were mostly overloaded when tested.
const DEFAULT_MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash";
// Three models at 15 s each still fit in the route's 60 s.
const TIMEOUT_MS = 15_000;

const { $schema: _unused, ...responseSchema } = z.toJSONSchema(observationsSchema);

/** If the AI comments on the person despite the prompt, the note is dropped. */
const PERSONAL =
  /\b(attractive|beaut\w*|handsome|pretty|ugly|gorgeous|sexy|hot|cute|young\w*|old\w*|elderly|aged?|teen\w*|m[ae]n|wom[ae]n|male|female|boys?|girls?|lady|guy|he|she|his|her|skin|complexion|rac(e|ial)|ethnic\w*|asian|indian|african|european|caucasian|muslim|hindu|christian|sikh|fat|thin|slim|overweight|wealthy|rich|poor)\b/i;

export function cleanNotes(notes: Observations["notes"]): Observations["notes"] {
  return Object.fromEntries(
    Object.entries(notes).map(([factor, text]) => [factor, PERSONAL.test(text) ? "" : text.trim().slice(0, 180)]),
  ) as Observations["notes"];
}

type GeminiReply = {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

async function askModel(model: string, key: string, jpegBase64: string): Promise<Observations> {
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType: "image/jpeg", data: jpegBase64 } },
              { text: "Describe this photo using the schema." },
            ],
          },
        ],
        generationConfig: {
          responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: responseSchema } },
          thinkingConfig: { thinkingLevel: "low" },
        },
      }),
    });
  } catch {
    throw new AnalysisError("failed");
  }

  if (!response.ok) {
    const detail = await response.text();
    console.error(`Gemini ${model} answered ${response.status}: ${detail.slice(0, 400)}`);
    if (response.status === 401 || response.status === 403 || detail.includes("API_KEY_INVALID")) {
      throw new AnalysisError("not_configured");
    }
    throw new AnalysisError(response.status === 429 || response.status === 503 ? "busy" : "failed");
  }

  try {
    const reply = (await response.json()) as GeminiReply;
    const candidate = reply.candidates?.[0];
    if (reply.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST/.test(candidate?.finishReason ?? "")) {
      throw new AnalysisError("blocked");
    }
    const text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
    const observations = observationsSchema.parse(JSON.parse(text));
    return { ...observations, notes: cleanNotes(observations.notes) };
  } catch (error) {
    if (error instanceof AnalysisError) throw error;
    console.error(`Gemini ${model} sent an answer we can't use`, error);
    throw new AnalysisError("failed");
  }
}

/** Tries each model in turn, so a busy or retired one does not stop the analysis. */
export async function observePhoto(jpegBase64: string): Promise<Observations> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new AnalysisError("not_configured");

  const models = (process.env.GEMINI_MODELS || DEFAULT_MODELS).split(",").map((m) => m.trim()).filter(Boolean);
  let last = new AnalysisError("failed");
  for (const model of models) {
    try {
      return await askModel(model, key, jpegBase64);
    } catch (error) {
      last = error instanceof AnalysisError ? error : new AnalysisError("failed");
      if (last.code === "not_configured" || last.code === "blocked") break;
    }
  }
  throw last;
}
