import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  IceConfigData,
  LiveStreamStats,
  MirrorRole,
  PeerConnectionLabel,
  QualityPresetId,
  ServerSignalingMessage,
  SignalingStatus,
  ViewerParticipant,
} from '../types';
import {
  QUALITY_PRESETS,
  buildSignalingWsUrl,
  normalizeRoomCode,
  validateJoinCode,
} from '../utils/room';
import { computeBitrateKbps } from '../utils/ice';

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
    ],
  },
];

interface StatsAccumulator {
  bytes: number;
  timestampMs: number;
}

export function useMirrorSession() {
  const [role, setRole] = useState<MirrorRole>('idle');
  const [roomCode, setRoomCode] = useState('');
  const [hostName, setHostName] = useState('');
  const [hostSharing, setHostSharing] = useState(false);
  const [signalingStatus, setSignalingStatus] = useState<SignalingStatus>('disconnected');
  const [peerState, setPeerState] = useState<PeerConnectionLabel>('new');
  const [iceConfig, setIceConfig] = useState<IceConfigData | null>(null);
  const [isLoadingIceConfig, setIsLoadingIceConfig] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [qualityPreset, setQualityPreset] = useState<QualityPresetId>('1080p30');
  const [viewers, setViewers] = useState<ViewerParticipant[]>([]);
  const [stats, setStats] = useState<LiveStreamStats | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const roleRef = useRef<MirrorRole>('idle');
  const hostIdRef = useRef<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const isSharingRef = useRef(false);
  const qualityPresetRef = useRef<QualityPresetId>('1080p30');
  const iceConfigRef = useRef<IceConfigData | null>(null);
  const hostPeerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const statsAccRef = useRef<StatsAccumulator | null>(null);
  const createOfferForViewerRef = useRef<(viewerId: string) => Promise<void>>(async () => {});
  const stopSharingRef = useRef<() => void>(() => {});

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    isSharingRef.current = isSharing;
  }, [isSharing]);

  useEffect(() => {
    qualityPresetRef.current = qualityPreset;
  }, [qualityPreset]);

  useEffect(() => {
    iceConfigRef.current = iceConfig;
  }, [iceConfig]);

  const refreshIceConfig = useCallback(async (): Promise<IceConfigData | null> => {
    setIsLoadingIceConfig(true);
    try {
      const response = await fetch('/api/ice-servers', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('HTTP error');
      }
      const data = (await response.json()) as IceConfigData;
      setIceConfig(data);
      return data;
    } catch {
      const fallback: IceConfigData = {
        iceServers: FALLBACK_ICE_SERVERS,
        mode: 'stun-only',
        turnConfigured: false,
        turnProvider: 'none',
        stunCount: 3,
        turnCount: 0,
        sourceLabel: 'STUN مجاني (Google)',
        warning: 'تعذّر قراءة إعدادات الخادم — تم استخدام Google STUN الاحتياطي.',
        checkedAt: new Date().toISOString(),
      };
      setIceConfig(fallback);
      return fallback;
    } finally {
      setIsLoadingIceConfig(false);
    }
  }, []);

  useEffect(() => {
    void refreshIceConfig();
  }, [refreshIceConfig]);

  const sendSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    for (const pc of hostPeerConnectionsRef.current.values()) {
      pc.close();
    }
    hostPeerConnectionsRef.current.clear();
    if (viewerPeerConnectionRef.current) {
      viewerPeerConnectionRef.current.close();
      viewerPeerConnectionRef.current = null;
    }
    pendingCandidatesRef.current.clear();
    statsAccRef.current = null;
    setStats(null);
    setPeerState('new');
  }, []);

  const stopLocalMediaTracks = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setIsSharing(false);
  }, []);

  const flushPendingCandidates = useCallback(
    async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingCandidatesRef.current.get(peerId);
      if (!queued || queued.length === 0) return;
      pendingCandidatesRef.current.delete(peerId);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale ICE candidates
        }
      }
    },
    [],
  );

  const createHostPeerConnection = useCallback(
    (viewerId: string): RTCPeerConnection => {
      const existing = hostPeerConnectionsRef.current.get(viewerId);
      if (existing) {
        existing.close();
        hostPeerConnectionsRef.current.delete(viewerId);
      }

      const servers = iceConfigRef.current?.iceServers ?? FALLBACK_ICE_SERVERS;
      const pc = new RTCPeerConnection({ iceServers: servers });

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        sendSignal({
          type: 'signal:candidate',
          targetId: viewerId,
          candidate: event.candidate.toJSON(),
        });
      };

      pc.onconnectionstatechange = () => {
        const nextState = pc.connectionState as PeerConnectionLabel;
        setViewers((prev) =>
          prev.map((v) => (v.id === viewerId ? { ...v, connectionState: nextState } : v)),
        );
        if (nextState === 'failed') {
          setErrorMessage(
            'تعذّر إتمام الاتصال المباشر بأحد المشاهدين. إذا كان على شبكة مختلفة صارمة، أضف Metered Open Relay TURN من دليل السيرفر المجاني.',
          );
        }
      };

      hostPeerConnectionsRef.current.set(viewerId, pc);
      return pc;
    },
    [sendSignal],
  );

  const createOfferForViewer = useCallback(
    async (viewerId: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      const pc = createHostPeerConnection(viewerId);
      const preset = QUALITY_PRESETS[qualityPresetRef.current];

      for (const track of stream.getTracks()) {
        const sender = pc.addTrack(track, stream);
        if (track.kind === 'video') {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            params.encodings[0].maxBitrate = preset.maxBitrateBps;
            params.encodings[0].maxFramerate = preset.frameRate;
            await sender.setParameters(params);
          } catch {
            // Browser may ignore optional encoding caps
          }
        }
      }

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal({
          type: 'signal:offer',
          targetId: viewerId,
          sdp: offer,
        });
      } catch {
        setErrorMessage('تعذّر إنشاء عرض الاتصال WebRTC للمشاهد.');
      }
    },
    [createHostPeerConnection, sendSignal],
  );

  useEffect(() => {
    createOfferForViewerRef.current = createOfferForViewer;
  }, [createOfferForViewer]);

  const stopSharing = useCallback(() => {
    stopLocalMediaTracks();
    sendSignal({ type: 'stream:state', sharing: false });
    for (const pc of hostPeerConnectionsRef.current.values()) {
      for (const sender of pc.getSenders()) {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore track removal errors on closed pc
        }
      }
    }
    statsAccRef.current = null;
    setStats(null);
  }, [sendSignal, stopLocalMediaTracks]);

  useEffect(() => {
    stopSharingRef.current = stopSharing;
  }, [stopSharing]);

  const handleServerMessage = useCallback(
    async (msg: ServerSignalingMessage) => {
      switch (msg.type) {
        case 'room:created':
          if (msg.roomCode) {
            setRoomCode(msg.roomCode);
            setRole('host');
            setViewers([]);
            setErrorMessage(null);
          }
          break;

        case 'room:joined':
          if (msg.roomCode && msg.hostId) {
            hostIdRef.current = msg.hostId;
            setRoomCode(msg.roomCode);
            setHostName(msg.hostName ?? 'المضيف');
            setHostSharing(Boolean(msg.hostSharing));
            setRole('viewer');
            setErrorMessage(null);
          }
          break;

        case 'peer:joined':
          if (msg.peer) {
            const joinedPeer = msg.peer;
            setViewers((prev) => {
              if (prev.some((v) => v.id === joinedPeer.id)) return prev;
              return [
                ...prev,
                {
                  id: joinedPeer.id,
                  name: joinedPeer.name,
                  joinedAt: joinedPeer.joinedAt,
                  connectionState: isSharingRef.current ? 'connecting' : 'new',
                  candidateType: 'unknown',
                },
              ];
            });
            if (isSharingRef.current && localStreamRef.current) {
              await createOfferForViewerRef.current(joinedPeer.id);
            }
          }
          break;

        case 'peer:left':
          if (msg.peerId) {
            const pc = hostPeerConnectionsRef.current.get(msg.peerId);
            if (pc) {
              pc.close();
              hostPeerConnectionsRef.current.delete(msg.peerId);
            }
            pendingCandidatesRef.current.delete(msg.peerId);
            setViewers((prev) => prev.filter((v) => v.id !== msg.peerId));
          }
          break;

        case 'stream:state':
          if (roleRef.current === 'viewer') {
            const active = Boolean(msg.sharing);
            setHostSharing(active);
            if (!active) {
              setRemoteStream(null);
              statsAccRef.current = null;
              setStats(null);
            }
          }
          break;

        case 'signal:offer':
          if (roleRef.current === 'viewer' && msg.fromId && msg.sdp) {
            const fromId = msg.fromId;
            hostIdRef.current = fromId;
            if (viewerPeerConnectionRef.current) {
              viewerPeerConnectionRef.current.close();
            }
            const servers = iceConfigRef.current?.iceServers ?? FALLBACK_ICE_SERVERS;
            const pc = new RTCPeerConnection({ iceServers: servers });
            viewerPeerConnectionRef.current = pc;

            pc.onicecandidate = (event) => {
              if (!event.candidate) return;
              sendSignal({
                type: 'signal:candidate',
                targetId: fromId,
                candidate: event.candidate.toJSON(),
              });
            };

            pc.onconnectionstatechange = () => {
              const state = pc.connectionState as PeerConnectionLabel;
              setPeerState(state);
              if (state === 'failed') {
                setErrorMessage(
                  'فشل ربط الفيديو مباشرة (غالباً بسبب جدار حماية أو NAT صارم). يمكنك تفعيل Metered Open Relay TURN لتجاوز ذلك.',
                );
              }
            };

            pc.ontrack = (event) => {
              if (event.streams && event.streams[0]) {
                setRemoteStream(event.streams[0]);
                setHostSharing(true);
              } else {
                const stream = new MediaStream([event.track]);
                setRemoteStream(stream);
                setHostSharing(true);
              }
            };

            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              await flushPendingCandidates(fromId, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSignal({
                type: 'signal:answer',
                targetId: fromId,
                sdp: answer,
              });
            } catch {
              setErrorMessage('تعذّر إتمام التفاوض مع جهاز المضيف.');
            }
          }
          break;

        case 'signal:answer':
          if (roleRef.current === 'host' && msg.fromId && msg.sdp) {
            const pc = hostPeerConnectionsRef.current.get(msg.fromId);
            if (!pc) return;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              await flushPendingCandidates(msg.fromId, pc);
            } catch {
              // Ignore answer race condition
            }
          }
          break;

        case 'signal:candidate':
          if (msg.fromId && msg.candidate) {
            const pc =
              roleRef.current === 'host'
                ? hostPeerConnectionsRef.current.get(msg.fromId)
                : viewerPeerConnectionRef.current;

            if (pc && pc.remoteDescription) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
              } catch {
                // Ignore invalid candidate
              }
            } else {
              const queue = pendingCandidatesRef.current.get(msg.fromId) ?? [];
              queue.push(msg.candidate);
              pendingCandidatesRef.current.set(msg.fromId, queue);
            }
          }
          break;

        case 'room:closed':
          closeAllPeerConnections();
          stopLocalMediaTracks();
          setRemoteStream(null);
          setHostSharing(false);
          setRole('idle');
          setRoomCode('');
          setErrorMessage(msg.reason ?? 'تم إغلاق الغرفة من قِبَل المضيف.');
          break;

        case 'error':
          setErrorMessage(msg.message ?? 'حدث خطأ في الاتصال بخادم الإشارات.');
          break;
      }
    },
    [closeAllPeerConnections, flushPendingCandidates, sendSignal, stopLocalMediaTracks],
  );

  const openSocketAndSend = useCallback(
    async (initialMessage: Record<string, unknown>) => {
      setErrorMessage(null);
      if (!iceConfigRef.current) {
        await refreshIceConfig();
      }

      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      setSignalingStatus('connecting');
      const wsUrl = buildSignalingWsUrl(window.location);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setSignalingStatus('connected');
        ws.send(JSON.stringify(initialMessage));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as ServerSignalingMessage;
          void handleServerMessage(data);
        } catch {
          // Ignore malformed server frame
        }
      };

      ws.onerror = () => {
        setSignalingStatus('error');
        setErrorMessage('تعذّر الاتصال بخادم الإشارات المدمج. تأكد من أن التطبيق يعمل وحاول مجدداً.');
      };

      ws.onclose = () => {
        setSignalingStatus('disconnected');
      };
    },
    [handleServerMessage, refreshIceConfig],
  );

  const createRoom = useCallback(
    async (displayName = 'المضيف') => {
      closeAllPeerConnections();
      stopLocalMediaTracks();
      setRemoteStream(null);
      setHostSharing(false);
      await openSocketAndSend({
        type: 'room:create',
        name: displayName,
      });
    },
    [closeAllPeerConnections, openSocketAndSend, stopLocalMediaTracks],
  );

  const joinRoom = useCallback(
    async (rawCode: string, displayName = 'مشاهد'): Promise<string | null> => {
      const validationError = validateJoinCode(rawCode);
      if (validationError) {
        setErrorMessage(validationError);
        return validationError;
      }
      const cleanCode = normalizeRoomCode(rawCode);
      closeAllPeerConnections();
      stopLocalMediaTracks();
      setRemoteStream(null);
      setHostSharing(false);
      await openSocketAndSend({
        type: 'room:join',
        roomCode: cleanCode,
        name: displayName,
      });
      return null;
    },
    [closeAllPeerConnections, openSocketAndSend, stopLocalMediaTracks],
  );

  const leaveOrCloseRoom = useCallback(() => {
    sendSignal({ type: 'room:leave' });
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    closeAllPeerConnections();
    stopLocalMediaTracks();
    setRemoteStream(null);
    setViewers([]);
    setHostSharing(false);
    setRoomCode('');
    setHostName('');
    setSignalingStatus('disconnected');
    setRole('idle');
    setErrorMessage(null);
  }, [closeAllPeerConnections, sendSignal, stopLocalMediaTracks]);

  const startSharing = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getDisplayMedia
    ) {
      setErrorMessage(
        'هذا المتصفح لا يدعم التقاط الشاشة (getDisplayMedia). افتح الصفحة من متصفح سطح مكتب حديث مثل Chrome أو Edge أو Firefox لمشاركة شاشتك.',
      );
      return;
    }

    setErrorMessage(null);
    const preset = QUALITY_PRESETS[qualityPresetRef.current];

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: preset.width },
          height: { ideal: preset.height },
          frameRate: { ideal: preset.frameRate, max: preset.frameRate },
        },
        audio: includeAudio,
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopSharingRef.current();
        };
      }

      stopLocalMediaTracks();
      localStreamRef.current = stream;
      setLocalStream(stream);
      setIsSharing(true);
      isSharingRef.current = true;
      sendSignal({ type: 'stream:state', sharing: true });

      for (const viewer of viewers) {
        await createOfferForViewerRef.current(viewer.id);
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError') {
        setErrorMessage('تم إلغاء إذن مشاركة الشاشة. يمكنك المحاولة مرة أخرى متى شئت.');
      } else {
        setErrorMessage('تعذّر بدء التقاط الشاشة. تأكد من منح الإذن في المتصفح.');
      }
    }
  }, [includeAudio, sendSignal, stopLocalMediaTracks, viewers]);

  // Poll real WebRTC stats every 1.5s when actively streaming
  useEffect(() => {
    const activePcGetter = (): RTCPeerConnection | null => {
      if (role === 'viewer') return viewerPeerConnectionRef.current;
      if (role === 'host') {
        const first = hostPeerConnectionsRef.current.values().next().value;
        return first ?? null;
      }
      return null;
    };

    if (role === 'idle') return undefined;

    const timer = window.setInterval(async () => {
      const pc = activePcGetter();
      if (!pc || pc.connectionState !== 'connected') return;

      try {
        const report = await pc.getStats();
        let width = 0;
        let height = 0;
        let fps = 0;
        let bytes = 0;
        let timestampMs = 0;
        let rttMs: number | null = null;
        let candidateType: LiveStreamStats['candidateType'] = 'unknown';
        let protocol = '';

        let selectedPairLocalId = '';
        let selectedPairRemoteId = '';

        report.forEach((entry) => {
          if (role === 'viewer' && entry.type === 'inbound-rtp' && entry.kind === 'video') {
            width = Number(entry.frameWidth ?? 0);
            height = Number(entry.frameHeight ?? 0);
            fps = Math.round(Number(entry.framesPerSecond ?? 0));
            bytes = Number(entry.bytesReceived ?? 0);
            timestampMs = Number(entry.timestamp ?? Date.now());
          }
          if (role === 'host' && entry.type === 'outbound-rtp' && entry.kind === 'video') {
            width = Number(entry.frameWidth ?? 0);
            height = Number(entry.frameHeight ?? 0);
            fps = Math.round(Number(entry.framesPerSecond ?? 0));
            bytes = Number(entry.bytesSent ?? 0);
            timestampMs = Number(entry.timestamp ?? Date.now());
          }
          if (entry.type === 'candidate-pair' && entry.state === 'succeeded' && entry.nominated) {
            selectedPairLocalId = String(entry.localCandidateId ?? '');
            selectedPairRemoteId = String(entry.remoteCandidateId ?? '');
            if (typeof entry.currentRoundTripTime === 'number') {
              rttMs = entry.currentRoundTripTime * 1000;
            }
          }
        });

        report.forEach((entry) => {
          if (
            (entry.type === 'local-candidate' && entry.id === selectedPairLocalId) ||
            (entry.type === 'remote-candidate' && entry.id === selectedPairRemoteId)
          ) {
            const cType = String(entry.candidateType ?? '').toLowerCase();
            if (cType === 'relay' || candidateType === 'unknown') {
              if (cType === 'host' || cType === 'srflx' || cType === 'prflx' || cType === 'relay') {
                candidateType = cType;
              }
              if (entry.protocol) protocol = String(entry.protocol).toUpperCase();
            }
          }
        });

        let bitrateKbps = 0;
        if (bytes > 0 && timestampMs > 0) {
          if (statsAccRef.current) {
            bitrateKbps = computeBitrateKbps(
              statsAccRef.current.bytes,
              bytes,
              timestampMs - statsAccRef.current.timestampMs,
            );
          }
          statsAccRef.current = { bytes, timestampMs };
        }

        setStats({
          width,
          height,
          fps,
          bitrateKbps,
          rttMs,
          candidateType,
          protocol,
        });
      } catch {
        // Ignore transient getStats errors
      }
    }, 1500);

    return () => window.clearInterval(timer);
  }, [role]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      closeAllPeerConnections();
      stopLocalMediaTracks();
    };
  }, [closeAllPeerConnections, stopLocalMediaTracks]);

  return {
    role,
    roomCode,
    hostName,
    hostSharing,
    signalingStatus,
    peerState,
    iceConfig,
    isLoadingIceConfig,
    localStream,
    remoteStream,
    isSharing,
    includeAudio,
    qualityPreset,
    viewers,
    stats,
    errorMessage,
    setIncludeAudio,
    setQualityPreset,
    setErrorMessage,
    refreshIceConfig,
    createRoom,
    joinRoom,
    leaveOrCloseRoom,
    startSharing,
    stopSharing,
  };
}
