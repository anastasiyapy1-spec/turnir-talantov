import { supabase } from './supabase';
import type {
  AdminUserRow,
  AppState,
  ArchiveGame,
  CollectionGame,
  CommunityInfo,
  CurrentUser,
  SubscriptionPlan,
  SuperAdminDashboard,
} from './types';

function translateError(raw: string): string {
  if (!raw) return 'Неизвестная ошибка';
  if (raw.includes('SUBSCRIPTION_REQUIRED')) return raw;
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return 'Нет соединения с сервером. Проверьте интернет.';
  }
  const clean = raw.replace(/^.*?ERROR:\s*/i, '').trim();
  return clean || raw;
}

export async function rpc<T>(fn: string, params: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, params);
  if (error) {
    const msg = translateError(error.message || fallback);
    if (!msg.includes('SUBSCRIPTION_REQUIRED')) {
      const gid = typeof params.p_vk_group_id === 'number' ? params.p_vk_group_id : null;
      const vid = typeof params.p_vk_id === 'string' ? params.p_vk_id : null;
      void supabase.rpc('log_app_error', {
        p_vk_group_id: gid,
        p_vk_id: vid,
        p_context: `rpc:${fn}`,
        p_message: msg,
      });
    }
    throw new Error(msg);
  }
  return data as T;
}

export function registerOrLogin(user: CurrentUser) {
  return rpc(
    'register_or_login',
    {
      p_vk_id: user.vk_id,
      p_first_name: user.first_name,
      p_last_name: user.last_name,
      p_photo_url: user.photo_url,
    },
    'Ошибка авторизации'
  );
}

export function ensureMembership(vkId: string, groupId: number, isVkAdmin: boolean) {
  return rpc(
    'ensure_membership',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_is_vk_admin: isVkAdmin,
    },
    'Не удалось проверить участие в сообществе'
  );
}
export async function getAppState(vkId: string, groupId: number): Promise<AppState> {
  const data = await rpc<Record<string, unknown>>(
    'get_app_state',
    { p_vk_id: vkId, p_vk_group_id: groupId },
    'Не удалось загрузить состояние конкурса'
  );
  const comRaw = data.community as Record<string, unknown> | null;
  const community: CommunityInfo | null = comRaw
    ? {
        vk_group_id: Number(comRaw.vk_group_id),
        format: (comRaw.format as CommunityInfo['format']) ?? 'poetry',
        access_mode: (comRaw.access_mode as CommunityInfo['access_mode']) ?? 'closed',
        chat_url: String(comRaw.chat_url ?? ''),
        initialized: comRaw.initialized === true,
      }
    : null;

  const gameRaw = data.game as Record<string, unknown> | null;
  return {
    community,
    community_exists: data.community_exists !== false,
    game: gameRaw
      ? {
          id: String(gameRaw.id),
          number: Number(gameRaw.number),
          theme: String(gameRaw.theme ?? ''),
          format: (gameRaw.format as CommunityInfo['format']) ?? 'poetry',
          submission_deadline: String(gameRaw.submission_deadline),
          voting_deadline: String(gameRaw.voting_deadline),
          allow_disable_reviews: gameRaw.allow_disable_reviews === true,
          max_poems_per_author: gameRaw.max_poems_per_author ? Number(gameRaw.max_poems_per_author) : 3,
          is_kids_contest: gameRaw.is_kids_contest === true,
          subscribers_only: gameRaw.subscribers_only === true,
          allow_parent_submissions: gameRaw.allow_parent_submissions === true,
        }
      : null,
    phase: (data.phase as AppState['phase']) ?? 'no_game',
    me_status: (data.me_status as AppState['me_status']) ?? null,
    is_admin: data.is_admin === true,
    is_super_admin: data.is_super_admin === true,
    effective_plan: (data.effective_plan as SubscriptionPlan) ?? 'free_trial',
    default_reviews_disabled: data.default_reviews_disabled === true,
    my_children: Array.isArray(data.my_children) ? (data.my_children as AppState['my_children']) : [],
    notifications_enabled: data.notifications_enabled === true,
    users_summary: (data.users_summary as AppState['users_summary']) ?? null,
    poems: Array.isArray(data.poems) ? (data.poems as AppState['poems']) : [],
  };
}

export async function getCommunitySettings(vkId: string, groupId: number): Promise<CommunityInfo | null> {
  const data = await rpc<Record<string, unknown> | null>(
    'get_community_settings',
    { p_vk_id: vkId, p_vk_group_id: groupId },
    'Не удалось загрузить настройки сообщества'
  );
  if (!data) return null;
  return {
    vk_group_id: Number(data.vk_group_id),
    format: (data.format as CommunityInfo['format']) ?? 'poetry',
    access_mode: (data.access_mode as CommunityInfo['access_mode']) ?? 'closed',
    chat_url: String(data.chat_url ?? ''),
    initialized: data.initialized === true,
  };
}

