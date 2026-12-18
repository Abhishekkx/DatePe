/// <reference lib="webworker" />
import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { Box, FaceReading, Measurements } from "@/lib/scoring/types";
import { readTakenDate } from "./exif";
import { brightestLevel, burntOutShare, detailLevel, patchBrightness } from "./pixels";

/**
 * Runs off the main thread so the page stays smooth while a photo is measured.
 * Finds where a face is and how it is lit. It never works out who anyone is.
 */

export type WorkerRequest = { id: number; file: File } | { warmUp: string };
export type WorkerReply =
  | { id: number; type: "prepared"; upload: Blob }
  | { id: number; type: "measured"; measurements: Measurements }
  | { id: number; type: "failed" };

const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const UPLOAD_EDGE = 1024;
const YEAR = 365.25 * 24 * 60 * 60 * 1000;

const scope = self as unknown as DedicatedWorkerGlobalScope;
let reader: Promise<FaceLandmarker | null> | undefined;

function loadReader(origin: string) {
  const load = async () => {
    const files = await FilesetResolver.forVisionTasks(`${origin}/mediapipe`);
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
      numFaces: 4,
      minFaceDetectionConfidence: 0.5,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  };
  const timeout = new Promise<null>((resolve) => setTimeout(resolve, 20_000, null));
  // Without the reader the report still works from the AI's observations.
  return Promise.race([load(), timeout]).catch((error) => {
    console.warn("Face reader unavailable", error);
    return null;
  });
}

function draw(image: ImageBitmap, region: Box, width: number, height: number) {
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.fillStyle = "#fff"; // transparent PNGs
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    region.x * image.width,
    region.y * image.height,
    region.width * image.width,
    region.height * image.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return { canvas, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
}

const WHOLE: Box = { x: 0, y: 0, width: 1, height: 1 };
// The reader misses small faces, so if the whole photo gives nothing, look closer in overlapping parts.
const CLOSER: Box[] = [0, 0.45].flatMap((y) => [0.225, 0, 0.45].map((x) => ({ x, y, width: 0.55, height: 0.55 })));

type Found = { landmarks: NormalizedLandmark[]; box: Box; turn: number; shapes: Map<string, number> };

function findFaces(landmarker: FaceLandmarker, image: ImageBitmap): Found[] {
  for (const region of [WHOLE, ...CLOSER]) {
    const scale = Math.min(1, UPLOAD_EDGE / Math.max(region.width * image.width, region.height * image.height));
    const { pixels } = draw(image, region, region.width * image.width * scale, region.height * image.height * scale);
    const result = landmarker.detect(pixels);
    if (result.faceLandmarks.length === 0) continue;

    return result.faceLandmarks
      .map((points, i) => {
        const landmarks = points.map((p) => ({
          ...p,
          x: region.x + p.x * region.width,
          y: region.y + p.y * region.height,
        }));
        const xs = landmarks.map((p) => p.x);
        const ys = landmarks.map((p) => p.y);
        const x = Math.max(0, Math.min(...xs));
        const y = Math.max(0, Math.min(...ys));
        const matrix = result.facialTransformationMatrixes[i]?.data;
        const forward = matrix ? matrix[10]! / Math.hypot(matrix[8]!, matrix[9]!, matrix[10]!) : 1;
        return {
          landmarks,
          box: { x, y, width: Math.min(1, Math.max(...xs)) - x, height: Math.min(1, Math.max(...ys)) - y },
          turn: (Math.acos(Math.min(1, Math.max(-1, forward))) * 180) / Math.PI,
          shapes: new Map(result.faceBlendshapes[i]?.categories.map((c) => [c.categoryName, c.score])),
        };
      })
      .sort((a, b) => b.box.height - a.box.height);
  }
  return [];
}

function readFace(found: Found, pixels: ImageData): FaceReading {
  const { box, landmarks, shapes } = found;
  const both = (name: string) => ((shapes.get(`${name}Left`) ?? 0) + (shapes.get(`${name}Right`) ?? 0)) / 2;
  // Cheeks and forehead only: hair and beards would look like shadow.
  const side = (ids: number[]) => patchBrightness(pixels, ids.map((i) => landmarks[i]!), box.width * 0.05);
  const left = side([50, 205, 109]);
  const right = side([280, 425, 338]);
  return {
    box,
    sideDifference: Math.abs(left - right) / Math.max(1, left, right),
    burntOut: burntOutShare(pixels, box),
    turn: found.turn,
    smile: both("mouthSmile"),
    eyesClosed: both("eyeBlink"),
  };
}

async function measure(id: number, file: File) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, UPLOAD_EDGE / Math.max(image.width, image.height));
  const { canvas, pixels } = draw(image, WHOLE, image.width * scale, image.height * scale);

  // Redrawing also drops the location and camera data stored in the file.
  const upload = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.86 });
  reply({ id, type: "prepared", upload });

  const taken = readTakenDate(await file.slice(0, 256 * 1024).arrayBuffer());
  const landmarker = (await reader) ?? null;
  const faces = landmarker ? findFaces(landmarker, image) : [];
  const main = faces[0];

  let detail: number | null = null;
  if (main) {
    const size = 160;
    detail = detailLevel(draw(image, main.box, size, (size * main.box.height * image.height) / (main.box.width * image.width)).pixels);
  }

  const measurements: Measurements = {
    width: image.width,
    height: image.height,
    brightest: brightestLevel(pixels),
    detail,
    faceReader: landmarker ? "ready" : "unavailable",
    faceCount: main ? faces.filter((f) => f.box.height >= main.box.height / 2).length : 0,
    face: main ? readFace(main, pixels) : null,
    ageYears: taken ? Math.max(0, (Date.now() - taken.getTime()) / YEAR) : null,
  };
  image.close();
  reply({ id, type: "measured", measurements });
}

const reply = (message: WorkerReply) => scope.postMessage(message);

scope.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  if ("warmUp" in data) {
    reader ??= loadReader(data.warmUp);
    return;
  }
  measure(data.id, data.file).catch((error) => {
    console.warn("Could not measure photo", error);
    reply({ id: data.id, type: "failed" });
  });
};
