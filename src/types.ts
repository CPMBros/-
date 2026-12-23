export type AppTab = 'studio' | 'network' | 'guide';

export type MirrorRole = 'idle' | 'host' | 'viewer';

export type SignalingStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type PeerConnectionLabel =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'closed';

export type QualityPresetId = '720p30' | '1080p30' | '1080p60';

export interface QualityPreset {
  id: QualityPresetId;
  label: string;
  width: number;
  height: number;
  frameRate: number;
  maxBitrateBps: number;
  note: string;
}

export interface IceConfigData {
  iceServers: RTCIceServer[];
  mode: 'stun-only' | 'stun-and-turn';
  turnConfigured: boolean;
  turnProvider: 'none' | 'metered-open-relay' | 'custom-turn';
  stunCount: number;
  turnCount: number;
  sourceLabel: string;
  warning?: string;
  checkedAt: string;
}

export interface ViewerParticipant {
  id: string;
  name: string;
  joinedAt: number;
  connectionState: PeerConnectionLabel;
  candidateType: 'host' | 'srflx' | 'prflx' | 'relay' | 'unknown';
}

export interface LiveStreamStats {
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  rttMs: number | null;
  candidateType: 'host' | 'srflx' | 'prflx' | 'relay' | 'unknown';
  protocol: string;
}

export interface GatheredCandidateInfo {
  id: string;
  type: 'host' | 'srflx' | 'prflx' | 'relay' | 'unknown';
  protocol: string;
  address: string;
  port: number | null;
  raw: string;
}

export interface ServerSignalingMessage {
  type:
    | 'room:created'
    | 'room:joined'
    | 'peer:joined'
    | 'peer:left'
    | 'signal:offer'
    | 'signal:answer'
    | 'signal:candidate'
    | 'stream:state'
    | 'room:closed'
    | 'error';
  roomCode?: string;
  peerId?: string;
  name?: string;
  hostId?: string;
  hostName?: string;
  hostSharing?: boolean;
  viewerCount?: number;
  peer?: { id: string; name: string; role: 'host' | 'viewer'; joinedAt: number };
  fromId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  sharing?: boolean;
  reason?: string;
  code?: string;
  message?: string;
}