export const saveCommunitySettings = (
  vkId: string,
  groupId: number,
  format: string,
  accessMode: string,
  chatUrl: string
) =>
  rpc(
    'save_community_settings',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_format: format,
      p_access_mode: accessMode,
      p_chat_url: chatUrl,
    },
    'Не удалось сохранить настройки'
  );
export const submitPoem = (
  vkId: string,
  groupId: number,
  title: string,
  body: string,
  reviewsDisabled: boolean
) =>
  rpc(
    'submit_poem',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_title: title,
      p_body: body,
      p_reviews_disabled: reviewsDisabled,
    },
    'Не удалось отправить работу'
  );

export const updatePoem = (
  vkId: string,
  groupId: number,
  poemId: string,
  title: string,
  body: string,
  reviewsDisabled: boolean | null
) =>
  rpc(
    'update_poem',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_poem_id: poemId,
      p_title: title,
      p_body: body,
      p_reviews_disabled: reviewsDisabled,
    },
    'Не удалось обновить работу'
  );

export const deletePoem = (vkId: string, groupId: number, poemId: string) =>
  rpc('delete_poem', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId }, 'Не удалось удалить работу');

export const toggleLike = (vkId: string, groupId: number, poemId: string) =>
  rpc<{ liked: boolean }>(
    'toggle_like',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId },
    'Не удалось изменить голос'
  );

export const addReview = (vkId: string, groupId: number, poemId: string, body: string) =>
  rpc(
    'add_review',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId, p_body: body },
    'Не удалось добавить рецензию'
  );

export const deleteReview = (vkId: string, groupId: number, reviewId: string) =>
  rpc('delete_review', { p_vk_id: vkId, p_vk_group_id: groupId, p_review_id: reviewId }, 'Не удалось удалить рецензию');

export const setDefaultReviewsDisabled = (vkId: string, groupId: number, disabled: boolean) =>
  rpc(
    'set_default_reviews_disabled',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_disabled: disabled },
    'Не удалось изменить настройку'
  );

export const createGame = (
  vkId: string,
  groupId: number,
  number: number,
  theme: string,
  allowDisableReviews: boolean,
  format: string | null,
  accessMode: string | null = null,
  maxPoems: number = 3,
  submissionDeadline: string | null = null,
  votingDeadline: string | null = null,
  isKidsContest: boolean = false,
  subscribersOnly: boolean = false,
  allowParentSubmissions: boolean = false
) =>
  rpc(
    'create_game',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_number: number,
      p_theme: theme,
      p_allow_disable_reviews: allowDisableReviews,
      p_format: format,
      p_access_mode: accessMode,
      p_max_poems: maxPoems,
      p_submission_deadline: submissionDeadline,
      p_voting_deadline: votingDeadline,
      p_is_kids: isKidsContest,
      p_subscribers_only: subscribersOnly,
      p_allow_parent_submissions: allowParentSubmissions,
    },
    'Не удалось создать конкурс'
  );

export const listUsers = (vkId: string, groupId: number) =>
  rpc<AdminUserRow[]>('list_users', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить участников');

export const approveUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('approve_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Ошибка одобрения');

export const approveByVkId = (vkId: string, groupId: number, targetRef: string) =>
  rpc('approve_by_vk_id', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_ref: targetRef }, 'Ошибка добавления');

export const rejectUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('reject_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Ошибка отклонения');

export const blockUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('block_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Ошибка блокировки');

export const setRole = (vkId: string, groupId: number, targetVkId: string, role: 'user' | 'admin') =>
  rpc('set_role', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId, p_role: role }, 'Ошибка смены роли');
export const adminAddPoem = (vkId: string, groupId: number, authorRef: string, title: string, body: string) =>
  rpc(
    'admin_add_poem',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_author_ref: authorRef, p_title: title, p_body: body },
    'Не удалось добавить работу'
  );

export const adminToggleLikeAs = (vkId: string, groupId: number, readerRef: string, poemNumber: number) =>
  rpc<{ liked: boolean }>(
    'admin_toggle_like_as',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_reader_ref: readerRef, p_poem_number: poemNumber },
    'Не удалось учесть голос'
  );

