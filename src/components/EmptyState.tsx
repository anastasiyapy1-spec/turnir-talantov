import { PenLine } from 'lucide-react';

interface Props {
  title?: string;
  description?: string;
  text?: string;
}

export function EmptyState({ title, description, text }: Props) {
  return (
    <div className="card flex flex-col items-center gap-2.5 px-6 py-10 text-center">
      <div className="rounded-full bg-stone-100 p-3">
        <PenLine className="h-6 w-6 text-stone-400" />
      </div>
      {title && <h3 className="text-base font-semibold text-stone-900">{title}</h3>}
      {(description || text) && (
        <p className="font-ui max-w-sm text-sm leading-relaxed text-stone-500">
          {description ?? text}
        </p>
      )}
    </div>
  );
}
