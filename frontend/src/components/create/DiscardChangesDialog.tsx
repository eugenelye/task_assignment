import { useEffect, useRef } from 'react';

// "Discard this task?" — shown when the user tries to leave the Create page
// (Cancel, a header link, browser Back) while the form has unsaved content.
//
// Built on the browser's native <dialog> element opened with showModal(), which
// gives us for free: a dimmed backdrop, focus moved INTO the dialog and kept there
// (Tab cannot reach the page behind), and the Esc key to close it.
export default function DiscardChangesDialog({
  open,
  onKeepEditing,
  onDiscard,
}: {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  // useRef gives us the real <dialog> DOM element, so we can call its methods
  const ref = useRef<HTMLDialogElement>(null);

  // showModal()/close() are DOM methods, not props — calling them is a side effect
  // (it changes something outside React's output), so it belongs in useEffect,
  // which runs after React has updated the page. [open] = run when `open` changes.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // Esc fires "cancel": stop the browser closing it by itself and treat it as
      // "Keep editing", so React's `open` stays the single source of truth
      onCancel={(e) => {
        e.preventDefault();
        onKeepEditing();
      }}
      aria-labelledby="discard-title"
      aria-describedby="discard-text"
      className="w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-slate-200 p-5 shadow-lg backdrop:bg-slate-900/30"
    >
      <h2 id="discard-title" className="text-base font-semibold text-slate-900">
        Discard this task?
      </h2>
      <p id="discard-text" className="mt-1 text-sm text-slate-500">
        You have unsaved changes. If you leave now, they will be lost.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        {/* autoFocus: the SAFE choice gets the focus, so Enter does not discard by accident */}
        <button
          type="button"
          autoFocus
          onClick={onKeepEditing}
          className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
        >
          Keep editing
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-700"
        >
          Discard
        </button>
      </div>
    </dialog>
  );
}