export const adminAddReviewAs = (
  vkId: string,
  groupId: number,
  readerRef: string,
  poemNumber: number,
  body: string
) =>
  rpc(
    'admin_add_review_as',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_reader_ref: readerRef, p_poem_number: poemNumber, p_body: body },
    'Не удалось добавить рецензию'
  );

export const listArchive = (vkId: string, groupId: number) =>
  rpc<ArchiveGame[]>('list_archive', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить архив');

export const listGamesArchive = listArchive;

export const deleteGame = (vkId: string, groupId: number, gameId: string) =>
  rpc('delete_game', { p_vk_id: vkId, p_vk_group_id: groupId, p_game_id: gameId }, 'Не удалось удалить выпуск');

export const getAuthorCollection = (vkId: string, groupId: number, authorVkId: string) =>
  rpc<CollectionGame[]>(
    'get_author_collection',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_author_vk_id: authorVkId },
    'Не удалось загрузить сборник'
  );

export interface SubscriptionState {
  plan: SubscriptionPlan;
  effective_plan: SubscriptionPlan;
  expires_at: string | null;
  games_created: number;
  trial_used: boolean;
  can_create_game: boolean;
  is_paid_active: boolean;
  prices: {
    club_month: number;
    club_year: number;
    festival_month: number;
    festival_year: number;
  };
}

export const getSubscriptionState = (vkId: string, groupId: number) =>
  rpc<SubscriptionState>('get_subscription_state', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить тариф');

export const redeemPromocode = (vkId: string, groupId: number, code: string) =>
  rpc<{ plan: SubscriptionPlan; expires_at: string }>(
    'redeem_promocode',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_code: code },
    'Не удалось активировать промокод'
  );

export const applyPromocode = redeemPromocode;

export const activateTestSubscription = (vkId: string, groupId: number, plan: SubscriptionPlan = 'premium', days: number = 30) =>
  rpc(
    'super_admin_set_subscription',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_plan: plan, p_days: days },
    'Не удалось активировать тестовый тариф'
  );

export const superAdminDashboard = (vkId: string) =>
  rpc<SuperAdminDashboard>('super_admin_dashboard', { p_vk_id: vkId }, 'Не удалось загрузить пульт платформы');

export const getSuperAdminDashboard = superAdminDashboard;

export const superAdminSetSubscription = (
  vkId: string,
  groupId: number,
  plan: SubscriptionPlan,
  days: number | null
) =>
  rpc(
    'super_admin_set_subscription',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_plan: plan, p_days: days },
    'Не удалось изменить тариф'
  );

export const superAdminGrantPlan = superAdminSetSubscription;

export const superAdminResetTrial = (vkId: string, targetVkId: string) =>
  rpc('super_admin_reset_trial', { p_vk_id: vkId, p_target_vk_id: targetVkId }, 'Не удалось сбросить пробный период');

export const superAdminCreatePromocode = (
  vkId: string,
  code: string,
  plan: 'club' | 'premium',
  durationDays: number,
  maxUses: number
) =>
  rpc(
    'super_admin_create_promocode',
    {
      p_vk_id: vkId,
      p_code: code,
      p_plan: plan,
      p_duration_days: durationDays,
      p_max_uses: maxUses,
    },
    'Не удалось создать промокод'
  );

export const superAdminTogglePromocode = (vkId: string, code: string, active: boolean) =>
  rpc('super_admin_toggle_promocode', { p_vk_id: vkId, p_code: code, p_active: active }, 'Не удалось обновить промокод');

export const superAdminSetPromocodeActive = superAdminTogglePromocode;

export const superAdminDeletePromocode = (vkId: string, code: string) =>
  rpc('super_admin_delete_promocode', { p_vk_id: vkId, p_code: code }, 'Не удалось удалить промокод');

