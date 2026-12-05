import { BookCopy, ChevronDown, ChevronUp, ClipboardCheck, Crown, Heart, Loader2, PenLine, Plus, Save, Share2, ShieldCheck, UserCheck, UserMinus, Users, Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminAddPoem, adminAddReviewAs, adminToggleLikeAs, approveByVkId, approveUser, blockUser, createGame, getSubscriptionState, listUsers, rejectUser, saveCommunitySettings, setRole } from '@/lib/api';
import type { SubscriptionState } from '@/lib/api';
import { SubscriptionBlock } from '@/components/SubscriptionBlock';
import { buildAnthologyText, buildInvitationText } from '@/lib/texts';
import { FORMAT_KEYS, FORMAT_TERMS, termsFor } from '@/lib/terms';
import { shareToChat, sendText } from '@/lib/vk';
import type { AccessMode, AdminUserRow, CommunityInfo, ContestFormat, Phase, Poem } from '@/lib/types';
import { statusLabel } from '@/lib/types';

interface Props {
  vkId: string;
  groupId: number;
  isTestGroup: boolean;
  appHref: string;
  community: CommunityInfo | null;
  game: { number: number; theme: string; submission_deadline: string; format: ContestFormat } | null;
  phase: Phase;
  poems: Poem[];
  nextGameNumber: number;
  pendingCount: number;
  onChanged: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

type Section = 'settings' | 'tools' | 'create' | 'users' | null;

export function AdminPanel({ vkId, groupId, isTestGroup, appHref, community, game, phase, poems, nextGameNumber, pendingCount, onChanged, onError, onSuccess }: Props) {
  const [open, setOpen] = useState<Section>(null);
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [gameNumber, setGameNumber] = useState(String(nextGameNumber));
  const [theme, setTheme] = useState('');
  const [gameFormat, setGameFormat] = useState<ContestFormat>(community?.format ?? 'poetry');
  const [allowDisableReviews, setAllowDisableReviews] = useState(true);
  const [creating, setCreating] = useState(false);
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preApproveRef, setPreApproveRef] = useState('');
  const [copying, setCopying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busyAnthology, setBusyAnthology] = useState(false);

  const [settingsFormat, setSettingsFormat] = useState<ContestFormat>(community?.format ?? 'poetry');
  const [settingsAccess, setSettingsAccess] = useState<AccessMode>(community?.access_mode ?? 'closed');
  const [settingsChat, setSettingsChat] = useState(community?.chat_url ?? '');
  const [savingSettings, setSavingSettings] = useState(false);

  const [authorRef, setAuthorRef] = useState('');
  const [addTitle, setAddTitle] = useState('');
  const [addBody, setAddBody] = useState('');
  const [addingPoem, setAddingPoem] = useState(false);

  const [readerRef, setReaderRef] = useState('');
  const [poemNumber, setPoemNumber] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [readerBusy, setReaderBusy] = useState<'like' | 'review' | null>(null);

  const activeFormat = game?.format ?? community?.format ?? 'poetry';
  const terms = termsFor(activeFormat);

