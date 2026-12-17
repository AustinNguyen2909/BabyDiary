import { useSQLiteContext } from "expo-sqlite";
import { useRef, useState } from "react";

import { t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { exportAndShare } from "@/lib/export";

/** The export button's state: ref guard against double taps, progress label, error. Shared by Settings and the backup card. */
export function useExport(onDone?: () => void) {
  const db = useSQLiteContext();
  const { baby } = useBaby();
  const ref = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [exportError, setExportError] = useState<"" | "error" | "noSpace">("");

  const exportLabel = !exporting
    ? tr("settings.exportButton")
    : progress
      ? tr("settings.exportProgress", { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })
      : tr("settings.exportBusy");

  async function doExport() {
    if (ref.current || !baby) return;
    ref.current = true;
    setExporting(true);
    setExportError("");
    setProgress(null);
    try {
      const result = await exportAndShare(db, baby.id, (done, total) => setProgress([done, total]));
      if (result !== "ok") setExportError(result === "noSpace" ? "noSpace" : "error");
      else onDone?.();
    } catch {
      setExportError("error");
    } finally {
      ref.current = false;
      setExporting(false);
    }
  }

  return { exporting, exportError, exportLabel, doExport };
}