export const superAdminDeleteCommunity = (vkId: string, groupId: number) =>
  rpc('super_admin_delete_community', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось удалить сообщество');

export const superAdminClearErrors = (vkId: string) =>
  rpc('super_admin_clear_errors', { p_vk_id: vkId }, 'Не удалось очистить журнал');

export const clearAppErrors = superAdminClearErrors;

export interface CommunityCatalogItem {
  vk_group_id: number;
  role?: 'user' | 'admin';
  status?: 'pending' | 'approved' | 'rejected';
  access_mode: 'open' | 'closed';
  format: string;
  organizer: {
    vk_id: string;
    first_name: string;
    last_name: string;
  } | null;
  last_game: {
    number: number;
    theme: string;
    submission_deadline: string;
    voting_deadline: string;
  } | null;
}

export const listMyCommunities = (vkId: string) =>
  rpc<CommunityCatalogItem[]>('list_my_communities', { p_vk_id: vkId }, 'Не удалось загрузить ваши конкурсы');

export const listPublicCommunities = (vkId: string) =>
  rpc<CommunityCatalogItem[]>('list_public_communities', { p_vk_id: vkId }, 'Не удалось загрузить открытые конкурсы');

export const leaveCommunity = (vkId: string, groupId: number) =>
  rpc('leave_community', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось выйти из конкурса');

export interface ChildRepresentative {
  id: string;
  vk_id: string;
  relation: string;
  first_name: string;
  last_name: string;
}

export interface CommunityChild {
  id: string;
  child_name: string;
  reps_count: number;
  representatives: ChildRepresentative[];
}

export const listChildren = (vkId: string, groupId: number) =>
  rpc<CommunityChild[]>('list_children', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить список детей');

export const adminAddChildrenBulk = (vkId: string, groupId: number, namesText: string) =>
  rpc<number>('admin_add_children_bulk', { p_vk_id: vkId, p_vk_group_id: groupId, p_names_text: namesText }, 'Не удалось добавить список');

export const adminDeleteChild = (vkId: string, groupId: number, childId: string) =>
  rpc('admin_delete_child', { p_vk_id: vkId, p_vk_group_id: groupId, p_child_id: childId }, 'Не удалось удалить запись');

export const adminUnlinkRepresentative = (vkId: string, groupId: number, repId: string) =>
  rpc('admin_unlink_representative', { p_vk_id: vkId, p_vk_group_id: groupId, p_rep_id: repId }, 'Не удалось отвязать представителя');

export const selectMyChild = (vkId: string, groupId: number, childId: string, relation: string) =>
  rpc('select_my_child', { p_vk_id: vkId, p_vk_group_id: groupId, p_child_id: childId, p_relation: relation }, 'Не удалось выбрать ребёнка');

export const selectMyChildren = (vkId: string, groupId: number, childIds: string[], relation: string) =>
  rpc(
    'select_my_children',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_child_ids: childIds, p_relation: relation },
    'Не удалось сохранить выбор детей'
  );

export const adminAddChildPoem = (vkId: string, groupId: number, childId: string, title: string, body: string) =>
  rpc('admin_add_child_poem', { p_vk_id: vkId, p_vk_group_id: groupId, p_child_id: childId, p_title: title, p_body: body }, 'Не удалось загрузить работу');

export const parentAddChildPoem = (vkId: string, groupId: number, childId: string, title: string, body: string) =>
  rpc(
    'parent_add_child_poem',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_child_id: childId, p_title: title, p_body: body },
    'Не удалось загрузить работу'
  );

export const submitSupportTicket = (
  vkId: string,
  groupId: number,
  subject: string,
  message: string,
  imageUrl: string = ''
) =>
  rpc(
    'submit_support_ticket',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_subject: subject, p_message: message, p_image_url: imageUrl },
    'Не удалось отправить обращение'
  );

