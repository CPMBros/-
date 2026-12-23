import type { QualityPreset, QualityPresetId } from '../types';

export const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export const QUALITY_PRESETS: Record<QualityPresetId, QualityPreset> = {
  '720p30': {
    id: '720p30',
    label: 'HD · 720p / 30fps',
    width: 1280,
    height: 720,
    frameRate: 30,
    maxBitrateBps: 2_500_000,
    note: 'أفضل توازن للشبكات المتوسطة والبيانات المحدودة',
  },
  '1080p30': {
    id: '1080p30',
    label: 'Full HD · 1080p / 30fps',
    width: 1920,
    height: 1080,
    frameRate: 30,
    maxBitrateBps: 4_500_000,
    note: 'وضوح عالٍ للعروض التقديمية والنصوص',
  },
  '1080p60': {
    id: '1080p60',
    label: 'سلس · 1080p / 60fps',
    width: 1920,
    height: 1080,
    frameRate: 60,
    maxBitrateBps: 6_500_000,
    note: 'للفيديو والحركة السريعة على شبكات Wi-Fi القوية',
  },
};

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(raw: string): boolean {
  return ROOM_CODE_REGEX.test(raw.toUpperCase().replace(/[^A-Z0-9]/g, ''));
}

export function formatRoomCode(raw: string): string {
  const clean = normalizeRoomCode(raw);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export function buildViewerShareUrl(origin: string, roomCode: string): string {
  const clean = normalizeRoomCode(roomCode);
  const url = new URL(origin);
  url.pathname = '/';
  url.search = '';
  url.searchParams.set('room', clean);
  url.searchParams.set('role', 'viewer');
  return url.toString();
}

export function parseInitialRoomParams(search: string): {
  roomCode: string;
  role: 'viewer' | null;
} {
  const params = new URLSearchParams(search);
  const rawRoom = params.get('room') ?? '';
  const cleanRoom = normalizeRoomCode(rawRoom);
  const roleParam = params.get('role');
  return {
    roomCode: isValidRoomCode(cleanRoom) ? cleanRoom : '',
    role: roleParam === 'viewer' || isValidRoomCode(cleanRoom) ? 'viewer' : null,
  };
}

export function validateJoinCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned) {
    return 'يرجى إدخال رمز الغرفة المكوّن من 6 أحرف أو أرقام.';
  }
  if (!ROOM_CODE_REGEX.test(cleaned)) {
    return 'الرمز غير مكتمل — يجب أن يكون 6 أحرف أو أرقام إنجليزية (مثال: A7K-9M2).';
  }
  return null;
}

export function buildSignalingWsUrl(locationLike: {
  protocol: string;
  host: string;
}): string {
  const wsProtocol = locationLike.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${locationLike.host}/ws/signaling`;
}
