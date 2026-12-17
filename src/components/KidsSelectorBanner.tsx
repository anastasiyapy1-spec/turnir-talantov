import { Baby, Check, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { listChildren, selectMyChild, type CommunityChild } from '@/lib/api';

interface Props {
  vkId: string;
  groupId: number;
  myChild: { id: string; child_name: string; relation: string } | null | undefined;
  onSelected: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

const RELATIONS = ['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Родственник / опекун'];

export function KidsSelectorBanner({ vkId, groupId, myChild, onSelected, onError, onSuccess }: Props) {
  const [children, setChildren] = useState<CommunityChild[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(!myChild);
  const [selectedChildId, setSelectedChildId] = useState(myChild?.id ?? '');
  const [relation, setRelation] = useState(myChild?.relation || 'Мама');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listChildren(vkId, groupId);
      setChildren(list);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [vkId, groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (myChild) {
      setSelectedChildId(myChild.id);
      if (myChild.relation) setRelation(myChild.relation);
      setExpanded(false);
    } else {
      setExpanded(true);
    }
  }, [myChild]);

  const handleSave = async () => {
    if (!selectedChildId || saving) return;
    setSaving(true);
    try {
      await selectMyChild(vkId, groupId, selectedChildId, relation);
      onSuccess('Ребёнок закреплён за вашим профилем');
      setExpanded(false);
      await load();
      onSelected();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось выбрать ребёнка');
    } finally {
      setSaving(false);
    }
  };

  if (!loading && children.length === 0) return null;

  return (
    <div className="card border-amber-300 bg-amber-50/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
            <Baby className="h-5 w-5" />
          </div>
          <div>
            {myChild ? (
              <>
                <p className="font-ui text-xs font-semibold text-amber-950">
                  Вы представляете: <span className="underline">{myChild.child_name}</span>
                  {myChild.relation ? ` (${myChild.relation})` : ''}
                </p>
                <p className="font-ui text-[11px] text-stone-600">
                  Голосовать можно за любые работы, кроме работы своего ребёнка
                </p>
              </>
            ) : (
              <>
                <p className="font-ui text-xs font-semibold text-amber-950">
                  Выберите вашего ребёнка из списка группы
                </p>
                <p className="font-ui text-[11px] text-stone-600">
                  От каждого ребёнка могут голосовать не более 2 человек (родители, бабушка, опекун)
                </p>
              </>
            )}
          </div>
        </div>

        {myChild && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="btn-secondary shrink-0 px-2.5 py-1 text-xs"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {expanded ? 'Свернуть' : 'Изменить'}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-3.5 space-y-3 border-t border-amber-200/80 pt-3.5">
          {loading ? (
            <p className="font-ui text-xs text-stone-500">Загружаем список детей…</p>
          ) : (
            <>
              <div>
                <label className="font-ui mb-1 block text-xs font-medium text-stone-700">Кто ваш ребёнок?</label>
                <select
                  value={selectedChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  className="input bg-white text-xs"
                >
                  <option value="">— Выберите из списка —</option>
                  {children.map((c) => {
                    const isMine = myChild?.id === c.id;
                    const full = c.reps_count >= 2 && !isMine;
                    return (
                      <option key={c.id} value={c.id} disabled={full}>
                        {c.child_name} ({c.reps_count}/2 {full ? '— места заняты' : 'представителей'})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="font-ui mb-1 block text-xs font-medium text-stone-700">Кем вы приходитесь ребёнку?</label>
                <div className="flex flex-wrap gap-1.5">
                  {RELATIONS.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setRelation(rel)}
                      className={`font-ui rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        relation === rel
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!selectedChildId || saving}
                className="btn-primary w-full py-2 text-xs"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Подтвердить выбор
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
