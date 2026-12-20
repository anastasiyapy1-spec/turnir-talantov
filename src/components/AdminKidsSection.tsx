import { Baby, ChevronDown, ChevronUp, Trash2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { adminAddChildrenBulk, adminDeleteChild, adminUnlinkRepresentative } from '@/lib/api';
import type { CommunityChild, CurrentUser } from '@/lib/api';

const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

interface Props {
  user: CurrentUser;
  groupId: number;
  isOpen: boolean;
  onToggle: () => void;
  childrenList: CommunityChild[];
  busy: boolean;
  runAction: (fn: () => Promise<void>, successMessage?: string) => Promise<void>;
  onSuccess: (message: string) => void;
}

export function AdminKidsSection({
  user,
  groupId,
  isOpen,
  onToggle,
  childrenList,
  busy,
  runAction,
  onSuccess,
}: Props) {
  const [bulkChildrenText, setBulkChildrenText] = useState('');

  const handleBulkAddChildren = async () => {
    if (!bulkChildrenText.trim()) return;
    await runAction(async () => {
      const added = await adminAddChildrenBulk(user.vk_id, groupId, bulkChildrenText);
      setBulkChildrenText('');
      onSuccess(`Добавлено детей в список: ${added}`);
    });
  };

  return (
    <div className="card overflow-hidden border-amber-200">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
      >
        <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
          <Baby className="h-4 w-4 text-amber-600" />
          <span>Список детей и представителей</span>
          {childrenList.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
              {childrenList.length}
            </span>
          )}
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-stone-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-stone-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-4 border-t border-stone-100 p-5">
          <p className="font-ui rounded-xl bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            Для детских конкурсов: загрузить фото работ детей можно на вкладке <strong>«Текущий конкурс»</strong>. Здесь ведётся общий список детей и привязка родителей (до 2 человек на ребёнка).
          </p>

          <div className="space-y-2">
            <p className="font-ui text-xs font-medium text-stone-600">Добавить детей в список (каждого с новой строки)</p>
            <textarea
              value={bulkChildrenText}
              onChange={(e) => setBulkChildrenText(e.target.value)}
              placeholder={'Иванов Саша\nПетрова Маша\nСидоров Коля'}
              rows={4}
              className="input resize-y text-xs"
            />
            <button
              type="button"
              onClick={() => void handleBulkAddChildren()}
              disabled={busy || !bulkChildrenText.trim()}
              className="btn-secondary w-full text-xs"
            >
              <UserPlus className="h-4 w-4 text-emerald-700" />
              <span>Добавить в список</span>
            </button>
          </div>

          {childrenList.length > 0 && (
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <p className="font-ui text-xs font-medium text-stone-500">
                Список детей ({childrenList.length}) и представители семьи:
              </p>
              {childrenList.map((child) => (
                <div key={child.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-ui font-semibold text-stone-900">
                      {child.child_name}{' '}
                      <span className="font-normal text-stone-500">({child.reps_count}/2)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(() => adminDeleteChild(user.vk_id, groupId, child.id), 'Удалено из списка')
                      }
                      disabled={busy}
                      title="Удалить ребёнка из списка"
                      className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {child.representatives.length > 0 ? (
                    <div className="mt-1.5 space-y-1">
                      {child.representatives.map((rep) => (
                        <div key={rep.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1">
                          <a
                            href={`${VK_PROFILE_BASE}${rep.vk_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-ui text-emerald-800 hover:underline"
                          >
                            {[rep.first_name, rep.last_name].filter(Boolean).join(' ') || `id${rep.vk_id}`}
                            {rep.relation ? ` · ${rep.relation}` : ''}
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                () => adminUnlinkRepresentative(user.vk_id, groupId, rep.id),
                                'Представитель отвязан'
                              )
                            }
                            disabled={busy}
                            title="Отвязать представителя"
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-600 hover:bg-red-50"
                          >
                            <X className="h-3 w-3" />
                            <span>Отвязать</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="font-ui mt-1 text-[11px] text-stone-400">Представители семьи ещё не выбрали</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

