import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import type { AdBannerStyle, AdItem, AdPlacement, AdTheme, PublicAdsPayload } from '../types';

export type PublicAdItem = Omit<AdItem, 'clicks' | 'impressions'>;

function safeHttpUrl(raw?: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

const THEME_CLASSES: Record<
  AdTheme,
  {
    borderDashed: string;
    borderSolid: string;
    bgSoft: string;
    bgGradient: string;
    badge: string;
    icon: string;
    title: string;
    desc: string;
    button: string;
    dotActive: string;
  }
> = {
  gold: {
    borderDashed: 'border-dashed border-amber-500/55 dark:border-amber-400/45',
    borderSolid: 'border border-amber-500/45 dark:border-amber-400/40',
    bgSoft: 'bg-amber-50/75 dark:bg-[#1a150a]/90',
    bgGradient:
      'bg-gradient-to-l from-amber-50 via-yellow-50/60 to-white dark:from-[#221a08] dark:via-[#18130a] dark:to-[#111520]',
    badge:
      'border border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
    icon: 'text-amber-600 dark:text-amber-400',
    title: 'text-[#18181b] dark:text-[#fefce8]',
    desc: 'text-[#52525b] dark:text-[#d6cfc0]',
    button:
      'border border-amber-600/50 dark:border-amber-400/55 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15',
    dotActive: 'bg-amber-500',
  },
  indigo: {
    borderDashed: 'border-dashed border-[#4353e5]/50 dark:border-[#818cf8]/50',
    borderSolid: 'border border-[#4353e5]/40 dark:border-[#818cf8]/40',
    bgSoft: 'bg-[#eef1ff]/75 dark:bg-[#12172b]/90',
    bgGradient:
      'bg-gradient-to-l from-[#eef1ff] via-[#f5f7fc] to-white dark:from-[#161e3a] dark:via-[#111829] dark:to-[#0f1422]',
    badge:
      'border border-[#4353e5]/35 bg-[#4353e5]/12 text-[#3340b8] dark:text-[#a5b4fc]',
    icon: 'text-[#4353e5] dark:text-[#818cf8]',
    title: 'text-[#111827] dark:text-[#eef2ff]',
    desc: 'text-[#475569] dark:text-[#a8b3cc]',
    button:
      'border border-[#4353e5]/45 dark:border-[#818cf8]/50 text-[#3340b8] dark:text-[#c7d2fe] hover:bg-[#4353e5]/12',
    dotActive: 'bg-[#4353e5] dark:bg-[#818cf8]',
  },
  teal: {
    borderDashed: 'border-dashed border-[#0f8b76]/55 dark:border-[#2dd4bf]/45',
    borderSolid: 'border border-[#0f8b76]/45 dark:border-[#2dd4bf]/35',
    bgSoft: 'bg-emerald-50/75 dark:bg-[#0d1c1a]/90',
    bgGradient:
      'bg-gradient-to-l from-teal-50 via-emerald-50/50 to-white dark:from-[#0f2622] dark:via-[#0d1a19] dark:to-[#0f1622]',
    badge:
      'border border-[#0f8b76]/40 bg-[#0f8b76]/12 text-[#0b6959] dark:text-[#5eead4]',
    icon: 'text-[#0f8b76] dark:text-[#2dd4bf]',
    title: 'text-[#0f172a] dark:text-[#ecfdf5]',
    desc: 'text-[#475569] dark:text-[#9fc5be]',
    button:
      'border border-[#0f8b76]/50 dark:border-[#2dd4bf]/50 text-[#0b6959] dark:text-[#5eead4] hover:bg-[#0f8b76]/12',
    dotActive: 'bg-[#0f8b76] dark:bg-[#2dd4bf]',
  },
  rose: {
    borderDashed: 'border-dashed border-rose-500/50 dark:border-rose-400/45',
    borderSolid: 'border border-rose-500/40 dark:border-rose-400/35',
    bgSoft: 'bg-rose-50/75 dark:bg-[#1f1016]/90',
    bgGradient:
      'bg-gradient-to-l from-rose-50 via-pink-50/50 to-white dark:from-[#29131c] dark:via-[#1b1118] dark:to-[#111520]',
    badge:
      'border border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    icon: 'text-rose-600 dark:text-rose-400',
    title: 'text-[#18181b] dark:text-[#fff1f2]',
    desc: 'text-[#52525b] dark:text-[#d6bec5]',
    button:
      'border border-rose-500/45 dark:border-rose-400/50 text-rose-700 dark:text-rose-300 hover:bg-rose-500/12',
    dotActive: 'bg-rose-500',
  },
  violet: {
    borderDashed: 'border-dashed border-violet-500/50 dark:border-violet-400/45',
    borderSolid: 'border border-violet-500/40 dark:border-violet-400/35',
    bgSoft: 'bg-violet-50/75 dark:bg-[#171226]/90',
    bgGradient:
      'bg-gradient-to-l from-violet-50 via-purple-50/50 to-white dark:from-[#211738] dark:via-[#151224] dark:to-[#101421]',
    badge:
      'border border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    icon: 'text-violet-600 dark:text-violet-400',
    title: 'text-[#18181b] dark:text-[#f5f3ff]',
    desc: 'text-[#52525b] dark:text-[#c7bfd6]',
    button:
      'border border-violet-500/45 dark:border-violet-400/50 text-violet-700 dark:text-violet-300 hover:bg-violet-500/12',
    dotActive: 'bg-violet-500',
  },
  slate: {
    borderDashed: 'border-dashed border-[#94a3b8]/70 dark:border-[#3b4a66]',
    borderSolid: 'border border-[#dde3ee] dark:border-[#1e2a42]',
    bgSoft: 'bg-white/90 dark:bg-[#111829]/90',
    bgGradient:
      'bg-gradient-to-l from-[#f1f5f9] via-white to-[#f8fafc] dark:from-[#161f33] dark:via-[#111829] dark:to-[#0d1322]',
    badge:
      'border border-[#cbd5e1] dark:border-[#334155] bg-[#f1f5f9] dark:bg-[#1e293b] text-[#334155] dark:text-[#cbd5e1]',
    icon: 'text-[#475569] dark:text-[#94a3b8]',
    title: 'text-[#0f172a] dark:text-[#f1f5f9]',
    desc: 'text-[#475569] dark:text-[#9aa7c2]',
    button:
      'border border-[#94a3b8]/60 dark:border-[#475569] text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#e2e8f0]/60 dark:hover:bg-[#1e293b]',
    dotActive: 'bg-[#475569] dark:bg-[#94a3b8]',
  },
};

function getSurfaceClasses(theme: AdTheme, style: AdBannerStyle): string {
  const t = THEME_CLASSES[theme] || THEME_CLASSES.gold;
  const border = style === 'dashed' ? t.borderDashed : t.borderSolid;
  const bg = style === 'gradient' ? t.bgGradient : t.bgSoft;
  return `${border} ${bg}`;
}

export function AdBannerCard({
  ad,
  compact = false,
  onDismiss,
  onCtaClick,
  preview = false,
}: {
  ad: PublicAdItem;
  compact?: boolean;
  onDismiss?: () => void;
  onCtaClick?: () => void;
  preview?: boolean;
}) {
  const t = THEME_CLASSES[ad.theme] || THEME_CLASSES.gold;
  const surface = getSurfaceClasses(ad.theme, ad.style);
  const safeUrl = safeHttpUrl(ad.ctaUrl);
  const safeImg = safeHttpUrl(ad.imageUrl);

  const ctaContent = ad.ctaText ? (
    <>
      <span>{ad.ctaText}</span>
      {safeUrl && <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
    </>
  ) : null;

  if (compact) {
    return (
      <div
        className={`relative rounded-xl px-3.5 py-2 ${surface} flex items-center justify-between gap-3 transition-colors`}
        role="region"
        aria-label={ad.badgeText || 'إعلان'}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {ad.badgeText && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${t.badge}`}
            >
              {ad.badgeText}
            </span>
          )}
          {safeImg ? (
            <img
              src={safeImg}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded object-cover shrink-0 border border-black/10 dark:border-white/10"
            />
          ) : (
            <Megaphone className={`w-3.5 h-3.5 shrink-0 ${t.icon}`} aria-hidden="true" />
          )}
          <p className={`text-xs font-bold truncate ${t.title}`}>
            {ad.title || ad.description}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {ctaContent &&
            (safeUrl && !preview ? (
              <a
                href={safeUrl}
                target={ad.openInNewTab ? '_blank' : undefined}
                rel={ad.openInNewTab ? 'noopener noreferrer nofollow sponsored' : 'sponsored'}
                onClick={onCtaClick}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${t.button}`}
              >
                {ctaContent}
              </a>
            ) : (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${t.button}`}
              >
                {ctaContent}
              </span>
            ))}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="إخفاء الإعلان"
              className="p-1 rounded-md text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl px-4 sm:px-6 py-4 sm:py-5 ${surface} flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all`}
      role="region"
      aria-label={ad.badgeText || 'مساحة إعلانية'}
    >
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="إخفاء الإعلان"
          className="absolute top-2.5 left-2.5 p-1 rounded-lg text-[#64748b] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        {safeImg && (
          <img
            src={safeImg}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0 border border-black/10 dark:border-white/10"
          />
        )}
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {ad.badgeText && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${t.badge}`}
              >
                {ad.badgeText}
              </span>
            )}
            <Megaphone className={`w-4 h-4 shrink-0 ${t.icon}`} aria-hidden="true" />
            {ad.title && (
              <h3 className={`text-sm sm:text-[15px] font-extrabold leading-snug ${t.title}`}>
                {ad.title}
              </h3>
            )}
          </div>
          {ad.description && (
            <p className={`text-xs sm:text-[13px] leading-relaxed ${t.desc}`}>
              {ad.description}
            </p>
          )}
        </div>
      </div>

      {ctaContent && (
        <div className="shrink-0 sm:pl-1">
          {safeUrl && !preview ? (
            <a
              href={safeUrl}
              target={ad.openInNewTab ? '_blank' : undefined}
              rel={ad.openInNewTab ? 'noopener noreferrer nofollow sponsored' : 'sponsored'}
              onClick={onCtaClick}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-colors whitespace-nowrap touch-manipulation ${t.button}`}
            >
              {ctaContent}
            </a>
          ) : (
            <span
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold whitespace-nowrap opacity-90 ${t.button}`}
            >
              {ctaContent}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdBanner({
  adsData,
  placement,
  className = '',
}: {
  adsData: PublicAdsPayload | null | undefined;
  placement: AdPlacement;
  className?: string;
}) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const trackedRef = useRef<Set<string>>(new Set());

  const items = useMemo(() => {
    if (!adsData || !adsData.masterEnabled || !Array.isArray(adsData.ads)) return [];
    return adsData.ads.filter(
      (a) => a.enabled && a.placements.includes(placement) && !dismissedIds.includes(a.id)
    );
  }, [adsData, placement, dismissedIds]);

  const rotateSec = adsData?.rotateSeconds ?? 0;

  useEffect(() => {
    setActiveIdx(0);
  }, [items.length]);

  useEffect(() => {
    if (items.length <= 1 || rotateSec <= 0) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % items.length);
    }, rotateSec * 1000);
    return () => window.clearInterval(id);
  }, [items.length, rotateSec]);

  const current = items[activeIdx % Math.max(1, items.length)] || null;

  useEffect(() => {
    if (!current) return;
    const key = `${placement}:${current.id}`;
    if (trackedRef.current.has(key)) return;
    trackedRef.current.add(key);
    fetch(`/api/ads/${encodeURIComponent(current.id)}/impression`, {
      method: 'POST',
      keepalive: true,
    }).catch(() => {});
  }, [current, placement]);

  if (!current) return null;

  const handleClick = () => {
    const url = `/api/ads/${encodeURIComponent(current.id)}/click`;
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(url);
        return;
      }
    } catch {}
    fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
  };

  const t = THEME_CLASSES[current.theme] || THEME_CLASSES.gold;

  return (
    <div className={`space-y-2 ${className}`}>
      <AdBannerCard
        ad={current}
        compact={placement === 'chatTop'}
        onCtaClick={handleClick}
        onDismiss={
          current.dismissible
            ? () => setDismissedIds((prev) => [...prev, current.id])
            : undefined
        }
      />
      {items.length > 1 && (
        <div className="flex items-center justify-center gap-1.5" aria-label="تبديل الإعلانات">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`عرض الإعلان ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIdx % items.length
                  ? `w-5 ${t.dotActive}`
                  : 'w-1.5 bg-[#cbd5e1] dark:bg-[#334155]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
