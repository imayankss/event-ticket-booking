import { createContext, ReactNode, useContext, useState } from 'react';

type Kind = 'ok' | 'error';
interface Toast { id: number; text: string; kind: Kind }

const ToastContext = createContext<(text: string, kind?: Kind) => void>(() => {});

/** `const toast = useToast(); toast('Saved')` shows a message that fades after 3.5s. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = (text: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all, { id, text, kind }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 3500);
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="fixed right-4 bottom-4 z-30 flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'error' ? 'border-danger/40' : 'border-ok/40'}`}>
            <span>{t.kind === 'error' ? '⚠️' : '✅'}</span> {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
