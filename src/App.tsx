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

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '') ?? '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

export class ApiError extends Error {}

function toApiError(raw: unknown, fallback: string): ApiError {
  if (raw instanceof Error && raw.message) return new ApiError(raw.message);
  if (typeof raw === 'string' && raw.trim()) return new ApiError(raw);
  return new ApiError(fallback);
}

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: string): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiError('Не настроено подключение к базе данных');
  }
  const url = `${SUPABASE_URL}/rest/v1/rpc/${fn}?apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    const msg =
      parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message: unknown }).message === 'string'
        ? (parsed as { message: string }).message.trim()
        : '';
    throw new ApiError(msg || fallback);
  }
  return parsed as T;
}

export async function registerOrLogin(input: CurrentUser): Promise<void> {
  try {
    await rpc(
      'register_or_login',
      {
        p_vk_id: input.vk_id,
        p_first_name: input.first_name,
        p_last_name: input.last_name,
        p_photo_url: input.photo_url ?? null,
      },
      'Не удалось выполнить вход'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось выполнить вход');
  }
}

export async function ensureMembership(vkId: string, groupId: number, isGroupAdmin: boolean): Promise<void> {
  try {
    await rpc(
      'ensure_membership',
      {
        p_vk_id: vkId,
        p_vk_group_id: groupId,
        p_is_group_admin: isGroupAdmin,
      },
      'Не удалось проверить доступ в сообщество'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось проверить доступ в сообщество');
  }
}

export async function getAppState(vkId: string, groupId: number): Promise<AppState> {
  try {
    const data = await rpc<Record<string, unknown>>(
      'get_app_state',
      { p_vk_id: vkId, p_vk_group_id: groupId },
      'Не удалось загрузить данные конкурса'
    );
    return {
      initialized: Boolean(data.initialized),
      group_id: Number(data.group_id ?? groupId),
      user: (data.user as AppState['user']) ?? null,
      community: (data.community as CommunityInfo | null) ?? null,
      game: (data.game as AppState['game']) ?? null,
      poems: Array.isArray(data.poems) ? (data.poems as AppState['poems']) : [],
      subscription: (data.subscription as AppState['subscription']) ?? null,
      is_super_admin: Boolean(data.is_super_admin),
      is_admin: Boolean(data.is_admin),
      effective_plan: (data.effective_plan as SubscriptionPlan | undefined) ?? 'free_trial',
      me_status: (data.me_status as AppState['me_status']) ?? undefined,
      users_summary: (data.users_summary as AppState['users_summary']) ?? undefined,
      default_reviews_disabled: Boolean(data.default_reviews_disabled),
    };
  } catch (err) {
    throw toApiError(err, 'Не удалось загрузить данные конкурса');
  }
}

export async function setupCommunity(
  vkId: string,
  groupId: number,
  chatUrl: string,
  accessMode: 'open' | 'closed'
): Promise<void> {
  try {
    await rpc(
      'setup_community',
      {
        p_vk_id: vkId,
        p_vk_group_id: groupId,
        p_chat_url: chatUrl,
        p_access_mode: accessMode,
      },
      'Не удалось сохранить настройки сообщества'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось сохранить настройки сообщества');
  }
}

export async function updateCommunitySettings(vkId: string, groupId: number, chatUrl: string): Promise<void> {
  try {
    await rpc(
      'update_community_settings',
      { p_vk_id: vkId, p_vk_group_id: groupId, p_chat_url: chatUrl },
      'Не удалось обновить настройки'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось обновить настройки');
  }
}

export async function createGame(
  vkId: string,
  groupId: number,
  number: number,
  theme: string,
  format: string,
  accessMode: 'open' | 'closed',
  allowDisableReviews: boolean,
  maxPoemsPerAuthor = 3,
  submissionDeadline?: string | null,
  votingDeadline?: string | null
): Promise<void> {
  try {
    await rpc(
      'create_game',
      {
        p_vk_id: vkId,
        p_vk_group_id: groupId,
        p_number: number,
        p_theme: theme,
        p_format: format,
        p_access_mode: accessMode,
        p_allow_disable_reviews: allowDisableReviews,
        p_max_poems_per_author: maxPoemsPerAuthor,
        p_submission_deadline: submissionDeadline || null,
        p_voting_deadline: votingDeadline || null,
      },
      'Не удалось создать выпуск'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось создать выпуск');
  }
}
export const submitPoem = (
  vkId: string,
  groupId: number,
  gameId: string,
  title: string,
  body: string,
  allowReviews = true
) =>
  rpc(
    'submit_poem',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_game_id: gameId,
      p_title: title,
      p_body: body,
      p_allow_reviews: allowReviews,
    },
    'Не удалось отправить работу'
  );

export const updatePoem = (
  vkId: string,
  groupId: number,
  poemId: string,
  title: string,
  body: string,
  allowReviews = true
) =>
  rpc(
    'update_poem',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_poem_id: poemId,
      p_title: title,
      p_body: body,
      p_allow_reviews: allowReviews,
    },
    'Не удалось обновить работу'
  );

export const deletePoem = (vkId: string, groupId: number, poemId: string) =>
  rpc('delete_poem', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId }, 'Не удалось удалить работу');

export const adminAddPoem = (
  vkId: string,
  groupId: number,
  gameId: string,
  authorRef: string,
  title: string,
  body: string
) =>
  rpc(
    'admin_add_poem',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_game_id: gameId,
      p_author_ref: authorRef,
      p_title: title,
      p_body: body,
    },
    'Не удалось добавить работу за участника'
  );

export const toggleLike = (vkId: string, groupId: number, poemId: string) =>
  rpc<{ liked: boolean; likes_count: number }>(
    'toggle_like',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId },
    'Не удалось поставить голос'
  );

export const adminReaderLike = (vkId: string, groupId: number, gameId: string, readerRef: string, poemNumber: number) =>
  rpc(
    'admin_reader_like',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_game_id: gameId, p_reader_ref: readerRef, p_poem_number: poemNumber },
    'Не удалось учесть голос читателя'
  );

export const addReview = (vkId: string, groupId: number, poemId: string, body: string) =>
  rpc('add_review', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId, p_body: body }, 'Не удалось отправить рецензию');

export const adminReaderReview = (
  vkId: string,
  groupId: number,
  gameId: string,
  readerRef: string,
  poemNumber: number,
  body: string
) =>
  rpc(
    'admin_reader_review',
    {
      p_vk_id: vkId,
      p_vk_group_id: groupId,
      p_game_id: gameId,
      p_reader_ref: readerRef,
      p_poem_number: poemNumber,
      p_body: body,
    },
    'Не удалось добавить рецензию читателя'
  );

export const deleteReview = (vkId: string, groupId: number, reviewId: string) =>
  rpc('delete_review', { p_vk_id: vkId, p_vk_group_id: groupId, p_review_id: reviewId }, 'Не удалось удалить рецензию');

export async function getAdminUsers(vkId: string, groupId: number): Promise<AdminUserRow[]> {
  const data = await rpc<Record<string, unknown>>(
    'get_admin_users',
    { p_vk_id: vkId, p_vk_group_id: groupId },
    'Не удалось загрузить участников'
  );
  return Array.isArray(data.users) ? (data.users as AdminUserRow[]) : [];
}

export const approveUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('approve_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось одобрить участника');

export const approveByVkId = (vkId: string, groupId: number, targetRef: string) =>
  rpc('approve_by_vk_id', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_ref: targetRef }, 'Не удалось добавить участника');

export const rejectUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('reject_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось отклонить заявку');

export const blockUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('block_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось заблокировать участника');

export const setRole = (vkId: string, groupId: number, targetVkId: string, role: 'user' | 'admin') =>
  rpc('set_role', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId, p_role: role }, 'Не удалось изменить роль');

export async function getArchiveGames(vkId: string, groupId: number): Promise<ArchiveGame[]> {
  const data = await rpc<Record<string, unknown>>(
    'get_archive_games',
    { p_vk_id: vkId, p_vk_group_id: groupId },
    'Не удалось загрузить архив'
  );
  return Array.isArray(data.games) ? (data.games as ArchiveGame[]) : [];
}

export interface SubscriptionState {
  plan: SubscriptionPlan;
  effective_plan: SubscriptionPlan;
  status: string;
  is_paid_active: boolean;
  expires_at: string | null;
  trial_used: boolean;
  can_create_game: boolean;
}

export const getSubscription = (vkId: string, groupId: number) =>
  rpc<SubscriptionState>('get_subscription', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить тариф');

export const applyPromocode = (vkId: string, groupId: number, code: string) =>
  rpc<{ plan: string; expires_at: string }>(
    'apply_promocode',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_code: code },
    'Не удалось применить промокод'
  );

export const activateTestSubscription = (vkId: string, groupId: number) =>
  rpc<{ plan: string; expires_at: string }>(
    'activate_test_subscription',
    { p_vk_id: vkId, p_vk_group_id: groupId },
    'Не удалось активировать тестовую подписку'
  );

export async function getAuthorCollection(vkId: string, groupId: number, authorVkId: string): Promise<CollectionGame[]> {
  try {
    const data = await rpc<Record<string, unknown>>(
      'get_author_collection',
      { p_vk_id: vkId, p_vk_group_id: groupId, p_author_vk_id: authorVkId },
      'Не удалось загрузить сборник'
    );
    return Array.isArray(data.games) ? (data.games as CollectionGame[]) : [];
  } catch (err) {
    throw toApiError(err, 'Не удалось загрузить сборник');
  }
}

export const getSuperAdminDashboard = (vkId: string) =>
  rpc<SuperAdminDashboard>('super_admin_dashboard', { p_vk_id: vkId }, 'Не удалось загрузить панель платформы');

export const superAdminCreatePromocode = (
  vkId: string,
  code: string,
  plan: 'club' | 'premium',
  durationDays: number,
  maxUses: number
) =>
  rpc(
    'super_admin_create_promocode',
    { p_vk_id: vkId, p_code: code, p_plan: plan, p_duration_days: durationDays, p_max_uses: maxUses },
    'Не удалось создать промокод'
  );

export const superAdminTogglePromocode = (vkId: string, code: string, isActive: boolean) =>
  rpc('super_admin_toggle_promocode', { p_vk_id: vkId, p_code: code, p_is_active: isActive }, 'Не удалось обновить промокод');

export const superAdminGrantPlan = (vkId: string, targetGroupId: number, plan: 'club' | 'premium', days: number) =>
  rpc(
    'super_admin_grant_plan',
    { p_vk_id: vkId, p_target_group_id: targetGroupId, p_plan: plan, p_days: days },
    'Не удалось выдать подписку'
  );

export const superAdminResetTrial = (vkId: string, targetVkId: string) =>
  rpc('super_admin_reset_trial', { p_vk_id: vkId, p_target_vk_id: targetVkId }, 'Не удалось сбросить триал');
export default App;
