import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';

export interface ToastMessage {
  kind: 'error' | 'success';
  text: string;
}

interface Props {
  message: ToastMessage | string | null;
  onClose: () => void;
}

export function Toast({ message, onClose }: Props) {
  const normalized: ToastMessage | null =
    typeof message === 'string' ? { kind: 'error', text: message } : message;

  useEffect(() => {
    if (!normalized) return;
    const t = window.setTimeout(onClose, 5000);
    return () => window.clearTimeout(t);
  }, [normalized, onClose]);

  if (!normalized) return null;

  const isError = normalized.kind === 'error';

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-full max-w-md -translate-x-1/2 px-4">
      <div
        className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-lg ${
          isError
            ? 'border-red-200 bg-red-50 text-red-900'
            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
        }`}
      >
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        )}
        <p className="font-ui flex-1 text-xs leading-relaxed">{normalized.text}</p>
        <button
          onClick={onClose}
          className="rounded-lg p-0.5 opacity-60 transition hover:opacity-100"
          aria-label="Закрыть"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
