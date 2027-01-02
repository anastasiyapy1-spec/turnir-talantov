import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  Heart,
  Loader2,
  MessageSquarePlus,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  adminAddPoem,
  adminAddReviewAs,
  adminToggleLikeAs,
  getCommunitySettings,
  getSubscriptionState,
  listChildren,
  listMySupportTickets,
  listUsers,
  saveCommunitySettings,
} from '@/lib/api';
import type { CommunityChild, SubscriptionState, SupportTicketRow } from '@/lib/api';
import { termsFor } from '@/lib/terms';
import { buildAnthologyText } from '@/lib/texts';
import { generateContestPosterDataUrl } from '@/lib/posterCanvas';
import { parseGameTheme } from '@/lib/themeImage';
import { displayName } from '@/lib/types';
import type { AccessMode, AdminUserRow, ContestFormat, CurrentUser, Game, Phase, Poem } from '@/lib/types';
import { AdminCreateGameSection } from './AdminCreateGameSection';
import { AdminKidsSection } from './AdminKidsSection';
import { AdminMembersSection } from './AdminMembersSection';
import { AdminSupportSection } from './AdminSupportSection';
import { SubscriptionBlock } from './SubscriptionBlock';

interface Props {
  user: CurrentUser;
  groupId: number;
  groupTitle?: string;
  currentGame: Game | null;
  phase: Phase;
  poems: Poem[];
  onRefresh: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
  onDiplomaSignerChange?: (signerName: string) => void;
}

type AdminSection = 'settings' | 'tools' | 'create' | 'kids' | 'members' | 'support' | null;

function formatEndDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

