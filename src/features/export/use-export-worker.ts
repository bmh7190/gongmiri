import { useCallback, useEffect, useRef, useState } from "react";
import type { ExportPayload } from "../../domain/export-protocol";
import { exportInWorker } from "./export-client";

export function useExportWorker() {
  const current = useRef<AbortController | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
  }, []);

  const exportData = useCallback(async (payload: ExportPayload) => {
    if (current.current) throw new Error("Export already in progress");
    const job = new AbortController();
    current.current = job;
    setIsExporting(true);
    try {
      return await exportInWorker(payload, job.signal);
    } finally {
      if (current.current === job) {
        current.current = null;
        setIsExporting(false);
      }
    }
  }, []);

  const cancelExport = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setIsExporting(false);
  }, []);

  return { exportData, isExporting, cancelExport };
}
