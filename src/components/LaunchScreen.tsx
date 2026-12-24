import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  LockOpen,
  MessageCircle,
  Moon,
  Rocket,
  Search,
  Send,
  Share2,
  Sparkles,
  Sun,
  Ticket,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  LaunchAccentTheme,
  LaunchAccessSession,
  LaunchPublicConfig,
  LaunchReadinessItem,
  ThemeMode,
} from '../types';
import { submitCloudWaitlist } from '../lib/cloudStore';
import {
  getLaunchPass,
  getStoredLaunchTicket,
  saveLaunchPass,
  saveStoredLaunchTicket,
  type StoredLaunchTicket,
} from '../lib/storage';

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

export function computeMilestoneReadiness(items: LaunchReadinessItem[]): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const total = items.reduce((acc, item) => {
    const p =
      typeof item.percent === 'number' && Number.isFinite(item.percent)
        ? Math.min(100, Math.max(0, item.percent))
        : item.status === 'done'
        ? 100
        : item.status === 'active'
        ? 50
        : 0;
    return acc + p;
  }, 0);
  return Math.min(100, Math.max(0, Math.round(total / items.length)));
}

const THEME_STYLES: Record<
  LaunchAccentTheme,
  {
    orbA: string;
    orbB: string;
    brand: string;
    badge: string;
    dot: string;
    activeTile: string;
    activeDigit: string;
    bar: string;
    btnPrimary: string;
    iconAccent: string;
    numChip: string;
    ticketBorder: string;
  }
