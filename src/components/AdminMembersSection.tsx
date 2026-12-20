import {
  Award,
  Ban,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Shield,
  ShieldOff,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { approveByVkId, approveUser, blockUser, rejectUser, setRole } from '@/lib/api';
import { displayName, roleLabel, statusLabel } from '@/lib/types';
import type { AdminUserRow, CurrentUser } from '@/lib/types';

const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

interface Props {
  user: CurrentUser;
  groupId: number;
  isOpen: boolean;
  onToggle: () => void;
  users: AdminUserRow[];
  loading: boolean;
  busy: boolean;
  diplomaSignerVkId: string;
  onSelectDiplomaSigner: (vkId: string, fullName: string) => void;
  runAction: (fn: () => Promise<void>, successMessage?: string) => Promise<void>;
}

export function AdminMembersSection({
  user,
  groupId,
  isOpen,
  onToggle,
  users,
  loading,
  busy,
  diplomaSignerVkId,
  onSelectDiplomaSigner,
  runAction,
}: Props) {
  const [approveRef, setApproveRef] = useState('');

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const otherUsers = users.filter((u) => u.status !== 'pending');

  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
      >
        <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
          <Users className="h-4 w-4 text-emerald-700" />
          <span>Участники и организаторы</span>
          {pendingUsers.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
              +{pendingUsers.length}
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
          <div className="flex gap-2">
            <input
              value={approveRef}
              onChange={(e) => setApproveRef(e.target.value)}
              placeholder="Одобрить по VK ID или ссылке"
              className="input flex-1"
            />
            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  await approveByVkId(user.vk_id, groupId, approveRef.trim());
                  setApproveRef('');
                }, 'Участник добавлен и одобрен')
              }
              disabled={busy || !approveRef.trim()}
              className="btn-primary shrink-0 px-3.5 text-xs"
            >
              <UserPlus className="h-4 w-4" />
              <span>Добавить</span>
            </button>
          </div>

          {pendingUsers.length > 0 && (
            <div className="space-y-2">
              <p className="font-ui text-xs font-medium text-amber-800">Ожидают одобрения ({pendingUsers.length})</p>
              {pendingUsers.map((row) => (
                <div
                  key={row.vk_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2.5"
                >
                  <a
                    href={`${VK_PROFILE_BASE}${row.vk_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-ui flex min-w-0 items-center gap-2.5 text-sm font-medium text-stone-800 hover:underline"
                  >
                    {row.photo_url ? (
                      <img src={row.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-xs font-bold text-amber-900">
                        {displayName(row).charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="truncate">{displayName(row)}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                  </a>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void runAction(() => approveUser(user.vk_id, groupId, row.vk_id), 'Заявка одобрена')}
                      disabled={busy}
                      className="btn-primary px-2.5 py-1 text-xs"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Одобрить</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void runAction(() => rejectUser(user.vk_id, groupId, row.vk_id), 'Заявка отклонена')}
                      disabled={busy}
                      className="btn-danger px-2.5 py-1 text-xs"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      <span>Отклонить</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <p className="font-ui text-center text-xs text-stone-400">Загрузка…</p>
          ) : (
            <div className="space-y-2">
              {otherUsers.map((row) => {
                const isMe = row.vk_id === user.vk_id;
                const fullName = displayName(row);
                const isSigner = row.role === 'admin' && diplomaSignerVkId === row.vk_id;

                return (
                  <div
                    key={row.vk_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {row.photo_url ? (
                        <img src={row.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="font-ui flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-900">
                          {fullName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <a
                          href={`${VK_PROFILE_BASE}${row.vk_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-ui flex items-center gap-1 text-sm font-medium text-stone-800 hover:underline"
                        >
                          <span className="truncate">{fullName}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                        </a>
                        <p className="font-ui text-[11px] text-stone-500">
                          {roleLabel(row.role)} · {statusLabel(row.status)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      {row.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => onSelectDiplomaSigner(row.vk_id, fullName)}
                          className={`font-ui inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                            isSigner
                              ? 'border-amber-400 bg-amber-100 text-amber-950'
                              : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50'
                          }`}
                        >
                          <Award className="h-3.5 w-3.5 text-amber-600" />
                          <span>{isSigner ? 'Подписывает дипломы ✓' : 'В подпись диплома'}</span>
                        </button>
                      )}

                      {!isMe && (
                        <>
                          {row.status !== 'approved' ? (
                            <button
                              type="button"
                              onClick={() => void runAction(() => approveUser(user.vk_id, groupId, row.vk_id), 'Одобрен')}
                              disabled={busy}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                              <span>Одобрить</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void runAction(() => blockUser(user.vk_id, groupId, row.vk_id), 'Заблокирован')}
                              disabled={busy}
                              className="btn-danger px-2.5 py-1 text-xs"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Блок</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                () => setRole(user.vk_id, groupId, row.vk_id, row.role === 'admin' ? 'user' : 'admin'),
                                row.role === 'admin' ? 'Права админа сняты' : 'Назначен админом'
                              )
                            }
                            disabled={busy}
                            className="btn-secondary px-2.5 py-1 text-xs"
                          >
                            {row.role === 'admin' ? (
                              <>
                                <ShieldOff className="h-3.5 w-3.5" />
                                <span>Снять админа</span>
                              </>
                            ) : (
                              <>
                                <Shield className="h-3.5 w-3.5" />
                                <span>Сделать админом</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
