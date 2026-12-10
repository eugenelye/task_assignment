import { createContext, useContext } from 'react';

export type ToastKind = 'success' | 'error';
export interface ToastApi { success: (message: string) => void; error: (message: string) => void }

// React Context = a value that any component below the Provider can read,
// without passing it down through every component's props.
// ToastProvider (ToastProvider.tsx) supplies the value; components read it with useToast().
export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}