export function AdminPanel({
  user,
  groupId,
  groupTitle,
  currentGame,
  phase,
  poems,
  onRefresh,
  onError,
  onSuccess,
  onDiplomaSignerChange,
}: Props) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallMessage, setPaywallMessage] = useState('');
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);

  const [format, setFormat] = useState<ContestFormat>('poetry');
  const [accessMode, setAccessMode] = useState<AccessMode>('closed');
  const [chatUrl, setChatUrl] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [diplomaSignerVkId, setDiplomaSignerVkId] = useState<string>(() => {
    try {
      return localStorage.getItem(`diploma_signer_id_${groupId}`) || user.vk_id;
    } catch {
      return user.vk_id;
    }
  });

  const [childrenList, setChildrenList] = useState<CommunityChild[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicketRow[]>([]);

  const [addAuthorRef, setAddAuthorRef] = useState('');
  const [addTitle, setAddTitle] = useState('');
  const [addBody, setAddBody] = useState('');
  const [readerRef, setReaderRef] = useState('');
  const [readerPoemNumber, setReaderPoemNumber] = useState(1);
  const [readerReviewBody, setReaderReviewBody] = useState('');

  const [openSection, setOpenSection] = useState<AdminSection>('create');
  const toggleSection = (key: Exclude<AdminSection, null>) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const cleanCurrentGame = currentGame
    ? { ...currentGame, theme: parseGameTheme(currentGame.theme).title }
    : null;

  const handleSelectDiplomaSigner = (vkId: string, fullName: string) => {
    setDiplomaSignerVkId(vkId);
    try {
      localStorage.setItem(`diploma_signer_id_${groupId}`, vkId);
      localStorage.setItem(`diploma_signer_name_${groupId}`, fullName);
    } catch {
      /* ignore */
    }
    onDiplomaSignerChange?.(fullName);
    onSuccess(`В подписи дипломов будет указан организатор: ${fullName}`);
  };
  const loadSubscription = useCallback(async () => {
    try {
      const sub = await getSubscriptionState(user.vk_id, groupId);
      setSubscription(sub);
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadSettings = useCallback(async () => {
    try {
      const settings = await getCommunitySettings(user.vk_id, groupId);
      if (settings) {
        setFormat(settings.format);
        setAccessMode(settings.access_mode);
        setChatUrl(settings.chat_url);
      }
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadChildrenList = useCallback(async () => {
    try {
      const list = await listChildren(user.vk_id, groupId);
      setChildrenList(list);
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadMyTickets = useCallback(async () => {
    try {
      const list = await listMySupportTickets(user.vk_id);
      setMyTickets(list);
    } catch {
      /* ignore */
    }
  }, [user.vk_id]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listUsers(user.vk_id, groupId);
      setUsers(list);
      const signerRow = list.find((u) => u.vk_id === diplomaSignerVkId && u.role === 'admin');
      if (signerRow) {
        onDiplomaSignerChange?.(displayName(signerRow));
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки списка');
    } finally {
      setLoading(false);
    }
  }, [user.vk_id, groupId, diplomaSignerVkId, onDiplomaSignerChange, onError]);

  useEffect(() => {
    void loadUsers();
    void loadSettings();
    void loadSubscription();
    void loadChildrenList();
    void loadMyTickets();
  }, [loadUsers, loadSettings, loadSubscription, loadChildrenList, loadMyTickets]);

  const isFestival = subscription?.effective_plan === 'premium';

  const handleSaveSettings = async () => {
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      await saveCommunitySettings(user.vk_id, groupId, format, accessMode, chatUrl.trim());
      onSuccess('Ссылка сообщества сохранена');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSavingSettings(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, successMessage?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (successMessage) onSuccess(successMessage);
      await loadUsers();
      await loadChildrenList();
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminAddPoem = async () => {
    if (!addAuthorRef.trim() || !addBody.trim()) return;
    await runAction(async () => {
      await adminAddPoem(user.vk_id, groupId, addAuthorRef.trim(), addTitle.trim(), addBody.trim());
      setAddAuthorRef('');
      setAddTitle('');
      setAddBody('');
    }, 'Работа добавлена от имени участника');
  };

  const handleReaderLike = async () => {
    if (!readerRef.trim()) return;
    await runAction(async () => {
      const res = await adminToggleLikeAs(user.vk_id, groupId, readerRef.trim(), readerPoemNumber);
      onSuccess(res.liked ? `Голос читателя для №${readerPoemNumber} учтён` : `Голос читателя с №${readerPoemNumber} снят`);
    });
  };

  const handleReaderReview = async () => {
    if (!readerReviewBody.trim()) return;
    await runAction(async () => {
      await adminAddReviewAs(user.vk_id, groupId, readerRef.trim(), readerPoemNumber, readerReviewBody.trim());
      setReaderReviewBody('');
    }, `Рецензия к №${readerPoemNumber} добавлена`);
  };

  const handleDownloadAnthology = () => {
    if (!cleanCurrentGame) return;
    const text = buildAnthologyText(cleanCurrentGame, poems);
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vypusk-${cleanCurrentGame.number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const terms = termsFor(currentGame?.format ?? format);

  const subscriptionBadge = (() => {
    if (!subscription) return null;
    if (subscription.is_paid_active) {
      const name = subscription.plan === 'premium' ? 'Фестиваль VIP' : 'Клубный';
      return `${name}${subscription.expires_at ? ` до ${formatEndDate(subscription.expires_at)}` : ''}`;
    }
    return subscription.can_create_game ? 'Пробный (3 выпуска)' : 'Пробный исчерпан';
  })();

  const hasExtraTools =
    cleanCurrentGame &&
    (poems.length > 0 || (phase === 'submission' && !cleanCurrentGame.is_kids_contest));

  return (
    <div className="space-y-4">
      <SubscriptionBlock
        user={user}
        groupId={groupId}
        isTestGroup={groupId === 0}
        subscription={subscription}
        onRefresh={() => {
          void loadSubscription();
          onRefresh();
        }}
        onError={onError}
        onSuccess={onSuccess}
      />

      <AdminCreateGameSection
        user={user}
        groupId={groupId}
        currentGame={currentGame}
        isOpen={openSection === 'create'}
        onToggle={() => toggleSection('create')}
        subscriptionBadge={subscriptionBadge}
        isFestival={isFestival}
        defaultFormat={format}
        defaultAccessMode={accessMode}
        onCreated={(newFormat, newAccessMode) => {
          setFormat(newFormat);
          setAccessMode(newAccessMode);
          void loadSubscription();
          onRefresh();
        }}
        onPaywall={(msg) => {
          setPaywallMessage(msg);
          setPaywallOpen(true);
        }}
        onError={onError}
        onSuccess={onSuccess}
      />

      <AdminKidsSection
        user={user}
        groupId={groupId}
        isOpen={openSection === 'kids'}
        onToggle={() => toggleSection('kids')}
        childrenList={childrenList}
        busy={busy}
        runAction={runAction}
        onSuccess={onSuccess}
      />

      <AdminMembersSection
        user={user}
        groupId={groupId}
        isOpen={openSection === 'members'}
        onToggle={() => toggleSection('members')}
        users={users}
        loading={loading}
        busy={busy}
        diplomaSignerVkId={diplomaSignerVkId}
        onSelectDiplomaSigner={handleSelectDiplomaSigner}
        runAction={runAction}
      />

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('settings')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Settings className="h-4 w-4 text-emerald-700" />
            <span>Ссылка на сообщество или чат</span>
          </span>
          {openSection === 'settings' ? (
            <ChevronUp className="h-4 w-4 text-stone-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-stone-400" />
          )}
        </button>

        {openSection === 'settings' && (
          <div className="space-y-3 border-t border-stone-100 p-5">
            <div>
              <label className="font-ui mb-1 block text-xs font-medium text-stone-600">
                Ссылка для кнопки в верхней шапке приложения
              </label>
              <input
                value={chatUrl}
                onChange={(e) => setChatUrl(e.target.value)}
                placeholder="Вставьте ссылку на ваше сообщество или чат"
                maxLength={500}
                className="input"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              disabled={savingSettings}
              className="btn-primary w-full"
            >
              {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>Сохранить ссылку</span>
            </button>
          </div>
        )}
      </div>

      {hasExtraTools && cleanCurrentGame && (
        <div className="card overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection('tools')}
            className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
          >
            <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              <span>Дополнительные действия (выпуск №{cleanCurrentGame.number})</span>
            </span>
            {openSection === 'tools' ? (
              <ChevronUp className="h-4 w-4 text-stone-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-stone-400" />
            )}
          </button>

          {openSection === 'tools' && (
            <div className="space-y-4 border-t border-stone-100 p-5">
              {poems.length > 0 && (
                <div>
                  <button type="button" onClick={handleDownloadAnthology} className="btn-secondary w-full text-xs">
                    <Download className="h-4 w-4" />
                    <span>Скачать сборник выпуска в .txt ({poems.length} работ)</span>
                  </button>
                </div>
              )}

                          <button
                type="button"
                onClick={async () => {
                  try {
                    const dataUrl = await generateContestPosterDataUrl({
                      communityName: groupTitle || '',
                      deadlineLabel: `Подведение итогов: ${formatEndDate(cleanCurrentGame.voting_deadline)}`,
                      gameNumber: cleanCurrentGame.number,
                      gameTheme: cleanCurrentGame.theme,
                      groupId,
                      isKids: cleanCurrentGame.is_kids_contest === true,
                    });
                    setPosterPreviewUrl(dataUrl);
                    onSuccess('Афиша А4 готова! Смотрите предпросмотр ниже.');
                  } catch (err) {
                    onError(err instanceof Error ? `Ошибка плаката: ${err.message}` : 'Не удалось сформировать афишу');
                  }
                }}
                className="btn-primary w-full text-xs"
              >
                <Download className="h-4 w-4" />
                <span>Сформировать афишу А4 с QR</span>
              </button>

              {posterPreviewUrl && (
                <div className="space-y-2.5 rounded-2xl border border-amber-400/50 bg-slate-950 p-3.5 text-center shadow-xl">
                  <img
                    src={posterPreviewUrl}
                    alt="Печатный плакат А4"
                    className="mx-auto max-h-96 rounded-xl border border-white/15 shadow-lg"
                  />
                  <div className="flex gap-2">
                    <a
                      href={posterPreviewUrl}
                      download={`Плакат_А4_выпуск_${cleanCurrentGame.number}.png`}
                      className="btn-primary flex-1 py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Скачать PNG (А4)</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setPosterPreviewUrl(null)}
                      className="btn-secondary px-3 py-2 text-xs"
                    >
                      Закрыть
                    </button>
                  </div>
                </div>
              )}

              {phase === 'submission' && !cleanCurrentGame.is_kids_contest && (
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="font-ui text-xs font-medium text-stone-500">Добавить работу за участника</p>
                  <input
                    value={addAuthorRef}
                    onChange={(e) => setAddAuthorRef(e.target.value)}
                    placeholder="VK ID или ссылка на профиль"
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
                    type="button"
                    onClick={() => void handleAdminAddPoem()}
                    disabled={busy || !addAuthorRef.trim() || !addBody.trim()}
                    className="btn-secondary w-full"
                  >
                    <span>Добавить работу</span>
                  </button>
                </div>
              )}

              {phase === 'voting' && poems.length > 0 && (
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="font-ui text-xs font-medium text-stone-500">
                    Учёт голоса или рецензии читателя из беседы
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={readerRef}
                      onChange={(e) => setReaderRef(e.target.value)}
                      placeholder="Имя или VK ID"
                      className="input col-span-2"
                    />
                    <input
                      type="number"
                      min={1}
                      max={poems.length}
                      value={readerPoemNumber}
                      onChange={(e) => setReaderPoemNumber(Math.max(1, Number(e.target.value)))}
                      placeholder="№"
                      className="input"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleReaderLike()}
                    disabled={busy || !readerRef.trim()}
                    className="btn-secondary w-full"
                  >
                    <Heart className="h-4 w-4" />
                    <span>Засчитать / снять голос за №{readerPoemNumber}</span>
                  </button>
                  <div className="flex gap-2">
                    <input
                      value={readerReviewBody}
                      onChange={(e) => setReaderReviewBody(e.target.value)}
                      placeholder={`Рецензия к №${readerPoemNumber}…`}
                      maxLength={1000}
                      className="input flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReaderReview()}
                      disabled={busy || !readerReviewBody.trim()}
                      className="btn-secondary shrink-0 px-3"
                      aria-label="Добавить рецензию"
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <AdminSupportSection
        user={user}
        groupId={groupId}
        isOpen={openSection === 'support'}
        onToggle={() => toggleSection('support')}
        tickets={myTickets}
        onReloadTickets={() => void loadMyTickets()}
        onError={onError}
        onSuccess={onSuccess}
      />

      {paywallOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center"
          onClick={() => setPaywallOpen(false)}
        >
          <div className="card w-full max-w-md p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Crown className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-stone-900">Нужна подписка</h3>
            <p className="font-ui mt-2 text-sm text-stone-600">{paywallMessage}</p>
            <button type="button" onClick={() => setPaywallOpen(false)} className="btn-primary mt-5 w-full">
              <span>Выбрать тариф</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
