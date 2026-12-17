import { Baby, Camera, Check, ChevronDown, ChevronUp, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminAddChildPoem, listChildren, selectMyChild, type CommunityChild } from '@/lib/api';
import { compressImageFile, encodeGameTheme } from '@/lib/themeImage';

interface Props {
  vkId: string;
  groupId: number;
  isAdmin: boolean;
  isSubmissionPhase: boolean;
  gameNumber: number;
  myChild: { id: string; child_name: string; relation: string } | null | undefined;
  onSelected: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

const RELATIONS = ['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Родственник / опекун'];

export function KidsSelectorBanner({
  vkId,
  groupId,
  isAdmin,
  isSubmissionPhase,
  gameNumber,
  myChild,
  onSelected,
  onError,
  onSuccess,
}: Props) {
  const [children, setChildren] = useState<CommunityChild[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(!myChild && !isAdmin);
  const [selectedChildId, setSelectedChildId] = useState(myChild?.id ?? '');
  const [relation, setRelation] = useState(myChild?.relation || 'Мама');
  const [saving, setSaving] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [workChildId, setWorkChildId] = useState('');
  const [workTitle, setWorkTitle] = useState('');
  const [workComment, setWorkComment] = useState('');
  const [workImage, setWorkImage] = useState('');
  const [processingImg, setProcessingImg] = useState(false);
  const [uploadingWork, setUploadingWork] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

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
    } else if (!isAdmin) {
      setExpanded(true);
    }
  }, [myChild, isAdmin]);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImg(true);
    try {
      const compressed = await compressImageFile(file, 1000, 0.8);
      setWorkImage(compressed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось обработать фото');
    } finally {
      setProcessingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleUploadWork = async () => {
    if (!workChildId || !workImage || uploadingWork) return;
    setUploadingWork(true);
    try {
      const bodyEncoded = encodeGameTheme(workComment.trim() || ' ', workImage);
      await adminAddChildPoem(vkId, groupId, workChildId, workTitle.trim(), bodyEncoded);
      setWorkChildId('');
      setWorkTitle('');
      setWorkComment('');
      setWorkImage('');
      onSuccess('Работа ребёнка добавлена в конкурс');
      onSelected();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось загрузить работу');
    } finally {
      setUploadingWork(false);
    }
  };

  if (!loading && children.length === 0) return null;

  return (
    <div className="space-y-3">
      {isAdmin && isSubmissionPhase && children.length > 0 && (
        <div className="card overflow-hidden border-emerald-300 bg-emerald-50/40">
          <button
            type="button"
            onClick={() => setUploadOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-emerald-50"
          >
            <span className="font-ui flex items-center gap-2 text-sm font-semibold text-emerald-950">
              <Camera className="h-4 w-4 text-emerald-700" />
              Загрузить работу ребёнка в выпуск №{gameNumber}
            </span>
            {uploadOpen ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
          </button>

          {uploadOpen && (
            <div className="space-y-3 border-t border-emerald-200/70 p-4">
              <select
                value={workChildId}
                onChange={(e) => setWorkChildId(e.target.value)}
                className="input bg-white text-xs"
              >
                <option value="">— Выберите ребёнка из списка —</option>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.child_name}
                  </option>
                ))}
              </select>

              <input
                value={workTitle}
                onChange={(e) => setWorkTitle(e.target.value)}
                placeholder="Название поделки или рисунка (необязательно)"
                maxLength={200}
                className="input bg-white text-xs"
              />

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />

              {!workImage ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processingImg}
                    className="btn-secondary justify-center border-dashed bg-white py-4 text-xs"
                  >
                    {processingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-emerald-700" />}
                    Выбрать фото
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={processingImg}
                    className="btn-secondary justify-center border-dashed bg-white py-4 text-xs"
                  >
                    {processingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-emerald-700" />}
                    Сделать фото
                  </button>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-stone-200 bg-white p-2.5">
                  <img src={workImage} alt="Фото работы" className="mx-auto max-h-60 rounded-lg object-contain" />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary flex-1 py-1.5 text-xs"
                    >
                      Из галереи
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="btn-secondary flex-1 py-1.5 text-xs"
                    >
                      Снять заново
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkImage('')}
                      className="btn-danger px-3 py-1.5 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <input
                value={workComment}
                onChange={(e) => setWorkComment(e.target.value)}
                placeholder="Примечание к работе (необязательно)"
                maxLength={500}
                className="input bg-white text-xs"
              />

              <button
                type="button"
                onClick={() => void handleUploadWork()}
                disabled={uploadingWork || !workChildId || !workImage || processingImg}
                className="btn-primary w-full text-xs"
              >
                {uploadingWork ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Опубликовать работу на конкурс
              </button>
            </div>
          )}
        </div>
      )}

      {(!isAdmin || myChild) && (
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
      )}
    </div>
  );
}
