import type { Measurements } from "@/lib/scoring/types";
import { AnalysisError } from "@/lib/vision/errors";
import type { WorkerReply, WorkerRequest } from "./measure.worker";

type Job = {
  prepared: (upload: Blob) => void;
  measured: (measurements: Measurements) => void;
  fail: (error: Error) => void;
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

let worker: Worker | undefined;
let nextId = 1;
const jobs = new Map<number, Job>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./measure.worker.ts", import.meta.url));
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    const job = jobs.get(data.id);
    if (!job) return;
    if (data.type === "prepared") return job.prepared(data.upload);
    jobs.delete(data.id);
    if (data.type === "measured") job.measured(data.measurements);
    else job.fail(new AnalysisError("unreadable"));
  };
  worker.onerror = () => {
    for (const job of jobs.values()) job.fail(new AnalysisError("failed"));
    jobs.clear();
    worker?.terminate();
    worker = undefined;
  };
  worker.postMessage({ warmUp: location.origin } satisfies WorkerRequest);
  return worker;
}

/** Loads the face reader early so the first photo does not wait for it. */
export const warmUp = () => void getWorker();

/** Gives the shrunken photo as soon as it is ready, and the measurements a little later. */
export function measurePhoto(file: File): { prepared: Promise<Blob>; measured: Promise<Measurements> } {
  const id = nextId++;
  const prepared = deferred<Blob>();
  const measured = deferred<Measurements>();
  jobs.set(id, {
    prepared: prepared.resolve,
    measured: measured.resolve,
    fail: (error) => {
      prepared.reject(error);
      measured.reject(error);
    },
  });
  measured.promise.catch(() => {}); // the caller may stop at the first rejection
  getWorker().postMessage({ id, file } satisfies WorkerRequest);
  return { prepared: prepared.promise, measured: measured.promise };
}