> = {
  indigo: {
    orbA: 'bg-[#4353e5]/20 dark:bg-[#6366f1]/25',
    orbB: 'bg-[#0f8b76]/18 dark:bg-[#2dd4bf]/18',
    brand: 'text-[#4353e5] dark:text-[#818cf8]',
    badge: 'border-[#4353e5]/30 dark:border-[#818cf8]/35 text-[#3340b8] dark:text-[#a5b4fc]',
    dot: 'bg-[#0f8b76] dark:bg-[#2dd4bf]',
    activeTile:
      'border-[#4353e5]/55 dark:border-[#818cf8]/60 bg-gradient-to-b from-[#4353e5]/10 to-white/95 dark:from-[#4353e5]/25 dark:to-[#111829]/95 shadow-lg shadow-[#4353e5]/10',
    activeDigit: 'text-[#4353e5] dark:text-[#a5b4fc]',
    bar: 'from-[#0f8b76] via-[#4353e5] to-violet-500',
    btnPrimary: 'bg-[#4353e5] hover:bg-[#3340b8] text-white',
    iconAccent: 'text-[#4353e5] dark:text-[#818cf8]',
    numChip: 'bg-[#4353e5]/12 text-[#4353e5] dark:text-[#a5b4fc]',
    ticketBorder: 'border-[#4353e5]/40 dark:border-[#818cf8]/45 bg-[#eef1ff]/75 dark:bg-[#141c38]/80',
  },
  emerald: {
    orbA: 'bg-emerald-500/20 dark:bg-emerald-500/25',
    orbB: 'bg-teal-500/18 dark:bg-teal-400/18',
    brand: 'text-emerald-700 dark:text-emerald-400',
    badge: 'border-emerald-500/35 text-emerald-800 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    activeTile:
      'border-emerald-500/55 bg-gradient-to-b from-emerald-500/10 to-white/95 dark:from-emerald-500/25 dark:to-[#111829]/95 shadow-lg shadow-emerald-500/10',
    activeDigit: 'text-emerald-600 dark:text-emerald-300',
    bar: 'from-teal-500 via-emerald-500 to-lime-500',
    btnPrimary: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    iconAccent: 'text-emerald-600 dark:text-emerald-400',
    numChip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    ticketBorder: 'border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-950/35',
  },
  amber: {
    orbA: 'bg-amber-500/20 dark:bg-amber-500/25',
    orbB: 'bg-orange-500/15 dark:bg-orange-400/18',
    brand: 'text-amber-700 dark:text-amber-400',
    badge: 'border-amber-500/40 text-amber-800 dark:text-amber-300',
    dot: 'bg-amber-500 dark:bg-amber-400',
    activeTile:
      'border-amber-500/55 bg-gradient-to-b from-amber-500/12 to-white/95 dark:from-amber-500/25 dark:to-[#111829]/95 shadow-lg shadow-amber-500/10',
    activeDigit: 'text-amber-600 dark:text-amber-300',
    bar: 'from-orange-500 via-amber-500 to-yellow-400',
    btnPrimary: 'bg-amber-600 hover:bg-amber-700 text-white',
    iconAccent: 'text-amber-600 dark:text-amber-400',
    numChip: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    ticketBorder: 'border-amber-500/45 bg-amber-50/75 dark:bg-amber-950/35',
  },
  sky: {
    orbA: 'bg-sky-500/20 dark:bg-sky-500/25',
    orbB: 'bg-cyan-500/18 dark:bg-cyan-400/18',
    brand: 'text-sky-700 dark:text-sky-400',
    badge: 'border-sky-500/35 text-sky-800 dark:text-sky-300',
    dot: 'bg-sky-500 dark:bg-sky-400',
    activeTile:
      'border-sky-500/55 bg-gradient-to-b from-sky-500/12 to-white/95 dark:from-sky-500/25 dark:to-[#111829]/95 shadow-lg shadow-sky-500/10',
    activeDigit: 'text-sky-600 dark:text-sky-300',
    bar: 'from-cyan-500 via-sky-500 to-blue-600',
    btnPrimary: 'bg-sky-600 hover:bg-sky-700 text-white',
    iconAccent: 'text-sky-600 dark:text-sky-400',
    numChip: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
    ticketBorder: 'border-sky-500/40 bg-sky-50/75 dark:bg-sky-950/35',
  },
  rose: {
    orbA: 'bg-rose-500/20 dark:bg-rose-500/25',
    orbB: 'bg-fuchsia-500/15 dark:bg-fuchsia-400/18',
    brand: 'text-rose-700 dark:text-rose-400',
    badge: 'border-rose-500/35 text-rose-800 dark:text-rose-300',
    dot: 'bg-rose-500 dark:bg-rose-400',
    activeTile:
      'border-rose-500/55 bg-gradient-to-b from-rose-500/12 to-white/95 dark:from-rose-500/25 dark:to-[#111829]/95 shadow-lg shadow-rose-500/10',
    activeDigit: 'text-rose-600 dark:text-rose-300',
    bar: 'from-pink-500 via-rose-500 to-orange-500',
    btnPrimary: 'bg-rose-600 hover:bg-rose-700 text-white',
    iconAccent: 'text-rose-600 dark:text-rose-400',
    numChip: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    ticketBorder: 'border-rose-500/40 bg-rose-50/75 dark:bg-rose-950/35',
  },
};

