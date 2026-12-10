import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { CheckIcon, WarningIcon, XIcon } from '../icons';
import { ToastContext, type ToastApi, type ToastKind } from './useToast';

// Small pop-up messages ("toasts") in the bottom-right corner, e.g.
//   error:   "Cannot mark task as Done: one or more subtasks are not yet Done."
//   success: "Skills saved"
// Any component can show one with:  const toast = useToast();  toast.error('…')
// (useToast and the Context live in useToast.ts: a component file should export only
// components, so React's Fast Refresh can update it in place on save.)

interface Toast { id: number; kind: ToastKind; message: string }

const AUTO_DISMISS_MS = 5000;
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  // useCallback keeps the same function between renders (stable identity)
  const show = useCallback(
    (kind: ToastKind, message: string) => {
      const id = nextId++;
      setToasts((all) => [...all, { id, kind, message }]);
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS); // disappears by itself after 5s
    },
    [dismiss],
  );

  // The Context value. React re-renders EVERY component that uses this Context
  // (every useToast() caller — ~50 dropdowns on the task list) whenever the value is a
  // different object (compared with Object.is). A plain `{ … }` here would be a new
  // object on every render of this provider, i.e. on every toast shown or dismissed.
  // useMemo keeps the SAME object as long as `show` is the same — and `show` never
  // changes (useCallback above) — so showing a toast re-renders only this provider.
  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => show('success', message),
      error: (message) => show('error', message),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* aria-live="polite": screen readers announce new toasts without interrupting */}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-lg"
          >
            <span
              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                t.kind === 'error' ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'
              }`}
            >
              {t.kind === 'error' ? <WarningIcon className="h-3 w-3" /> : <CheckIcon className="h-3 w-3" />}
            </span>
            <p className="flex-1 text-slate-700">{t.message}</p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded text-slate-500 hover:text-slate-700"
              aria-label="Dismiss"
            >
              <XIcon />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
