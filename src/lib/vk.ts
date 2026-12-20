import bridge from '@vkontakte/vk-bridge';
import type { CurrentUser } from './types';

let bridgeInitialized = false;

function withTimeout<T>(promise: Promise<T>, ms = 1500): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('VK Bridge timeout')), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function initVkBridge(): Promise<boolean> {
  if (bridgeInitialized) return true;
  try {
    await withTimeout(bridge.send('VKWebAppInit'), 1500);
    bridgeInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export function parseGroupIdFromFragment(rawFragment: string | null | undefined): number {
  if (!rawFragment) return 0;
  try {
    const cleaned = decodeURIComponent(rawFragment).replace(/^[#?]+/, '').trim();
    if (!cleaned) return 0;
    if (/^\d+$/.test(cleaned)) {
      const n = Number(cleaned);
      return n === 54945253 ? 0 : n;
    }
    const params = new URLSearchParams(cleaned);
    const paramVal = params.get('group') || params.get('vk_group_id') || params.get('club');
    if (paramVal && /^\d+$/.test(paramVal)) {
      const n = Number(paramVal);
      return n === 54945253 ? 0 : n;
    }
    const match = cleaned.match(/(?:group|club|vk_group_id)[=_-]?(\d+)/i);
    if (match) {
      const n = Number(match[1]);
      return n === 54945253 ? 0 : n;
    }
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
  const fallbackId = params.get('vk_user_id');

  let urlGroupId = vkGroupIdParam && /^\d+$/.test(vkGroupIdParam) ? Number(vkGroupIdParam) : 0;
  let hashGroupId =
    parseGroupIdFromFragment(window.location.hash) ||
    parseGroupIdFromFragment(params.get('vk_hash')) ||
    parseGroupIdFromFragment(document.referrer);

  const isVkLaunch = params.has('vk_user_id') || params.has('vk_app_id');

  if (isVkLaunch) {
    const bridgeOk = await initVkBridge();
    if (bridgeOk) {
      try {
        const launchParams = await withTimeout(
          (bridge.send as (m: string) => Promise<Record<string, unknown>>)('VKWebAppGetLaunchParams'),
          1500
        );
        if (launchParams) {
          if (!urlGroupId && launchParams.vk_group_id) {
            const gid = Number(launchParams.vk_group_id);
            if (gid > 0) urlGroupId = gid;
          }
          if (!hashGroupId && typeof launchParams.vk_hash === 'string') {
            hashGroupId = parseGroupIdFromFragment(launchParams.vk_hash);
          }
        }
      } catch {
        /* ignore */
      }
    }
  }

  const groupId = hashGroupId > 0 ? hashGroupId : urlGroupId;
  const isGroupAdmin =
    hashGroupId > 0
      ? urlGroupId === hashGroupId && (vkGroupRole === 'admin' || vkGroupRole === 'editor')
      : urlGroupId > 0 && (vkGroupRole === 'admin' || vkGroupRole === 'editor');
  const hasExplicitGroup = groupId > 0;

  if (!isVkLaunch) {
    return { profile: null, groupId, isGroupAdmin, isVkLaunch: false, hasExplicitGroup };
  }

  try {
    const info = await withTimeout(bridge.send('VKWebAppGetUserInfo'), 1500);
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

export function subscribeToFragmentGroup(onGroupChange: (newGroupId: number) => void): () => void {
  const handler = (event: { detail?: { type?: string; data?: Record<string, unknown> } }) => {
    const type = event?.detail?.type;
    if (type === 'VKWebAppChangeFragment' || type === 'VKWebAppLocationChanged') {
      const loc = typeof event.detail?.data?.location === 'string' ? event.detail.data.location : '';
      const gid = parseGroupIdFromFragment(loc);
      if (gid > 0) onGroupChange(gid);
    }
  };
  bridge.subscribe(handler as never);
  return () => {
    bridge.unsubscribe(handler as never);
  };
}
export async function addAppToCommunity(): Promise<number> {
  await initVkBridge();
  const res = await withTimeout(bridge.send('VKWebAppAddToCommunity'), 30000);
  const rawId = (res as { group_id?: number | string })?.group_id;
  const numId = typeof rawId === 'number' ? rawId : typeof rawId === 'string' && /^\d+$/.test(rawId) ? Number(rawId) : 0;
  if (numId > 0) {
    return numId;
  }
  throw new Error('ВКонтакте не передал ID сообщества. Если группа уже подключена, нажмите кнопку «Показать мои сообщества ВК» ниже.');
}

export interface VkAdminGroup {
  id: number;
  name: string;
  photo_url?: string | null;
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

  const items = (apiRes as { response?: { items?: Array<{ id?: number; name?: string; photo_100?: string }> } })?.response?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((g): g is { id: number; name?: string; photo_100?: string } => typeof g?.id === 'number' && g.id > 0)
    .map((g) => ({
      id: g.id,
      name: g.name?.trim() || `Сообщество club${g.id}`,
      photo_url: g.photo_100 ?? null,
    }));
}

export async function fetchGroupsInfoByIds(groupIds: number[]): Promise<Record<number, VkAdminGroup>> {
  const unique = Array.from(new Set(groupIds.filter((id) => id > 0)));
  if (unique.length === 0) return {};

  const ok = await initVkBridge();
  if (!ok) return {};

  const appIdRaw = new URLSearchParams(window.location.search).get('vk_app_id');
  const appId = appIdRaw && /^\d+$/.test(appIdRaw) ? Number(appIdRaw) : 54945253;

  try {
    const tokenRes = await withTimeout(
      bridge.send('VKWebAppGetAuthToken', {
        app_id: appId,
        scope: '',
      }),
      1500
    );
    const accessToken = tokenRes?.access_token;
    if (!accessToken) return {};

    const apiRes = await withTimeout(
      bridge.send('VKWebAppCallAPIMethod', {
        method: 'groups.getById',
        params: {
          group_ids: unique.join(','),
          v: '5.199',
          access_token: accessToken,
        },
      }),
      2000
    );

    const resp = (apiRes as { response?: { groups?: Array<{ id?: number; name?: string; photo_100?: string }> } | Array<{ id?: number; name?: string; photo_100?: string }> })?.response;
    const rawList = Array.isArray(resp) ? resp : Array.isArray(resp?.groups) ? resp.groups : [];
    const map: Record<number, VkAdminGroup> = {};
    for (const g of rawList) {
      if (typeof g?.id === 'number' && g.id > 0) {
        map[g.id] = {
          id: g.id,
          name: g.name?.trim() || `Сообщество club${g.id}`,
          photo_url: g.photo_100 ?? null,
        };
      }
    }
    return map;
  } catch {
    return {};
  }
}
function copyFallback(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function copyTextSafe(text: string): Promise<void> {
  if (copyFallback(text)) return;
  await navigator.clipboard.writeText(text);
}

export async function shareResult(text: string): Promise<'shared' | 'copied'> {
  return sendText(text);
}

export async function shareToChat(text: string, link?: string): Promise<'shared' | 'copied'> {
  const fullText = link && !text.includes(link) ? `${text}\n${link}` : text;
  await copyTextSafe(fullText).catch(() => {});
  const ok = await initVkBridge();
  if (ok) {
    try {
      await bridge.send('VKWebAppShare', {
        link: link || ['https://vk.ru', 'app54945253'].join('/'),
        text: fullText,
      } as never);
      return 'shared';
    } catch {
      /* fallback */
    }
  }
  return 'copied';
}

export async function sendText(text: string, options?: { asWallPost?: boolean; link?: string }): Promise<'shared' | 'copied'> {
  await copyTextSafe(text).catch(() => {});
  const ok = await initVkBridge();
  if (ok) {
    if (options?.asWallPost) {
      try {
        await bridge.send('VKWebAppShowWallPostBox', {
          message: text,
          attachments: options.link || ['https://vk.ru', 'app54945253'].join('/'),
        });
        return 'shared';
      } catch {
        /* fallback to share */
      }
    }
    try {
      await bridge.send('VKWebAppShare', {
        link: options?.link || 'https://vk.ru',
        text,
      } as never);
      return 'shared';
    } catch {
      /* fallback */
    }
  }
  return 'copied';
}

export async function checkIsGroupMember(groupId: number, userVkId: string): Promise<boolean> {
  if (groupId <= 0 || !/^\d+$/.test(userVkId)) return true;
  const ok = await initVkBridge();
  if (!ok) return true;

  const appIdRaw = new URLSearchParams(window.location.search).get('vk_app_id');
  const appId = appIdRaw && /^\d+$/.test(appIdRaw) ? Number(appIdRaw) : 54945253;

  try {
    const tokenRes = await withTimeout(
      bridge.send('VKWebAppGetAuthToken', {
        app_id: appId,
        scope: '',
      }),
      2000
    );
    const accessToken = tokenRes?.access_token;
    if (!accessToken) return true;

    const apiRes = await withTimeout(
      bridge.send('VKWebAppCallAPIMethod', {
        method: 'groups.isMember',
        params: {
          group_id: String(groupId),
          user_id: userVkId,
          v: '5.199',
          access_token: accessToken,
        },
      }),
      2000
    );
    const resp = (apiRes as { response?: number | { member?: number } })?.response;
    if (typeof resp === 'number') return resp === 1;
    if (resp && typeof resp === 'object' && typeof resp.member === 'number') return resp.member === 1;
    return true;
  } catch {
    return true;
  }
}

export async function toggleVkNotifications(enable: boolean): Promise<boolean> {
  const ok = await initVkBridge();
  if (!ok) return enable;
  try {
    if (enable) {
      const res = await bridge.send('VKWebAppAllowNotifications');
      return res?.result === true;
    } else {
      await bridge.send('VKWebAppDenyNotifications');
      return false;
    }
  } catch {
    return enable;
  }
}