  useEffect(() => {
    setGameNumber(String(nextGameNumber));
  }, [nextGameNumber]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await getSubscriptionState(vkId, groupId);
        if (!cancelled) setSubscription(s);
      } catch {
        /* non-admin or not ready */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vkId, groupId]);

  const refreshSubscription = async () => {
    try {
      setSubscription(await getSubscriptionState(vkId, groupId));
    } catch {
      /* ignore */
    }
    onChanged();
  };

  useEffect(() => {
    setSettingsFormat(community?.format ?? 'poetry');
    setSettingsAccess(community?.access_mode ?? 'closed');
    setSettingsChat(community?.chat_url ?? '');
  }, [community?.format, community?.access_mode, community?.chat_url]);

  const toggle = (section: Section) => setOpen(open === section ? null : section);

  const copyToClipboard = async (text: string, successMessage: string) => {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(text);
      onSuccess(successMessage);
    } catch {
      onError('Не удалось скопировать в буфер обмена');
    } finally {
      setCopying(false);
    }
  };

  const handleSaveSettings = async () => {
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      await saveCommunitySettings(vkId, groupId, settingsFormat, settingsAccess, settingsChat.trim());
      onSuccess('Настройки сообщества сохранены');
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddPoem = async () => {
    if (addingPoem) return;
    setAddingPoem(true);
    try {
      await adminAddPoem(vkId, groupId, authorRef.trim(), addTitle.trim(), addBody.trim());
      setAuthorRef('');
      setAddTitle('');
      setAddBody('');
      onSuccess('Работа добавлена в ленту');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setAddingPoem(false);
    }
  };

  const handleLikeAs = async () => {
    if (readerBusy) return;
    setReaderBusy('like');
    try {
      const res = await adminToggleLikeAs(vkId, groupId, readerRef.trim(), Number(poemNumber));
      onSuccess(res.liked ? 'Голос отмечен' : 'Голос снят (повторное нажатие)');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setReaderBusy(null);
    }
  };

  const handleReviewAs = async () => {
    if (readerBusy) return;
    setReaderBusy('review');
    try {
      await adminAddReviewAs(vkId, groupId, readerRef.trim(), Number(poemNumber), reviewBody.trim());
      setReviewBody('');
      onSuccess('Рецензия добавлена');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setReaderBusy(null);
    }
  };

  const handleSendAnthology = async () => {
    if (!game || !poems.length || busyAnthology) return;
    setBusyAnthology(true);
    try {
      const result = await sendText(buildAnthologyText(game, poems));
      if (result === 'copied') onSuccess('Текст готов к отправке и скопирован в буфер обмена');
    } catch {
      onError('Не удалось отправить или скопировать сборник');
    } finally {
      setBusyAnthology(false);
    }
  };

  const handleShareInvitation = async () => {
    if (!game || sharing) return;
    setSharing(true);
    try {
      const result = await shareToChat(buildInvitationText(game, appHref));
      if (result === 'copied') onSuccess('Текст скопирован');
    } catch {
      onError('Не удалось отправить или скопировать приглашение');
    } finally {
      setSharing(false);
    }
  };

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    try {
      await createGame(vkId, groupId, Number(gameNumber), theme.trim(), allowDisableReviews, gameFormat);
      setTheme('');
      onSuccess('Конкурс создан');
      await refreshSubscription();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка';
      if (msg.startsWith('SUBSCRIPTION_REQUIRED')) {
        setShowPaywall(true);
      } else {
        onError(msg);
      }
    } finally {
      setCreating(false);
    }
  };

  const reloadUsers = async () => {
    try {
      const data = await listUsers(vkId, groupId);
      setUsers(data);
      onChanged();
      return data;
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
      return null;
    }
  };

  const handleLoadUsers = async () => {
    if (open === 'users') {
      toggle('users');
      return;
    }
    const data = await reloadUsers();
    if (data) setOpen('users');
  };

  const withBusy = async (vkIdTarget: string, action: () => Promise<unknown>, successMessage: string) => {
    setBusyId(vkIdTarget);
    try {
      await action();
      onSuccess(successMessage);
      await reloadUsers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusyId(null);
    }
  };

  const handlePreApprove = async () => {
    try {
      await approveByVkId(vkId, groupId, preApproveRef.trim());
      setPreApproveRef('');
      onSuccess('Пользователь одобрен');
      await reloadUsers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    }
  };

  const pending = (users ?? []).filter((u) => u.status === 'pending');
  const approved = (users ?? []).filter((u) => u.status === 'approved');

  const sectionHeader = (icon: React.ReactNode, label: string, section: Section, badge?: string, onClick?: () => void) => (
    <button
      onClick={onClick ?? (() => toggle(section))}
      className="font-ui flex w-full items-center justify-between rounded-xl px-1 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
    >
      <span className="flex items-center gap-2">
        {icon}
        {label}
        {badge && <span className="font-ui rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{badge}</span>}
      </span>
      {open === section ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
    </button>
  );

  return (
    <div className="card border-amber-200 p-5">
      <h2 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
        <Wrench className="h-4 w-4 text-amber-700" />
        Управление
      </h2>

      <div className="mb-4" id="subscription-block-anchor">
        <SubscriptionBlock
          user={{ vk_id: vkId, first_name: '', last_name: '', photo_url: null }}
          groupId={groupId}
          isTestGroup={isTestGroup}
          subscription={subscription}
          onRefresh={refreshSubscription}
          onError={onError}
          onSuccess={onSuccess}
        />
      </div>

      {showPaywall && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center" onClick={() => setShowPaywall(false)}>
          <div className="card w-full max-w-md p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100">
              <Crown className="h-6 w-6 text-amber-700" />
            </div>
            <h3 className="text-lg font-semibold text-stone-900">Бесплатный выпуск уже использован</h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Чтобы создавать новые выпуски конкурса, оформите подписку «Клубный» или «Фестиваль». Участники и голосование остаются бесплатными для всех.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={() => {
                  setShowPaywall(false);
                  setOpen(null);
                  document.getElementById('subscription-block-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="btn-primary w-full"
              >
                <Crown className="h-4 w-4" />
                Выбрать тариф
              </button>
              <button onClick={() => setShowPaywall(false)} className="btn-secondary w-full">
                Позже
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="divide-y divide-stone-100">
        <div>
          {sectionHeader(<ShieldCheck className="h-4 w-4 text-sky-600" />, 'Настройки сообщества', 'settings')}
          {open === 'settings' && (
            <div className="space-y-3 pb-4 pt-1">
              <div>
                <p className="font-ui mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Формат конкурса</p>
                <div className="grid gap-2">
                  {FORMAT_KEYS.map((f) => (
                    <label
                      key={f}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                        settingsFormat === f ? 'border-emerald-500 bg-emerald-50 font-medium text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="settings-format"
                        checked={settingsFormat === f}
                        onChange={() => setSettingsFormat(f)}
                        className="h-4 w-4 accent-emerald-800"
                      />
                      {FORMAT_TERMS[f].formatLabel}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-ui mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Режим участия</p>
                <div className="grid gap-2">
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      settingsAccess === 'open' ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="settings-access"
                      checked={settingsAccess === 'open'}
                      onChange={() => setSettingsAccess('open')}
                      className="mt-0.5 h-4 w-4 accent-emerald-800"
                    />
                    <span>
                      <span className="font-medium">Открытый конкурс (для всех)</span>
                      <span className="mt-0.5 block text-xs text-stone-500">Участвовать и голосовать может любой пользователь ВК из вашей группы.</span>
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      settingsAccess === 'closed' ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="settings-access"
                      checked={settingsAccess === 'closed'}
                      onChange={() => setSettingsAccess('closed')}
                      className="mt-0.5 h-4 w-4 accent-emerald-800"
                    />
                    <span>
                      <span className="font-medium">Закрытый клуб (по списку ID)</span>
                      <span className="mt-0.5 block text-xs text-stone-500">Только пользователи, одобренные администратором.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="admin-chat-url">
                  Ссылка на сообщество/чат для шапки
                </label>
                <input
                  id="admin-chat-url"
                  value={settingsChat}
                  onChange={(e) => setSettingsChat(e.target.value)}
                  placeholder="https://vk.ru/your_community"
                  className="input"
                />
              </div>

              <button onClick={handleSaveSettings} disabled={savingSettings} className="btn-primary w-full">
                {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Сохранить настройки
              </button>
            </div>
          )}
        </div>

        <div>
          {sectionHeader(<BookCopy className="h-4 w-4 text-sky-600" />, 'Инструменты текущего выпуска', 'tools')}
          {open === 'tools' && (
            <div className="space-y-3 pb-4 pt-1">
              <div className="flex gap-2">
                <button
                  onClick={handleSendAnthology}
                  disabled={!game || poems.length === 0 || busyAnthology}
                  className="btn-secondary flex-1"
                >
                  <BookCopy className="h-4 w-4" />
                  Скопировать сборник для голосования
                </button>
                <button
                  onClick={() => copyToClipboard(buildAnthologyText(game!, poems), 'Текст скопирован')}
                  disabled={!game || poems.length === 0 || copying}
                  className="btn-secondary shrink-0 px-3"
                  aria-label="Скопировать текст"
                  title="Скопировать текст"
                >
                  <ClipboardCheck className="h-4 w-4" />
                </button>
              </div>

              <div className="border-t border-stone-100" />

              <div className="space-y-2">
                <p className="font-ui text-xs font-semibold uppercase tracking-wide text-stone-500">{terms.addItemAdmin}</p>
                <input
                  value={authorRef}
                  onChange={(e) => setAuthorRef(e.target.value)}
                  placeholder="VK ID автора или ссылка vk.com/id…"
                  className="input"
                />
                <input
                  value={addTitle}
                  onChange={(e) => setAddTitle(e.target.value)}
                  placeholder="Название (необязательно)"
                  maxLength={200}
                  className="input"
                />
                <textarea
                  value={addBody}
                  onChange={(e) => setAddBody(e.target.value)}
                  placeholder={terms.bodyPlaceholder}
                  rows={4}
                  maxLength={5000}
                  className="input resize-y"
                />
                <button
                  onClick={handleAddPoem}
                  disabled={!authorRef.trim() || !addBody.trim() || addingPoem || phase !== 'submission'}
                  className="btn-secondary w-full"
                  title={phase !== 'submission' ? 'Только на этапе приёма работ' : undefined}
                >
                  {addingPoem ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                  Добавить (анонимно)
                </button>
              </div>

              <div className="border-t border-stone-100" />

              <div className="space-y-2">
                <p className="font-ui text-xs font-semibold uppercase tracking-wide text-stone-500">Голос или рецензия от читателя</p>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <input
                    value={poemNumber}
                    onChange={(e) => setPoemNumber(e.target.value.replace(/\D/g, ''))}
                    inputMode="numeric"
                    placeholder="№ работы"
                    className="input"
                  />
                  <input
                    value={readerRef}
                    onChange={(e) => setReaderRef(e.target.value)}
                    placeholder="Имя или VK ID читателя"
                    className="input"
                  />
                </div>
                <textarea
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                  placeholder="Текст анонимной рецензии (необязательно)…"
                  rows={2}
                  maxLength={1000}
                  className="input resize-y"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleLikeAs}
                    disabled={!poemNumber || !readerRef.trim() || readerBusy !== null || phase !== 'voting'}
                    className="btn-secondary flex-1"
                    title={phase !== 'voting' ? 'Только во время голосования' : undefined}
                  >
                    {readerBusy === 'like' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Heart className="h-4 w-4" />}
                    Голос
                  </button>
                  <button
                    onClick={handleReviewAs}
                    disabled={!poemNumber || !reviewBody.trim() || readerBusy !== null || phase !== 'voting'}
                    className="btn-secondary flex-1"
                    title={phase !== 'voting' ? 'Только во время голосования' : undefined}
                  >
                    {readerBusy === 'review' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                    Рецензия
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          {sectionHeader(<Plus className="h-4 w-4 text-emerald-700" />, 'Создать новый выпуск', 'create')}
          {open === 'create' && (
            <div className="space-y-3 pb-4 pt-1">
              <div className="grid grid-cols-[100px_1fr] gap-2">
                <input
                  value={gameNumber}
                  onChange={(e) => setGameNumber(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                  placeholder="№"
                  className="input"
                  aria-label="Номер выпуска"
                />
                <input
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  placeholder="Тема выпуска"
                  maxLength={200}
                  className="input"
                />
              </div>
              <div>
                <p className="font-ui mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Формат этого выпуска</p>
                <select
                  value={gameFormat}
                  onChange={(e) => setGameFormat(e.target.value as ContestFormat)}
                  className="input"
                >
                  {FORMAT_KEYS.map((f) => (
                    <option key={f} value={f}>
                      {FORMAT_TERMS[f].formatLabel}
                    </option>
                  ))}
                </select>
              </div>
              <label className="font-ui flex cursor-pointer items-center gap-2.5 rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={allowDisableReviews}
                  onChange={(e) => setAllowDisableReviews(e.target.checked)}
                  className="h-4 w-4 accent-emerald-800"
                />
                Разрешить авторам отключать рецензии на свои работы
              </label>
              <button
                onClick={handleCreate}
                disabled={!theme.trim() || !gameNumber || creating}
                className="btn-primary w-full"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Создать выпуск
              </button>

              {game && (
                <div className="border-t border-stone-100 pt-3">
                  <p className="font-ui mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Приглашение в выпуск №{game.number}
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={handleShareInvitation}
                      disabled={sharing}
                      className="btn-primary flex-1"
                      title="Отправить анонс в чат ВКонтакте"
                    >
                      {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                      Отправить приглашение в чат
                    </button>
                    <button
                      onClick={() => copyToClipboard(buildInvitationText(game, appHref), 'Текст скопирован')}
                      disabled={copying}
                      className="btn-secondary shrink-0 px-3"
                      aria-label="Скопировать текст"
                      title="Скопировать текст"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          {sectionHeader(
            <Users className="h-4 w-4 text-amber-700" />,
            'Участники и администраторы',
            'users',
            pendingCount > 0 ? String(pendingCount) : undefined,
            handleLoadUsers
          )}
          {open === 'users' && (
            <div className="mt-3 space-y-4 pb-4">
              <div className="flex gap-2">
                <input
                  value={preApproveRef}
                  onChange={(e) => setPreApproveRef(e.target.value)}
                  placeholder="Одобрить по VK ID заранее…"
                  className="input flex-1"
                />
                <button
                  onClick={handlePreApprove}
                  disabled={!preApproveRef.trim()}
                  className="btn-primary shrink-0 px-3"
                  aria-label="Одобрить"
                >
                  <UserCheck className="h-4 w-4" />
                </button>
              </div>

              {pending.length > 0 && (
                <div className="space-y-2">
                  <p className="font-ui text-xs font-semibold uppercase tracking-wide text-amber-700">
                    Заявки на вход ({pending.length})
                  </p>
                  {pending.map((u) => (
                    <div key={u.vk_id} className="rounded-xl bg-amber-50 px-3 py-2.5">
                      <a
                        href={`https://vk.com/id${u.vk_id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2.5"
                      >
                        {u.photo_url ? (
                          <img src={u.photo_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-300 font-ui text-sm font-semibold text-stone-600">
                            {(u.first_name || u.vk_id).charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-ui text-sm font-medium text-stone-900 underline-offset-2 hover:underline">
                            {[u.first_name, u.last_name].filter(Boolean).join(' ') || `id${u.vk_id}`}
                          </p>
                          <span className="font-ui text-xs text-stone-500">ID {u.vk_id}</span>
                        </div>
                      </a>
                      <div className="mt-2.5 flex gap-1.5">
                        <button
                          onClick={() => withBusy(u.vk_id, () => approveUser(vkId, groupId, u.vk_id), 'Заявка одобрена')}
                          disabled={busyId === u.vk_id}
                          className="font-ui flex-1 rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-200"
                        >
                          {busyId === u.vk_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Одобрить'}
                        </button>
                        <button
                          onClick={() => withBusy(u.vk_id, () => rejectUser(vkId, groupId, u.vk_id), 'Заявка отклонена')}
                          disabled={busyId === u.vk_id}
                          className="font-ui flex items-center justify-center gap-1 rounded-lg bg-red-100 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-200"
                        >
                          <X className="h-3.5 w-3.5" />
                          Отклонить
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {(users ?? []).filter((u) => u.status !== 'pending').map((u) => (
                  <div key={u.vk_id} className="rounded-xl bg-stone-50 px-3 py-2.5">
                    <a
                      href={`https://vk.com/id${u.vk_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2.5"
                    >
                      {u.photo_url ? (
                        <img src={u.photo_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-300 font-ui text-sm font-semibold text-stone-600">
                          {(u.first_name || u.vk_id).charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-ui text-sm font-medium text-stone-900 underline-offset-2 hover:underline">
                          {[u.first_name, u.last_name].filter(Boolean).join(' ') || `id${u.vk_id}`}
                        </p>
                        <p className="font-ui text-xs text-stone-500">
                          {u.role === 'admin' ? 'Админ' : 'Участник'} · {statusLabel(u.status)} · ID {u.vk_id}
                        </p>
                      </div>
                    </a>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {u.vk_id !== vkId && (
                        <button
                          onClick={() =>
                            withBusy(
                              u.vk_id,
                              () => setRole(vkId, groupId, u.vk_id, u.role === 'admin' ? 'user' : 'admin'),
                              'Роль обновлена'
                            )
                          }
                          className="font-ui rounded-lg bg-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-300"
                        >
                          {u.role === 'admin' ? 'Снять админа' : 'Сделать админом'}
                        </button>
                      )}
                      {u.status === 'rejected' && (
                        <button
                          onClick={() => withBusy(u.vk_id, () => approveUser(vkId, groupId, u.vk_id), 'Одобрен')}
                          disabled={busyId === u.vk_id}
                          className="font-ui rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-200"
                        >
                          Вернуть
                        </button>
                      )}
                      {u.vk_id !== vkId && u.status === 'approved' && (
                        <button
                          onClick={() => withBusy(u.vk_id, () => blockUser(vkId, groupId, u.vk_id), 'Заблокирован')}
                          disabled={busyId === u.vk_id}
                          className="font-ui flex items-center gap-1 rounded-lg bg-red-100 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-200"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Заблокировать
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
