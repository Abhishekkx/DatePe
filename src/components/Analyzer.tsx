"use client";

import { useEffect, useState } from "react";
import { Darkroom } from "./Darkroom";
import { Ranking } from "./Ranking";
import { ReportSheet } from "./ReportSheet";
import { Trouble } from "./Trouble";
import { Upload } from "./Upload";
import { useAnalyzer } from "./useAnalyzer";

/** Owns the flow: choose photos, develop them, read the report. */
export function Analyzer() {
  const { photos, notice, start, retry, reset } = useAnalyzer();
  const [openId, setOpenId] = useState<string | null>(null);

  const waiting = photos.some((p) => !p.report && !p.error);
  const screen = photos.length === 0 ? "upload" : waiting ? "darkroom" : "results";

  useEffect(() => {
    if (screen !== "upload") window.scrollTo(0, 0);
  }, [screen]);

  if (screen === "upload") return <Upload onFiles={start} />;
  if (screen === "darkroom") return <Darkroom photos={photos} onCancel={reset} />;

  const [only] = photos;
  if (photos.length === 1 && only) {
    return only.report && only.url ? (
      <ReportSheet key={only.id} url={only.url} report={only.report} onReset={reset} />
    ) : (
      <Trouble message={only.error ?? ""} onRetry={() => retry(only.id)} onReset={reset} />
    );
  }
  return (
    <Ranking photos={photos} notice={notice} openId={openId} onOpen={setOpenId} onRetry={retry} onReset={reset} />
  );
}
