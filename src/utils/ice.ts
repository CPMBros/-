import type { GatheredCandidateInfo } from '../types';

export function parseIceCandidateLine(candidateStr: string): GatheredCandidateInfo | null {
  const trimmed = candidateStr.trim();
  if (!trimmed) return null;

  // Format: candidate:<foundation> <component> <protocol> <priority> <ip> <port> typ <type> ...
  const match = trimmed.match(
    /^(?:candidate:)?(\S+)\s+\d+\s+(\S+)\s+\d+\s+(\S+)\s+(\d+)\s+typ\s+(\S+)/i,
  );
  if (!match) return null;

  const [, foundation, protocolRaw, addressRaw, portRaw, typeRaw] = match;
  const typeNormalized = typeRaw.toLowerCase();
  const type: GatheredCandidateInfo['type'] =
    typeNormalized === 'host' ||
    typeNormalized === 'srflx' ||
    typeNormalized === 'prflx' ||
    typeNormalized === 'relay'
      ? typeNormalized
      : 'unknown';

  const port = Number.parseInt(portRaw, 10);
  return {
    id: `${foundation}-${type}-${protocolRaw.toLowerCase()}-${addressRaw}-${portRaw}`,
    type,
    protocol: protocolRaw.toUpperCase(),
    address: maskIfLocalMdns(addressRaw),
    port: Number.isFinite(port) ? port : null,
    raw: trimmed,
  };
}

function maskIfLocalMdns(address: string): string {
  if (address.endsWith('.local')) {
    return 'عنوان محلي (mDNS)';
  }
  return address;
}

export function describeCandidateType(
  type: GatheredCandidateInfo['type'],
): { label: string; detail: string } {
  switch (type) {
    case 'host':
      return {
        label: 'مباشر محلي (Host)',
        detail: 'اتصال على نفس الشبكة المحلية بأقل زمن تأخير.',
      };
    case 'srflx':
      return {
        label: 'STUN مباشر (Reflexive)',
        detail: 'تم اكتشاف العنوان العام عبر خادم STUN للربط بين شبكتين مختلفتين.',
      };
    case 'prflx':
      return {
        label: 'مباشر متفاوض عليه (Peer Reflexive)',
        detail: 'اتصال مباشر أُنشئ أثناء تبادل الحزم بين الجهازين.',
      };
    case 'relay':
      return {
        label: 'وسيط TURN (Open Relay)',
        detail: 'يمر الاتصال عبر خادم TURN لتجاوز الراوترات وجدران الحماية الصارمة.',
      };
    default:
      return {
        label: 'غير محدد',
        detail: 'لم يتم تحديد مسار الاتصال بعد.',
      };
  }
}

export function summarizeNetworkProbe(candidates: GatheredCandidateInfo[]): {
  hasHost: boolean;
  hasStun: boolean;
  hasTurn: boolean;
  verdictTitle: string;
  verdictBody: string;
  level: 'good' | 'partial' | 'limited';
} {
  const hasHost = candidates.some((c) => c.type === 'host');
  const hasStun = candidates.some((c) => c.type === 'srflx');
  const hasTurn = candidates.some((c) => c.type === 'relay');

  if (hasStun && hasTurn) {
    return {
      hasHost,
      hasStun,
      hasTurn,
      level: 'good',
      verdictTitle: 'جاهز لجميع الشبكات (STUN + TURN)',
      verdictBody:
        'نجح اختبار Google STUN ووسيط TURN معاً، ما يضمن عمل عكس الشاشة حتى خلف شبكات NAT الصارمة أو بيانات الجوال.',
    };
  }

  if (hasStun) {
    return {
      hasHost,
      hasStun,
      hasTurn,
      level: 'partial',
      verdictTitle: 'اتصال STUN متاح — بدون TURN احتياطي',
      verdictBody:
        'تم الوصول إلى خوادم STUN المجانية بنجاح. سيعمل الاتصال المباشر على أغلب الشبكات المنزلية، لكن قد يفشل خلف شبكات الشركات أو الجوال الصارمة ما لم يُفعّل Metered TURN.',
    };
  }

  return {
    hasHost,
    hasStun,
    hasTurn,
    level: 'limited',
    verdictTitle: 'وصول محلي فقط (Host)',
    verdictBody:
      'لم تُجمع عناوين STUN أو TURN خارجية في هذه الشبكة. قد يعمل الاتصال بين الأجهزة داخل نفس شبكة Wi-Fi فقط؛ يُنصح بإضافة بيانات Metered Open Relay.',
  };
}

export function computeBitrateKbps(
  prevBytes: number,
  nextBytes: number,
  elapsedMs: number,
): number {
  if (elapsedMs <= 0 || nextBytes < prevBytes) return 0;
  const bits = (nextBytes - prevBytes) * 8;
  return Math.round(bits / elapsedMs);
}

export function formatBitrate(kbps: number): string {
  if (!Number.isFinite(kbps) || kbps <= 0) return '—';
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(1)} Mbps`;
  return `${Math.round(kbps)} kbps`;
}

export function formatConnectionState(state: string): string {
  switch (state) {
    case 'connected':
      return 'متصل';
    case 'connecting':
      return 'جارٍ الربط';
    case 'disconnected':
      return 'انقطع مؤقتاً';
    case 'failed':
      return 'تعذّر الربط';
    case 'closed':
      return 'مغلق';
    default:
      return 'بانتظار الاتصال';
  }
}
