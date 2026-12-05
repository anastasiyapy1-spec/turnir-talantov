import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface Props {
  kind: 'error' | 'success';
  message: string;
  onClose?: () => void;
}

export function Toast({ kind, message, onClose }: Props) {
  const isError = kind === 'error';
  return (
    <div
      role="alert"
      className={`font-ui fixed inset-x-4 bottom-4 z-50 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg animate-fade-up sm:left-1/2 sm:right-auto sm:w-auto sm:max-w-md sm:-translate-x-1/2 ${
        isError
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span className="leading-snug">{message}</span>
      {onClose && (
        <button onClick={onClose} className="ml-1 shrink-0 opacity-60 transition hover:opacity-100" aria-label="Закрыть">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
