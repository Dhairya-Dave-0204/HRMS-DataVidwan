import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";

export default function ReportDialog({ title, onClose, busy, children }) {
  const ref = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-busy={busy}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-4 sm:p-6 text-sm text-text-secondary shadow-xl backdrop:bg-black/50"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id={id} className="text-lg font-bold text-text-primary">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={onClose}
          className="rounded-lg p-2 focus-visible:outline-secondary hover:bg-background"
        >
          <X size={18} />
        </button>
      </div>
      <div className="space-y-4">{children}</div>
    </dialog>
  );
}
