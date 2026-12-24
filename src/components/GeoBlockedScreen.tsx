import { KeyRound, Moon, RefreshCw, ShieldAlert, Sun } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GeoAccess, ThemeMode } from '../types';

interface GeoBlockedScreenProps {
  geo: GeoAccess;
  onRetry: () => void;
  retrying: boolean;
  onExpatUnlocked: (token: string, access?: GeoAccess) => void;
  onSecretAdminTrigger: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export default function GeoBlockedScreen({
  geo,
  onRetry,
  retrying,
  onExpatUnlocked,
  onSecretAdminTrigger,
  theme,
  onToggleTheme,
}: GeoBlockedScreenProps) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const isIpBlocked = geo.reason === 'IP_BLOCKED';
  const isVpnBlocked = geo.reason === 'VPN_BLOCKED';

  const handleLogoTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current > 2500) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onSecretAdminTrigger();
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code
      .normalize('NFKC')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, '')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .trim()
      .replace(/\s+/g, '')
      .toUpperCase();
    if (!clean || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/expat/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.expatPassToken) {
        setError(data.message || 'كود الدعوة غير صحيح أو تم استخدامه مسبقاً.');
        return;
      }
      onExpatUnlocked(data.expatPassToken, data.access);
    } catch {
      setError('تعذر الاتصال بالخادم للتحقق من الكود. حاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] fadfad-canvas flex flex-col justify-between px-6 py-8 transition-colors duration-200">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between border-b border-[#dde3ee] dark:border-[#1f293d] pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleLogoTap}
            className="font-display text-xl font-extrabold tracking-tight text-[#3b4cca] dark:text-[#818cf8] whitespace-nowrap shrink-0 select-none cursor-default"
          >
            فضفض
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
            className="w-8 h-8 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-[#4b5565] dark:text-[#818cf8] hover:border-[#3b4cca] dark:hover:border-[#818cf8] transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <span className="text-xs font-mono text-[#64748b] dark:text-[#9aa7c2] tabular-nums whitespace-nowrap shrink-0">
          {isIpBlocked ? 'NETWORK BLOCK' : isVpnBlocked ? 'VPN SHIELD' : 'IQ-ONLY GATE'}
        </span>
      </header>

      <main className="max-w-2xl w-full mx-auto my-auto py-10">
        <div className="space-y-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-red-700 dark:text-red-300">
              {isIpBlocked
                ? 'درع الحماية حظر الوصول من هذه الشبكة'
                : isVpnBlocked
                  ? 'درع الحماية رصد اتصال VPN أو Proxy'
                  : 'خارج النطاق الجغرافي المسموح'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#111827] dark:text-[#eef2ff] leading-tight [text-wrap:balance]">
              {isIpBlocked
                ? 'تم حظر هذه الشبكة إدارياً'
                : isVpnBlocked
                  ? 'يرجى إيقاف الـ VPN للدخول'
                  : 'الدخول متاح من داخل العراق فقط'}
            </h1>
            <p className="text-base text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed max-w-xl">
              {isIpBlocked
                ? 'تم تقييد الوصول من عنوان الشبكة هذا حفاظاً على أمان مجتمع فضفض.'
                : isVpnBlocked
                  ? 'لضمان حماية المستخدمين ومنع الانتحال، يرجى تعطيل أي VPN أو بروكسي ثم إعادة فحص الاتصال.'
                  : 'منصة فضفض مخصصة للمتواجدين داخل جمهورية العراق. إذا كنت مغترباً خارج العراق، يمكنك الدخول عبر كود الدعوة أدناه.'}
            </p>
          </div>

          {!isIpBlocked && (
            <form
              onSubmit={handleRedeem}
              className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                <KeyRound className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8] shrink-0" aria-hidden="true" />
                <span>بوابة المغتربين — كود دعوة لمرة واحدة</span>
              </div>
              <p className="text-xs text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                أدخل الكود الذي حصلت عليه؛ يُستخدم الكود مرة واحدة فقط ويُحفظ تصريح الدخول في متصفحك.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="FD-XXXX-XXXX"
                  maxLength={32}
                  autoComplete="off"
                  className="flex-1 min-w-0 h-11 bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] rounded-xl px-3.5 text-base font-mono tracking-wider text-center sm:text-left text-[#111827] dark:text-[#eef2ff] placeholder:text-[#8492a6] dark:placeholder:text-[#5d6b85] focus:outline-none focus:border-[#3b4cca] dark:focus:border-[#818cf8]"
                />
                <button
                  type="submit"
                  disabled={submitting || !code.trim()}
                  className="h-11 px-5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? 'جاري التحقق...' : 'تفعيل والدخول'}
                </button>
              </div>
              {error && (
                <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                  {error}
                </p>
              )}
            </form>
          )}

          <div className="border-t border-b border-[#dde3ee] dark:border-[#1f293d] py-5 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] mb-1">الموقع المكتشف</p>
              <p className="text-sm font-semibold text-[#111827] dark:text-[#eef2ff]">
                {geo.countryName}{' '}
                <span className="font-mono text-[#64748b] dark:text-[#9aa7c2]">({geo.countryCode})</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] mb-1">العنوان الشبكي</p>
              <p className="text-sm font-mono tabular-nums text-[#111827] dark:text-[#eef2ff]" dir="ltr">
                {geo.ipMasked}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] mb-1">حالة الدرع</p>
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                {isIpBlocked ? 'محظور أمنياً' : isVpnBlocked ? 'اتصال وسيط مرفوض' : 'مرفوض — خارج العراق'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-[#111827] dark:text-[#eef2ff] font-bold text-xs sm:text-sm hover:border-[#3b4cca]/60 dark:hover:border-[#818cf8]/60 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{retrying ? 'جاري التحقق...' : 'إعادة فحص الاتصال'}</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-3xl w-full mx-auto border-t border-[#dde3ee] dark:border-[#1f293d] pt-5 flex items-center justify-between text-xs text-[#64748b] dark:text-[#9aa7c2]">
        <span>فضفض · العراق فقط</span>
        <span className="font-mono">HTTP 403</span>
      </footer>
    </div>
  );
}
