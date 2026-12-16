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
        p_photo_url: input.photo_url,
      },
      'Не удалось выполнить вход'
    );
  } catch (err) {
    throw toApiError(err, 'Не удалось выполнить вход');
  }
}

export async function ensureMembership(vkId: string, groupId: number, isGroupAdmin: boolean): Promise<void> {
  await rpc(
    'ensure_membership',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_is_group_admin: isGroupAdmin },
    'Не удалось войти в сообщество'
  );
}

export async function getAppState(vkId: string, groupId: number): Promise<AppState> {
  try {
    const data = await rpc<Record<string, unknown>>(
      'get_app_state',
      { p_vk_id: vkId, p_vk_group_id: groupId },
      'Не удалось загрузить данные'
    );
    const communityRaw = data.community as Record<string, unknown> | null;
    const community: CommunityInfo | null = communityRaw
      ? {
          vk_group_id: Number(communityRaw.vk_group_id),
          format: (communityRaw.format as CommunityInfo['format']) ?? 'poetry',
          access_mode: (communityRaw.access_mode as CommunityInfo['access_mode']) ?? 'closed',
          chat_url: (communityRaw.chat_url as string) ?? '',
          initialized: communityRaw.initialized === true,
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
          }
        : null,
      phase: (data.phase as AppState['phase']) ?? 'no_game',
      me_status: (data.me_status as AppState['me_status']) ?? null,
      is_admin: data.is_admin === true,
      is_super_admin: data.is_super_admin === true,
      effective_plan: (data.effective_plan as SubscriptionPlan) ?? 'free_trial',
      default_reviews_disabled: data.default_reviews_disabled === true,
      users_summary: (data.users_summary as AppState['users_summary']) ?? null,
      poems: Array.isArray(data.poems) ? (data.poems as AppState['poems']) : [],
    };
  } catch (err) {
    throw toApiError(err, 'Не удалось загрузить данные');
  }
}

export async function getCommunitySettings(vkId: string, groupId: number): Promise<CommunityInfo | null> {
  try {
    const data = await rpc<Record<string, unknown>>(
      'get_community_settings',
      { p_vk_id: vkId, p_vk_group_id: groupId },
      'Не удалось загрузить настройки'
    );
    if (data.exists !== true) return null;
    return {
      vk_group_id: Number(data.vk_group_id),
      format: (data.format as CommunityInfo['format']) ?? 'poetry',
      access_mode: (data.access_mode as CommunityInfo['access_mode']) ?? 'closed',
      chat_url: (data.chat_url as string) ?? '',
      initialized: data.initialized === true,
    };
  } catch (err) {
    throw toApiError(err, 'Не удалось загрузить настройки');
  }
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

export const submitPoem = (vkId: string, groupId: number, title: string, body: string, reviewsDisabled: boolean) =>
  rpc(
    'submit_poem',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_title: title, p_body: body, p_reviews_disabled: reviewsDisabled },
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
    { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId, p_title: title, p_body: body, p_reviews_disabled: reviewsDisabled },
    'Не удалось сохранить изменения'
  );

export const deletePoem = (vkId: string, groupId: number, poemId: string) =>
  rpc('delete_poem', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId }, 'Не удалось удалить работу');

export const toggleLike = (vkId: string, groupId: number, poemId: string) =>
  rpc('toggle_like', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId }, 'Не удалось поставить голос');

export const addReview = (vkId: string, groupId: number, poemId: string, body: string) =>
  rpc('add_review', { p_vk_id: vkId, p_vk_group_id: groupId, p_poem_id: poemId, p_body: body }, 'Не удалось отправить рецензию');

export const deleteReview = (vkId: string, groupId: number, reviewId: string) =>
  rpc('delete_review', { p_vk_id: vkId, p_vk_group_id: groupId, p_review_id: reviewId }, 'Не удалось удалить рецензию');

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
  votingDeadline: string | null = null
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
    },
    'Не удалось создать конкурс'
  );

export const listUsers = (vkId: string, groupId: number) =>
  rpc<AdminUserRow[]>('list_users', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить список участников');

export const setRole = (vkId: string, groupId: number, targetVkId: string, role: 'user' | 'admin') =>
  rpc('set_role', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId, p_role: role }, 'Не удалось изменить роль');

export const approveUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('approve_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось одобрить заявку');

export const rejectUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('reject_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось отклонить заявку');

export const blockUser = (vkId: string, groupId: number, targetVkId: string) =>
  rpc('block_user', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_vk_id: targetVkId }, 'Не удалось заблокировать пользователя');

export const approveByVkId = (vkId: string, groupId: number, targetRef: string) =>
  rpc('approve_by_vk_id', { p_vk_id: vkId, p_vk_group_id: groupId, p_target_ref: targetRef }, 'Не удалось одобрить по ID');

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
    'Не удалось отметить голос'
  );

export const adminAddReviewAs = (vkId: string, groupId: number, readerRef: string, poemNumber: number, body: string) =>
  rpc(
    'admin_add_review_as',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_reader_ref: readerRef, p_poem_number: poemNumber, p_body: body },
    'Не удалось добавить рецензию'
  );

export const listGamesArchive = (vkId: string, groupId: number) =>
  rpc<ArchiveGame[]>('list_games_archive', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить архив');

export interface SubscriptionState {
  plan: SubscriptionPlan;
  effective_plan?: SubscriptionPlan;
  expires_at: string | null;
  games_created: number;
  is_paid_active: boolean;
  user_trial_used?: boolean;
  can_create_game: boolean;
}

export const getSubscriptionState = (vkId: string, groupId: number) =>
  rpc<SubscriptionState>('get_subscription_state', { p_vk_id: vkId, p_vk_group_id: groupId }, 'Не удалось загрузить подписку');

export const applyPromocode = (vkId: string, groupId: number, code: string) =>
  rpc<{ plan: string; expires_at: string }>(
    'apply_promocode',
    { p_vk_id: vkId, p_vk_group_id: groupId, p_code: code },
    'Не удалось активировать промокод'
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
