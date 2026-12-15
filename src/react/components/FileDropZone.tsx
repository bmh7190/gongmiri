import { useState } from "react";
import { useTranslation } from "react-i18next";

type DropZoneProps = {
  inputId: string;
  onFile: (file: File) => void;
  showHint: boolean;
};

export default function FileDropZone({ inputId, onFile, showHint }: DropZoneProps) {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);

  return (
    <label
      htmlFor={inputId}
      className={isDragging ? "react-drop-zone is-dragging" : "react-drop-zone"}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <strong>{t("upload.dropZip")}</strong>
      <span>{t("upload.chooseFile")}</span>
      {showHint && <small>{t("upload.localOnly")}</small>}
    </label>
  );
}
