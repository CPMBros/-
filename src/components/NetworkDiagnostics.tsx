import { useCallback, useState } from 'react';
import { RefreshCw, Radio } from 'lucide-react';
import type { GatheredCandidateInfo, IceConfigData } from '../types';
import {
  describeCandidateType,
  parseIceCandidateLine,
  summarizeNetworkProbe,
} from '../utils/ice';

interface NetworkDiagnosticsProps {
  iceConfig: IceConfigData | null;
  isLoadingConfig: boolean;
  onRefreshConfig: () => Promise<IceConfigData | null>;
}

export function NetworkDiagnostics({
  iceConfig,
  isLoadingConfig,
  onRefreshConfig,
}: NetworkDiagnosticsProps) {
  const [isTesting, setIsTesting] = useState(false);
  const [candidates, setCandidates] = useState<GatheredCandidateInfo[]>([]);
  const [hasTested, setHasTested] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const runIceProbe = useCallback(async () => {
    setIsTesting(true);
    setTestError(null);
    setCandidates([]);

    const latestConfig = (await onRefreshConfig()) ?? iceConfig;
    if (!latestConfig || typeof RTCPeerConnection === 'undefined') {
      setIsTesting(false);
      setHasTested(true);
      setTestError('المتصفح الحالي لا يدعم WebRTC أو تعذّر تحميل إعدادات ICE.');
      return;
    }

    const collected = new Map<string, GatheredCandidateInfo>();
    let pc: RTCPeerConnection | null = null;

    try {
      pc = new RTCPeerConnection({ iceServers: latestConfig.iceServers });
      pc.createDataChannel('ice-probe');

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          resolve();
        };

        const timeoutId = setTimeout(finish, 4500);

        if (!pc) {
          finish();
          return;
        }

        pc.onicecandidate = (event) => {
          if (!event.candidate) {
            finish();
            return;
          }
          const parsed = parseIceCandidateLine(event.candidate.candidate);
          if (parsed && !collected.has(parsed.id)) {
            collected.set(parsed.id, parsed);
            setCandidates(Array.from(collected.values()));
          }
        };

        pc.onicegatheringstatechange = () => {
          if (pc?.iceGatheringState === 'complete') {
            finish();
          }
        };

        pc.createOffer()
          .then((offer) => pc?.setLocalDescription(offer))
          .catch(() => finish());
      });
    } catch {
      setTestError('حدث خطأ أثناء تنفيذ اختبار الاتصال عبر WebRTC.');
    } finally {
      pc?.close();
      setIsTesting(false);
      setHasTested(true);
    }
  }, [iceConfig, onRefreshConfig]);

  const verdict = hasTested ? summarizeNetworkProbe(candidates) : null;

  return (
    <section className="space-y-8" aria-label="اختبار الشبكة وخوادم STUN وTURN">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232B3A] pb-5">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            فحص خوادم STUN وTURN على شبكتك
          </h1>
          <p className="text-sm leading-relaxed text-[#94A3B8]">
            يجري هذا الاختبار اتصالاً حقيقياً عبر WebRTC باستخدام الإعدادات الحالية للخادم للتحقق مما إذا كان الاتصال المباشر (STUN) أو الوسيط (Metered Open Relay TURN) متاحاً على شبكتك.
          </p>
        </div>

        <button
          type="button"
          onClick={runIceProbe}
          disabled={isTesting || isLoadingConfig}
          className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          {isTesting ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              جارٍ جمع المسارات...
            </>
          ) : (
            <>
              <Radio className="h-4 w-4" aria-hidden="true" />
              تشغيل اختبار STUN / TURN
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 border-b border-[#232B3A] pb-6">
        <div>
          <p className="text-xs text-[#94A3B8]">الوضع النشط على الخادم</p>
          <p className="mt-1.5 text-base font-semibold text-white">
            {isLoadingConfig ? 'جارٍ التحميل...' : iceConfig?.sourceLabel ?? 'غير متاح'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#94A3B8]">خوادم STUN المجانية</p>
          <p className="mt-1.5 text-base font-semibold text-white tabular-nums">
            {iceConfig ? `${iceConfig.stunCount} خوادم مفعّلة` : '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#94A3B8]">خوادم TURN (Open Relay)</p>
          <p className="mt-1.5 text-base font-semibold text-white tabular-nums">
            {iceConfig
              ? iceConfig.turnConfigured
                ? `${iceConfig.turnCount} مفعّل`
                : 'غير مفعّل بعد'
              : '—'}
          </p>
        </div>
      </div>

      {iceConfig?.warning && (
        <div className="rounded-xl border border-[#78350F] bg-[#1F160C] px-4 py-3 text-sm text-[#FCD34D]">
          {iceConfig.warning}
        </div>
      )}

      {testError && (
        <div
          role="alert"
          className="rounded-xl border border-[#7F1D1D] bg-[#1F1215] px-4 py-3 text-sm text-[#FCA5A5]"
        >
          {testError}
        </div>
      )}

      {verdict && (
        <div
          className={`rounded-xl border p-5 space-y-1.5 ${
            verdict.level === 'good'
              ? 'border-[#14532D] bg-[#0D1A13]'
              : verdict.level === 'partial'
                ? 'border-[#334155] bg-[#131822]'
                : 'border-[#78350F] bg-[#1F160C]'
          }`}
        >
          <h2 className="text-base font-semibold text-white">{verdict.verdictTitle}</h2>
          <p className="text-sm leading-relaxed text-[#CBD5E1]">{verdict.verdictBody}</p>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">المسارات المكتشفة (ICE Candidates)</h2>
          <span className="text-xs text-[#94A3B8] tabular-nums">
            {candidates.length} نتيجة
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#232B3A] bg-[#131822]">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-[#232B3A] text-xs font-medium text-[#94A3B8]">
                <th className="px-4 py-3">نوع المسار</th>
                <th className="px-4 py-3">البروتوكول</th>
                <th className="px-4 py-3">العنوان</th>
                <th className="px-4 py-3">المنفذ</th>
                <th className="px-4 py-3">الدور</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2634]">
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#94A3B8]">
                    {isTesting
                      ? 'جارٍ استجواب خوادم STUN وTURN...'
                      : hasTested
                        ? 'لم تُرجع الشبكة الحالية أي مسارات WebRTC خارجية في هذه البيئة (UDP قد يكون مقيداً). عند فتح التطبيق على جهاز حقيقي ستظهر مسارات host وsrflx/relay هنا.'
                        : 'اضغط على «تشغيل اختبار STUN / TURN» لفحص إمكانية الاتصال المباشر أو عبر الوسيط.'}
                  </td>
                </tr>
              ) : (
                candidates.map((cand) => {
                  const info = describeCandidateType(cand.type);
                  return (
                    <tr key={cand.id} className="transition-colors hover:bg-[#1A202C]/60">
                      <td className="px-4 py-3 font-medium text-white whitespace-nowrap">
                        {info.label}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#CBD5E1] whitespace-nowrap" dir="ltr">
                        {cand.protocol}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#CBD5E1]" dir="ltr">
                        {cand.address}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#CBD5E1] tabular-nums" dir="ltr">
                        {cand.port ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#94A3B8] max-w-xs">
                        {info.detail}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
