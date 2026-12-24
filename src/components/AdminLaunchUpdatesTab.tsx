import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Cloud,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  LockOpen,
  LogOut,
  Mail,
  Palette,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  isFirebaseEnabled,
  isStandaloneBrowser,
  signInCloudAdmin,
  signInCloudAdminRedirect,
  signOutCloudAdmin,
  subscribeCloudAuth,
  subscribeRedirectAuthError,
} from '../lib/firebase';
import {
  deleteCloudLaunchCode,
  deleteCloudUpdate,
  deleteCloudWaitlistEntry,
  fetchCloudLaunchCodes,
  fetchCloudLaunchConfig,
  fetchCloudUpdates,
  fetchCloudWaitlist,
  saveCloudLaunchCode,
  saveCloudLaunchConfig,
  saveCloudUpdate,
  syncAllToCloud,
} from '../lib/cloudStore';
import { computeMilestoneReadiness } from './LaunchScreen';
import type {
  AiProviderStatus,
  LaunchAccentTheme,
  LaunchAccessCode,
  LaunchConfig,
  LaunchKnownUser,
  LaunchReadinessItem,
  LaunchReadinessMode,
  LaunchReadinessStatus,
  LaunchSocialLinks,
  LaunchWaitlistEntry,
  UpdateCategory,
  UpdateItem,
} from '../types';

