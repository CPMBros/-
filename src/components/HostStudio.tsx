import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  ExternalLink,
  MonitorUp,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  IceConfigData,
  LiveStreamStats,
  QualityPresetId,
  SignalingStatus,
  ViewerParticipant,
} from '../types';
import { QUALITY_PRESETS, buildViewerShareUrl, formatRoomCode } from '../utils/room';
import { describeCandidateType, formatBitrate, formatConnectionState } from '../utils/ice';

const PREVIEW_ILLUSTRATION = '/src/assets/images/mirror_studio_preview_1798002379090.jpg';

interface HostStudioProps {
  roomCode: string;
  signalingStatus: SignalingStatus;
  iceConfig: IceConfigData | null;
  localStream: MediaStream | null;
  isSharing: boolean;
  includeAudio: boolean;
  qualityPreset: QualityPresetId;
  viewers: ViewerParticipant[];
  stats: LiveStreamStats | null;
  errorMessage: string | null;
  onToggleAudio: () => void;
  onChangeQuality: (preset: QualityPresetId) => void;
  onStartSharing: () => void;
  onStopSharing: () => void;
  onCloseRoom: () => void;
  onDismissError: () => void;
}

export function HostStudio({
  roomCode,
  signalingStatus,
  iceConfig,
  localStream,
  isSharing,
  includeAudio,
  qualityPreset,
  viewers,
  stats,
  errorMessage,
  onToggleAudio,
  onChangeQuality,
  onStartSharing,
  onStopSharing,
  onCloseRoom,
  onDismissError,
}: HostStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const shareUrl =
    typeof window !== 'undefined' && roomCode
      ? buildViewerShareUrl(window.location.origin, roomCode)
      : '';

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (localStream) {
      videoEl.srcObject = localStream;
      videoEl.play().catch(() => {
        // Autoplay fallback handled by muted attribute
      });
    } else {
      videoEl.srcObject = null;
    }
  }, [localStream]);

  async function copyText(text: string, type: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  }

  const signalingLabel =
    signalingStatus === 'connected'
      ? 'خادم الإشارات متصل'
      : signalingStatus === 'connecting'
        ? 'جارٍ الاتصال بخادم الإشارات'
        : 'انقطع الاتصال بخادم الإشارات';

  return (
    <section className="space-y-6" aria-label="استوديو مشاركة الشاشة">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#232B3A] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white">وضع المرسل — مشاركة شاشتك</h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#94A3B8]">
            <span>{signalingLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{iceConfig ? iceConfig.sourceLabel : 'STUN مجاني (Google)'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{viewers.length} مشاهد متصل</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseRoom}
          className="inline-flex items-center gap-2 rounded-lg border border-[#334155] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:border-[#475569] hover:bg-[#1A202C] cursor-pointer whitespace-nowrap"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          إنهاء الغرفة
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#232B3A] bg-[#07090D]">
            {isSharing && localStream ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="relative flex h-full w-full flex-col items-center justify-center p-6 text-center">
                <img
                  src={PREVIEW_ILLUSTRATION}
                  alt="معاينة توضيحية لعكس الشاشة بين الحاسوب والهاتف والجهاز اللوحي"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#07090D] via-[#07090D]/60 to-[#07090D]/30"
                />
                <div className="relative z-10 max-w-md space-y-4">
                  <p className="text-lg font-semibold text-white">
                    الغرفة جاهزة للاستقبال الآن
                  </p>
                  <p className="text-sm leading-relaxed text-[#CBD5E1]">
                    اضغط على «بدء مشاركة الشاشة» واختر الشاشة كاملة أو نافذة محددة أو علامة تبويب، ثم افتح الرابط على الجهاز الثاني.
                  </p>
                  <button
                    type="button"
                    onClick={onStartSharing}
                    disabled={signalingStatus !== 'connected'}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <MonitorUp className="h-4 w-4" aria-hidden="true" />
                    بدء مشاركة الشاشة
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#232B3A] bg-[#131822] px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="quality-select" className="text-xs font-medium text-[#94A3B8]">
                  جودة البث
                </label>
                <select
                  id="quality-select"
                  value={qualityPreset}
                  onChange={(e) => onChangeQuality(e.target.value as QualityPresetId)}
                  className="rounded-lg border border-[#334155] bg-[#0B0E14] px-3 py-1.5 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {(Object.keys(QUALITY_PRESETS) as QualityPresetId[]).map((presetKey) => (
                    <option key={presetKey} value={presetKey}>
                      {QUALITY_PRESETS[presetKey].label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={includeAudio}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  includeAudio
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                    : 'border-[#334155] bg-[#0B0E14] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {includeAudio ? (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                )}
                {includeAudio ? 'صوت النظام مفعّل' : 'بدون صوت'}
              </button>
            </div>

            {isSharing ? (
              <button
                type="button"
                onClick={onStopSharing}
                className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                إيقاف المشاركة
              </button>
            ) : (
              <span className="text-xs text-[#94A3B8]">
                {QUALITY_PRESETS[qualityPreset].note}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-t border-[#232B3A] pt-4 text-sm">
            <div>
              <p className="text-xs text-[#94A3B8]">الدقة الفعلية</p>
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
              <p className="text-xs text-[#94A3B8]">مسار الاتصال</p>
              <p className="mt-1 font-medium text-white">
                {stats && stats.candidateType !== 'unknown'
                  ? describeCandidateType(stats.candidateType).label
                  : '—'}
              </p>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 flex flex-col justify-between gap-6 rounded-xl border border-[#232B3A] bg-[#131822] p-5">
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#94A3B8]">رمز الغرفة للمشاركة</p>
              <div className="flex items-center justify-between gap-3 border-b border-[#232B3A] pb-3">
                <span
                  data-testid="host-room-code"
                  dir="ltr"
                  className="font-mono text-3xl font-semibold tracking-wider text-white tabular-nums"
                >
                  {formatRoomCode(roomCode)}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(roomCode, 'code')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#334155] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                >
                  {copiedType === 'code' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                      تم النسخ
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      نسخ الرمز
                    </>
                  )}
                </button>
              </div>
            </div>

            {shareUrl && (
              <div className="flex flex-col items-center gap-3 pt-1">
                <div className="rounded-xl bg-white p-3">
                  <QRCodeSVG
                    value={shareUrl}
                    size={168}
                    bgColor="#FFFFFF"
                    fgColor="#0B0E14"
                    level="M"
                  />
                </div>
                <p className="text-xs text-[#94A3B8] text-center">
                  امسح الرمز بكاميرا الهاتف لفتح شاشة العرض مباشرة
                </p>
                <div className="flex w-full items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(shareUrl, 'link')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#334155] bg-[#0B0E14] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'link' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                        تم نسخ الرابط
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        نسخ رابط المشاهدة
                      </>
                    )}
                  </button>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="فتح صفحة المشاهد في نافذة جديدة"
                    className="inline-flex items-center justify-center rounded-lg border border-[#334155] bg-[#0B0E14] p-2 text-[#CBD5E1] transition-colors hover:bg-[#1E293B] hover:text-white"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-[#232B3A] pt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-white">
                <Users className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                المشاهدون المتصلون
              </span>
              <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                {viewers.length} / 8
              </span>
            </div>

            {viewers.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#94A3B8]">
                لا يوجد مشاهدون بعد. شارك رمز الغرفة أو امسح رمز QR من الجهاز الثاني للبدء.
              </p>
            ) : (
              <ul className="divide-y divide-[#232B3A]">
                {viewers.map((viewer) => (
                  <li key={viewer.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="font-medium text-white truncate">{viewer.name}</span>
                    <span className="text-xs text-[#94A3B8] whitespace-nowrap">
                      {!isSharing && viewer.connectionState === 'new'
                        ? 'بانتظار بدء البث'
                        : formatConnectionState(viewer.connectionState)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
