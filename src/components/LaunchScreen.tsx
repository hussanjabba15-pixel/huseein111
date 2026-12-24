import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ExternalLink,
  Moon,
  Rocket,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { LaunchPublicConfig, ThemeMode } from '../types';
import { submitCloudWaitlist } from '../lib/cloudStore';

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

function getCountdownParts(targetAt: number, now: number) {
  const diff = Math.max(0, targetAt - now);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  return { diff, days, hours, minutes, seconds, finished: diff <= 0 };
}

export default function LaunchScreen({
  config,
  theme,
  onToggleTheme,
  onSecretAdminTrigger,
  onOpenUpdates,
  onEnterPreviewDone,
  isPreview = false,
}: {
  config: LaunchPublicConfig;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSecretAdminTrigger?: () => void;
  onOpenUpdates?: () => void;
  onEnterPreviewDone?: () => void;
  isPreview?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [waitlistCount, setWaitlistCount] = useState(config.waitlistCount || 0);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setWaitlistCount(config.waitlistCount || 0);
  }, [config.waitlistCount]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = useMemo(() => getCountdownParts(config.targetAt, now), [config.targetAt, now]);

  const progressPct = useMemo(() => {
    const total = Math.max(1, config.targetAt - config.startedAt);
    const elapsed = Math.max(0, Math.min(total, now - config.startedAt));
    return Math.min(100, Math.max(4, Math.round((elapsed / total) * 100)));
  }, [config.startedAt, config.targetAt, now]);

  const targetFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-IQ', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(config.targetAt));
    } catch {
      return '';
    }
  }, [config.targetAt]);

  const handleLogoTap = () => {
    if (!onSecretAdminTrigger) return;
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onSecretAdminTrigger();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1800);
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !contact.trim()) return;
    const cleanContact = contact.trim().toLowerCase();
    const cleanNote = note.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanContact)) {
      setFeedback({
        ok: false,
        text: 'يرجى إدخال بريد إلكتروني صحيح (مثل: name@gmail.com) لنتمكن من إرسال تنبيه الافتتاح لك.',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/launch/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: cleanContact, note: cleanNote }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, text: data.message || 'تعذر التسجيل حالياً.' });
        return;
      }
      // Persist permanently to Cloud Firestore (best effort so email flow still succeeds)
      void submitCloudWaitlist(cleanContact, cleanNote).catch(() => {});
      setWaitlistCount(typeof data.waitlistCount === 'number' ? data.waitlistCount : waitlistCount + 1);
      setContact('');
      setNote('');
      setFeedback({
        ok: true,
        text: data.emailSent
          ? 'تم تسجيل بريدك وإرسال رسالة تأكيد حقيقية إلى صندوق الوارد!'
          : 'تم حفظ بريدك الإلكتروني بنجاح! ستصلك رسالة الافتتاح فور إطلاقه.',
      });
    } catch {
      setFeedback({ ok: false, text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSubmitting(false);
    }
  };

  const safeCta = safeHttpUrl(config.ctaUrl);

  return (
    <div className="relative min-h-screen overflow-hidden fadfad-canvas flex flex-col">
      {/* Ambient floating glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 sm:w-[440px] sm:h-[440px] rounded-full bg-[#4353e5]/20 dark:bg-[#6366f1]/25 blur-3xl animate-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 w-80 h-80 sm:w-[420px] sm:h-[420px] rounded-full bg-[#0f8b76]/18 dark:bg-[#2dd4bf]/18 blur-3xl animate-float-slower"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-96 h-48 rounded-full bg-violet-500/10 dark:bg-violet-500/15 blur-3xl animate-breathe"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleLogoTap}
          className="font-display text-2xl font-extrabold tracking-tight text-[#4353e5] dark:text-[#818cf8] select-none cursor-pointer"
        >
          فضفض
        </button>

        <div className="flex items-center gap-2">
          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 backdrop-blur text-xs font-bold text-[#1e293b] dark:text-[#e2e8f0] hover:border-[#4353e5] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4353e5] dark:text-[#818cf8]" />
              <span>التحديثات</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="تبديل المظهر"
            className="p-2 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 backdrop-blur cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#4353e5]" />
            )}
          </button>
          {isPreview && onEnterPreviewDone && (
            <button
              type="button"
              onClick={onEnterPreviewDone}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق المعاينة</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Centered Launch Hero */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-8 sm:py-12">
        <div className="w-full max-w-3xl text-center space-y-8 animate-fadeIn">
          {/* Status Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#4353e5]/30 dark:border-[#818cf8]/35 bg-white/80 dark:bg-[#111829]/85 backdrop-blur text-xs font-bold text-[#3340b8] dark:text-[#a5b4fc] shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0f8b76] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0f8b76] dark:bg-[#2dd4bf]" />
            </span>
            <span>{parts.finished ? 'حان وقت الانطلاق!' : config.badgeText || 'قريباً — الإطلاق الرسمي'}</span>
          </div>

          {/* Headline & Subtitle */}
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.2] text-[#0f172a] dark:text-[#f8fafc] [text-wrap:balance]">
              {parts.finished ? 'انطلق فضفض رسمياً الآن!' : config.title}
            </h1>
            {config.subtitle && (
              <p className="max-w-2xl mx-auto text-sm sm:text-base text-[#475569] dark:text-[#a8b3cc] leading-relaxed">
                {config.subtitle}
              </p>
            )}
          </div>

          {/* Live Countdown Tiles */}
          {!parts.finished ? (
            <div className="space-y-4">
              <div
                dir="ltr"
                className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-xl mx-auto"
                aria-label="العد التنازلي للافتتاح"
              >
                {[
                  { key: 'days', label: 'يوم', val: parts.days },
                  { key: 'hours', label: 'ساعة', val: parts.hours },
                  { key: 'minutes', label: 'دقيقة', val: parts.minutes },
                  { key: 'seconds', label: 'ثانية', val: parts.seconds, active: true },
                ].map((unit) => (
                  <div
                    key={unit.key}
                    className={`relative overflow-hidden rounded-2xl border p-3 sm:p-5 backdrop-blur-md transition-all ${
                      unit.active
                        ? 'border-[#4353e5]/55 dark:border-[#818cf8]/60 bg-gradient-to-b from-[#4353e5]/10 to-white/95 dark:from-[#4353e5]/25 dark:to-[#111829]/95 shadow-lg shadow-[#4353e5]/10'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white/85 dark:bg-[#111829]/85 shadow-sm'
                    }`}
                  >
                    <span
                      key={unit.active ? unit.val : `${unit.key}-${unit.val}`}
                      className={`block font-mono text-2xl sm:text-5xl font-extrabold tabular-nums ${
                        unit.active
                          ? 'text-[#4353e5] dark:text-[#a5b4fc] animate-digit-pop'
                          : 'text-[#0f172a] dark:text-[#f8fafc]'
                      }`}
                    >
                      {String(unit.val).padStart(2, '0')}
                    </span>
                    <span className="mt-1.5 block text-[11px] sm:text-xs font-bold text-[#64748b] dark:text-[#9aa7c2]">
                      {unit.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Animated Progress Bar */}
              <div className="max-w-xl mx-auto space-y-1.5">
                <div className="relative h-2 w-full rounded-full overflow-hidden bg-[#dde3ee]/80 dark:bg-[#1e2a42]">
                  <div
                    className="relative h-full rounded-full bg-gradient-to-l from-[#0f8b76] via-[#4353e5] to-violet-500 transition-all duration-700 overflow-hidden"
                    style={{ width: `${progressPct}%` }}
                  >
                    <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-bar" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748b] dark:text-[#9aa7c2]">
                  <span>نسبة الجاهزية: {progressPct}%</span>
                  {targetFormatted && <span>موعد الافتتاح: {targetFormatted}</span>}
                </div>
              </div>
            </div>
          ) : (
            <div className="inline-flex flex-col items-center gap-3 p-6 rounded-3xl border border-[#0f8b76]/40 bg-emerald-50/75 dark:bg-[#0d1f1c]/80 backdrop-blur">
              <Rocket className="w-10 h-10 text-[#0f8b76] dark:text-[#2dd4bf] animate-bounce" />
              <p className="text-sm font-bold text-[#0b6959] dark:text-[#5eead4]">
                وصلنا إلى لحظة الإطلاق! شكراً لانتظاركم جميعاً.
              </p>
              {onEnterPreviewDone && (
                <button
                  type="button"
                  onClick={onEnterPreviewDone}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f8b76] hover:bg-[#0c7462] text-white text-sm font-bold cursor-pointer"
                >
                  <span>الدخول إلى الموقع</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Optional External CTA */}
          {config.ctaText && safeCta && (
            <div>
              <a
                href={safeCta}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#4353e5]/45 bg-white/85 dark:bg-[#111829]/85 text-sm font-bold text-[#4353e5] dark:text-[#a5b4fc] hover:bg-[#4353e5]/10 transition-colors"
              >
                <span>{config.ctaText}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

          {/* Waitlist Card */}
          {config.waitlistEnabled && !parts.finished && (
            <form
              onSubmit={handleJoinWaitlist}
              className="max-w-lg mx-auto rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/85 dark:bg-[#111829]/85 backdrop-blur-md p-4 sm:p-5 space-y-3 shadow-sm text-right"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0f172a] dark:text-[#f8fafc]">
                  <Bell className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
                  <span>سجّل بريدك الإلكتروني لتصلك رسالة الافتتاح</span>
                </div>
                {waitlistCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#4353e5]/10 text-[#3340b8] dark:text-[#a5b4fc] text-[11px] font-mono font-bold">
                    {waitlistCount} منتظر
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  dir="ltr"
                  inputMode="email"
                  autoComplete="email"
                  required
                  maxLength={120}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="name@gmail.com"
                  aria-label="البريد الإلكتروني"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs sm:text-sm font-mono focus:outline-none focus:border-[#4353e5]"
                />
                <button
                  type="submit"
                  disabled={submitting || !contact.trim()}
                  className="h-10 px-5 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting ? 'جاري...' : 'نبّهني'}
                </button>
              </div>
              <input
                type="text"
                maxLength={160}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="اسمك أو ملاحظة للنسخة الجديدة (اختياري)"
                className="w-full h-9 px-3.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs focus:outline-none focus:border-[#4353e5]"
              />
              {feedback && (
                <p
                  className={`flex items-center gap-1.5 text-xs font-bold ${
                    feedback.ok
                      ? 'text-[#0f8b76] dark:text-[#5eead4]'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {feedback.ok && <Check className="w-3.5 h-3.5" />}
                  <span>{feedback.text}</span>
                </p>
              )}
            </form>
          )}

          {/* Feature Teaser Highlights */}
          {config.highlights && config.highlights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-right pt-2">
              {config.highlights.slice(0, 3).map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className="rounded-2xl border border-[#dde3ee]/90 dark:border-[#1e2a42] bg-white/75 dark:bg-[#111829]/70 backdrop-blur p-4 space-y-1.5"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#4353e5]/12 text-[#4353e5] dark:text-[#a5b4fc] font-mono text-[11px] font-bold">
                    0{idx + 1}
                  </span>
                  <p className="text-xs sm:text-[13px] font-bold text-[#1e293b] dark:text-[#e2e8f0] leading-relaxed">
                    {item}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