function toDatetimeLocal(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(val: string): number | null {
  if (!val.trim()) return null;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

const VALID_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function isValidEmailStr(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v.length >= 5 && v.length <= 160 && VALID_EMAIL_RE.test(v);
}

const UPDATE_CATEGORIES: Array<{ id: UpdateCategory; label: string; icon: typeof Sparkles; cls: string }> = [
  { id: 'feature', label: 'ميزة جديدة', icon: Sparkles, cls: 'bg-[#4353e5]/12 text-[#3340b8] dark:text-[#a5b4fc] border-[#4353e5]/30' },
  { id: 'improvement', label: 'تحسين', icon: Zap, cls: 'bg-[#0f8b76]/12 text-[#0b6959] dark:text-[#5eead4] border-[#0f8b76]/30' },
  { id: 'security', label: 'أمان وحماية', icon: ShieldCheck, cls: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/35' },
  { id: 'fix', label: 'إصلاح', icon: Wrench, cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35' },
];

export function CloudSyncCard({
  adminToken,
  onSynced,
  onFullSyncDone,
  showToast,
}: {
  adminToken?: string;
  onSynced?: (user: User | null) => void;
  onFullSyncDone?: () => void;
  showToast: (msg: string) => void;
}) {
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);

  const formatCloudAuthError = (err: unknown): string => {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'fadfad.hostless.app';
    if (code === 'auth/unauthorized-domain') {
      return `الدومين (${host}) غير مضاف بعد في Firebase Authorized domains. أضفه من: Firebase Console ← Authentication ← Settings ← Authorized domains.`;
    }
    if (code === 'auth/popup-blocked') {
      return 'المتصفح حجب نافذة تسجيل الدخول (Popup). جرّب زر «دخول مباشر للجوال» بالأسفل.';
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'أُغلقت نافذة تسجيل الدخول قبل إتمام الربط. جرّب «دخول مباشر للجوال» إذا تكررت.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'تسجيل الدخول بـ Google غير مفعّل في Firebase Console ← Authentication ← Sign-in method.';
    }
    if (code === 'auth/network-request-failed') {
      return 'انقطع الاتصال بخدمة Google أثناء الربط. تأكد من الإنترنت وجرّب مجدداً.';
    }
    if (code) return `تعذر تسجيل الدخول إلى Google (${code}).`;
    return 'تعذر تسجيل الدخول إلى Google. جرّب مرة أخرى.';
  };

  useEffect(() => {
    const unsubAuth = subscribeCloudAuth((u) => {
      setCloudUser(u);
      if (u) setAuthErrorMsg(null);
      onSynced?.(u);
    });
    const unsubErr = subscribeRedirectAuthError((err) => {
      const msg = formatCloudAuthError(err);
      setAuthErrorMsg(msg);
      showToast(msg);
    });
    return () => {
      unsubAuth();
      unsubErr();
    };
  }, [onSynced, showToast]);

  if (!isFirebaseEnabled) return null;

  const handleSignIn = async () => {
    setBusy(true);
    setAuthErrorMsg(null);
    try {
      const u = await signInCloudAdmin();
      if (u) showToast(`تم ربط السحابة الدائمة بحساب ${u.email}`);
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setAuthErrorMsg(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRedirectSignIn = async () => {
    setBusy(true);
    setAuthErrorMsg(null);
    try {
      await signInCloudAdminRedirect();
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setAuthErrorMsg(msg);
      showToast(msg);
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutCloudAdmin();
    showToast('تم فصل جلسة السحابة.');
  };

  const handleSyncAll = async () => {
    if (!adminToken || syncingAll) return;
    setSyncingAll(true);
    try {
      const summary = await syncAllToCloud(adminToken);
      const parts = [
        summary.launch ? 'الافتتاح' : null,
        summary.settings ? 'الصيانة والشريط' : null,
        summary.security ? 'الأمان' : null,
        summary.updates > 0 ? `التحديثات (${summary.updates})` : null,
        summary.ads > 0 ? `الإعلانات (${summary.ads})` : null,
        summary.waitlist > 0 ? `الانتظار (${summary.waitlist})` : null,
        summary.launchCodes > 0 ? `أكواد الافتتاح (${summary.launchCodes})` : null,
        summary.invites > 0 ? `المغتربين (${summary.invites})` : null,
        summary.blockedIps > 0 ? `IP (${summary.blockedIps})` : null,
        summary.reports > 0 ? `البلاغات (${summary.reports})` : null,
        summary.vents > 0 ? `الفضفضة (${summary.vents})` : null,
      ].filter(Boolean);
      showToast(
        parts.length > 0
          ? `تمت مزامنة السحابة بنجاح: ${parts.join('، ')}.`
          : 'تمت المزامنة — السحابة محدثة بالكامل.'
      );
      onFullSyncDone?.();
    } catch {
      showToast('تعذرت المزامنة الكاملة. تأكد من تسجيل الدخول بحساب المالك على Google.');
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-400/40 bg-emerald-50/60 dark:bg-emerald-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        <Cloud className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-extrabold text-emerald-950 dark:text-emerald-100">
            {cloudUser
              ? `قاعدة البيانات السحابية متصلة (${cloudUser.email})`
              : 'اربط قاعدة البيانات الدائمة (Firebase Firestore)'}
          </p>
          <p className="text-[11px] text-emerald-800/85 dark:text-emerald-200/80">
            {cloudUser
              ? 'كل الإعدادات، الإعلانات، الافتتاح، التحديثات، الأكواد، البلاغات، والفضفضة تنحفظ سحابياً ولا تتغير عند تحديث الكود.'
              : 'سجّل بحساب المالك على Google حتى تنحفظ كل البيانات سحابياً وتبقى ثابتة بعد أي تحديث على GitHub أو Hostless.'}
          </p>
          {authErrorMsg && (
            <p className="text-[11px] font-bold text-red-600 dark:text-red-400 leading-relaxed pt-1" role="alert">
              {authErrorMsg}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {cloudUser && adminToken && (
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
            <span>{syncingAll ? 'جاري المزامنة...' : 'مزامنة كل البيانات للسحابة الآن'}</span>
          </button>
        )}
        {cloudUser ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-emerald-500/40 bg-white dark:bg-[#0a0f1d] text-emerald-800 dark:text-emerald-200 font-bold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>فصل</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{busy ? 'جاري الربط...' : 'ربط بحساب Google'}</span>
            </button>
            {isStandaloneBrowser() && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRedirectSignIn}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-emerald-500/45 bg-white dark:bg-[#0a0f1d] text-emerald-800 dark:text-emerald-200 font-bold cursor-pointer disabled:opacity-50"
              >
                <span>دخول مباشر للجوال</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AiProviderStatusCard({
  adminToken,
}: {
  adminToken: string;
}) {
  const [status, setStatus] = useState<AiProviderStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/ai-status', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok && data.status) {
        setStatus(data.status);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const providerLabel =
    status?.activeProvider === 'openai_compat'
      ? 'مزود خارجي متوافق (OpenAI / Groq / OpenRouter / DeepSeek...)'
      : status?.activeProvider === 'gemini'
      ? 'Gemini الافتراضي'
      : 'غير مفعّل بعد';

  return (
    <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
          <h4 className="text-sm font-extrabold">حالة محرك الذكاء الاصطناعي (للقراءة فقط)</h4>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          aria-label="تحديث حالة الذكاء الاصطناعي"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-semibold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {status && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] p-3">
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">الحالة الحالية</p>
            <p
              className={`mt-1 font-bold ${
                status.configured
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {status.configured ? 'متصل وجاهز' : 'بانتظار مفتاح البيئة'}
            </p>
          </div>
          <div className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] p-3">
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">المزود النشط</p>
            <p className="mt-1 font-bold leading-snug">{providerLabel}</p>
          </div>
          <div className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] p-3">
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">النموذج المستخدم</p>
            <p className="mt-1 font-mono font-bold truncate" dir="ltr">
              {status.activeModel || '—'}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#4353e5]/20 bg-[#4353e5]/6 p-3 text-[11px] text-[#334155] dark:text-[#cbd5e1] leading-relaxed space-y-1">
        <p className="font-bold text-[#3340b8] dark:text-[#a5b4fc]">
          لأمان المفاتيح، لا تُضاف مفاتيح الذكاء الاصطناعي داخل المتصفح أو لوحة الإدارة.
        </p>
        <p>
          أضف المتغيرات مباشرة في إعدادات الخادم (Secrets / Environment Variables) على Hostless أو المنصة التي تستضيف عليها:
        </p>
        <p className="font-mono text-[10.5px] opacity-90" dir="ltr">
          GEMINI_API_KEY=... &nbsp; | &nbsp; AI_PROVIDER=openai_compat, AI_API_KEY=..., AI_BASE_URL=https://..., AI_MODEL=...
        </p>
      </div>
    </div>
  );
}

const LAUNCH_THEME_OPTIONS: Array<{ id: LaunchAccentTheme; label: string; dot: string }> = [
  { id: 'indigo', label: 'بنفسجي كوني', dot: 'bg-[#4353e5]' },
  { id: 'emerald', label: 'زمردي هادئ', dot: 'bg-emerald-500' },
  { id: 'amber', label: 'ذهبي فاخر', dot: 'bg-amber-500' },
  { id: 'sky', label: 'سماوي ليلي', dot: 'bg-sky-500' },
  { id: 'rose', label: 'وردي دافئ', dot: 'bg-rose-500' },
];

type LaunchSubTab = 'design' | 'codes' | 'waitlist' | 'email';

export function AdminLaunchTab({
  adminToken,
  showToast,
  onPreviewLaunch,
}: {
  adminToken: string;
  showToast: (msg: string) => void;
  onPreviewLaunch?: () => void;
}) {
  const [subTab, setSubTab] = useState<LaunchSubTab>('design');
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  const [waitlist, setWaitlist] = useState<LaunchWaitlistEntry[]>([]);
  const [codes, setCodes] = useState<LaunchAccessCode[]>([]);
  const [knownUsers, setKnownUsers] = useState<LaunchKnownUser[]>([]);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [emailStatus, setEmailStatus] = useState<{ configured: boolean; from: string } | null>(null);
  const [emailSubject, setEmailSubject] = useState('تم افتتاح فضفض رسمياً! أهلاً بك');
  const [emailMessage, setEmailMessage] = useState('لحظة الانتظار انتهت — موقع فضفض مفتوح الآن للجميع.');
  const [sendingEmails, setSendingEmails] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const cloudHydratedRef = useRef(false);

  // Waitlist search & filter
  const [wlSearch, setWlSearch] = useState('');
  const [wlFilter, setWlFilter] = useState<'all' | 'valid' | 'unlocked' | 'waiting'>('all');

  // New access code form
  const [newCodeCustom, setNewCodeCustom] = useState('');
  const [newCodeFriend, setNewCodeFriend] = useState('');
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const [newCodeEmail, setNewCodeEmail] = useState('');
  const [newCodeMaxUses, setNewCodeMaxUses] = useState(1);
  const [newCodeExpireHours, setNewCodeExpireHours] = useState('');
  const [newCodeNote, setNewCodeNote] = useState('');

  // Editable launch config fields
  const [badgeText, setBadgeText] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [autoOpenOnZero, setAutoOpenOnZero] = useState(true);
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [showWaitlistCount, setShowWaitlistCount] = useState(true);
  const [h1, setH1] = useState('');
  const [h2, setH2] = useState('');
  const [h3, setH3] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  // Readiness & customization fields
  const [readinessMode, setReadinessMode] = useState<LaunchReadinessMode>('milestones');
  const [readinessPercent, setReadinessPercent] = useState(75);
  const [readinessLabel, setReadinessLabel] = useState('نسبة الجاهزية');
  const [showReadinessBar, setShowReadinessBar] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [readinessItems, setReadinessItems] = useState<LaunchReadinessItem[]>([]);
  const [accentTheme, setAccentTheme] = useState<LaunchAccentTheme>('indigo');
  const [tickerText, setTickerText] = useState('');
  const [codesSystemEnabled, setCodesSystemEnabled] = useState(true);
  const [earlyAccessEnabled, setEarlyAccessEnabled] = useState(true);
  const [allowPersonalCodeUnlock, setAllowPersonalCodeUnlock] = useState(true);
  const [earlyAccessTitle, setEarlyAccessTitle] = useState('عندك كود دخول خاص؟');
  const [earlyAccessHint, setEarlyAccessHint] = useState('');
  const [vipWelcomeMessage, setVipWelcomeMessage] = useState('');
  const [accessDeniedMessage, setAccessDeniedMessage] = useState('');
  const [welcomeEmailEnabled, setWelcomeEmailEnabled] = useState(true);
  const [welcomeEmailSubject, setWelcomeEmailSubject] = useState('تم تسجيلك في فضفض!');
  const [welcomeEmailBody, setWelcomeEmailBody] = useState(
    'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.'
  );
  const [socials, setSocials] = useState<LaunchSocialLinks>({
    telegram: '',
    instagram: '',
    x: '',
    tiktok: '',
    whatsapp: '',
  });

  const hydrate = (cfg: LaunchConfig) => {
    setConfig(cfg);
    setBadgeText(cfg.badgeText || '');
    setTitle(cfg.title || '');
    setSubtitle(cfg.subtitle || '');
    setTargetInput(toDatetimeLocal(cfg.targetAt));
    setAutoOpenOnZero(Boolean(cfg.autoOpenOnZero));
    setWaitlistEnabled(Boolean(cfg.waitlistEnabled));
    setShowWaitlistCount(cfg.showWaitlistCount !== false);
    setH1(cfg.highlights?.[0] || '');
    setH2(cfg.highlights?.[1] || '');
    setH3(cfg.highlights?.[2] || '');
    setCtaText(cfg.ctaText || '');
    setCtaUrl(cfg.ctaUrl || '');
    setReadinessMode(cfg.readinessMode || 'time');
    setReadinessPercent(typeof cfg.readinessPercent === 'number' ? cfg.readinessPercent : 75);
    setReadinessLabel(cfg.readinessLabel || 'نسبة الجاهزية');
    setShowReadinessBar(cfg.showReadinessBar !== false);
    setShowMilestones(Boolean(cfg.showMilestones));
    setReadinessItems(Array.isArray(cfg.readinessItems) ? cfg.readinessItems : []);
    setAccentTheme(cfg.accentTheme || 'indigo');
    setTickerText(cfg.tickerText || '');
    setCodesSystemEnabled(cfg.codesSystemEnabled !== false);
    setEarlyAccessEnabled(cfg.earlyAccessEnabled !== false);
    setAllowPersonalCodeUnlock(cfg.allowPersonalCodeUnlock !== false);
    setEarlyAccessTitle(cfg.earlyAccessTitle || 'عندك كود دخول خاص؟');
    setEarlyAccessHint(cfg.earlyAccessHint || '');
    setVipWelcomeMessage(cfg.vipWelcomeMessage || '');
    setAccessDeniedMessage(cfg.accessDeniedMessage || '');
    setWelcomeEmailEnabled(cfg.welcomeEmailEnabled !== false);
    setWelcomeEmailSubject(cfg.welcomeEmailSubject || 'تم تسجيلك في فضفض!');
    setWelcomeEmailBody(
      cfg.welcomeEmailBody ||
        'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.'
    );
    setSocials({
      telegram: cfg.socials?.telegram || '',
      instagram: cfg.socials?.instagram || '',
      x: cfg.socials?.x || '',
      tiktok: cfg.socials?.tiktok || '',
      whatsapp: cfg.socials?.whatsapp || '',
    });
  };

  const loadLaunch = useCallback(async () => {
    setLoading(true);
    try {
      const [res, cloudCfg] = await Promise.all([
        fetch('/api/admin/launch', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetchCloudLaunchConfig().catch(() => null),
      ]);
      const data = await res.json();
      if (cloudCfg) {
        hydrate(cloudCfg);
      } else if (res.ok && data.ok && data.config) {
        hydrate(data.config);
      }
      if (data.emailStatus) {
        setEmailStatus({
          configured: Boolean(data.emailStatus.configured),
          from: String(data.emailStatus.from || ''),
        });
      }
      const serverWl: LaunchWaitlistEntry[] = Array.isArray(data.waitlist) ? data.waitlist : [];
      const serverCodes: LaunchAccessCode[] = Array.isArray(data.codes) ? data.codes : [];
      if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);

      if (cloudUser) {
        const [cloudWl, cloudCodes] = await Promise.all([
          fetchCloudWaitlist().catch(() => []),
          fetchCloudLaunchCodes().catch(() => []),
        ]);

        // Hydrate server RAM from Cloud Firestore once on connect so codes & config survive redeploys
        if (!cloudHydratedRef.current && (cloudCodes.length > 0 || cloudWl.length > 0 || cloudCfg)) {
          cloudHydratedRef.current = true;
          const syncRes = await fetch('/api/admin/launch/codes/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({
              codes: cloudCodes,
              waitlist: cloudWl,
              config: cloudCfg,
            }),
          }).catch(() => null);
          if (syncRes?.ok) {
            const syncData = await syncRes.json().catch(() => null);
            if (syncData?.ok) {
              if (Array.isArray(syncData.codes)) setCodes(syncData.codes);
              if (Array.isArray(syncData.waitlist)) setWaitlist(syncData.waitlist);
              if (Array.isArray(syncData.knownUsers)) setKnownUsers(syncData.knownUsers);
              if (syncData.config) hydrate(syncData.config);
              return;
            }
          }
        }

        const mergedCodes = new Map<string, LaunchAccessCode>();
        for (const c of [...cloudCodes, ...serverCodes]) {
          mergedCodes.set(c.code.toUpperCase(), c);
        }
        const codesList = Array.from(mergedCodes.values()).sort((a, b) => b.createdAt - a.createdAt);
        setCodes(codesList);

        const codeEnabledByEmail = new Map<string, boolean>();
        const codeEnabledByCode = new Map<string, boolean>();
        for (const c of codesList) {
          codeEnabledByCode.set(c.code.toUpperCase(), c.enabled);
          if (c.email) codeEnabledByEmail.set(c.email.toLowerCase(), c.enabled);
        }

        const mergedWl = new Map<string, LaunchWaitlistEntry>();
        for (const w of [...cloudWl, ...serverWl]) {
          const prev = mergedWl.get(w.contact.toLowerCase());
          const code = w.code || prev?.code;
          mergedWl.set(w.contact.toLowerCase(), {
            ...prev,
            ...w,
            code,
            unlocked:
              (code ? codeEnabledByCode.get(code.toUpperCase()) : undefined) ??
              codeEnabledByEmail.get(w.contact.toLowerCase()) ??
              w.unlocked,
          });
        }
        setWaitlist(Array.from(mergedWl.values()).sort((a, b) => b.createdAt - a.createdAt));
      } else {
        setWaitlist(serverWl);
        setCodes(serverCodes);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, cloudUser]);

  useEffect(() => {
    void loadLaunch();
  }, [loadLaunch]);

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const copyText = async (key: string, text: string, toastMsg?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
      if (toastMsg) showToast(toastMsg);
    } catch {}
  };

  const magicLinkFor = (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?access=${encodeURIComponent(code.toUpperCase())}`;
  };

  const refLinkFor = (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?ref=${encodeURIComponent(code.replace(/^#/, '').toUpperCase())}`;
  };

  const patchLaunch = async (payload: Record<string, unknown>, toastOk: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر حفظ إعدادات صفحة الافتتاح.');
        return;
      }
      if (data.config) {
        hydrate(data.config);
        if (cloudUser) {
          await saveCloudLaunchConfig(data.config).catch(() => {
            showToast('حُفظ محلياً لكن تعذر الحفظ في السحابة — تأكد من تسجيلك بحساب المالك.');
          });
        }
      }
      if (Array.isArray(data.waitlist) && !cloudUser) setWaitlist(data.waitlist);
      if (Array.isArray(data.codes) && !cloudUser) setCodes(data.codes);
      if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
      showToast(cloudUser ? `${toastOk} (وحُفظ في السحابة الدائمة)` : toastOk);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAt = fromDatetimeLocal(targetInput);
    const highlights = [h1, h2, h3].map((s) => s.trim()).filter(Boolean);
    patchLaunch(
      {
        enabled: config?.enabled,
        badgeText: badgeText.trim(),
        title: title.trim(),
        subtitle: subtitle.trim(),
        ...(targetAt ? { targetAt } : {}),
        autoOpenOnZero,
        waitlistEnabled,
        showWaitlistCount,
        highlights,
        ctaText: ctaText.trim(),
        ctaUrl: ctaUrl.trim(),
        readinessMode,
        readinessPercent,
        readinessLabel: readinessLabel.trim() || 'نسبة الجاهزية',
        showReadinessBar,
        showMilestones,
        readinessItems,
        accentTheme,
        tickerText: tickerText.trim(),
        codesSystemEnabled,
        earlyAccessEnabled,
        allowPersonalCodeUnlock,
        earlyAccessTitle: earlyAccessTitle.trim() || 'عندك كود دخول خاص؟',
        earlyAccessHint: earlyAccessHint.trim(),
        vipWelcomeMessage: vipWelcomeMessage.trim(),
        accessDeniedMessage: accessDeniedMessage.trim(),
        welcomeEmailEnabled,
        welcomeEmailSubject: welcomeEmailSubject.trim() || 'تم تسجيلك في فضفض!',
        welcomeEmailBody:
          welcomeEmailBody.trim() ||
          'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.',
        socials,
      },
      'تم حفظ وتحديث صفحة الافتتاح فوراً.'
    );
  };

  // Milestones editor helpers
  const addMilestone = () => {
    if (readinessItems.length >= 10) {
      showToast('الحد الأقصى هو 10 مراحل جاهزية.');
      return;
    }
    setReadinessItems((prev) => [
      ...prev,
      { id: `ms-${Date.now()}`, label: 'مرحلة جديدة', status: 'active', percent: 50 },
    ]);
  };

  const updateMilestone = (id: string, patch: Partial<LaunchReadinessItem>) => {
    setReadinessItems((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const next = { ...m, ...patch };
        if (patch.status === 'done' && patch.percent === undefined) next.percent = 100;
        if (patch.status === 'todo' && patch.percent === undefined) next.percent = 0;
        if (patch.status === 'active' && patch.percent === undefined && (m.percent === 0 || m.percent === 100)) {
          next.percent = 50;
        }
        return next;
      })
    );
  };

  const moveMilestone = (idx: number, dir: -1 | 1) => {
    setReadinessItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeMilestone = (id: string) => {
    setReadinessItems((prev) => prev.filter((m) => m.id !== id));
  };

  const computedMilestonesPct = useMemo(
    () => computeMilestoneReadiness(readinessItems),
    [readinessItems]
  );

  // Personal Access Codes CRUD
  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const hours = Number(newCodeExpireHours);
      const expiresAt = Number.isFinite(hours) && hours > 0 ? Date.now() + hours * 3_600_000 : null;
      const res = await fetch('/api/admin/launch/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          code: newCodeCustom.trim() || undefined,
          friendCode: newCodeFriend.replace(/^#/, '').trim() || undefined,
          label: newCodeLabel.trim(),
          email: newCodeEmail.trim().toLowerCase(),
          note: newCodeNote.trim(),
          enabled: true,
          maxUses: Math.max(1, Math.min(500, Number(newCodeMaxUses) || 1)),
          expiresAt,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.item) {
        showToast(data.message || 'تعذر إنشاء الكود.');
        return;
      }
      if (cloudUser) {
        await saveCloudLaunchCode(data.item).catch(() => {});
      }
      if (Array.isArray(data.codes)) setCodes(data.codes);
      if (Array.isArray(data.waitlist)) setWaitlist(data.waitlist);
      if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
      setNewCodeCustom('');
      setNewCodeFriend('');
      setNewCodeLabel('');
      setNewCodeEmail('');
      setNewCodeMaxUses(1);
      setNewCodeExpireHours('');
      setNewCodeNote('');
      showToast(`تم إنشاء وتفعيل الكود ${data.item.code} بنجاح!`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleKnownUserAccess = async (u: LaunchKnownUser) => {
    if (busy) return;
    if (u.code) {
      await handlePatchCode(
        u.code,
        { enabled: !u.unlocked },
        !u.unlocked
          ? `تم فتح الموقع لصاحب الكود الشخصي #${u.shortCode}!`
          : `تم إيقاف دخول صاحب الكود الشخصي #${u.shortCode}.`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          friendCode: u.shortCode,
          label: u.displayName ? `${u.displayName} (#${u.shortCode})` : `مستخدم #${u.shortCode}`,
          note: 'تفعيل مباشر عبر الكود الشخصي للصداقة',
          enabled: true,
          maxUses: 1,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.item) {
        showToast(data.message || 'تعذر تفعيل دخول المستخدم.');
        return;
      }
      if (cloudUser) await saveCloudLaunchCode(data.item).catch(() => {});
      if (Array.isArray(data.codes)) setCodes(data.codes);
      if (Array.isArray(data.waitlist)) setWaitlist(data.waitlist);
      if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
      showToast(`تم فتح الموقع للمستخدم بكوده الشخصي #${u.shortCode}!`);
    } finally {
      setBusy(false);
    }
  };

  const handlePatchCode = async (
    code: string,
    patch: Record<string, unknown>,
    toastOk: string
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/launch/codes/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تحديث الكود.');
        return;
      }
      if (cloudUser && data.item) {
        await saveCloudLaunchCode(data.item).catch(() => {});
      }
      if (Array.isArray(data.codes)) setCodes(data.codes);
      if (Array.isArray(data.waitlist)) setWaitlist(data.waitlist);
      if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
      showToast(toastOk);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCode = async (code: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/launch/codes/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (cloudUser) {
        await deleteCloudLaunchCode(code).catch(() => {});
      }
      if (res.ok && data.ok) {
        setCodes((prev) => prev.filter((c) => c.code.toUpperCase() !== code.toUpperCase()));
        if (Array.isArray(data.knownUsers)) setKnownUsers(data.knownUsers);
        setWaitlist((prev) =>
          prev.map((w) =>
            w.code?.toUpperCase() === code.toUpperCase() ? { ...w, unlocked: false } : w
          )
        );
        showToast(`تم حذف الكود ${code} وإيقاف دخوله.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleWaitlistAccess = async (entry: LaunchWaitlistEntry) => {
    if (busy) return;
    const existingCode = entry.code
      ? codes.find((c) => c.code.toUpperCase() === entry.code!.toUpperCase())
      : codes.find((c) => c.email && c.email.toLowerCase() === entry.contact.toLowerCase());

    if (existingCode) {
      await handlePatchCode(
        existingCode.code,
        { enabled: !existingCode.enabled },
        !existingCode.enabled
          ? `تم فتح الموقع لـ ${entry.note || entry.contact} بالكود ${existingCode.code}!`
          : `تم إغلاق الدخول عن ${entry.note || entry.contact}.`
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          code: entry.code || undefined,
          label: entry.note || entry.contact.split('@')[0],
          email: entry.contact.toLowerCase(),
          note: 'تفعيل دخول من قائمة الانتظار',
          enabled: true,
          maxUses: 1,
          waitlistId: entry.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.item) {
        showToast(data.message || 'تعذر تفعيل الدخول.');
        return;
      }
      if (cloudUser) {
        await saveCloudLaunchCode(data.item).catch(() => {});
      }
      if (Array.isArray(data.codes)) setCodes(data.codes);
      if (Array.isArray(data.waitlist)) setWaitlist(data.waitlist);
      showToast(`تم فتح الموقع لـ ${entry.contact} بالكود ${data.item.code}!`);
    } finally {
      setBusy(false);
    }
  };

  const handleSendPersonalInviteEmail = async (email: string, code: string, label?: string) => {
    if (busy || !isValidEmailStr(email)) {
      showToast('هذا المسجل لا يملك بريداً إلكترونياً صالحاً للإرسال.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch/invite-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          to: email.trim().toLowerCase(),
          code,
          label: label || '',
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر إرسال الدعوة البريدية.');
        return;
      }
      showToast(`تم إرسال الدعوة الخاصة بالكود ${code} إلى ${email}!`);
    } finally {
      setBusy(false);
    }
  };

  const handleResendWelcomeEmail = async (entry: LaunchWaitlistEntry) => {
    if (busy || !isValidEmailStr(entry.contact)) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch/resend-welcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          id: entry.id,
          to: entry.contact,
          code: entry.code || '',
          friendCode: entry.friendCode || '',
          label: entry.note || '',
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.waitlist)) setWaitlist(data.waitlist);
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر إعادة إرسال رسالة التسجيل.');
        return;
      }
      showToast(`تم إرسال رسالة تأكيد التسجيل إلى ${entry.contact}!`);
    } finally {
      setBusy(false);
    }
  };

  const validWaitlistEmails = useMemo(
    () =>
      Array.from(
        new Set(
          waitlist
            .map((w) => w.contact.trim().toLowerCase())
            .filter((e) => isValidEmailStr(e))
        )
      ),
    [waitlist]
  );

  const filteredWaitlist = useMemo(() => {
    const q = wlSearch.trim().toLowerCase().replace(/^#/, '');
    return waitlist.filter((w) => {
      if (wlFilter === 'valid' && !isValidEmailStr(w.contact)) return false;
      if (wlFilter === 'unlocked' && !w.unlocked) return false;
      if (wlFilter === 'waiting' && w.unlocked) return false;
      if (!q) return true;
      return (
        w.contact.toLowerCase().includes(q) ||
        (w.note || '').toLowerCase().includes(q) ||
        (w.code || '').toLowerCase().includes(q) ||
        (w.friendCode || '').toLowerCase().includes(q) ||
        (w.referredByCode || '').toLowerCase().includes(q)
      );
    });
  }, [waitlist, wlFilter, wlSearch]);

  const handleExportCsv = () => {
    if (waitlist.length === 0) return;
    const esc = (v: string | number | boolean | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      [
        'Position',
        'Email',
        'Name/Note',
        'TicketCode',
        'FriendCode',
        'ReferredBy',
        'ReferralsCount',
        'WelcomeEmailSent',
        'Unlocked',
        'CreatedAt',
      ].join(','),
      ...waitlist.map((w) =>
        [
          esc(w.position ?? ''),
          esc(w.contact),
          esc(w.note),
          esc(w.code ?? ''),
          esc(w.friendCode ?? ''),
          esc(w.referredByCode ?? ''),
          esc(w.referralsCount ?? 0),
          esc(w.welcomeEmailSent === true ? 'YES' : w.welcomeEmailSent === false ? 'NO' : ''),
          esc(w.unlocked ? 'YES' : 'NO'),
          esc(new Date(w.createdAt).toISOString()),
        ].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fadfad-waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير القائمة كملف CSV.');
  };

  const handleTestEmail = async () => {
    if (testingEmail) return;
    const target = testEmailTo.trim().toLowerCase();
    if (!isValidEmailStr(target)) {
      setEmailFeedback({ ok: false, text: 'أدخل بريداً إلكترونياً صالحاً مثل name@gmail.com.' });
      return;
    }
    setTestingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await fetch('/api/admin/launch/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ to: target }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg = data.message || 'فشل إرسال الرسالة التجريبية.';
        setEmailFeedback({ ok: false, text: msg });
        showToast(msg);
        return;
      }
      const msg = `تم إرسال رسالة الاختبار إلى ${data.to} عبر Resend بنجاح!`;
      setEmailFeedback({ ok: true, text: msg });
      showToast(msg);
    } catch {
      setEmailFeedback({ ok: false, text: 'تعذر الاتصال بالخادم لاختبار الإرسال.' });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleSendLaunchEmails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingEmails) return;
    if (validWaitlistEmails.length === 0) {
      setEmailFeedback({
        ok: false,
        text: 'لا توجد عناوين بريد إلكتروني صالحة في القائمة لإرسالها عبر Resend.',
      });
      return;
    }
    setSendingEmails(true);
    setEmailFeedback(null);
    try {
      const res = await fetch('/api/admin/launch/notify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          subject: emailSubject.trim(),
          message: emailMessage.trim(),
          url: ctaUrl.trim() || window.location.origin,
          emails: validWaitlistEmails,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg = data.message || 'تعذر إرسال رسائل البريد.';
        setEmailFeedback({ ok: false, text: msg });
        showToast(msg);
        return;
      }
      const msg = `تم إرسال ${data.sent} من أصل ${data.total} إيميل حقيقي بنجاح${
        data.failed ? ` (فشل ${data.failed}${data.lastError ? `: ${data.lastError}` : ''})` : ''
      }.`;
      setEmailFeedback({ ok: data.sent > 0 && data.failed === 0, text: msg });
      showToast(msg);
    } catch {
      setEmailFeedback({ ok: false, text: 'تعذر الاتصال بالخادم أثناء الإرسال.' });
    } finally {
      setSendingEmails(false);
    }
  };

  const handleQuickPreset = (hoursFromNow: number) => {
    const nextMs = Date.now() + hoursFromNow * 3_600_000;
    setTargetInput(toDatetimeLocal(nextMs));
    showToast(`تم ضبط العد التنازلي على بعد ${hoursFromNow} ساعة (اضغط حفظ للتطبيق).`);
  };

  const handleDeleteWaitlistEntry = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/launch/waitlist/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (cloudUser) {
        await deleteCloudWaitlistEntry(id).catch(() => {});
      }
      if (res.ok && data.ok) {
        setWaitlist((prev) => prev.filter((x) => x.id !== id));
        showToast('تم حذف المسجل من قائمة الانتظار.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClearWaitlist = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/launch/waitlist/clear', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setWaitlist([]);
        setConfirmClear(false);
        showToast(`تم مسح ${data.removed || 0} مسجل من قائمة الانتظار.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const isSandboxSender = Boolean(
    emailStatus?.configured && emailStatus.from.toLowerCase().includes('onboarding@resend.dev')
  );
  const activeCodesCount = codes.filter((c) => c.enabled).length;

  return (
    <div className="space-y-5">
      <CloudSyncCard
        adminToken={adminToken}
        onSynced={setCloudUser}
        onFullSyncDone={() => void loadLaunch()}
        showToast={showToast}
      />

      {/* Master Switch Bar */}
      <div
        className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          config?.enabled
            ? 'border-[#4353e5]/55 bg-[#eef1ff] dark:bg-[#141c38]'
            : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829]'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Rocket
              className={`w-5 h-5 ${
                config?.enabled ? 'text-[#4353e5] dark:text-[#818cf8]' : 'text-[#64748b]'
              }`}
            />
            <h3 className="text-base font-extrabold">
              {config?.enabled
                ? 'صفحة الافتتاح مفعّلة للزوار الآن'
                : 'صفحة الافتتاح متوقفة (الموقع مفتوح طبيعياً)'}
            </h3>
          </div>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
            تحكّم بالجاهزية، مراحل التجهيز، الثيم، وافتح الموقع لأشخاص محددين عبر كود خاص لكل شخص.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || !config}
            onClick={() =>
              patchLaunch(
                { enabled: !config?.enabled },
                !config?.enabled
                  ? 'تم تفعيل صفحة الافتتاح والعد التنازلي للزوار.'
                  : 'تم إيقاف صفحة الافتتاح وفتح الموقع للجميع.'
              )
            }
            className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
              config?.enabled
                ? 'bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900'
                : 'bg-[#4353e5] hover:bg-[#3340b8] text-white'
            }`}
          >
            {config?.enabled ? <EyeOff className="w-4 h-4" /> : <Rocket className="w-4 h-4" />}
            <span>{config?.enabled ? 'إيقاف وفتح الموقع' : 'تفعيل صفحة الافتتاح'}</span>
          </button>

          {onPreviewLaunch && (
            <button
              type="button"
              onClick={onPreviewLaunch}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#4353e5]/40 bg-white dark:bg-[#0a0f1d] text-[#3340b8] dark:text-[#a5b4fc] text-xs font-bold cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>معاينة</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadLaunch}
            aria-label="تحديث"
            className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'design' as const, label: 'الجاهزية والتصميم', icon: Sliders },
          { id: 'codes' as const, label: `أكواد الدخول الخاص (${activeCodesCount}/${codes.length})`, icon: KeyRound },
          { id: 'waitlist' as const, label: `قائمة الانتظار (${waitlist.length})`, icon: Users },
          { id: 'email' as const, label: 'إيميلات Resend', icon: Mail },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'border-[#4353e5] bg-[#4353e5] text-white'
                  : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] text-[#334155] dark:text-[#cbd5e1] hover:border-[#4353e5]/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: Readiness, Theme, Milestones & Content */}
      {subTab === 'design' && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-5 text-xs"
        >
          {/* Theme & Ticker */}
          <div className="space-y-3 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
              <h4 className="text-sm font-extrabold">المظهر والهوية</h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {LAUNCH_THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccentTheme(opt.id)}
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl border font-bold cursor-pointer ${
                    accentTheme === opt.id
                      ? 'border-[#4353e5] bg-[#eef1ff] dark:bg-[#141c38] text-[#0f172a] dark:text-white'
                      : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full ${opt.dot}`} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="font-semibold block">شريط تنبيه علوي اختياري (Ticker)</span>
              <input
                type="text"
                maxLength={140}
                value={tickerText}
                onChange={(e) => setTickerText(e.target.value)}
                placeholder="مثال: النسخة التجريبية مفتوحة الآن لحاملي الأكواد الخاصة!"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
          </div>

          {/* Readiness Controller */}
          <div className="space-y-3 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
                <h4 className="text-sm font-extrabold">التحكم الكامل في نسبة الجاهزية</h4>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={showReadinessBar}
                    onChange={(e) => setShowReadinessBar(e.target.checked)}
                    className="w-4 h-4 accent-[#4353e5]"
                  />
                  <span>إظهار الشريط</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={showMilestones}
                    onChange={(e) => setShowMilestones(e.target.checked)}
                    className="w-4 h-4 accent-[#4353e5]"
                  />
                  <span>إظهار المراحل</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'manual' as const, label: 'نسبة يدوية (منزلقة 0–100%)' },
                { id: 'milestones' as const, label: `تلقائي من المراحل (${computedMilestonesPct}%)` },
                { id: 'time' as const, label: 'تلقائي من العد التنازلي' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setReadinessMode(m.id)}
                  className={`h-9 px-3 rounded-xl border font-bold cursor-pointer ${
                    readinessMode === m.id
                      ? 'border-[#0f8b76] bg-[#0f8b76]/12 text-[#0b6959] dark:text-[#5eead4]'
                      : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <label className="space-y-1">
                <span className="font-semibold block">عنوان شريط الجاهزية</span>
                <input
                  type="text"
                  maxLength={40}
                  value={readinessLabel}
                  onChange={(e) => setReadinessLabel(e.target.value)}
                  placeholder="نسبة الجاهزية"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              {readinessMode === 'manual' && (
                <div className="md:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between font-bold">
                    <span>نسبة الجاهزية اليدوية</span>
                    <span className="font-mono text-sm text-[#4353e5] dark:text-[#a5b4fc]">
                      {readinessPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={readinessPercent}
                    onChange={(e) => setReadinessPercent(Number(e.target.value))}
                    className="w-full accent-[#4353e5] cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Milestones Checklist Editor */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="font-bold">مراحل التجهيز ({readinessItems.length}/10)</span>
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-[#4353e5]/40 text-[#3340b8] dark:text-[#a5b4fc] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة مرحلة</span>
                </button>
              </div>
              {readinessItems.length === 0 ? (
                <p className="text-[#64748b] dark:text-[#9aa7c2] text-[11px] py-2">
                  لا توجد مراحل بعد — أضف مرحلة ليتم عرضها وحساب الجاهزية منها.
                </p>
              ) : (
                <div className="space-y-2">
                  {readinessItems.map((m, idx) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={80}
                        value={m.label}
                        onChange={(e) => updateMilestone(m.id, { label: e.target.value })}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-semibold"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={m.status}
                          onChange={(e) =>
                            updateMilestone(m.id, {
                              status: e.target.value as LaunchReadinessStatus,
                            })
                          }
                          className="h-8 px-2 rounded-lg bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-bold"
                        >
                          <option value="done">مكتمل</option>
                          <option value="active">قيد التنفيذ</option>
                          <option value="todo">قريباً</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={m.percent}
                          onChange={(e) =>
                            updateMilestone(m.id, {
                              percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-16 h-8 px-2 rounded-lg bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-mono font-bold text-center"
                        />
                        <button
                          type="button"
                          onClick={() => moveMilestone(idx, -1)}
                          aria-label="تحريك لأعلى"
                          className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMilestone(idx, 1)}
                          aria-label="تحريك لأسفل"
                          className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMilestone(m.id)}
                          aria-label="حذف المرحلة"
                          className="p-1.5 rounded-lg border border-red-300/60 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Countdown & Text */}
          <div className="space-y-3 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold">العد التنازلي والنصوص</h4>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '+1 ساعة', h: 1 },
                  { label: '+6 ساعات', h: 6 },
                  { label: '+24 ساعة', h: 24 },
                  { label: '+3 أيام', h: 72 },
                ].map((p) => (
                  <button
                    key={p.h}
                    type="button"
                    onClick={() => handleQuickPreset(p.h)}
                    className="px-2.5 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] font-bold hover:border-[#4353e5] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold block">شارة أعلى العنوان</span>
                <input
                  type="text"
                  maxLength={50}
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold block">العنوان الرئيسي</span>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="md:col-span-3 space-y-1">
                <span className="font-semibold block">الوصف التشويقي</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
                />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold block">موعد الافتتاح (بتوقيت جهازك)</span>
                <input
                  type="datetime-local"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={autoOpenOnZero}
                    onChange={(e) => setAutoOpenOnZero(e.target.checked)}
                    className="w-4 h-4 accent-[#4353e5]"
                  />
                  <span>فتح تلقائي عند الصفر</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={waitlistEnabled}
                    onChange={(e) => setWaitlistEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#4353e5]"
                  />
                  <span>نموذج التسجيل وإصدار الكود</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={showWaitlistCount}
                    onChange={(e) => setShowWaitlistCount(e.target.checked)}
                    className="w-4 h-4 accent-[#4353e5]"
                  />
                  <span>إظهار عداد المنتظرين</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <label className="space-y-1">
                <span className="font-semibold block">بطاقة تشويقية 1</span>
                <input
                  type="text"
                  maxLength={120}
                  value={h1}
                  onChange={(e) => setH1(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">بطاقة تشويقية 2</span>
                <input
                  type="text"
                  maxLength={120}
                  value={h2}
                  onChange={(e) => setH2(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">بطاقة تشويقية 3</span>
                <input
                  type="text"
                  maxLength={120}
                  value={h3}
                  onChange={(e) => setH3(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
            </div>
          </div>

          {/* Early Access Gate Texts */}
          <div className="space-y-3 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold">إعدادات بوابة الدخول بالكود الخاص</h4>
              <label className="inline-flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={earlyAccessEnabled}
                  onChange={(e) => setEarlyAccessEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#4353e5]"
                />
                <span>السماح بالدخول المبكر بالأكواد</span>
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold block">عنوان نافذة الكود الخاص</span>
                <input
                  type="text"
                  maxLength={80}
                  value={earlyAccessTitle}
                  onChange={(e) => setEarlyAccessTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">تلميح أسفل العنوان</span>
                <input
                  type="text"
                  maxLength={140}
                  value={earlyAccessHint}
                  onChange={(e) => setEarlyAccessHint(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">رسالة الترحيب بعد فتح الموقع بالكود</span>
                <input
                  type="text"
                  maxLength={180}
                  value={vipWelcomeMessage}
                  onChange={(e) => setVipWelcomeMessage(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">رسالة رفض الكود غير الصالح/الموقوف</span>
                <input
                  type="text"
                  maxLength={180}
                  value={accessDeniedMessage}
                  onChange={(e) => setAccessDeniedMessage(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
            </div>
          </div>

          {/* CTA & Social Links */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold">زر خارجي وروابط التواصل (اختياري)</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold block">نص الزر الخارجي</span>
                <input
                  type="text"
                  maxLength={50}
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="تابعنا على تيليجرام"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold block">رابط الزر</span>
                <input
                  type="url"
                  dir="ltr"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="https://t.me/yourchannel"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                [
                  { k: 'telegram', label: 'تيليجرام', ph: 'https://t.me/...' },
                  { k: 'whatsapp', label: 'واتساب', ph: 'https://wa.me/...' },
                  { k: 'instagram', label: 'إنستغرام', ph: 'https://instagram.com/...' },
                  { k: 'x', label: 'X / تويتر', ph: 'https://x.com/...' },
                  { k: 'tiktok', label: 'تيك توك', ph: 'https://tiktok.com/@...' },
                ] as const
              ).map((item) => (
                <label key={item.k} className="space-y-1">
                  <span className="font-semibold block">{item.label}</span>
                  <input
                    type="url"
                    dir="ltr"
                    value={socials[item.k]}
                    onChange={(e) =>
                      setSocials((prev) => ({ ...prev, [item.k]: e.target.value }))
                    }
                    placeholder={item.ph}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-10 px-6 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'جاري الحفظ...' : 'حفظ كل إعدادات الافتتاح والجاهزية'}
          </button>
        </form>
      )}

      {/* SUBTAB 2: Personal Early-Access Codes (Unlock site for 1 person!) */}
      {subTab === 'codes' && (
        <div className="space-y-4 text-xs">
          {/* Master ON/OFF Controls for Code System */}
          <div className="rounded-2xl border border-[#4353e5]/35 bg-[#eef1ff]/70 dark:bg-[#141c38]/70 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
              <h4 className="text-sm font-extrabold">التحكم السريع بتشغيل وإيقاف نظام الأكواد</h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  patchLaunch(
                    { codesSystemEnabled: !codesSystemEnabled },
                    !codesSystemEnabled
                      ? 'تم تشغيل نظام الأكواد والتذاكر في صفحة الافتتاح.'
                      : 'تم إيقاف نظام الأكواد — سيبقى التسجيل بالإيميل فقط.'
                  )
                }
                className={`rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                  codesSystemEnabled
                    ? 'border-emerald-500/50 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] text-[#64748b]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span>نظام الأكواد والتذاكر</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                    {codesSystemEnabled ? 'شغّال' : 'متوقف'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] opacity-85">
                  إظهار وإصدار الكود الخاص وبطاقة الدور عند التسجيل.
                </p>
              </button>

              <button
                type="button"
                disabled={busy || !codesSystemEnabled}
                onClick={() =>
                  patchLaunch(
                    { earlyAccessEnabled: !earlyAccessEnabled },
                    !earlyAccessEnabled
                      ? 'تم تشغيل بوابة الدخول المبكر بالأكواد.'
                      : 'تم إيقاف الدخول المبكر بالأكواد للجميع.'
                  )
                }
                className={`rounded-xl border p-3 text-right transition-colors cursor-pointer disabled:opacity-50 ${
                  earlyAccessEnabled && codesSystemEnabled
                    ? 'border-emerald-500/50 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] text-[#64748b]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span>فتح الموقع بالكود الخاص</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                    {earlyAccessEnabled && codesSystemEnabled ? 'شغّال' : 'متوقف'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] opacity-85">
                  السماح للأشخاص الذين فعّلت أكوادهم بفتح الموقع قبل الافتتاح.
                </p>
              </button>

              <button
                type="button"
                disabled={busy || !codesSystemEnabled}
                onClick={() =>
                  patchLaunch(
                    { allowPersonalCodeUnlock: !allowPersonalCodeUnlock },
                    !allowPersonalCodeUnlock
                      ? 'تم السماح بالتفعيل بالكود الشخصي للصداقة (#shortCode).'
                      : 'تم قصر التفعيل على أكواد التذاكر (FDFD-XXXX) فقط.'
                  )
                }
                className={`rounded-xl border p-3 text-right transition-colors cursor-pointer disabled:opacity-50 ${
                  allowPersonalCodeUnlock && codesSystemEnabled
                    ? 'border-emerald-500/50 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] text-[#64748b]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span>كود الشخص للصداقة (#XXXX)</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                    {allowPersonalCodeUnlock && codesSystemEnabled ? 'شغّال' : 'متوقف'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] opacity-85">
                  يسمح بالتفعيل ودخول الموقع باستخدام الكود الشخصي للمستخدم.
                </p>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleCreateCode}
            className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
              <h4 className="text-sm font-extrabold">إنشاء كود دخول خاص أو ربطه بكود الشخص نفسه</h4>
            </div>
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
              يمكنك إصدار كود عشوائي، أو إدخال كود الشخص نفسه في فضفض (مثل <span className="font-mono" dir="ltr">#4821</span>) ليقدر الناس يضيفونه منه ويدخل هو الموقع بنفس الكود.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="font-semibold block">اسم الشخص (لتمييزه)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={newCodeLabel}
                  onChange={(e) => setNewCodeLabel(e.target.value)}
                  placeholder="مثال: أحمد VIP"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">كود الشخص نفسه (#shortCode — اختياري)</span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={16}
                  value={newCodeFriend}
                  onChange={(e) => setNewCodeFriend(e.target.value.toUpperCase())}
                  placeholder="#4821"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">كود التذكرة (فارغ = توليد عشوائي)</span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={24}
                  value={newCodeCustom}
                  onChange={(e) => setNewCodeCustom(e.target.value.toUpperCase())}
                  placeholder="FDFD-VIP1"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono uppercase"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">البريد (اختياري لربطه بالانتظار)</span>
                <input
                  type="email"
                  dir="ltr"
                  maxLength={120}
                  value={newCodeEmail}
                  onChange={(e) => setNewCodeEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">عدد المستخدمين المسموح</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newCodeMaxUses}
                  onChange={(e) => setNewCodeMaxUses(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">ينتهي بعد (ساعات — فارغ = مفتوح)</span>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={newCodeExpireHours}
                  onChange={(e) => setNewCodeExpireHours(e.target.value)}
                  placeholder="24"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
                />
              </label>
              <label className="sm:col-span-2 lg:col-span-3 space-y-1">
                <span className="font-semibold block">ملاحظة إدارية (اختياري)</span>
                <input
                  type="text"
                  maxLength={160}
                  value={newCodeNote}
                  onChange={(e) => setNewCodeNote(e.target.value)}
                  placeholder="صديق / تجربة أولى"
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء وتفعيل كود فوري</span>
            </button>
          </form>

          {/* Quick toggle for existing Fadfad users' personal friend codes */}
          {knownUsers.length > 0 && (
            <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
                <h4 className="text-sm font-extrabold">
                  التحكم بأكواد مستخدمي فضفض الشخصية ({knownUsers.length})
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                {knownUsers.slice(0, 30).map((u) => (
                  <div
                    key={u.userId}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                      u.unlocked
                        ? 'border-emerald-400/50 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block font-mono font-extrabold text-xs" dir="ltr">
                        #{u.shortCode}
                      </span>
                      <span className="block text-[10px] text-[#64748b] dark:text-[#9aa7c2] truncate">
                        {u.displayName || 'مستخدم فضفض'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleKnownUserAccess(u)}
                      className={`h-7 px-2.5 rounded-lg text-[10px] font-bold cursor-pointer shrink-0 ${
                        u.unlocked
                          ? 'border border-amber-400/60 text-amber-800 dark:text-amber-300 bg-white dark:bg-[#111829]'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {u.unlocked ? 'إيقاف' : 'فتح له'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3">
            <h4 className="text-sm font-extrabold">
              الأكواد المُصدرة ({codes.length}) — المفعّلة حالياً: {activeCodesCount}
            </h4>
            {codes.length === 0 ? (
              <p className="text-[#64748b] dark:text-[#9aa7c2] text-center py-4">
                لا توجد أكواد بعد. أنشئ كوداً بالأعلى أو عندما يسجّل زائر في صفحة الافتتاح سيصدر له كود تلقائياً.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {codes.map((c) => {
                  const expired = Boolean(c.expiresAt && Date.now() > c.expiresAt);
                  const exhausted = c.usesCount >= c.maxUses;
                  return (
                    <div
                      key={c.code}
                      className={`rounded-xl border p-3.5 flex flex-col gap-2.5 ${
                        c.enabled && !expired
                          ? 'border-emerald-400/45 bg-emerald-50/40 dark:bg-emerald-950/15'
                          : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold tracking-wider" dir="ltr">
                            {c.code}
                          </span>
                          {c.friendCode && (
                            <span
                              className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-800 dark:text-sky-300 font-mono text-[10px] font-bold"
                              dir="ltr"
                            >
                              #{c.friendCode}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              c.enabled && !expired
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : expired
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {c.enabled && !expired
                              ? 'مفعّل'
                              : expired
                              ? 'منتهي'
                              : 'موقوف'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-[10px] font-bold">
                            الاستخدام: {c.usesCount}/{c.maxUses}
                            {exhausted ? ' (مكتمل)' : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handlePatchCode(
                                c.code,
                                { enabled: !c.enabled },
                                !c.enabled
                                  ? `تم تفعيل الكود ${c.code} لفتح الموقع.`
                                  : `تم إيقاف الكود ${c.code} وطرد أي جلسة نشطة به.`
                              )
                            }
                            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg font-bold cursor-pointer ${
                              c.enabled
                                ? 'border border-amber-400/60 text-amber-800 dark:text-amber-300 bg-white dark:bg-[#111829]'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            {c.enabled ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                            <span>{c.enabled ? 'إيقاف' : 'تفعيل'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(`c-${c.code}`, c.code, `تم نسخ الكود ${c.code}`)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] font-bold cursor-pointer"
                          >
                            {copiedKey === `c-${c.code}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>الكود</span>
                          </button>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `l-${c.code}`,
                                  magicLinkFor(c.friendCode || c.code),
                                  'تم نسخ الرابط السحري — أرسله للشخص وسيُفتح له الموقع مباشرة!'
                                )
                              }
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#4353e5]/40 text-[#3340b8] dark:text-[#a5b4fc] bg-white dark:bg-[#111829] font-bold cursor-pointer"
                            >
                              {copiedKey === `l-${c.code}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                              <span>رابط دخول</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `r-${c.code}`,
                                  refLinkFor(c.friendCode || c.code),
                                  'تم نسخ رابط الدعوة والإضافة الخاص بهذا الكود!'
                                )
                              }
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-teal-400/50 text-teal-800 dark:text-teal-300 bg-white dark:bg-[#111829] font-bold cursor-pointer"
                            >
                              {copiedKey === `r-${c.code}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <UserPlus className="w-3.5 h-3.5" />}
                              <span>رابط دعوة</span>
                            </button>
                          {c.email && isValidEmailStr(c.email) && (
                            <button
                              type="button"
                              disabled={busy || !emailStatus?.configured}
                              onClick={() => handleSendPersonalInviteEmail(c.email, c.code, c.label)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-sky-400/50 text-sky-700 dark:text-sky-300 bg-white dark:bg-[#111829] font-bold cursor-pointer disabled:opacity-45"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>إرسال</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handlePatchCode(
                                c.code,
                                { resetUses: true, bumpTokenVersion: true },
                                `تم تصفير استخدام الكود ${c.code} وإبطال الجلسات القديمة.`
                              )
                            }
                            title="تصفير العداد وطرد الجلسة القديمة"
                            className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteCode(c.code)}
                            aria-label="حذف الكود"
                            className="p-1.5 rounded-lg border border-red-300/60 text-red-600 dark:text-red-400 bg-white dark:bg-[#111829] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {(c.label || c.email || c.note) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
                          {c.label && <span className="font-bold text-[#1e293b] dark:text-[#e2e8f0]">{c.label}</span>}
                          {c.email && <span className="font-mono" dir="ltr">{c.email}</span>}
                          {c.note && <span>{c.note}</span>}
                          {c.expiresAt && (
                            <span>ينتهي: {new Date(c.expiresAt).toLocaleString('ar-IQ')}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: Waitlist CRM */}
      {subTab === 'waitlist' && (
        <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
              <h4 className="text-sm font-extrabold">
                قائمة الانتظار ({waitlist.length}) — بريد صالح: {validWaitlistEmails.length}
              </h4>
            </div>
            {waitlist.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'wl-all',
                      validWaitlistEmails.join('\n'),
                      `تم نسخ ${validWaitlistEmails.length} بريد صالح.`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] font-bold cursor-pointer"
                >
                  {copiedKey === 'wl-all' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>نسخ الإيميلات</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                {confirmClear ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleClearWaitlist}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      تأكيد المسح
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-red-300/60 text-red-600 dark:text-red-400 font-bold cursor-pointer"
                  >
                    مسح القائمة
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#64748b] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={wlSearch}
                onChange={(e) => setWlSearch(e.target.value)}
                placeholder="ابحث بالإيميل أو الاسم أو الكود..."
                className="w-full h-9 pr-8 pl-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all' as const, label: 'الكل' },
                { id: 'valid' as const, label: 'بريد صالح' },
                { id: 'unlocked' as const, label: 'مفتوح له' },
                { id: 'waiting' as const, label: 'بالانتظار' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setWlFilter(f.id)}
                  className={`h-9 px-2.5 rounded-lg border font-bold cursor-pointer ${
                    wlFilter === f.id
                      ? 'border-[#4353e5] bg-[#4353e5] text-white'
                      : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredWaitlist.length === 0 ? (
            <p className="text-[#64748b] dark:text-[#9aa7c2] py-5 text-center">
              لا توجد نتائج مطابقة حالياً.
            </p>
          ) : (
            <div className="divide-y divide-[#dde3ee] dark:divide-[#1e2a42] max-h-[420px] overflow-y-auto">
              {filteredWaitlist.map((w) => {
                const valid = isValidEmailStr(w.contact);
                return (
                  <div
                    key={w.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {w.position && (
                          <span className="px-1.5 py-0.5 rounded bg-[#4353e5]/10 text-[#3340b8] dark:text-[#a5b4fc] font-mono text-[10px] font-bold">
                            #{w.position}
                          </span>
                        )}
                        <p className="font-mono font-bold truncate" dir="ltr">
                          {w.contact}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            valid
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {valid ? 'بريد صالح' : 'اسم/ليس بريداً'}
                        </span>
                        {w.code && (
                          <span className="px-1.5 py-0.5 rounded bg-[#f1f5f9] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-[10px] font-bold" dir="ltr">
                            {w.code}
                          </span>
                        )}
                        {w.friendCode && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 dark:text-sky-300 font-mono text-[10px] font-bold" dir="ltr">
                            #{w.friendCode}
                          </span>
                        )}
                        {w.referredByCode && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-800 dark:text-violet-300 text-[10px] font-bold">
                            بدعوة من: {w.referredByCode}
                          </span>
                        )}
                        {typeof w.referralsCount === 'number' && w.referralsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-800 dark:text-teal-300 text-[10px] font-bold">
                            جلب {w.referralsCount}
                          </span>
                        )}
                        {valid && w.welcomeEmailSent !== undefined && (
                          <span
                            title={w.welcomeEmailError || ''}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              w.welcomeEmailSent
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {w.welcomeEmailSent ? 'وصلته رسالة التسجيل' : 'لم تصل رسالة التسجيل'}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            w.unlocked
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {w.unlocked ? 'مفتوح له الدخول' : 'بالانتظار'}
                        </span>
                      </div>
                      {w.note && (
                        <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] truncate">
                          {w.note}
                        </p>
                      )}
                      {w.welcomeEmailError && (
                        <p className="text-[10px] text-rose-600 dark:text-rose-400 truncate" dir="ltr">
                          {w.welcomeEmailError}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleWaitlistAccess(w)}
                        className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg font-bold cursor-pointer ${
                          w.unlocked
                            ? 'border border-amber-400/60 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {w.unlocked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                        <span>{w.unlocked ? 'إغلاق دخوله' : 'فتح الموقع له'}</span>
                      </button>
                      {valid && (
                        <button
                          type="button"
                          disabled={busy || !emailStatus?.configured}
                          onClick={() => handleResendWelcomeEmail(w)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-teal-400/50 text-teal-800 dark:text-teal-300 font-bold cursor-pointer disabled:opacity-45"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>رسالة تسجيل</span>
                        </button>
                      )}
                      {w.code && (
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `wl-${w.id}`,
                              magicLinkFor(w.friendCode || w.code!),
                              'تم نسخ رابط الفتح المباشر لهذا الشخص!'
                            )
                          }
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#4353e5]/40 text-[#3340b8] dark:text-[#a5b4fc] font-bold cursor-pointer"
                        >
                          {copiedKey === `wl-${w.id}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                          <span>الرابط</span>
                        </button>
                      )}
                      {w.code && valid && (
                        <button
                          type="button"
                          disabled={busy || !emailStatus?.configured}
                          onClick={() => handleSendPersonalInviteEmail(w.contact, w.code!, w.note)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-sky-400/50 text-sky-700 dark:text-sky-300 font-bold cursor-pointer disabled:opacity-45"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>دعوة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteWaitlistEntry(w.id)}
                        aria-label="حذف المسجل"
                        className="p-1.5 rounded-lg border border-red-300/50 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: Real Email Notifications (Resend) */}
      {subTab === 'email' && (
        <div className="space-y-4">
          {/* Auto Welcome Email Settings Card */}
          <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
                <h4 className="text-sm font-extrabold">
                  رسالة التأكيد التلقائية فور تسجيل الإيميل
                </h4>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  patchLaunch(
                    { welcomeEmailEnabled: !welcomeEmailEnabled },
                    !welcomeEmailEnabled
                      ? 'تم تفعيل الإرسال التلقائي فور تسجيل أي بريد.'
                      : 'تم إيقاف رسالة التأكيد التلقائية.'
                  )
                }
                className={`h-8 px-3 rounded-lg font-bold cursor-pointer ${
                  welcomeEmailEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[#dde3ee] dark:border-[#1e2a42] text-[#64748b]'
                }`}
              >
                {welcomeEmailEnabled ? 'مفعّلة تلقائياً' : 'متوقفة'}
              </button>
            </div>
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
              تصل هذه الرسالة تلقائياً لكل شخص يسجّل بريده في صفحة الافتتاح مع رقم دوره وكوده الخاص وكوده الشخصي للصداقة ورابط دعوته.
            </p>
            <label className="space-y-1 block">
              <span className="font-semibold block">عنوان رسالة التسجيل</span>
              <input
                type="text"
                maxLength={120}
                value={welcomeEmailSubject}
                onChange={(e) => setWelcomeEmailSubject(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold block">نص الرسالة</span>
              <textarea
                rows={3}
                maxLength={500}
                value={welcomeEmailBody}
                onChange={(e) => setWelcomeEmailBody(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                patchLaunch(
                  {
                    welcomeEmailEnabled,
                    welcomeEmailSubject: welcomeEmailSubject.trim() || 'تم تسجيلك في فضفض!',
                    welcomeEmailBody:
                      welcomeEmailBody.trim() ||
                      'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.',
                  },
                  'تم حفظ رسالة التأكيد التلقائية بنجاح.'
                )
              }
              className="h-9 px-4 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              حفظ رسالة التسجيل التلقائية
            </button>
          </div>

          <form
            onSubmit={handleSendLaunchEmails}
            className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
                <h4 className="text-sm font-extrabold">إرسال إيميل حقيقي لقائمة الانتظار (Resend)</h4>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                  emailStatus?.configured
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                }`}
              >
                {emailStatus?.configured
                  ? `متصل (${emailStatus.from || 'Resend'})`
                  : 'بانتظار RESEND_API_KEY على الخادم'}
              </span>
            </div>

            {isSandboxSender && (
              <div className="rounded-xl border border-amber-400/55 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 space-y-1.5 text-amber-950 dark:text-amber-100">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>وضع التجربة مفعّل حالياً (onboarding@resend.dev)</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">
                  ربطك مع Resend <strong>شغّال 100%</strong>، لكن العنوان الافتراضي{' '}
                  <span className="font-mono" dir="ltr">onboarding@resend.dev</span> يسمح Resend بالإرسال منه{' '}
                  <strong>لبريد حسابك فقط</strong> (لذلك يظهر خطأ 403 عند الإرسال لغيرك).
                </p>
                <p className="text-[11px] leading-relaxed opacity-90">
                  للإرسال لجميع الإيميلات: وثّق نطاقك في{' '}
                  <span className="font-mono" dir="ltr">resend.com/domains</span> ثم أضف متغير{' '}
                  <span className="font-mono" dir="ltr">EMAIL_FROM</span> في Hostless بصيغة{' '}
                  <span className="font-mono" dir="ltr">فضفض &lt;noreply@yourdomain.com&gt;</span>.
                </p>
              </div>
            )}

            {/* Quick 1-click test email (clean non-overlapping mobile layout) */}
            <div className="space-y-2 p-3.5 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]">
              <label className="font-bold block text-[11px]">
                بريدك لاختبار الإرسال الفوري
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  dir="ltr"
                  inputMode="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="name@gmail.com"
                  className="flex-1 h-10 px-3 rounded-lg bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-left"
                />
                <button
                  type="button"
                  disabled={testingEmail || !emailStatus?.configured || !testEmailTo.trim()}
                  onClick={handleTestEmail}
                  className="h-10 px-4 rounded-lg border border-[#4353e5]/45 text-[#3340b8] dark:text-[#a5b4fc] bg-white dark:bg-[#111829] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {testingEmail ? 'جاري الاختبار...' : 'اختبار إرسال إيميل'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="space-y-1 block">
                <span className="font-semibold block">عنوان الإيميل الجماعي</span>
                <input
                  type="text"
                  maxLength={120}
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-semibold block">نص الرسالة</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
                />
              </label>
            </div>

            {emailFeedback && (
              <p
                className={`text-[11px] font-bold leading-relaxed ${
                  emailFeedback.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {emailFeedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={sendingEmails || !emailStatus?.configured || validWaitlistEmails.length === 0}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#0f8b76] hover:bg-[#0c7462] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingEmails
                  ? 'جاري الإرسال...'
                  : `إرسال الإيميل الآن إلى (${validWaitlistEmails.length}) بريد صالح`}
              </span>
            </button>
          </form>

          <AiProviderStatusCard adminToken={adminToken} />
        </div>
      )}
    </div>
  );
}

interface UpdateDraft {
  id: string | null;
  version: string;
  title: string;
  summary: string;
  detailsText: string;
  category: UpdateCategory;
  dateLabel: string;
  pinned: boolean;
  published: boolean;
}

function makeEmptyUpdateDraft(): UpdateDraft {
  return {
    id: null,
    version: 'v3.4',
    title: '',
    summary: '',
    detailsText: '',
    category: 'feature',
    dateLabel: new Intl.DateTimeFormat('ar-IQ', { month: 'long', year: 'numeric' }).format(new Date()),
    pinned: false,
    published: true,
  };
}

export function AdminUpdatesTab({
  adminToken,
  showToast,
}: {
  adminToken: string;
  showToast: (msg: string) => void;
}) {
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<UpdateDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadUpdates = useCallback(async () => {
    setLoading(true);
    try {
      if (cloudUser) {
        const cloudItems = await fetchCloudUpdates(true).catch(() => []);
        if (cloudItems.length > 0) {
          setUpdates(cloudItems);
          return;
        }
      }
      const res = await fetch('/api/admin/updates', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.updates)) {
        setUpdates(data.updates);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, cloudUser]);

  useEffect(() => {
    loadUpdates();
  }, [loadUpdates]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || busy) return;
    setFormError(null);
    if (!draft.title.trim()) {
      setFormError('أضف عنواناً للتحديث.');
      return;
    }
    const details = draft.detailsText
      .split('\n')
      .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
      .filter(Boolean);
    const payload = {
      version: draft.version.trim(),
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      details,
      category: draft.category,
      dateLabel: draft.dateLabel.trim(),
      pinned: draft.pinned,
      published: draft.published,
    };
    setBusy(true);
    try {
      const res = await fetch(
        draft.id ? `/api/admin/updates/${encodeURIComponent(draft.id)}` : '/api/admin/updates',
        {
          method: draft.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFormError(data.message || 'تعذر حفظ التحديث.');
        return;
      }
      if (Array.isArray(data.updates)) setUpdates(data.updates);
      if (cloudUser && data.update) {
        await saveCloudUpdate(data.update, !draft.id).catch(() => {
          showToast('حُفظ محلياً لكن تعذر الحفظ في السحابة.');
        });
      }
      setDraft(null);
      showToast(draft.id ? 'تم تعديل التحديث.' : 'تمت إضافة التحديث ونشره مباشرة.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPatch = async (item: UpdateItem, patch: Partial<Pick<UpdateItem, 'published' | 'pinned'>>) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/updates/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.updates)) {
        setUpdates(data.updates);
        if (cloudUser && data.update) {
          await saveCloudUpdate(data.update, false).catch(() => {});
        }
        showToast('تم تحديث الحالة.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/updates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.updates)) {
        setUpdates(data.updates);
        if (cloudUser) {
          await deleteCloudUpdate(id).catch(() => {});
        }
        setConfirmDeleteId(null);
        showToast('تم حذف التحديث.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <CloudSyncCard onSynced={setCloudUser} showToast={showToast} />

      {/* Top Bar */}
      <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#4353e5] dark:text-[#818cf8]" />
            <h3 className="text-base font-extrabold">إدارة صفحة التحديثات ({updates.length})</h3>
          </div>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
            كل تحديث يُحفظ هنا يظهر مباشرة للزوار في نافذة «التحديثات» المرتّبة زمنياً مع التصفية والتثبيت.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setDraft(makeEmptyUpdateDraft());
            }}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تحديث جديد</span>
          </button>
          <button
            type="button"
            onClick={loadUpdates}
            aria-label="تحديث القائمة"
            className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Editor Form */}
      {draft && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#4353e5]/40 bg-white dark:bg-[#111829] p-5 space-y-4 text-xs shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[#dde3ee] dark:border-[#1e2a42] pb-3">
            <h4 className="text-sm font-extrabold">
              {draft.id ? 'تعديل التحديث' : 'إضافة تحديث جديد'}
            </h4>
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="إغلاق المحرر"
              className="p-1 text-[#64748b] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="font-semibold block">رقم الإصدار</span>
              <input
                type="text"
                dir="ltr"
                maxLength={24}
                value={draft.version}
                onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                placeholder="v3.4"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold block">التصنيف</span>
              <select
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value as UpdateCategory })}
                className="w-full h-9 px-2.5 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-bold"
              >
                {UPDATE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="font-semibold block">تسمية التاريخ</span>
              <input
                type="text"
                maxLength={48}
                value={draft.dateLabel}
                onChange={(e) => setDraft({ ...draft, dateLabel: e.target.value })}
                placeholder="ديسمبر 2026"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
            <label className="sm:col-span-4 space-y-1">
              <span className="font-semibold block">عنوان التحديث</span>
              <input
                type="text"
                maxLength={120}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="صفحة الافتتاح والتحديثات ودعم الذكاء الاصطناعي المتعدد"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
            <label className="sm:col-span-4 space-y-1">
              <span className="font-semibold block">ملخص قصير</span>
              <textarea
                rows={2}
                maxLength={320}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="وصف سريع ومختصر يوضح فائدة هذا التحديث..."
                className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
              />
            </label>
            <label className="sm:col-span-4 space-y-1">
              <span className="font-semibold block">النقاط التفصيلية (نقطة واحدة في كل سطر)</span>
              <textarea
                rows={4}
                value={draft.detailsText}
                onChange={(e) => setDraft({ ...draft, detailsText: e.target.value })}
                placeholder={'إضافة عد تنازلي متحرك لصفحة الافتتاح\nتنظيم سجل التحديثات مع التصفية حسب النوع\nدعم أي مزود ذكاء اصطناعي متوافق'}
                className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-y"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.published}
                onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">منشور وظاهر للزوار</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">تثبيت في أعلى القائمة</span>
            </label>
          </div>

          {formError && (
            <p className="text-xs font-bold text-red-600 dark:text-red-400" role="alert">
              {formError}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'جاري الحفظ...' : draft.id ? 'حفظ التعديل' : 'نشر التحديث'}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="h-10 px-4 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] font-semibold cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="space-y-3">
        {updates.map((u) => {
          const cat = UPDATE_CATEGORIES.find((c) => c.id === u.category) || UPDATE_CATEGORIES[0];
          const Icon = cat.icon;
          return (
            <div
              key={u.id}
              className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-[#0f172a] dark:bg-white/10 text-white font-mono font-bold" dir="ltr">
                    {u.version}
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold ${cat.cls}`}>
                    <Icon className="w-3 h-3" />
                    <span>{cat.label}</span>
                  </span>
                  {u.pinned && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold">
                      <Pin className="w-3 h-3" />
                      <span>مثبّت</span>
                    </span>
                  )}
                  {!u.published && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                      مخفي (مسودة)
                    </span>
                  )}
                  {u.dateLabel && (
                    <span className="text-[#64748b] dark:text-[#9aa7c2]">{u.dateLabel}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickPatch(u, { pinned: !u.pinned })}
                    title={u.pinned ? 'إلغاء التثبيت' : 'تثبيت بالأعلى'}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      u.pinned
                        ? 'border-amber-400 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] text-[#64748b]'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickPatch(u, { published: !u.published })}
                    title={u.published ? 'إخفاء عن الزوار' : 'نشر للزوار'}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-bold cursor-pointer"
                  >
                    {u.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{u.published ? 'إخفاء' : 'نشر'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setDraft({
                        id: u.id,
                        version: u.version,
                        title: u.title,
                        summary: u.summary,
                        detailsText: u.details.join('\n'),
                        category: u.category,
                        dateLabel: u.dateLabel,
                        pinned: u.pinned,
                        published: u.published,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-bold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                  {confirmDeleteId === u.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(u.id)}
                        className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        تأكيد
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(u.id)}
                      aria-label="حذف التحديث"
                      className="p-1.5 rounded-lg border border-red-300/60 text-red-600 dark:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-extrabold">{u.title}</h4>
                {u.summary && (
                  <p className="text-xs text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                    {u.summary}
                  </p>
                )}
              </div>

              {u.details.length > 0 && (
                <ul className="space-y-1 pt-1 text-xs text-[#334155] dark:text-[#cbd5e1] list-disc list-inside">
                  {u.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
