import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";

type ModalProps = Pick<ComponentPropsWithoutRef<"dialog">,
  "id" | "className" | "aria-labelledby" | "aria-describedby" | "children"
> & { onDismiss: () => void };

export default function ModalDialog({ onDismiss, ...props }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      {...props}
      ref={ref}
      onCancel={event => {
        event.preventDefault();
        onDismiss();
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onDismiss();
      }}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    />
  );
}
