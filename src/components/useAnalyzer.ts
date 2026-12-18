"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analyzePhoto, type Stage } from "@/lib/analyze";
import type { Report } from "@/lib/scoring/types";
import { AnalysisError, ERRORS } from "@/lib/vision/errors";

export type Photo = {
  id: string;
  file: File;
  stage: Stage;
  url?: string;
  report?: Report;
  error?: string;
};

export const MAX_PHOTOS = 3;

export function useAnalyzer() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [notice, setNotice] = useState("");
  const run = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);

  const stop = useCallback(() => {
    run.current?.abort();
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current = [];
  }, []);
  useEffect(() => stop, [stop]);

  const analyze = useCallback((photo: Photo, signal: AbortSignal) => {
    const update = (change: Partial<Photo>) => {
      if (signal.aborted) return;
      setPhotos((all) => all.map((p) => (p.id === photo.id ? { ...p, ...change } : p)));
    };
    analyzePhoto(photo.file, signal, {
      preview: (blob) => {
        if (signal.aborted) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        update({ url });
      },
      stage: (stage) => update({ stage }),
    }).then(
      (report) => update({ report }),
      (error) => update({ error: error instanceof AnalysisError ? error.message : ERRORS.failed }),
    );
  }, []);

  const start = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      stop();
      const controller = new AbortController();
      run.current = controller;
      const next = files
        .slice(0, MAX_PHOTOS)
        .map((file): Photo => ({ id: crypto.randomUUID(), file, stage: "developing" }));
      setNotice(files.length > MAX_PHOTOS ? `Up to ${MAX_PHOTOS} photos at a time. We took the first ${MAX_PHOTOS}.` : "");
      setPhotos(next);
      next.forEach((photo) => analyze(photo, controller.signal));
    },
    [analyze, stop],
  );

  const retry = useCallback(
    (id: string) => {
      const photo = photos.find((p) => p.id === id);
      const signal = run.current?.signal;
      if (!photo || !signal || signal.aborted) return;
      const fresh: Photo = { id, file: photo.file, stage: "developing" };
      setPhotos((all) => all.map((p) => (p.id === id ? fresh : p)));
      analyze(fresh, signal);
    },
    [analyze, photos],
  );

  const reset = useCallback(() => {
    stop();
    setPhotos([]);
    setNotice("");
  }, [stop]);

  return { photos, notice, start, retry, reset };
}
