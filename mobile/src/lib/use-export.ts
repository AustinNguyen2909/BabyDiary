import { useSQLiteContext } from "expo-sqlite";
import { useRef, useState } from "react";

import { t as tr } from "@/i18n/device";
import { exportAndShare } from "@/lib/export";

/** The progress line of a running export. */
export const exportStatus = (progress: [number, number] | null) =>
  progress
    ? tr("settings.exportProgress", { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })
    : tr("settings.exportBusy");

/** The export button's state: ref guard against double taps, progress line, error. Shared by Settings, the backup card and the update screen. */
export function useExport(onDone?: () => void) {
  const db = useSQLiteContext();
  const ref = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [exportError, setExportError] = useState<"" | "error" | "noSpace">("");

  async function doExport() {
    if (ref.current) return;
    ref.current = true;
    setExporting(true);
    setExportError("");
    setProgress(null);
    try {
      const result = await exportAndShare(db, (done, total) => setProgress([done, total]));
      if (result !== "ok") setExportError(result === "noSpace" ? "noSpace" : "error");
      else onDone?.();
    } catch {
      setExportError("error");
    } finally {
      ref.current = false;
      setExporting(false);
    }
  }

  return { exporting, exportError, exportStatus: exporting ? exportStatus(progress) : null, doExport };
}
