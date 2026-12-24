import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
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
  deleteCloudUpdate,
  deleteCloudWaitlistEntry,
  fetchCloudLaunchConfig,
  fetchCloudUpdates,
  fetchCloudWaitlist,
  saveCloudLaunchConfig,
  saveCloudUpdate,
  syncAllToCloud,
} from '../lib/cloudStore';
import type {
  AiProviderStatus,
  LaunchConfig,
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
        summary.invites > 0 ? `الأكواد (${summary.invites})` : null,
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

export function AdminLaunchTab({
  adminToken,
  showToast,
  onPreviewLaunch,
}: {
  adminToken: string;
  showToast: (msg: string) => void;
  onPreviewLaunch?: () => void;
}) {
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  const [waitlist, setWaitlist] = useState<LaunchWaitlistEntry[]>([]);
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
  const [copiedWaitlist, setCopiedWaitlist] = useState(false);

  // Editable local fields
  const [badgeText, setBadgeText] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [autoOpenOnZero, setAutoOpenOnZero] = useState(true);
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [h1, setH1] = useState('');
  const [h2, setH2] = useState('');
  const [h3, setH3] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  const hydrate = (cfg: LaunchConfig) => {
    setConfig(cfg);
    setBadgeText(cfg.badgeText || '');
    setTitle(cfg.title || '');
    setSubtitle(cfg.subtitle || '');
    setTargetInput(toDatetimeLocal(cfg.targetAt));
    setAutoOpenOnZero(Boolean(cfg.autoOpenOnZero));
    setWaitlistEnabled(Boolean(cfg.waitlistEnabled));
    setH1(cfg.highlights?.[0] || '');
    setH2(cfg.highlights?.[1] || '');
    setH3(cfg.highlights?.[2] || '');
    setCtaText(cfg.ctaText || '');
    setCtaUrl(cfg.ctaUrl || '');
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
      if (cloudUser) {
        const cloudWl = await fetchCloudWaitlist().catch(() => []);
        const merged = new Map<string, LaunchWaitlistEntry>();
        for (const w of [...cloudWl, ...serverWl]) {
          merged.set(w.contact.toLowerCase(), w);
        }
        setWaitlist(Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt));
      } else {
        setWaitlist(serverWl);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, cloudUser]);

  useEffect(() => {
    loadLaunch();
  }, [loadLaunch]);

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
        highlights,
        ctaText: ctaText.trim(),
        ctaUrl: ctaUrl.trim(),
      },
      'تم حفظ وتحديث صفحة الافتتاح فوراً.'
    );
  };

  const validWaitlistEmails = Array.from(
    new Set(
      waitlist
        .map((w) => w.contact.trim().toLowerCase())
        .filter((e) => isValidEmailStr(e))
    )
  );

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

  const handleCopyWaitlist = async () => {
    const lines = waitlist.map((w) => (w.note ? `${w.contact} — ${w.note}` : w.contact)).join('\n');
    if (!lines) return;
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedWaitlist(true);
      window.setTimeout(() => setCopiedWaitlist(false), 1800);
    } catch {}
  };

  return (
    <div className="space-y-5">
      <CloudSyncCard onSynced={setCloudUser} showToast={showToast} />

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
                ? 'صفحة الافتتاح والعد التنازلي مفعّلة للزوار الآن'
                : 'صفحة الافتتاح متوقفة (الموقع مفتوح طبيعياً)'}
            </h3>
          </div>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
            عند التفعيل تظهر شاشة عد تنازلي فاخرة للزوار فقط، بينما يبقى المالك والمشرفون داخل الموقع بشكل طبيعي.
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
              <span>معاينة الشاشة</span>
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

      {/* Config Form */}
      <form
        onSubmit={handleSaveForm}
        className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-3">
          <h4 className="text-sm font-extrabold">إعدادات العد التنازلي والمحتوى</h4>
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
              placeholder="الافتتاح الكبير قريباً"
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
              placeholder="فضفض يستعد للانطلاق بحلّة جديدة"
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
              placeholder="نجهّز لكم مساحة عراقية أسرع وأكثر هدوءاً وحماية..."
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
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoOpenOnZero}
                onChange={(e) => setAutoOpenOnZero(e.target.checked)}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">فتح الموقع تلقائياً عند الصفر</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={waitlistEnabled}
                onChange={(e) => setWaitlistEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">إظهار نموذج «ذكّرني عند الافتتاح»</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#dde3ee] dark:border-[#1e2a42]">
          <label className="space-y-1">
            <span className="font-semibold block">بطاقة تشويقية 1</span>
            <input
              type="text"
              maxLength={120}
              value={h1}
              onChange={(e) => setH1(e.target.value)}
              placeholder="درع حماية وخصوصية أشد ذكاءً"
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
              placeholder="مطابقة أسرع بين المتحدث والمستمع"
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
              placeholder="مفاجآت وأدوات AI جديدة"
              className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#dde3ee] dark:border-[#1e2a42]">
          <label className="space-y-1">
            <span className="font-semibold block">نص زر خارجي (اختياري)</span>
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
            <span className="font-semibold block">رابط الزر (https://)</span>
            <input
              type="text"
              dir="ltr"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              placeholder="https://t.me/yourchannel"
              className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="h-10 px-5 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {busy ? 'جاري الحفظ...' : 'حفظ إعدادات الافتتاح'}
        </button>
      </form>

      {/* Waitlist Viewer */}
      <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
            <h4 className="text-sm font-extrabold">
              قائمة المهتمين بالافتتاح ({waitlist.length}) — بريد صالح للإرسال: {validWaitlistEmails.length}
            </h4>
          </div>
          {waitlist.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWaitlist}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] font-bold cursor-pointer"
              >
                {copiedWaitlist ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWaitlist ? 'تم النسخ' : 'نسخ الكل'}</span>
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
                  className="px-2.5 py-1.5 rounded-lg border border-red-300/60 dark:border-red-900/60 text-red-600 dark:text-red-400 font-bold cursor-pointer"
                >
                  مسح القائمة
                </button>
              )}
            </div>
          )}
        </div>

        {waitlist.length === 0 ? (
          <p className="text-[#64748b] dark:text-[#9aa7c2] py-4 text-center">
            لا يوجد مسجلون بعد. عندما يكتب الزوار بريدهم الإلكتروني في صفحة الافتتاح سيظهرون هنا.
          </p>
        ) : (
          <div className="divide-y divide-[#dde3ee] dark:divide-[#1e2a42] max-h-60 overflow-y-auto">
            {waitlist.map((w) => {
              const valid = isValidEmailStr(w.contact);
              return (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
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
                    </div>
                    {w.note && (
                      <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] truncate">
                        {w.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteWaitlistEntry(w.id)}
                    aria-label="حذف المسجل"
                    className="p-1.5 rounded-lg border border-red-300/50 text-red-600 dark:text-red-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Real Email Notifications Panel */}
      <form
        onSubmit={handleSendLaunchEmails}
        className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3 text-xs"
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
        <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
          الآن نموذج الافتتاح يطلب <strong>بريداً إلكترونياً حقيقياً</strong> فقط حتى يتمكن Resend من التسليم الفعلي.
          أضف في Hostless (Secrets): <span className="font-mono" dir="ltr">RESEND_API_KEY</span> و{' '}
          <span className="font-mono" dir="ltr">EMAIL_FROM</span> (استخدم نطاقك الموثّق في Resend للإرسال لكل الإيميلات؛
          العنوان الافتراضي <span className="font-mono" dir="ltr">onboarding@resend.dev</span> يرسل لبريد حسابك في Resend فقط).
        </p>

        {/* Quick 1-click test email */}
        <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]">
          <input
            type="email"
            dir="ltr"
            value={testEmailTo}
            onChange={(e) => setTestEmailTo(e.target.value)}
            placeholder="بريدك لاختبار الإرسال (name@gmail.com)"
            className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
          />
          <button
            type="button"
            disabled={testingEmail || !emailStatus?.configured || !testEmailTo.trim()}
            onClick={handleTestEmail}
            className="h-9 px-4 rounded-lg border border-[#4353e5]/45 text-[#3340b8] dark:text-[#a5b4fc] bg-white dark:bg-[#111829] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {testingEmail ? 'جاري الاختبار...' : 'اختبار إرسال إيميل'}
          </button>
        </div>

        <input
          type="text"
          maxLength={120}
          value={emailSubject}
          onChange={(e) => setEmailSubject(e.target.value)}
          placeholder="عنوان الإيميل"
          className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
        />
        <textarea
          rows={2}
          maxLength={600}
          value={emailMessage}
          onChange={(e) => setEmailMessage(e.target.value)}
          placeholder="نص الرسالة..."
          className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
        />

        {emailFeedback && (
          <p
            className={`text-[11px] font-bold ${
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
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#0f8b76] hover:bg-[#0c7462] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>
            {sendingEmails
              ? 'جاري الإرسال...'
              : `إرسال الإيميل الآن إلى (${validWaitlistEmails.length}) بريد صالح`}
          </span>
        </button>
      </form>

      {/* Read-only AI Provider Status Card */}
      <AiProviderStatusCard adminToken={adminToken} />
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
