import { useCallback, useState } from "react";

type ExportDialogRequest = {
  trigger: HTMLButtonElement;
  fields: string[];
};

export function useExportDialog() {
  // A request with no visible fields still opens the picker.
  const [request, setRequest] = useState<ExportDialogRequest | null>(null);

  const open = useCallback((trigger: HTMLButtonElement, fields: string[]) => {
    setRequest({ trigger, fields });
  }, []);

  function close() {
    if (!request) return;
    const { trigger } = request;
    setRequest(null);
    window.requestAnimationFrame(() => trigger.focus());
  }

  return { request, open, close };
}
