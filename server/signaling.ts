import crypto from 'node:crypto';

export type PeerRole = 'host' | 'viewer';

export interface PeerInfo {
  id: string;
  name: string;
  role: PeerRole;
  joinedAt: number;
}

export interface RoomSummary {
  exists: boolean;
  roomCode: string;
  hostSharing: boolean;
  viewerCount: number;
  hasHost: boolean;
}

export interface SerializedSdp {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface SerializedCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export type ClientMessage =
  | { type: 'room:create'; roomCode?: string; name?: string }
  | { type: 'room:join'; roomCode: string; name?: string }
  | { type: 'room:leave' }
  | { type: 'signal:offer'; targetId: string; sdp: SerializedSdp }
  | { type: 'signal:answer'; targetId: string; sdp: SerializedSdp }
  | { type: 'signal:candidate'; targetId: string; candidate: SerializedCandidate }
  | { type: 'stream:state'; sharing: boolean };

export type ServerMessage =
  | { type: 'room:created'; roomCode: string; peerId: string; name: string }
  | {
      type: 'room:joined';
      roomCode: string;
      peerId: string;
      name: string;
      hostId: string;
      hostName: string;
      hostSharing: boolean;
      viewerCount: number;
    }
  | { type: 'peer:joined'; peer: PeerInfo; viewerCount: number }
  | { type: 'peer:left'; peerId: string; viewerCount: number }
  | { type: 'signal:offer'; fromId: string; sdp: SerializedSdp }
  | { type: 'signal:answer'; fromId: string; sdp: SerializedSdp }
  | { type: 'signal:candidate'; fromId: string; candidate: SerializedCandidate }
  | { type: 'stream:state'; sharing: boolean }
  | { type: 'room:closed'; reason: string }
  | { type: 'error'; code: string; message: string };

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(raw: string): boolean {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(raw));
}

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback;
}

function isValidSdp(raw: unknown, expectedType: 'offer' | 'answer'): raw is SerializedSdp {
  if (!raw || typeof raw !== 'object') return false;
  const record = raw as Record<string, unknown>;
  return (
    record.type === expectedType &&
    typeof record.sdp === 'string' &&
    record.sdp.length > 0 &&
    record.sdp.length <= 48_000
  );
}

function isValidCandidate(raw: unknown): raw is SerializedCandidate {
  if (!raw || typeof raw !== 'object') return false;
  const record = raw as Record<string, unknown>;
  if (typeof record.candidate !== 'string' || record.candidate.length > 4096) return false;
  if (record.sdpMid !== undefined && record.sdpMid !== null && typeof record.sdpMid !== 'string') {
    return false;
  }
  if (
    record.sdpMLineIndex !== undefined &&
    record.sdpMLineIndex !== null &&
    typeof record.sdpMLineIndex !== 'number'
  ) {
    return false;
  }
  return true;
}

export function parseClientMessage(rawText: string): ClientMessage | null {
  if (rawText.length === 0 || rawText.length > 64 * 1024) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  const type = obj.type;

  switch (type) {
    case 'room:create':
      return {
        type: 'room:create',
        ...(typeof obj.roomCode === 'string' ? { roomCode: obj.roomCode } : {}),
        ...(typeof obj.name === 'string' ? { name: obj.name } : {}),
      };
    case 'room:join':
      if (typeof obj.roomCode !== 'string') return null;
      return {
        type: 'room:join',
        roomCode: obj.roomCode,
        ...(typeof obj.name === 'string' ? { name: obj.name } : {}),
      };
    case 'room:leave':
      return { type: 'room:leave' };
    case 'signal:offer':
      if (typeof obj.targetId !== 'string' || !isValidSdp(obj.sdp, 'offer')) return null;
      return {
        type: 'signal:offer',
        targetId: obj.targetId,
        sdp: { type: 'offer', sdp: obj.sdp.sdp },
      };
    case 'signal:answer':
      if (typeof obj.targetId !== 'string' || !isValidSdp(obj.sdp, 'answer')) return null;
      return {
        type: 'signal:answer',
        targetId: obj.targetId,
        sdp: { type: 'answer', sdp: obj.sdp.sdp },
      };
    case 'signal:candidate':
      if (typeof obj.targetId !== 'string' || !isValidCandidate(obj.candidate)) return null;
      return {
        type: 'signal:candidate',
        targetId: obj.targetId,
        candidate: {
          candidate: obj.candidate.candidate,
          sdpMid: obj.candidate.sdpMid ?? null,
          sdpMLineIndex: obj.candidate.sdpMLineIndex ?? null,
          ...(typeof obj.candidate.usernameFragment === 'string'
            ? { usernameFragment: obj.candidate.usernameFragment }
            : {}),
        },
      };
    case 'stream:state':
      if (typeof obj.sharing !== 'boolean') return null;
      return { type: 'stream:state', sharing: obj.sharing };
    default:
      return null;
  }
}