export default function LaunchScreen({
  config,
  theme,
  onToggleTheme,
  onSecretAdminTrigger,
  onOpenUpdates,
  onEnterPreviewDone,
  onAccessUnlocked,
  userShortCode,
  isPreview = false,
}: {
  config: LaunchPublicConfig;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSecretAdminTrigger?: () => void;
  onOpenUpdates?: () => void;
  onEnterPreviewDone?: () => void;
  onAccessUnlocked?: (session: LaunchAccessSession) => void;
  userShortCode?: string | null;
  isPreview?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [friendCodeInput, setFriendCodeInput] = useState(() =>
    (userShortCode || '').replace(/^#/, '').toUpperCase()
  );
  const [referredByInput, setReferredByInput] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      return ref ? ref.replace(/^#/, '').trim().toUpperCase().slice(0, 24) : '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [waitlistCount, setWaitlistCount] = useState(config.waitlistCount || 0);
  const [ticket, setTicket] = useState<StoredLaunchTicket | null>(() => getStoredLaunchTicket());
  const [ticketUnlocked, setTicketUnlocked] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedFriend, setCopiedFriend] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const codesOn = config.codesSystemEnabled !== false;
  const earlyAccessOn = codesOn && config.earlyAccessEnabled !== false;
  const allowFriendUnlock = config.allowPersonalCodeUnlock !== false;

  useEffect(() => {
    if (userShortCode && !friendCodeInput) {
      setFriendCodeInput(userShortCode.replace(/^#/, '').toUpperCase());
    }
  }, [userShortCode, friendCodeInput]);

  // Code lookup
  const [showLookup, setShowLookup] = useState(false);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Early-access unlock box
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [showAccessBox, setShowAccessBox] = useState(false);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const palette = THEME_STYLES[config.accentTheme || 'indigo'] || THEME_STYLES.indigo;

  useEffect(() => {
    setWaitlistCount(config.waitlistCount || 0);
  }, [config.waitlistCount]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = useMemo(() => getCountdownParts(config.targetAt, now), [config.targetAt, now]);

  const progressPct = useMemo(() => {
    if (config.readinessMode === 'manual') {
      return Math.min(100, Math.max(0, Math.round(config.readinessPercent ?? 0)));
    }
    if (config.readinessMode === 'milestones' && config.readinessItems?.length > 0) {
      return computeMilestoneReadiness(config.readinessItems);
    }
    const total = Math.max(1, config.targetAt - config.startedAt);
    const elapsed = Math.max(0, Math.min(total, now - config.startedAt));
    return Math.min(100, Math.max(4, Math.round((elapsed / total) * 100)));
  }, [
    config.readinessItems,
    config.readinessMode,
    config.readinessPercent,
    config.startedAt,
    config.targetAt,
    now,
  ]);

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

  const handleRedeemCode = async (rawOverride?: string) => {
    const code = (rawOverride ?? accessCodeInput).trim().toUpperCase();
    if (!code || redeeming) return;
    if (isPreview) {
      setAccessError('أنت الآن في وضع المعاينة — جرّب الكود من خارج لوحة الإدارة.');
      return;
    }
    setRedeeming(true);
    setAccessError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const existingPass = getLaunchPass();
      if (existingPass) headers['x-launch-pass'] = existingPass;
      const res = await fetch('/api/launch/redeem-code', {
        method: 'POST',
        headers,
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        setAccessError(
          data.message ||
            config.accessDeniedMessage ||
            'هذا الكود غير صحيح أو موقوف أو استُخدم الحد الأقصى.'
        );
        return;
      }
      saveLaunchPass(data.token);
      onAccessUnlocked?.({
        code: data.code || code,
        label: data.label || '',
        welcomeMessage: data.welcomeMessage || config.vipWelcomeMessage || '',
      });
    } catch {
      setAccessError('تعذر الاتصال بالخادم للتحقق من الكود.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !contact.trim()) return;
    const cleanContact = contact.trim().toLowerCase();
    const cleanNote = note.trim();
    const cleanFriendCode = friendCodeInput.replace(/^#/, '').trim().toUpperCase().slice(0, 16);
    const cleanRef = referredByInput.replace(/^#/, '').trim().toUpperCase().slice(0, 24);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanContact)) {
      setFeedback({
        ok: false,
        text: 'يرجى إدخال بريد إلكتروني صحيح (مثل: name@gmail.com) حتى نصلك لحظة الافتتاح.',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/launch/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact: cleanContact,
          note: cleanNote,
          friendCode: codesOn ? cleanFriendCode : '',
          referredByCode: codesOn ? cleanRef : '',
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, text: data.message || 'تعذر التسجيل حالياً.' });
        return;
      }
      const savedFriend =
        typeof data.friendCode === 'string' && data.friendCode.trim()
          ? data.friendCode.replace(/^#/, '').toUpperCase()
          : cleanFriendCode;
      const nextTicket: StoredLaunchTicket | null = data.code
        ? {
            code: String(data.code).toUpperCase(),
            contact: cleanContact,
            position: typeof data.position === 'number' && data.position > 0 ? data.position : 1,
            note: cleanNote,
            ...(savedFriend ? { friendCode: savedFriend } : {}),
            ...(cleanRef ? { referredByCode: cleanRef } : {}),
          }
        : null;
      if (nextTicket) {
        setTicket(nextTicket);
        setTicketUnlocked(Boolean(data.unlocked));
        saveStoredLaunchTicket(nextTicket);
      }
      if (!data.alreadyRegistered) {
        void submitCloudWaitlist(cleanContact, cleanNote, nextTicket?.code, nextTicket?.position, {
          friendCode: savedFriend || undefined,
          referredByCode: cleanRef || undefined,
          welcomeEmailSent: Boolean(data.emailSent),
          welcomeEmailError: typeof data.emailError === 'string' ? data.emailError : undefined,
        }).catch(() => {});
      }
      setWaitlistCount(typeof data.waitlistCount === 'number' ? data.waitlistCount : waitlistCount + 1);
      setContact('');
      setNote('');
      setFeedback({
        ok: true,
        text: data.alreadyRegistered
          ? data.message || 'أنت مسجّل بالفعل — سنراسلك عند افتتاح فضفض!'
          : data.emailSent
          ? 'تم تسجيلك بنجاح! وصلتك رسالة تأكيد على بريدك، وعند افتتاح فضفض سيتم إرسال رسالة لك فوراً.'
          : 'تم تسجيلك بنجاح في قائمة الانتظار! عند افتتاح فضفض سيتم إرسال رسالة لك على بريدك.',
      });
    } catch {
      setFeedback({ ok: false, text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) || lookingUp) {
      setLookupMsg({ ok: false, text: 'أدخل بريداً إلكترونياً صالحاً مثل name@gmail.com.' });
      return;
    }
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const res = await fetch('/api/launch/lookup-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.code) {
        setLookupMsg({ ok: false, text: data.message || 'لم نعثر على كود لهذا البريد.' });
        return;
      }
      const nextTicket: StoredLaunchTicket = {
        code: String(data.code).toUpperCase(),
        contact: clean,
        position: typeof data.position === 'number' && data.position > 0 ? data.position : 1,
        ...(typeof data.friendCode === 'string' && data.friendCode
          ? { friendCode: String(data.friendCode).replace(/^#/, '').toUpperCase() }
          : {}),
        ...(typeof data.referralsCount === 'number' ? { referralsCount: data.referralsCount } : {}),
      };
      setTicket(nextTicket);
      setTicketUnlocked(Boolean(data.unlocked));
      saveStoredLaunchTicket(nextTicket);
      setLookupMsg({
        ok: true,
        text: data.unlocked
          ? `تم العثور على كودك (${nextTicket.code}) وهو مفعّل الآن! اضغط الدخول.`
          : `تم استرجاع كودك الخاص: ${nextTicket.code} (رقمك #${nextTicket.position}).`,
      });
      setShowLookup(false);
      setLookupEmail('');
    } catch {
      setLookupMsg({ ok: false, text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLookingUp(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const handleCopyFriendCode = async (fc: string) => {
    try {
      await navigator.clipboard.writeText(`#${fc}`);
      setCopiedFriend(true);
      window.setTimeout(() => setCopiedFriend(false), 1800);
    } catch {}
  };

  const handleCopyShareLink = async () => {
    try {
      const refCode = ticket?.friendCode || ticket?.code || '';
      const base = typeof window !== 'undefined' ? window.location.origin : '';
      const url = refCode ? `${base}/?ref=${encodeURIComponent(refCode)}` : base;
      const line = ticket?.friendCode
        ? `فضفض يستعد للانطلاق قريباً! سجّل عبر كودي الشخصي #${ticket.friendCode} وأضفني لما يفتح الموقع:`
        : 'فضفض يستعد للانطلاق قريباً! سجّل بريدك واحصل على كودك الخاص:';
      await navigator.clipboard.writeText(`${line}\n${url}`);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {}
  };

  const safeCta = safeHttpUrl(config.ctaUrl);
  const socialItems = [
    { key: 'telegram', label: 'تيليجرام', url: safeHttpUrl(config.socials?.telegram), icon: Send },
    { key: 'whatsapp', label: 'واتساب', url: safeHttpUrl(config.socials?.whatsapp), icon: MessageCircle },
    { key: 'instagram', label: 'إنستغرام', url: safeHttpUrl(config.socials?.instagram), icon: Sparkles },
    { key: 'x', label: 'X', url: safeHttpUrl(config.socials?.x), icon: ExternalLink },
    { key: 'tiktok', label: 'تيك توك', url: safeHttpUrl(config.socials?.tiktok), icon: ExternalLink },
  ].filter((s) => Boolean(s.url));

  const milestones = Array.isArray(config.readinessItems) ? config.readinessItems : [];

  return (
    <div className="relative min-h-screen overflow-hidden fadfad-canvas flex flex-col">
      {/* Ambient floating glow orbs */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 -right-24 w-80 h-80 sm:w-[440px] sm:h-[440px] rounded-full ${palette.orbA} blur-3xl animate-float-slow`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-28 -left-24 w-80 h-80 sm:w-[420px] sm:h-[420px] rounded-full ${palette.orbB} blur-3xl animate-float-slower`}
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
          className={`font-display text-2xl font-extrabold tracking-tight ${palette.brand} select-none cursor-pointer`}
        >
          فضفض
        </button>

        <div className="flex items-center gap-2">
          {earlyAccessOn && (
            <button
              type="button"
              onClick={() => setShowAccessBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 backdrop-blur text-xs font-bold text-[#1e293b] dark:text-[#e2e8f0] hover:border-current transition-colors cursor-pointer"
            >
              <KeyRound className={`w-3.5 h-3.5 ${palette.iconAccent}`} />
              <span>كود خاص</span>
            </button>
          )}
          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 backdrop-blur text-xs font-bold text-[#1e293b] dark:text-[#e2e8f0] transition-colors cursor-pointer"
            >
              <Sparkles className={`w-3.5 h-3.5 ${palette.iconAccent}`} />
              <span className="hidden sm:inline">التحديثات</span>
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
              <Moon className={`w-4 h-4 ${palette.iconAccent}`} />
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

      {/* Optional Announcement Ticker */}
      {config.tickerText && (
        <div className="relative z-10 max-w-2xl mx-auto px-5 w-full mt-1">
          <div
            className={`rounded-xl border px-4 py-2 text-center text-xs font-bold bg-white/80 dark:bg-[#111829]/85 backdrop-blur ${palette.badge}`}
          >
            {config.tickerText}
          </div>
        </div>
      )}

      {/* Main Centered Launch Hero */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-7 sm:py-10">
        <div className="w-full max-w-3xl text-center space-y-7 animate-fadeIn">
          {/* Status Badge */}
          <div
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border bg-white/80 dark:bg-[#111829]/85 backdrop-blur text-xs font-bold shadow-sm ${palette.badge}`}
          >
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${palette.dot}`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${palette.dot}`} />
            </span>
            <span>{parts.finished ? 'حان وقت الانطلاق!' : config.badgeText || 'قريباً — الإطلاق الرسمي'}</span>
          </div>

          {/* Headline & Subtitle */}
          <div className="space-y-3.5">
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
                        ? palette.activeTile
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white/85 dark:bg-[#111829]/85 shadow-sm'
                    }`}
                  >
                    <span
                      key={unit.active ? unit.val : `${unit.key}-${unit.val}`}
                      className={`block font-mono text-2xl sm:text-5xl font-extrabold tabular-nums ${
                        unit.active
                          ? `${palette.activeDigit} animate-digit-pop`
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

              {/* Readiness Bar */}
              {config.showReadinessBar !== false && (
                <div className="max-w-xl mx-auto space-y-1.5">
                  <div className="relative h-2.5 w-full rounded-full overflow-hidden bg-[#dde3ee]/80 dark:bg-[#1e2a42]">
                    <div
                      className={`relative h-full rounded-full bg-gradient-to-l ${palette.bar} transition-all duration-700 overflow-hidden`}
                      style={{ width: `${progressPct}%` }}
                    >
                      <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-bar" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#64748b] dark:text-[#9aa7c2]">
                    <span>
                      {config.readinessLabel || 'نسبة الجاهزية'}:{' '}
                      <strong className="font-mono text-[#0f172a] dark:text-[#f8fafc]">
                        {progressPct}%
                      </strong>
                    </span>
                    {targetFormatted && <span>موعد الافتتاح: {targetFormatted}</span>}
                  </div>
                </div>
              )}

              {/* Readiness Milestones Checklist */}
              {config.showMilestones && milestones.length > 0 && (
                <div className="max-w-xl mx-auto rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 backdrop-blur-md p-4 text-right space-y-2.5">
                  <p className="text-xs font-extrabold text-[#0f172a] dark:text-[#f8fafc] flex items-center justify-between">
                    <span>مراحل التجهيز نحو الإطلاق</span>
                    <span className="font-mono text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
                      {milestones.filter((m) => m.status === 'done').length} / {milestones.length} مكتمل
                    </span>
                  </p>
                  <div className="space-y-2">
                    {milestones.map((m) => {
                      const pct = Math.min(100, Math.max(0, Math.round(m.percent ?? 0)));
                      return (
                        <div key={m.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 font-bold text-[#1e293b] dark:text-[#e2e8f0]">
                              {m.status === 'done' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : m.status === 'active' ? (
                                <Clock className={`w-4 h-4 shrink-0 animate-pulse ${palette.iconAccent}`} />
                              ) : (
                                <Circle className="w-4 h-4 text-[#94a3b8] shrink-0" />
                              )}
                              <span className={m.status === 'done' ? 'opacity-85' : ''}>{m.label}</span>
                            </span>
                            <span className="font-mono text-[11px] font-bold text-[#64748b] dark:text-[#9aa7c2]">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#e2e8f0]/80 dark:bg-[#1e2a42] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                m.status === 'done'
                                  ? 'bg-emerald-500'
                                  : `bg-gradient-to-l ${palette.bar}`
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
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

          {/* Early Access Code Unlock Card */}
          {earlyAccessOn && showAccessBox && (
            <div className="max-w-lg mx-auto rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/90 dark:bg-[#111829]/90 backdrop-blur-md p-4 sm:p-5 text-right space-y-3 shadow-md animate-fadeIn">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0f172a] dark:text-[#f8fafc]">
                  <LockOpen className={`w-4 h-4 ${palette.iconAccent}`} />
                  <span>{config.earlyAccessTitle || 'عندك كود دخول خاص؟'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAccessBox(false)}
                  aria-label="إغلاق"
                  className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {config.earlyAccessHint && (
                <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
                  {config.earlyAccessHint}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  maxLength={24}
                  value={accessCodeInput}
                  onChange={(e) => setAccessCodeInput(e.target.value.toUpperCase())}
                  placeholder={allowFriendUnlock ? 'FDFD-XXXX أو #4821' : 'FDFD-XXXX'}
                  aria-label="كود الدخول الخاص"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-sm font-mono font-bold tracking-wider uppercase focus:outline-none"
                />
                <button
                  type="button"
                  disabled={redeeming || !accessCodeInput.trim()}
                  onClick={() => handleRedeemCode()}
                  className={`h-10 px-5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap ${palette.btnPrimary}`}
                >
                  {redeeming ? 'جاري التحقق...' : 'فتح الموقع'}
                </button>
              </div>
              {allowFriendUnlock && (
                <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
                  يمكنك التفعيل بكود التذكرة أو بكودك الشخصي للصداقة في فضفض إذا فعّلته الإدارة.
                </p>
              )}
              {accessError && (
                <p className="text-xs font-bold text-red-600 dark:text-red-400" role="alert">
                  {accessError}
                </p>
              )}
            </div>
          )}

          {/* Personal Ticket Card (shown when code system is enabled after registration or lookup) */}
          {codesOn && ticket && (
            <div
              className={`max-w-lg mx-auto rounded-2xl border p-4 sm:p-5 text-right space-y-3 shadow-sm ${palette.ticketBorder}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0f172a] dark:text-[#f8fafc]">
                  <Ticket className={`w-4 h-4 ${palette.iconAccent}`} />
                  <span>بطاقة الدور والكود الخاص بك</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {typeof ticket.referralsCount === 'number' && ticket.referralsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold">
                      {ticket.referralsCount} انضموا بكودك
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#0a0f1d]/80 border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-[11px] font-bold">
                    الدور #{ticket.position}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/90 dark:bg-[#0a0f1d]/90 border border-[#dde3ee] dark:border-[#1e2a42]">
                <div className="text-right min-w-0">
                  <span className="block text-[10px] font-bold text-[#64748b] dark:text-[#9aa7c2]">
                    كود التذكرة والدخول
                  </span>
                  <span className="font-mono text-lg sm:text-2xl font-extrabold tracking-widest" dir="ltr">
                    {ticket.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(ticket.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-bold cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCode ? 'نُسخ!' : 'نسخ'}</span>
                </button>
              </div>

              {ticket.friendCode && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-[#0a0f1d]/70 border border-[#dde3ee] dark:border-[#1e2a42]">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserPlus className={`w-4 h-4 shrink-0 ${palette.iconAccent}`} />
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold text-[#64748b] dark:text-[#9aa7c2]">
                        كودك الشخصي في فضفض (يضيفونك منه ويدخلون بدعوتك)
                      </span>
                      <span className="font-mono text-sm font-extrabold" dir="ltr">
                        #{ticket.friendCode}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyFriendCode(ticket.friendCode!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    {copiedFriend ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedFriend ? 'نُسخ' : 'نسخ'}</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#475569] dark:text-[#cbd5e1] truncate" dir="ltr">
                  {ticket.contact}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    ticketUnlocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {ticketUnlocked ? 'كودك مفعّل — ادخل الآن' : 'محفوظ — بانتظار التفعيل'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {earlyAccessOn && (
                  <button
                    type="button"
                    disabled={redeeming}
                    onClick={() => {
                      const codeToTry = allowFriendUnlock && ticket.friendCode ? ticket.friendCode : ticket.code;
                      setAccessCodeInput(codeToTry);
                      setShowAccessBox(true);
                      void handleRedeemCode(codeToTry);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${palette.btnPrimary}`}
                  >
                    <LockOpen className="w-3.5 h-3.5" />
                    <span>جرّب الدخول بكودي</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/85 dark:bg-[#0a0f1d] text-xs font-bold cursor-pointer"
                >
                  {copiedShare ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedShare ? 'تم نسخ رابطك!' : 'رابط دعوة أصدقائك'}</span>
                </button>
              </div>
              {accessError && !showAccessBox && (
                <p className="text-[11px] font-bold text-red-600 dark:text-red-400">{accessError}</p>
              )}
            </div>
          )}

          {/* Waitlist Form */}
          {config.waitlistEnabled && !parts.finished && (
            <div className="max-w-lg mx-auto space-y-2.5">
              <form
                onSubmit={handleJoinWaitlist}
                className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/85 dark:bg-[#111829]/85 backdrop-blur-md p-4 sm:p-5 space-y-3 shadow-sm text-right"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0f172a] dark:text-[#f8fafc]">
                    <Bell className={`w-4 h-4 ${palette.iconAccent}`} />
                    <span>
                      {codesOn
                        ? 'سجّل بريدك واحصل على كودك الخاص'
                        : 'سجّل بريدك وسنراسلك لحظة الافتتاح'}
                    </span>
                  </div>
                  {config.showWaitlistCount !== false && waitlistCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${palette.numChip}`}
                    >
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
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs sm:text-sm font-mono focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !contact.trim()}
                    className={`h-10 px-5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap ${palette.btnPrimary}`}
                  >
                    {submitting ? 'جاري...' : codesOn ? 'احصل على كودي' : 'سجّلني الآن'}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={160}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="اسمك أو لقبك (اختياري)"
                  className="w-full h-9 px-3.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs focus:outline-none"
                />
                {codesOn && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={16}
                      value={friendCodeInput}
                      onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                      placeholder="كودك في فضفض #4821 (اختياري)"
                      aria-label="كودك الشخصي في فضفض"
                      className="w-full h-9 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-mono uppercase focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={24}
                      value={referredByInput}
                      onChange={(e) => setReferredByInput(e.target.value.toUpperCase())}
                      placeholder="كود صديق دعاك (اختياري)"
                      aria-label="كود صديق دعاك"
                      className="w-full h-9 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-mono uppercase focus:outline-none"
                    />
                  </div>
                )}
                {feedback && (
                  <p
                    className={`flex items-center gap-1.5 text-xs font-bold leading-relaxed ${
                      feedback.ok
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {feedback.ok && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>{feedback.text}</span>
                  </p>
                )}
              </form>

              {/* Lookup existing code by email */}
              {codesOn && (
                <>
                  {!showLookup ? (
                    <button
                      type="button"
                      onClick={() => setShowLookup(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748b] dark:text-[#9aa7c2] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>مسجّل مسبقاً؟ استرجع كودك ببريدك الإلكتروني</span>
                    </button>
                  ) : (
                    <form
                      onSubmit={handleLookupCode}
                      className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 p-3 flex flex-col sm:flex-row gap-2 text-right"
                    >
                      <input
                        type="email"
                        dir="ltr"
                        required
                        value={lookupEmail}
                        onChange={(e) => setLookupEmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="flex-1 h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-mono"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={lookingUp}
                          className={`h-9 px-3.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${palette.btnPrimary}`}
                        >
                          {lookingUp ? 'يبحث...' : 'استرجاع'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowLookup(false);
                            setLookupMsg(null);
                          }}
                          className="h-9 px-2.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-xs cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </form>
                  )}
                  {lookupMsg && (
                    <p
                      className={`text-xs font-bold ${
                        lookupMsg.ok
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {lookupMsg.text}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Optional External CTA + Social Row */}
          {(config.ctaText && safeCta) || socialItems.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {config.ctaText && safeCta && (
                <a
                  href={safeCta}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border bg-white/85 dark:bg-[#111829]/85 text-sm font-bold transition-colors ${palette.badge}`}
                >
                  <span>{config.ctaText}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              {socialItems.map((s) => {
                const Icon = s.icon;
                return (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white/80 dark:bg-[#111829]/80 text-xs font-bold text-[#1e293b] dark:text-[#e2e8f0] hover:opacity-85 transition-opacity"
                  >
                    <Icon className={`w-3.5 h-3.5 ${palette.iconAccent}`} />
                    <span>{s.label}</span>
                  </a>
                );
              })}
            </div>
          ) : null}

          {/* Feature Teaser Highlights */}
          {config.highlights && config.highlights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-right pt-2">
              {config.highlights.slice(0, 3).map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className="rounded-2xl border border-[#dde3ee]/90 dark:border-[#1e2a42] bg-white/75 dark:bg-[#111829]/70 backdrop-blur p-4 space-y-1.5"
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-mono text-[11px] font-bold ${palette.numChip}`}
                  >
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
