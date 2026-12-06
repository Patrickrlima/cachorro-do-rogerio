import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-zinc-200 ${className}`} aria-hidden />;
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-zinc-600" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-zinc-300 border-t-brand" />
      {label}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
      <p className="text-base font-extrabold">{title}</p>
      {text && <p className="max-w-sm text-sm text-zinc-600">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Alert({ kind = 'info', children, onClose }: { kind?: 'info' | 'error' | 'success' | 'warning'; children: ReactNode; onClose?: () => void }) {
  const map = {
    info: ['bg-blue-50 text-blue-900 border-blue-200', Info],
    error: ['bg-red-50 text-red-900 border-red-200', AlertTriangle],
    warning: ['bg-amber-50 text-amber-900 border-amber-200', AlertTriangle],
    success: ['bg-green-50 text-green-900 border-green-200', CheckCircle2]
  } as const;
  const [cls, Icon] = map[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${cls}`}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
      {onClose && (
        <button onClick={onClose} aria-label="Fechar aviso" className="-m-1 p-1">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

interface Toast {
  id: number;
  kind: 'info' | 'error' | 'success';
  text: string;
}
const ToastCtx = createContext<(text: string, kind?: Toast['kind']) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${t.kind === 'error' ? 'bg-red-700 text-white' : t.kind === 'success' ? 'bg-ok text-white' : 'bg-ink text-white'}`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