export interface OutboundDelivery {
  targetPeerId: string;
  message: ServerMessage;
}

interface InternalRoom {
  code: string;
  hostId: string;
  hostName: string;
  hostSharing: boolean;
  viewers: Map<string, PeerInfo>;
  createdAt: number;
}

interface InternalPeerLocation {
  roomCode: string;
  role: PeerRole;
}

export class SignalingRoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly peerLocations = new Map<string, InternalPeerLocation>();
  private readonly maxViewersPerRoom: number;
  private readonly maxRooms: number;

  constructor(options?: { maxViewersPerRoom?: number; maxRooms?: number }) {
    this.maxViewersPerRoom = options?.maxViewersPerRoom ?? 8;
    this.maxRooms = options?.maxRooms ?? 200;
  }

  get activeRoomCount(): number {
    return this.rooms.size;
  }

  get activePeerCount(): number {
    return this.peerLocations.size;
  }

  getRoomSummary(rawCode: string): RoomSummary {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return {
        exists: false,
        roomCode: code,
        hostSharing: false,
        viewerCount: 0,
        hasHost: false,
      };
    }
    return {
      exists: true,
      roomCode: room.code,
      hostSharing: room.hostSharing,
      viewerCount: room.viewers.size,
      hasHost: true,
    };
  }

  handleMessage(peerId: string, msg: ClientMessage): OutboundDelivery[] {
    switch (msg.type) {
      case 'room:create':
        return this.createRoom(peerId, msg.roomCode, msg.name);
      case 'room:join':
        return this.joinRoom(peerId, msg.roomCode, msg.name);
      case 'room:leave':
        return this.disconnectPeer(peerId);
      case 'stream:state':
        return this.updateStreamState(peerId, msg.sharing);
      case 'signal:offer':
      case 'signal:answer':
      case 'signal:candidate':
        return this.relaySignal(peerId, msg);
    }
  }

  createRoom(peerId: string, requestedCode?: string, rawName?: string): OutboundDelivery[] {
    const cleanup = this.disconnectPeer(peerId);

    if (this.rooms.size >= this.maxRooms) {
      return [
        ...cleanup,
        {
          targetPeerId: peerId,
          message: {
            type: 'error',
            code: 'ROOM_LIMIT',
            message: 'تم الوصول للحد الأقصى للغرف النشطة حالياً. حاول بعد قليل.',
          },
        },
      ];
    }

    let code = requestedCode ? normalizeRoomCode(requestedCode) : generateRoomCode();
    if (!isValidRoomCode(code) || this.rooms.has(code)) {
      if (requestedCode && !isValidRoomCode(code)) {
        return [
          ...cleanup,
          {
            targetPeerId: peerId,
            message: {
              type: 'error',
              code: 'INVALID_ROOM_CODE',
              message: 'رمز الغرفة يجب أن يتكون من 6 أحرف أو أرقام.',
            },
          },
        ];
      }
      // Collision fallback: regenerate up to 5 times
      let attempts = 0;
      while (this.rooms.has(code) && attempts < 5) {
        code = generateRoomCode();
        attempts += 1;
      }
    }

    const hostName = sanitizeDisplayName(rawName, 'المضيف');
    const room: InternalRoom = {
      code,
      hostId: peerId,
      hostName,
      hostSharing: false,
      viewers: new Map(),
      createdAt: Date.now(),
    };
    this.rooms.set(code, room);
    this.peerLocations.set(peerId, { roomCode: code, role: 'host' });

    return [
      ...cleanup,
      {
        targetPeerId: peerId,
        message: {
          type: 'room:created',
          roomCode: code,
          peerId,
          name: hostName,
        },
      },
    ];
  }

  joinRoom(peerId: string, rawCode: string, rawName?: string): OutboundDelivery[] {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      return [
        {
          targetPeerId: peerId,
          message: {
            type: 'error',
            code: 'INVALID_ROOM_CODE',
            message: 'يرجى إدخال رمز غرفة صالح مكوّن من 6 أحرف أو أرقام.',
          },
        },
      ];
    }

    const room = this.rooms.get(code);
    if (!room) {
      return [
        {
          targetPeerId: peerId,
          message: {
            type: 'error',
            code: 'ROOM_NOT_FOUND',
            message: 'الغرفة غير موجودة أو أغلقها المضيف.',
          },
        },
      ];
    }

    if (room.viewers.size >= this.maxViewersPerRoom && !room.viewers.has(peerId)) {
      return [
        {
          targetPeerId: peerId,
          message: {
            type: 'error',
            code: 'ROOM_FULL',
            message: `الغرفة وصلت للحد الأقصى (${this.maxViewersPerRoom} مشاهدين).`,
          },
        },
      ];
    }

    const cleanup = this.disconnectPeer(peerId);
    const rechecked = this.rooms.get(code);
    if (!rechecked) {
      return [
        ...cleanup,
        {
          targetPeerId: peerId,
          message: {
            type: 'error',
            code: 'ROOM_NOT_FOUND',
            message: 'تم إغلاق الغرفة قبل إتمام الانضمام.',
          },
        },
      ];
    }

    const viewerNumber = rechecked.viewers.size + 1;
    const viewerInfo: PeerInfo = {
      id: peerId,
      name: sanitizeDisplayName(rawName, `مشاهد ${viewerNumber}`),
      role: 'viewer',
      joinedAt: Date.now(),
    };

    rechecked.viewers.set(peerId, viewerInfo);
    this.peerLocations.set(peerId, { roomCode: code, role: 'viewer' });

    return [
      ...cleanup,
      {
        targetPeerId: peerId,
        message: {
          type: 'room:joined',
          roomCode: rechecked.code,
          peerId,
          name: viewerInfo.name,
          hostId: rechecked.hostId,
          hostName: rechecked.hostName,
          hostSharing: rechecked.hostSharing,
          viewerCount: rechecked.viewers.size,
        },
      },
      {
        targetPeerId: rechecked.hostId,
        message: {
          type: 'peer:joined',
          peer: viewerInfo,
          viewerCount: rechecked.viewers.size,
        },
      },
    ];
  }

  updateStreamState(peerId: string, sharing: boolean): OutboundDelivery[] {
    const location = this.peerLocations.get(peerId);
    if (!location || location.role !== 'host') return [];
    const room = this.rooms.get(location.roomCode);
    if (!room) return [];

    room.hostSharing = sharing;
    const deliveries: OutboundDelivery[] = [];
    for (const viewerId of room.viewers.keys()) {
      deliveries.push({
        targetPeerId: viewerId,
        message: { type: 'stream:state', sharing },
      });
    }
    return deliveries;
  }

  relaySignal(
    fromId: string,
    msg: Extract<ClientMessage, { type: 'signal:offer' | 'signal:answer' | 'signal:candidate' }>,
  ): OutboundDelivery[] {
    const location = this.peerLocations.get(fromId);
    if (!location) return [];
    const room = this.rooms.get(location.roomCode);
    if (!room) return [];

    // Enforce strict host <-> viewer routing inside the same room
    const isAllowed =
      (location.role === 'host' && room.viewers.has(msg.targetId)) ||
      (location.role === 'viewer' && msg.targetId === room.hostId);

    if (!isAllowed) {
      return [
        {
          targetPeerId: fromId,
          message: {
            type: 'error',
            code: 'INVALID_TARGET',
            message: 'تعذّر توجيه إشارة WebRTC للطرف المطلوب.',
          },
        },
      ];
    }

    if (msg.type === 'signal:offer') {
      return [{ targetPeerId: msg.targetId, message: { type: 'signal:offer', fromId, sdp: msg.sdp } }];
    }
    if (msg.type === 'signal:answer') {
      return [{ targetPeerId: msg.targetId, message: { type: 'signal:answer', fromId, sdp: msg.sdp } }];
    }
    return [
      {
        targetPeerId: msg.targetId,
        message: { type: 'signal:candidate', fromId, candidate: msg.candidate },
      },
    ];
  }

  disconnectPeer(peerId: string): OutboundDelivery[] {
    const location = this.peerLocations.get(peerId);
    if (!location) return [];
    this.peerLocations.delete(peerId);

    const room = this.rooms.get(location.roomCode);
    if (!room) return [];

    if (location.role === 'host') {
      const deliveries: OutboundDelivery[] = [];
      for (const viewerId of room.viewers.keys()) {
        this.peerLocations.delete(viewerId);
        deliveries.push({
          targetPeerId: viewerId,
          message: {
            type: 'room:closed',
            reason: 'أنهى المضيف جلسة المشاركة.',
          },
        });
      }
      this.rooms.delete(room.code);
      return deliveries;
    }

    room.viewers.delete(peerId);
    return [
      {
        targetPeerId: room.hostId,
        message: {
          type: 'peer:left',
          peerId,
          viewerCount: room.viewers.size,
        },
      },
    ];
  }
}