export interface SupportTicketRow {
  id: string;
  vk_group_id: number;
  vk_id?: string;
  first_name?: string;
  last_name?: string;
  subject: string;
  message: string;
  image_url?: string;
  admin_reply?: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export const listMySupportTickets = (vkId: string) =>
  rpc<SupportTicketRow[]>('list_my_support_tickets', { p_vk_id: vkId }, 'Не удалось загрузить ваши обращения');

export const superAdminListTickets = (vkId: string) =>
  rpc<SupportTicketRow[]>('super_admin_list_tickets', { p_vk_id: vkId }, 'Не удалось загрузить обращения');

export const superAdminResolveTicket = (vkId: string, ticketId: string, reply: string = '') =>
  rpc(
    'super_admin_resolve_ticket',
    { p_vk_id: vkId, p_ticket_id: ticketId, p_reply: reply },
    'Не удалось закрыть обращение'
  );

export const setNotificationSubscription = (vkId: string, enabled: boolean) =>
  rpc('set_notification_subscription', { p_vk_id: vkId, p_enabled: enabled }, 'Не удалось обновить подписку на уведомления');
// --- НОВЫЕ ФУНКЦИИ МАСТЕР-ПЛАНА 2.0 (Storage 150 КБ, Вирусный буст, Жалобы) ---

export async function uploadWorkImageToStorage(
  vkId: string,
  dataUrl: string
): Promise<string> {
  // Преобразуем сжатый DataURL в компактный JPEG-файл (до ~150 КБ)
  const res = await fetch(dataUrl);
  const blob = await res.blob();

  const fileName = `${vkId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('works-media')
    .upload(fileName, blob, {
      contentType: 'image/jpeg',
      upsert: false,
    });

  if (uploadError) {
    throw new Error('Не удалось загрузить фото в хранилище: ' + uploadError.message);
  }

  const { data } = supabase.storage.from('works-media').getPublicUrl(fileName);
  return data.publicUrl;
}

export const claimShareBoost = (workId: string, userVkId: string) =>
  rpc<boolean>(
    'claim_share_boost',
    { p_work_id: workId, p_user_vk_id: userVkId },
    'Не удалось начислить бонус за репост'
  );

export async function reportWork(workId: string, reporterVkId: string, reason: string = 'spam') {
  const { error } = await supabase.from('work_reports').insert({
    work_id: workId,
    reporter_vk_id: reporterVkId,
    reason,
  });
  if (error && !error.message.includes('duplicate')) {
    throw new Error('Не удалось отправить жалобу');
  }
}
export async function createYookassaPayment(params: {
  userVkId: string;
  workId?: string;
  itemType: 'super_vote' | 'vip_clip' | 'premium_diploma' | 'sub_pro' | 'family_sub';
  amount: number;
  description: string;
}): Promise<string> {
  const { data, error } = await supabase.functions.invoke('swift-handler', {
    body: {
      user_vk_id: params.userVkId,
      work_id: params.workId ?? null,
      item_type: params.itemType,
      amount: params.amount,
      description: params.description,
      return_url: window.location.href,
    },
  });

  if (error || !data?.confirmation_url) {
    throw new Error('Не удалось сформировать ссылку на оплату ЮKassa');
  }

  return data.confirmation_url as string;
}
export interface ClubMessageRow {
  id: string;
  vk_group_id: number;
  vk_id: string;
  body: string;
  is_pinned: boolean;
  reactions: Record<string, string[]>;
  created_at: string;
  author?: {
    first_name: string;
    last_name: string;
    photo_url: string | null;
  } | null;
}

export async function listClubMessages(groupId: number): Promise<ClubMessageRow[]> {
  const { data, error } = await supabase
    .from('club_messages')
    .select('id, vk_group_id, vk_id, body, is_pinned, reactions, created_at')
    .eq('vk_group_id', groupId)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) throw new Error('Не удалось загрузить чат клуба');

  const rows = data || [];
  const vkIds = Array.from(new Set(rows.map((r) => String(r.vk_id)).filter(Boolean)));
  const authorsMap: Record<string, ClubMessageRow['author']> = {};

  if (vkIds.length > 0) {
    const { data: usersData } = await supabase
      .from('app_users')
      .select('*')
      .in('vk_id', vkIds);

    for (const u of usersData || []) {
      const uid = String(u.vk_id ?? u.id ?? '');
      if (uid) {
        authorsMap[uid] = {
          first_name: String(u.first_name ?? ''),
          last_name: String(u.last_name ?? ''),
          photo_url: (u.photo_url as string | null) ?? null,
        };
      }
    }
  }

  return rows.map((row) => ({
    id: String(row.id),
    vk_group_id: Number(row.vk_group_id),
    vk_id: String(row.vk_id),
    body: String(row.body),
    is_pinned: row.is_pinned === true,
    reactions: (row.reactions as Record<string, string[]>) || {},
    created_at: String(row.created_at),
    author: authorsMap[String(row.vk_id)] ?? null,
  }));
}

export async function sendClubMessage(groupId: number, vkId: string, body: string): Promise<void> {
  const { error } = await supabase.from('club_messages').insert({
    vk_group_id: groupId,
    vk_id: vkId,
    body: body.trim(),
  });
  if (error) throw new Error('Не удалось отправить сообщение');
}

export async function toggleClubReaction(
  messageId: string,
  emoji: string,
  vkId: string,
  currentReactions: Record<string, string[]>
): Promise<void> {
  const updated: Record<string, string[]> = { ...currentReactions };
  const list = Array.isArray(updated[emoji]) ? [...updated[emoji]] : [];
  const idx = list.indexOf(vkId);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(vkId);
  }
  updated[emoji] = list;

  const { error } = await supabase.from('club_messages').update({ reactions: updated }).eq('id', messageId);
  if (error) throw new Error('Не удалось поставить реакцию');
}

export async function deleteClubMessage(messageId: string): Promise<void> {
  const { error } = await supabase.from('club_messages').delete().eq('id', messageId);
  if (error) throw new Error('Не удалось удалить сообщение');
}

export async function togglePinClubMessage(messageId: string, pinned: boolean): Promise<void> {
  const { error } = await supabase.from('club_messages').update({ is_pinned: pinned }).eq('id', messageId);
  if (error) throw new Error('Не удалось закрепить сообщение');
}
