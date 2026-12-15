import { useState, type Ref } from "react";
import { useTranslation } from "react-i18next";

type DropZoneProps = {
  inputRef: Ref<HTMLInputElement>;
  onFile: (file: File) => void;
  showHint: boolean;
};

export default function FileDropZone({ inputRef, onFile, showHint }: DropZoneProps) {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);

  return (
    <label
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
      <input
        ref={inputRef}
        type="file"
        accept=".zip,application/zip"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <strong>{t("upload.dropZip")}</strong>
      <span>{t("upload.chooseFile")}</span>
      {showHint && <small>{t("upload.localOnly")}</small>}
    </label>
  );
}
