import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { IceConfigData } from '../types';

interface FreeServerGuideProps {
  iceConfig: IceConfigData | null;
}

const ENV_SNIPPET = `METERED_DOMAIN=yourapp.metered.live
METERED_API_KEY=your_metered_secret_api_key

# Optional static TURN fallback:
# TURN_URL=turn:global.relay.metered.ca:80
# TURN_USERNAME=your_username
# TURN_CREDENTIAL=your_credential`;

export function FreeServerGuide({ iceConfig }: FreeServerGuideProps) {
  const [copied, setCopied] = useState(false);

  async function copyEnv() {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  }

  return (
    <section className="space-y-10" aria-label="دليل السيرفر المجاني لعكس الشاشة">
      <div className="space-y-3 border-b border-[#232B3A] pb-6">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">
          تشغيل عكس الشاشة مجاناً باستخدام{' '}
          <bdi dir="ltr">Google STUN</bdi> و<bdi dir="ltr">Metered Open Relay</bdi>
        </h1>
        <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#94A3B8]">
          لا تحتاج إلى شراء أو إدارة خادم فيديو باهظ الثمن؛ البث نفسه ينتقل مباشرة بين الأجهزة عبر WebRTC. يوضح الجدول أدناه كيف يعمل التطبيق حالياً وكيف تضيف خادم TURN مجاني للشبكات الصارمة.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#232B3A] bg-[#131822]">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-[#232B3A] text-xs font-medium text-[#94A3B8]">
              <th className="px-5 py-3.5">الطبقة / الخدمة</th>
              <th className="px-5 py-3.5">التكلفة والحدود</th>
              <th className="px-5 py-3.5">الحالة الآن</th>
              <th className="px-5 py-3.5">الدور في عكس الشاشة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2634]">
            <tr>
              <td className="px-5 py-4 font-semibold text-white whitespace-nowrap">
                خادم الإشارات المدمج (WebSocket)
              </td>
              <td className="px-5 py-4 text-[#CBD5E1] whitespace-nowrap">مجاني ومُرفق مع التطبيق</td>
              <td className="px-5 py-4 text-[#E2E8F0] whitespace-nowrap">يعمل تلقائياً</td>
              <td className="px-5 py-4 text-[#94A3B8]">
                إدارة الغرف وتبادل رسائل الربط (Offer / Answer / ICE) بدون أي إعداد إضافي.
              </td>
            </tr>
            <tr>
              <td className="px-5 py-4 font-semibold text-white whitespace-nowrap">
                Google STUN المجاني
              </td>
              <td className="px-5 py-4 text-[#CBD5E1] whitespace-nowrap">مجاني دون حساب أو مفتاح</td>
              <td className="px-5 py-4 text-[#E2E8F0] whitespace-nowrap">مفعّل افتراضياً</td>
              <td className="px-5 py-4 text-[#94A3B8]">
                يساعد الأجهزة على اكتشاف عناوينها العامة عبر <span className="font-mono text-xs text-[#CBD5E1]" dir="ltr">stun.l.google.com:19302</span> للاتصال المباشر.
              </td>
            </tr>
            <tr>
              <td className="px-5 py-4 font-semibold text-white whitespace-nowrap">
                Metered Realtime (Open Relay)
              </td>
              <td className="px-5 py-4 text-[#CBD5E1]">
                مجاني بحدود شهرية (حتى 100 اتصال متزامن، 100,000 رسالة/شهر، وحصة TURN مجانية)
              </td>
              <td className="px-5 py-4 text-[#E2E8F0] whitespace-nowrap">
                {iceConfig?.turnConfigured ? 'مفعّل على الخادم' : 'جاهز للربط'}
              </td>
              <td className="px-5 py-4 text-[#94A3B8]">
                يمرّر بث الفيديو بأمان عندما يفشل الاتصال المباشر خلف شبكات NAT الصارمة أو بيانات الجوال.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <h2 className="text-lg font-semibold text-white">خطوات تفعيل Metered Open Relay TURN</h2>
          <ol className="space-y-4 text-sm leading-relaxed text-[#CBD5E1]">
            <li className="border-b border-[#232B3A] pb-4">
              <p className="font-semibold text-white">01. إنشاء حساب مجاني على Metered</p>
              <p className="mt-1 text-[#94A3B8]">
                سجّل في موقع Metered وأنشئ تطبيق TURN مجاني من لوحة التحكم للحصول على اسم النطاق الخاص بك (مثل <span className="font-mono text-[#E2E8F0]" dir="ltr">myapp.metered.live</span>) ومفتاح الـ API السري.
              </p>
            </li>
            <li className="border-b border-[#232B3A] pb-4">
              <p className="font-semibold text-white">02. إضافة المتغيرات في إعدادات الخادم (Secrets)</p>
              <p className="mt-1 text-[#94A3B8]">
                تُحفظ مفاتيح Metered حصرياً على الخادم ولا تُرسل للمتصفح؛ يقوم المسار <span className="font-mono text-[#E2E8F0]" dir="ltr">/api/ice-servers</span> بجلب بيانات اعتماد TURN مؤقتة تلقائياً.
              </p>
            </li>
            <li>
              <p className="font-semibold text-white">03. التحقق عبر تبويب «اختبار الشبكة»</p>
              <p className="mt-1 text-[#94A3B8]">
                بعد إعادة تشغيل الخادم، افتح تبويب اختبار الشبكة وشغّل الفحص لتتأكد من ظهور مسار <span className="font-mono text-[#E2E8F0]" dir="ltr">relay</span> بجانب <span className="font-mono text-[#E2E8F0]" dir="ltr">srflx</span>.
              </p>
            </li>
          </ol>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">متغيرات البيئة المطلوبة (على الخادم فقط)</h2>
            <button
              type="button"
              onClick={copyEnv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#334155] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E293B] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                  تم النسخ
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  نسخ
                </>
              )}
            </button>
          </div>
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-xl border border-[#232B3A] bg-[#07090D] p-4 font-mono text-xs leading-6 text-[#CBD5E1]"
          >
            {ENV_SNIPPET}
          </pre>
          <p className="text-xs leading-relaxed text-[#94A3B8]">
            إذا لم تُضف هذه المتغيرات، يستمر التطبيق بالعمل فوراً باستخدام خوادم Google STUN المجانية وخادم الإشارات المدمج.
          </p>
        </div>
      </div>

      <div className="space-y-4 border-t border-[#232B3A] pt-8">
        <h2 className="text-lg font-semibold text-white">كيف يسير الاتصال بين الجهازين؟</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#232B3A] bg-[#131822] p-5 space-y-2">
            <p className="font-mono text-xs text-[#94A3B8]">01</p>
            <h3 className="text-base font-semibold text-white">التعريف المتبادل</h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              يتبادل المرسل والمشاهد رموز الربط عبر خادم الإشارات المدمج باستخدام رمز الغرفة ذي الست خانات.
            </p>
          </div>
          <div className="rounded-xl border border-[#232B3A] bg-[#131822] p-5 space-y-2">
            <p className="font-mono text-xs text-[#94A3B8]">02</p>
            <h3 className="text-base font-semibold text-white">المحاولة المباشرة عبر STUN</h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              يحاول المتصفحان فتح مسار P2P مباشر بمساعدة Google STUN للحصول على أعلى جودة وأقل تأخير ممكن.
            </p>
          </div>
          <div className="rounded-xl border border-[#232B3A] bg-[#131822] p-5 space-y-2">
            <p className="font-mono text-xs text-[#94A3B8]">03</p>
            <h3 className="text-base font-semibold text-white">التحويل التلقائي لـ TURN</h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              عندما تمنع الشبكة الاتصال المباشر، يستخدم WebRTC وسيط Metered Open Relay تلقائياً لإبقاء البث مستقراً.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
