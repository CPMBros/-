import { useState, type FormEvent } from 'react';
import { MonitorUp, ArrowLeft } from 'lucide-react';
import type { IceConfigData } from '../types';
import { normalizeRoomCode } from '../utils/room';

const HERO_ILLUSTRATION = '/src/assets/images/mirror_studio_preview_1798002379090.jpg';

interface LandingStudioProps {
  iceConfig: IceConfigData | null;
  initialJoinCode: string;
  errorMessage: string | null;
  isBusy: boolean;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onOpenGuide: () => void;
  onOpenNetworkTest: () => void;
  onClearError: () => void;
}

export function LandingStudio({
  iceConfig,
  initialJoinCode,
  errorMessage,
  isBusy,
  onCreateRoom,
  onJoinRoom,
  onOpenGuide,
  onOpenNetworkTest,
  onClearError,
}: LandingStudioProps) {
  const [joinInput, setJoinInput] = useState(initialJoinCode);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onJoinRoom(joinInput);
  }

  return (
    <div className="space-y-14">
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12 pt-2 lg:pt-6">
        <div className="lg:col-span-6 space-y-7">
          <div className="space-y-4">
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl sm:leading-[1.18] text-balance">
              عكس الشاشة مباشرة بين أجهزتك بدون سيرفر مدفوع
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#94A3B8]">
              شارك شاشة الحاسوب مع هاتفك أو جهاز آخر عبر WebRTC بجودة عالية وزمن تأخير منخفض. يعمل التطبيق فوراً بخادم إشارات مدمج مع Google STUN المجاني وجاهز لربط Metered Open Relay TURN.
            </p>
          </div>

          <div className="space-y-5 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCreateRoom}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <MonitorUp className="h-4 w-4" aria-hidden="true" />
                إنشاء غرفة مشاركة
              </button>

              <button
                type="button"
                onClick={onOpenNetworkTest}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#334155] px-5 py-3 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#1A202C] cursor-pointer whitespace-nowrap"
              >
                اختبار STUN / TURN
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-[#232B3A] bg-[#131822] p-4 space-y-3"
              noValidate
            >
              <label htmlFor="join-room-input" className="block text-sm font-medium text-white">
                أو أدخل رمز غرفة لمشاهدة شاشة جهاز آخر
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="join-room-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  dir="ltr"
                  placeholder="A7K9M2"
                  value={joinInput}
                  onChange={(e) => {
                    if (errorMessage) onClearError();
                    setJoinInput(normalizeRoomCode(e.target.value));
                  }}
                  maxLength={6}
                  className="flex-1 rounded-lg border border-[#334155] bg-[#0B0E14] px-4 py-2.5 text-center font-mono text-base tracking-[0.25em] text-white placeholder:text-[#475569] focus:border-[#3B82F6] focus:outline-none sm:text-start"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1E293B] border border-[#334155] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#334155] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  انضمام للمشاهدة
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {errorMessage && (
                <p role="alert" className="text-xs font-medium text-[#FCA5A5]">
                  {errorMessage}
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#232B3A] bg-[#0B0E14]">
            <img
              src={HERO_ILLUSTRATION}
              alt="مخطط توضيحي لعكس الشاشة لاسلكياً من الحاسوب إلى الهاتف والجهاز اللوحي"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      <section
        aria-label="ملخص البنية المجانية للاتصال"
        className="grid grid-cols-1 gap-8 border-t border-[#232B3A] pt-8 md:grid-cols-3"
      >
        <div className="space-y-2">
          <p className="text-xs text-[#94A3B8]">الإشارات والتنسيق</p>
          <h2 className="text-lg font-semibold text-white">خادم WebSocket مدمج</h2>
          <p className="text-sm leading-relaxed text-[#94A3B8]">
            يتولى ربط المضيف والمشاهدين عبر رمز غرفة من 6 خانات ومشاركة رابط مباشر مع رمز QR بدون رفع خادم منفصل.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-[#94A3B8]">الاتصال المباشر · مفعّل الآن</p>
          <h2 className="text-lg font-semibold text-white">Google STUN المجاني</h2>
          <p className="text-sm leading-relaxed text-[#94A3B8]">
            يعمل افتراضياً عبر <span className="font-mono text-xs text-[#CBD5E1]" dir="ltr">stun.l.google.com:19302</span> لتعريف الأجهزة ببعضها دون تكلفة أو مفتاح API.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-[#94A3B8]">
            {iceConfig?.turnConfigured ? 'الشبكات الصارمة · مفعّل' : 'الشبكات الصارمة · اختياري'}
          </p>
          <h2 className="text-lg font-semibold text-white">Metered Open Relay TURN</h2>
          <p className="text-sm leading-relaxed text-[#94A3B8]">
            أضف بياناتك المجانية على الخادم لضمان استمرار البث خلف الراوترات الصارمة وبيانات الجوال.{' '}
            <button
              type="button"
              onClick={onOpenGuide}
              className="font-medium text-[#60A5FA] underline underline-offset-4 hover:text-white cursor-pointer"
            >
              عرض الخطوات
            </button>
          </p>
        </div>
      </section>
    </div>
  );
}
