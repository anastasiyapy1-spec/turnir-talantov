import vkBridge from '@vkontakte/vk-bridge';

export interface VkProfile {
  vk_id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
}

export interface VkLaunchContext {
  profile: VkProfile | null;
  groupId: number;
  isGroupAdmin: boolean;
  isVkLaunch: boolean;
}

export interface VkAdminGroup {
  id: number;
  name: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timeout`)), ms)
    ),
  ]);
}

interface VkGetUserInfoResult {
  id?: number | string;
  first_name?: string;
  last_name?: string;
  photo_100?: string;
}

interface VkLaunchParams {
  vk_user_id?: string | number;
  vk_app_id?: string | number;
  vk_group_id?: string | number;
  vk_viewer_group_role?: string;
  sign?: string;
}

export function readLaunchParams(): VkLaunchParams {
  try {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
    const searchParams = url.searchParams;
    const get = (key: string): string | undefined =>
      hashParams.get(key) ?? searchParams.get(key) ?? undefined;
    return {
      vk_user_id: get('vk_user_id'),
      vk_app_id: get('vk_app_id'),
      vk_group_id: get('vk_group_id'),
      vk_viewer_group_role: get('vk_viewer_group_role') ?? undefined,
      sign: get('sign'),
    };
  } catch {
    return {};
  }
}

function parseLaunchParamsObject(raw: unknown): VkLaunchParams {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return {
      vk_group_id:
        typeof obj.vk_group_id === 'string' || typeof obj.vk_group_id === 'number'
          ? (obj.vk_group_id as string | number)
          : undefined,
      vk_viewer_group_role: typeof obj.vk_viewer_group_role === 'string' ? obj.vk_viewer_group_role : undefined,
    };
  }
  if (typeof raw === 'string') {
    const p = new URLSearchParams(raw.replace(/^\?/, ''));
    return { vk_group_id: p.get('vk_group_id') ?? undefined, vk_viewer_group_role: p.get('vk_viewer_group_role') ?? undefined };
  }
  return {};
}

export async function getVkLaunchContext(): Promise<VkLaunchContext> {
  let profile: VkProfile | null = null;
  let groupId = 0;
  let isGroupAdmin = false;

  const launch = readLaunchParams();
  const isVkLaunch = launch.vk_user_id !== undefined || launch.vk_app_id !== undefined || launch.sign !== undefined;

  try {
    await withTimeout(vkBridge.send('VKWebAppInit'), 6000, 'VKWebAppInit');
  } catch {
    /* outside VK */
  }

  try {
    const info = await withTimeout(vkBridge.send('VKWebAppGetUserInfo'), 6000, 'VKWebAppGetUserInfo');
    const data = info as VkGetUserInfoResult;
    if (data && data.id !== undefined && data.id !== null) {
      profile = {
        vk_id: String(data.id),
        first_name: data.first_name ?? '',
        last_name: data.last_name ?? '',
        photo_url: data.photo_100 ?? null,
      };
    }
  } catch {
    /* outside VK or bridge timeout */
  }

  if (launch.vk_group_id !== undefined) {
    const gid = Number(launch.vk_group_id);
    if (Number.isFinite(gid)) groupId = gid;
  }
  if (launch.vk_viewer_group_role) {
    isGroupAdmin = ['admin', 'editor', 'moder'].includes(launch.vk_viewer_group_role);
  }

  try {
    const res = (await withTimeout(vkBridge.send('VKWebAppGetLaunchParams'), 6000, 'VKWebAppGetLaunchParams')) as unknown;
    const parsed = parseLaunchParamsObject(res);
    if (groupId === 0 && parsed.vk_group_id !== undefined) {
      const gid = Number(parsed.vk_group_id);
      if (Number.isFinite(gid)) groupId = gid;
    }
    if (!isGroupAdmin && parsed.vk_viewer_group_role) {
      isGroupAdmin = ['admin', 'editor', 'moder'].includes(parsed.vk_viewer_group_role);
    }
  } catch {
    /* keep URL params */
  }

  if (profile === null && launch.vk_user_id !== undefined) {
    profile = {
      vk_id: String(launch.vk_user_id),
      first_name: '',
      last_name: '',
      photo_url: null,
    };
  }

  return { profile, groupId, isGroupAdmin, isVkLaunch };
}

export async function shareResult(message: string): Promise<'posted' | 'copied'> {
  try {
    await withTimeout(vkBridge.send('VKWebAppShowWallPostBox', { message }), 8000, 'VKWebAppShowWallPostBox');
    return 'posted';
  } catch {
    try {
      await navigator.clipboard.writeText(message);
      return 'copied';
    } catch {
      throw new Error('Не удалось опубликовать или скопировать текст');
    }
  }
}

export async function shareToChat(message: string, link?: string): Promise<'shared' | 'copied'> {
  try {
    await withTimeout(
      vkBridge.send('VKWebAppShare', (link ? { link, text: message } : { text: message }) as unknown as Parameters<typeof vkBridge.send>[1]),
      8000,
      'VKWebAppShare'
    );
    return 'shared';
  } catch {
    await navigator.clipboard.writeText(link ? `${message}\n${link}` : message);
    return 'copied';
  }
}

export async function sendText(message: string, link?: string): Promise<'shared' | 'copied'> {
  const fallbackText = link ? `${message}\n${link}` : message;
  let copied = false;
  try {
    await navigator.clipboard.writeText(fallbackText);
    copied = true;
  } catch {
    copied = false;
  }
  try {
    await withTimeout(
      vkBridge.send('VKWebAppShare', (link ? { link, text: message } : { text: message }) as unknown as Parameters<typeof vkBridge.send>[1]),
      8000,
      'VKWebAppShare'
    );
    return 'shared';
  } catch {
    if (copied) return 'copied';
    await navigator.clipboard.writeText(fallbackText);
    return 'copied';
  }
}

export async function addAppToCommunity(): Promise<number> {
  const res = (await vkBridge.send('VKWebAppAddToCommunity')) as unknown;
  if (res && typeof res === 'object') {
    const obj = res as Record<string, unknown>;
    const rawId =
      obj.group_id ??
      obj.groupId ??
      (obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>).group_id : undefined);
    const gid = Number(rawId);
    if (Number.isFinite(gid) && gid > 0) return gid;
  }
  throw new Error('Не удалось добавить в эту группу. Если приложение уже установлено в ней, нажмите «Показать мои сообщества ВК» ниже.');
}

export async function fetchMyAdminGroups(): Promise<VkAdminGroup[]> {
  const appId = Number(readLaunchParams().vk_app_id) || 54945253;
  const tokenRes = (await vkBridge.send('VKWebAppGetAuthToken', {
    app_id: appId,
    scope: 'groups',
  })) as { access_token?: string };

  if (!tokenRes?.access_token) {
    throw new Error('Не удалось получить доступ к списку сообществ ВК');
  }

  const apiRes = (await vkBridge.send('VKWebAppCallAPIMethod', {
    method: 'groups.get',
    params: {
      filter: 'admin',
      extended: 1,
      count: 100,
      v: '5.199',
      access_token: tokenRes.access_token,
    },
  })) as { response?: { items?: Array<{ id?: number; name?: string }> } };

  const items = Array.isArray(apiRes?.response?.items) ? apiRes.response.items : [];
  return items
    .filter((g) => typeof g.id === 'number' && g.id > 0)
    .map((g) => ({
      id: Number(g.id),
      name: String(g.name || `Сообщество club${g.id}`),
    }));
}
