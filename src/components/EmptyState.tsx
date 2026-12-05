import { PenLine } from 'lucide-react';

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center">
      <div className="rounded-full bg-stone-100 p-3">
        <PenLine className="h-6 w-6 text-stone-400" />
      </div>
      <p className="text-sm text-stone-500">{text}</p>
    </div>
  );
}
