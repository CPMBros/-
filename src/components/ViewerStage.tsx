import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Volume2,
  VolumeX,
  LogOut,
  Monitor,
  X,
} from 'lucide-react';
import type {
  IceConfigData,
  LiveStreamStats,
  PeerConnectionLabel,
  SignalingStatus,
} from '../types';
import { formatRoomCode } from '../utils/room';
import { describeCandidateType, formatBitrate, formatConnectionState } from '../utils/ice';

interface ViewerStageProps {
  roomCode: string;
  hostName: string;
  hostSharing: boolean;
  signalingStatus: SignalingStatus;
  peerState: PeerConnectionLabel;
  iceConfig: IceConfigData | null;
  remoteStream: MediaStream | null;
  stats: LiveStreamStats | null;
  errorMessage: string | null;
  onLeaveRoom: () => void;
  onDismissError: () => void;
}

export function ViewerStage({
  roomCode,
  hostName,
  hostSharing,
  signalingStatus,
  peerState,
  iceConfig,
  remoteStream,
  stats,
  errorMessage,
  onLeaveRoom,
  onDismissError,
}: ViewerStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canUsePip =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    document.pictureInPictureEnabled;

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (remoteStream) {
      videoEl.srcObject = remoteStream;
      videoEl.play().catch(() => {
        // User interaction may be needed for audio playback
      });
    } else {
      videoEl.srcObject = null;
    }
  }, [remoteStream]);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  async function toggleFullscreen() {
    if (!stageRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in iframe
    }
  }

  async function togglePip() {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoEl.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP errors
    }
  }

  const hasVideo = Boolean(remoteStream && hostSharing);

  return (
    <section className="space-y-6" aria-label="شاشة عرض البث المباشر">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#232B3A] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white">وضع المشاهد — استقبال الشاشة</h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#94A3B8]">
            <span>
              الغرفة{' '}
              <span className="font-mono text-white tabular-nums" dir="ltr">
                {formatRoomCode(roomCode)}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>المضيف: {hostName || '—'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatConnectionState(peerState)}</span>
            {iceConfig && (
              <>
                <span aria-hidden="true">·</span>
                <span>{iceConfig.sourceLabel}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-2 rounded-lg border border-[#334155] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#1A202C] cursor-pointer whitespace-nowrap"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          مغادرة الغرفة
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#7F1D1D] bg-[#1F1215] px-4 py-3 text-sm text-[#FCA5A5]"
        >
          <p>{errorMessage}</p>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="إغلاق التنبيه"
            className="text-[#FCA5A5] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="space-y-4">
        <div
          ref={stageRef}
          className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#232B3A] bg-[#07090D]"
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isMuted}
            className={`h-full w-full ${fitMode === 'cover' ? 'object-cover' : 'object-contain'} ${
              hasVideo ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {!hasVideo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <Monitor className="mb-4 h-10 w-10 text-[#475569]" aria-hidden="true" />
              <p className="text-lg font-semibold text-white">
                {signalingStatus === 'connecting'
                  ? 'جارٍ الاتصال بالغرفة...'
                  : 'بانتظار بدء المضيف لمشاركة الشاشة'}
              </p>
              <p className="mt-2 max-w-md text-sm text-[#94A3B8]">
                أنت متصل بالغرفة <span className="font-mono text-white" dir="ltr">{formatRoomCode(roomCode)}</span>. بمجرد أن يختار المضيف شاشته ستظهر الصورة هنا تلقائياً.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232B3A] bg-[#131822] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#334155] bg-[#0B0E14] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
            >
              {isMuted ? (
                <>
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  تفعيل الصوت
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  كتم الصوت
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setFitMode((prev) => (prev === 'contain' ? 'cover' : 'contain'))}
              className="rounded-lg border border-[#334155] bg-[#0B0E14] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#1E293B] hover:text-white cursor-pointer whitespace-nowrap"
            >
              {fitMode === 'contain' ? 'ملاءمة كاملة' : 'إظهار كامل الإطار'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canUsePip && hasVideo && (
              <button
                type="button"
                onClick={togglePip}
                className="inline-flex items-center gap-2 rounded-lg border border-[#334155] bg-[#0B0E14] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#1E293B] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
                نافذة مصغّرة
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  تصغير الشاشة
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  ملء الشاشة
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 border-t border-[#232B3A] pt-4 text-sm">
          <div>
            <p className="text-xs text-[#94A3B8]">الدقة المستقبلة</p>
            <p className="mt-1 font-mono font-medium text-white tabular-nums" dir="ltr">
              {stats && stats.width > 0 ? `${stats.width}×${stats.height}` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">معدل الإطارات</p>
            <p className="mt-1 font-mono font-medium text-white tabular-nums" dir="ltr">
              {stats && stats.fps > 0 ? `${stats.fps} fps` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">معدل البيانات</p>
            <p className="mt-1 font-mono font-medium text-white tabular-nums" dir="ltr">
              {stats ? formatBitrate(stats.bitrateKbps) : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">زمن الاستجابة</p>
            <p className="mt-1 font-mono font-medium text-white tabular-nums" dir="ltr">
              {stats && stats.rttMs !== null ? `${Math.round(stats.rttMs)} ms` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">مسار الاتصال</p>
            <p className="mt-1 font-medium text-white">
              {stats && stats.candidateType !== 'unknown'
                ? describeCandidateType(stats.candidateType).label
                : '—'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
