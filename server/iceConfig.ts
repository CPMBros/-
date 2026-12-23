export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type IceMode = 'stun-only' | 'stun-and-turn';

export interface IceConfigResponse {
  iceServers: IceServerEntry[];
  mode: IceMode;
  turnConfigured: boolean;
  turnProvider: 'none' | 'metered-open-relay' | 'custom-turn';
  stunCount: number;
  turnCount: number;
  sourceLabel: string;
  warning?: string;
  checkedAt: string;
}

export const FREE_GOOGLE_STUN_SERVERS: IceServerEntry[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
    ],
  },
];

const METERED_DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.metered\.live$/i;

export function isValidMeteredDomain(domain: string | undefined): domain is string {
  if (!domain) return false;
  const trimmed = domain.trim().toLowerCase();
  if (trimmed.includes('://') || trimmed.includes('/') || trimmed.includes(':')) {
    return false;
  }
  return METERED_DOMAIN_REGEX.test(trimmed);
}

export function isValidTurnUrl(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  return /^(turns?):[a-zA-Z0-9.-]+(?::\d{1,5})?(?:\?transport=(?:udp|tcp))?$/i.test(trimmed);
}

export function sanitizeIceServerList(raw: unknown): IceServerEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: IceServerEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const urlsRaw = record.urls;
    let urls: string | string[] | null = null;

    if (typeof urlsRaw === 'string' && /^(stuns?|turns?):/i.test(urlsRaw.trim())) {
      urls = urlsRaw.trim();
    } else if (Array.isArray(urlsRaw)) {
      const cleaned = urlsRaw
        .filter((u): u is string => typeof u === 'string' && /^(stuns?|turns?):/i.test(u.trim()))
        .map((u) => u.trim());
      if (cleaned.length > 0) urls = cleaned;
    }

    if (!urls) continue;
    const entry: IceServerEntry = { urls };
    if (typeof record.username === 'string' && record.username.length <= 256) {
      entry.username = record.username;
    }
    if (typeof record.credential === 'string' && record.credential.length <= 512) {
      entry.credential = record.credential;
    }
    valid.push(entry);
  }
  return valid;
}

function countEndpointsByScheme(servers: IceServerEntry[], scheme: 'stun' | 'turn'): number {
  let count = 0;
  const prefix = scheme === 'stun' ? /^stuns?:/i : /^turns?:/i;
  for (const entry of servers) {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
    for (const u of urls) {
      if (prefix.test(u)) count += 1;
    }
  }
  return count;
}

export function buildIceConfig(
  env: Record<string, string | undefined>,
  meteredServers: IceServerEntry[] | null = null,
  warning?: string,
): IceConfigResponse {
  const servers: IceServerEntry[] = [...FREE_GOOGLE_STUN_SERVERS];
  let turnProvider: IceConfigResponse['turnProvider'] = 'none';

  if (meteredServers && meteredServers.length > 0) {
    for (const entry of meteredServers) {
      servers.push(entry);
    }
    if (countEndpointsByScheme(meteredServers, 'turn') > 0) {
      turnProvider = 'metered-open-relay';
    }
  }

  const staticTurnUrl = env.TURN_URL?.trim();
  const staticTurnUser = env.TURN_USERNAME?.trim();
  const staticTurnPass = env.TURN_CREDENTIAL?.trim();

  if (
    turnProvider === 'none' &&
    isValidTurnUrl(staticTurnUrl) &&
    staticTurnUser &&
    staticTurnPass
  ) {
    servers.push({
      urls: staticTurnUrl,
      username: staticTurnUser,
      credential: staticTurnPass,
    });
    turnProvider = 'custom-turn';
  }

  const stunCount = countEndpointsByScheme(servers, 'stun');
  const turnCount = countEndpointsByScheme(servers, 'turn');
  const turnConfigured = turnCount > 0;

  let sourceLabel = 'STUN مجاني (Google)';
  if (turnProvider === 'metered-open-relay') {
    sourceLabel = 'STUN مجاني + Metered Open Relay TURN';
  } else if (turnProvider === 'custom-turn') {
    sourceLabel = 'STUN مجاني + خادم TURN مخصص';
  }

  return {
    iceServers: servers,
    mode: turnConfigured ? 'stun-and-turn' : 'stun-only',
    turnConfigured,
    turnProvider,
    stunCount,
    turnCount,
    sourceLabel,
    ...(warning ? { warning } : {}),
    checkedAt: new Date().toISOString(),
  };
}

let meteredCache: { expiresAt: number; domain: string; servers: IceServerEntry[] } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;

export async function resolveServerIceConfig(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IceConfigResponse> {
  const domain = env.METERED_DOMAIN?.trim().toLowerCase();
  const apiKey = env.METERED_API_KEY?.trim();

  if (domain && apiKey) {
    if (!isValidMeteredDomain(domain)) {
      return buildIceConfig(
        env,
        null,
        'نطاق METERED_DOMAIN غير صالح — يجب أن ينتهي بـ .metered.live. تم التراجع إلى STUN المجاني.',
      );
    }

    const now = Date.now();
    if (meteredCache && meteredCache.domain === domain && meteredCache.expiresAt > now) {
      return buildIceConfig(env, meteredCache.servers);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = new URL(`https://${domain}/api/v1/turn/credentials`);
      url.searchParams.set('apiKey', apiKey);
      const res = await fetchImpl(url.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        return buildIceConfig(
          env,
          null,
          `تعذّر جلب بيانات TURN من Metered (${res.status}). يعمل التطبيق الآن على STUN المجاني.`,
        );
      }
      const data = await res.json();
      const sanitized = sanitizeIceServerList(data);
      if (sanitized.length === 0) {
        return buildIceConfig(
          env,
          null,
          'لم تُرجع خدمة Metered خوادم ICE صالحة. يعمل التطبيق الآن على STUN المجاني.',
        );
      }
      meteredCache = {
        domain,
        servers: sanitized,
        expiresAt: now + CACHE_TTL_MS,
      };
      return buildIceConfig(env, sanitized);
    } catch {
      return buildIceConfig(
        env,
        null,
        'انتهت مهلة الاتصال بخدمة Metered. يعمل التطبيق الآن على STUN المجاني.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return buildIceConfig(env, null);
}
