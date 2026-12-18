import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { goodObservations } from "@/lib/scoring/fixtures";
import { cleanNotes } from "@/lib/vision/gemini";
import { POST } from "./route";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
let visitor = 0;
const send = (body: Uint8Array<ArrayBuffer> = jpeg, ip = `10.0.0.${visitor++}`) =>
  POST(new Request("http://localhost/api/analyze", { method: "POST", body, headers: { "x-forwarded-for": ip } }));
const gemini = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (value: unknown) => gemini({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_MODELS", "first,second");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

it("returns checked observations", async () => {
  fetchMock.mockResolvedValueOnce(answer(goodObservations));
  const response = await send();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(goodObservations);
});

it("moves to the second model when the first is busy or answers nonsense", async () => {
  fetchMock.mockResolvedValueOnce(gemini({}, 429)).mockResolvedValueOnce(answer(goodObservations));
  expect((await send()).status).toBe(200);
  fetchMock.mockResolvedValueOnce(answer({ score: 10 })).mockResolvedValueOnce(answer(goodObservations));
  expect((await send()).status).toBe(200);
  expect(String(fetchMock.mock.calls[1]![0])).toContain("second");
});

it.each([
  ["a quota error", () => gemini({}, 429), "busy", 429, 2],
  ["a bad key", () => gemini({ error: "API_KEY_INVALID" }, 400), "not_configured", 503, 1],
  ["a safety block", () => gemini({ promptFeedback: { blockReason: "SAFETY" } }), "blocked", 422, 1],
  ["an invalid answer", () => answer({}), "failed", 502, 2],
] as const)("reports %s clearly", async (_name, reply, error, status, calls) => {
  fetchMock.mockImplementation(async () => reply());
  const response = await send();
  expect([response.status, await response.json()]).toEqual([status, { error }]);
  expect(fetchMock).toHaveBeenCalledTimes(calls);
});

it("rejects files that aren't JPEGs, a missing key and floods", async () => {
  expect((await send(new Uint8Array([1, 2, 3]))).status).toBe(415);
  vi.stubEnv("GEMINI_API_KEY", "");
  expect((await send()).status).toBe(503);
  const statuses = [];
  for (let i = 0; i < 13; i++) statuses.push((await send(jpeg, "flood")).status);
  expect(statuses.at(-1)).toBe(429);
});

it("drops notes that talk about the person instead of the photo", () => {
  const notes = { ...goodObservations.notes, face: "A beautiful woman", lighting: "Window light from the left" };
  expect(cleanNotes(notes)).toMatchObject({ face: "", lighting: "Window light from the left" });
});
