import bridge from '@vkontakte/vk-bridge';
import type { CurrentUser } from './types';

let bridgeInitialized = false;

export async function initVkBridge(): Promise<boolean> {
  if (bridgeInitialized) return true;
  try {
    await bridge.send('VKWebAppInit');
    bridgeInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export function extractGroupIdFromHash(): number {
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return 0;
    const params = new URLSearchParams(hash);
    const raw = params.get('group') || params.get('vk_group_id') || params.get('club');
    if (raw && /^\d+$/.test(raw)) return Number(raw);
    const match = hash.match(/(?:group|club)[=_-]?(\d+)/i);
    if (match) return Number(match[1]);
  } catch {
    /* ignore */
  }
  return 0;
}

export interface VkLaunchContext {
  profile: CurrentUser | null;
  groupId: number;
  isGroupAdmin: boolean;
  isVkLaunch: boolean;
  hasExplicitGroup: boolean;
}

export async function getVkLaunchContext(): Promise<VkLaunchContext> {
  const params = new URLSearchParams(window.location.search);
  const vkGroupIdParam = params.get('vk_group_id');
  const vkGroupRole = params.get('vk_viewer_group_role');
  const hashGroupId = extractGroupIdFromHash();

  const urlGroupId = vkGroupIdParam && /^\d+$/.test(vkGroupIdParam) ? Number(vkGroupIdParam) : 0;
  const groupId = urlGroupId > 0 ? urlGroupId : hashGroupId;
  const isGroupAdmin = urlGroupId > 0 && (vkGroupRole === 'admin' || vkGroupRole === 'editor');
  const hasExplicitGroup = urlGroupId > 0 || hashGroupId > 0;

  const isVkLaunch = params.has('vk_user_id') || params.has('vk_app_id');
  if (!isVkLaunch) {
    return { profile: null, groupId, isGroupAdmin, isVkLaunch: false, hasExplicitGroup };
  }
  try {
    await initVkBridge();
    const info = await bridge.send('VKWebAppGetUserInfo');
    return {
      profile: {
        vk_id: String(info.id),
        first_name: info.first_name ?? '',
        last_name: info.last_name ?? '',
        photo_url: info.photo_200 ?? info.photo_100 ?? null,
      },
      groupId,
      isGroupAdmin,
      isVkLaunch: true,
      hasExplicitGroup,
    };
  } catch {
    const fallbackId = params.get('vk_user_id');
    if (fallbackId && /^\d+$/.test(fallbackId)) {
      return {
        profile: { vk_id: fallbackId, first_name: 'Участник', last_name: '', photo_url: null },
        groupId,
        isGroupAdmin,
        isVkLaunch: true,
        hasExplicitGroup,
      };
    }
    return { profile: null, groupId, isGroupAdmin, isVkLaunch: true, hasExplicitGroup };
  }
}

export async function addAppToCommunity(): Promise<number> {
  await initVkBridge();
  const res = await bridge.send('VKWebAppAddToCommunity');
  if (res && typeof res.group_id === 'number' && res.group_id > 0) {
    return res.group_id;
  }
  throw new Error('Не удалось получить ID выбранного сообщества');
}

export interface VkAdminGroup {
  id: number;
  name: string;
}

export async function fetchMyAdminGroups(): Promise<VkAdminGroup[]> {
  await initVkBridge();
  const appIdRaw = new URLSearchParams(window.location.search).get('vk_app_id');
  const appId = appIdRaw && /^\d+$/.test(appIdRaw) ? Number(appIdRaw) : 54945253;

  const tokenRes = await bridge.send('VKWebAppGetAuthToken', {
    app_id: appId,
    scope: 'groups',
  });
  const accessToken = tokenRes?.access_token;
  if (!accessToken) {
    throw new Error('Не удалось получить разрешение на просмотр списка групп');
  }

  const apiRes = await bridge.send('VKWebAppCallAPIMethod', {
    method: 'groups.get',
    params: {
      filter: 'admin',
      extended: 1,
      count: 100,
      v: '5.199',
      access_token: accessToken,
    },
  });

  const items = (apiRes as { response?: { items?: Array<{ id?: number; name?: string }> } })?.response?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((g): g is { id: number; name?: string } => typeof g?.id === 'number' && g.id > 0)
    .map((g) => ({ id: g.id, name: g.name?.trim() || `Сообщество club${g.id}` }));
}

export async function shareResult(text: string): Promise<'shared' | 'copied'> {
  const ok = await initVkBridge();
  if (ok) {
    try {
      await bridge.send('VKWebAppShowWallPostBox', { message: text });
      return 'shared';
    } catch {
      /* fallback */
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

export async function shareToChat(text: string, link?: string): Promise<'shared' | 'copied'> {
  const fullText = link && !text.includes(link) ? `${text}\n${link}` : text;
  const ok = await initVkBridge();
  if (ok) {
    try {
      await bridge.send('VKWebAppShare', link ? { link } : {});
      await navigator.clipboard.writeText(fullText).catch(() => {});
      return 'shared';
    } catch {
      /* fallback */
    }
  }
  await navigator.clipboard.writeText(fullText);
  return 'copied';
}

export async function sendText(text: string): Promise<'shared' | 'copied'> {
  const ok = await initVkBridge();
  if (ok) {
    try {
      await bridge.send('VKWebAppShowWallPostBox', { message: text });
      return 'shared';
    } catch {
      /* fallback */
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
