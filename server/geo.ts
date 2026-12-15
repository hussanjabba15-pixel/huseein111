import type { IncomingMessage } from 'http';

export interface GeoInfo {
  allowed: boolean;
  countryCode: string;
  countryName: string;
  city: string;
  ipMasked: string;
  reason: 'IRAQ_IP' | 'LOCAL_DEV' | 'NON_IRAQ_IP' | 'EXPAT_PASS';
}

const ARABIC_COUNTRIES: Record<string, string> = {
  IQ: 'العراق',
  GB: 'المملكة المتحدة',
  US: 'الولايات المتحدة',
  DE: 'ألمانيا',
  SE: 'السويد',
  NL: 'هولندا',
  FR: 'فرنسا',
  TR: 'تركيا',
  AE: 'الإمارات',
  SA: 'السعودية',
  JO: 'الأردن',
  LB: 'لبنان',
  EG: 'مصر',
  QA: 'قطر',
  KW: 'الكويت',
  CA: 'كندا',
  AU: 'أستراليا',
  FI: 'فنلندا',
  NO: 'النرويج',
  DK: 'الدنمارك',
  AT: 'النمسا',
  BE: 'بلجيكا',
  CH: 'سويسرا',
  IT: 'إيطاليا',
  ES: 'إسبانيا',
  IR: 'إيران',
  SY: 'سوريا',
  OM: 'عُمان',
  BH: 'البحرين',
  MY: 'ماليزيا',
  RU: 'روسيا',
  PL: 'بولندا',
  IN: 'الهند',
  CN: 'الصين',
  JP: 'اليابان',
  KR: 'كوريا الجنوبية',
  BR: 'البرازيل',
};

interface CachedGeo {
  countryCode: string;
  countryName: string;
  city: string;
  expiresAt: number;
}

const geoCache = new Map<string, CachedGeo>();

export function extractClientIp(req: IncomingMessage): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return normalizeIp(cfIp.trim());
  }

  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = xff.split(',')[0]?.trim();
    if (first) return normalizeIp(first);
  } else if (Array.isArray(xff) && xff[0]) {
    const first = xff[0].split(',')[0]?.trim();
    if (first) return normalizeIp(first);
  }

  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return normalizeIp(realIp.trim());
  }

  return normalizeIp(req.socket?.remoteAddress || '127.0.0.1');
}

function normalizeIp(raw: string): string {
  let ip = raw.trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  return ip || '127.0.0.1';
}

export function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost' || ip === '0.0.0.0') {
    return true;
  }
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) {
    return true;
  }
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function maskIp(ip: string): string {
  if (!ip) return '*.*.*.*';
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}:*:*:*`;
    }
    return '::*';
  }
  const octets = ip.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.*.*`;
  }
  return ip;
}

async function lookupGeoIp(ip: string): Promise<{ countryCode: string; countryName: string; city: string }> {
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      countryCode: cached.countryCode,
      countryName: cached.countryName,
      city: cached.city,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2400);

  try {
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode,country,city`, {
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        countryCode?: string;
        country?: string;
        city?: string;
      };
      if (data.status === 'success' && data.countryCode) {
        const cc = data.countryCode.toUpperCase();
        const result = {
          countryCode: cc,
          countryName: ARABIC_COUNTRIES[cc] || data.country || cc,
          city: data.city || '',
        };
        geoCache.set(ip, { ...result, expiresAt: Date.now() + 15 * 60 * 1000 });
        return result;
      }
    }
  } catch {
    // Fallback below
  } finally {
    clearTimeout(timeout);
  }

  // Secondary fast fallback: ipwho.is
  const controller2 = new AbortController();
  const timeout2 = setTimeout(() => controller2.abort(), 2400);
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller2.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        country_code?: string;
        country?: string;
        city?: string;
      };
      if (data.success && data.country_code) {
        const cc = data.country_code.toUpperCase();
        const result = {
          countryCode: cc,
          countryName: ARABIC_COUNTRIES[cc] || data.country || cc,
          city: data.city || '',
        };
        geoCache.set(ip, { ...result, expiresAt: Date.now() + 15 * 60 * 1000 });
        return result;
      }
    }
  } catch {
    // Ignore
  } finally {
    clearTimeout(timeout2);
  }

  return {
    countryCode: 'IQ',
    countryName: 'العراق',
    city: '',
  };
}

export async function checkRequestGeo(
  req: IncomingMessage,
  hasValidExpatPass: boolean
): Promise<GeoInfo> {
  const ip = extractClientIp(req);
  const ipMasked = maskIp(ip);

  if (isPrivateOrLocalIp(ip)) {
    return {
      allowed: true,
      countryCode: 'IQ',
      countryName: 'العراق',
      city: 'بغداد',
      ipMasked,
      reason: 'LOCAL_DEV',
    };
  }

  if (hasValidExpatPass) {
    return {
      allowed: true,
      countryCode: 'IQ',
      countryName: 'تصريح مغترب',
      city: '',
      ipMasked,
      reason: 'EXPAT_PASS',
    };
  }

  const lookup = await lookupGeoIp(ip);
  const isIraq = lookup.countryCode === 'IQ';

  return {
    allowed: isIraq,
    countryCode: lookup.countryCode,
    countryName: lookup.countryName,
    city: lookup.city,
    ipMasked,
    reason: isIraq ? 'IRAQ_IP' : 'NON_IRAQ_IP',
  };
}
