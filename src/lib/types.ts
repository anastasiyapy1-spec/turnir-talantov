export type ContestFormat = 'poetry' | 'prose' | 'song_lyrics' | 'creative';
export type AccessMode = 'open' | 'closed';
export type MemberStatus = 'pending' | 'approved' | 'rejected';
export type MemberRole = 'user' | 'admin';
export type SubscriptionPlan = 'free_trial' | 'club' | 'premium';

export interface CurrentUser {
  vk_id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
}

export interface PersonInfo {
  vk_id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
}

export interface Review {
  id: string;
  body: string;
  created_at: string;
}

export interface LikeInfo extends PersonInfo {}

export interface Poem {
  id: string;
  number: number;
  title: string;
  body: string;
  created_at: string;
  likes_count: number;
  liked_by_me: boolean;
  is_mine: boolean;
  reviews_disabled: boolean;
  author: PersonInfo | null;
  liked_by: LikeInfo[];
  reviews: Review[];
}

export interface CommunityInfo {
  vk_group_id: number;
  format: ContestFormat;
  access_mode: AccessMode;
  chat_url: string;
  initialized: boolean;
}

export interface Game {
  id: string;
  number: number;
  theme: string;
  format: ContestFormat;
  submission_deadline: string;
  voting_deadline: string;
  allow_disable_reviews: boolean;
  max_poems_per_author?: number;
  is_kids_contest?: boolean;
  subscribers_only?: boolean;
  allow_parent_submissions?: boolean;
}

export type Phase = 'no_game' | 'submission' | 'voting' | 'results';

export interface AppState {
  community: CommunityInfo | null;
  community_exists: boolean;
  game: Game | null;
  phase: Phase;
  me_status: MemberStatus | null;
  is_admin: boolean;
  is_super_admin?: boolean;
  effective_plan?: SubscriptionPlan;
  default_reviews_disabled: boolean;
    my_children?: Array<{ id: string; child_name: string; relation: string }>;
  notifications_enabled?: boolean;
  users_summary: { pending: number; approved: number } | null;
  poems: Poem[];
}

export interface AdminUserRow extends PersonInfo {
  role: MemberRole;
  status: MemberStatus;
}

export interface ArchiveGame {
  id: string;
  number: number;
  theme: string;
  format: ContestFormat;
  voting_deadline: string;
  poems: Poem[];
}

export interface CollectionGame {
  number: number;
  theme: string;
  finished: boolean;
  poems: Poem[];
}

export interface SuperAdminCommunityRow {
  vk_group_id: number;
  format: ContestFormat;
  access_mode: AccessMode;
  chat_url: string;
  initialized: boolean;
  created_at: string;
  plan: SubscriptionPlan;
  effective_plan: SubscriptionPlan;
  expires_at: string | null;
  games_created: number;
  approved_members: number;
  pending_members: number;
  chief_admin: { vk_id: string; first_name: string; last_name: string } | null;
  last_game: {
    number: number;
    phase: Phase;
    poems_count: number;
    voting_deadline: string;
  } | null;
}

export interface SuperAdminPromocodeRow {
  code: string;
  plan: 'club' | 'premium';
  duration_days: number;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SuperAdminErrorRow {
  id: string;
  vk_group_id: number | null;
  vk_id: string | null;
  context: string;
  message: string;
  created_at: string;
}

export interface SuperAdminDashboard {
  stats: {
    communities_total: number;
    paid_active: number;
    games_total: number;
    users_total: number;
  };
  communities: SuperAdminCommunityRow[];
  promocodes: SuperAdminPromocodeRow[];
  errors: SuperAdminErrorRow[];
}

export function displayName(p: { first_name: string; last_name: string }): string {
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Участник';
}

export function statusLabel(status: MemberStatus): string {
  switch (status) {
    case 'approved':
      return 'Одобрен';
    case 'pending':
      return 'Ожидает одобрения';
    default:
      return 'Заблокирован';
  }
}

export function roleLabel(role: MemberRole): string {
  return role === 'admin' ? 'Админ' : 'Участник';
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
export type HubCategory = 'all' | 'music' | 'pets' | 'craft' | 'golden_hands' | 'sport' | 'ai_art' | 'business' | 'kids';
