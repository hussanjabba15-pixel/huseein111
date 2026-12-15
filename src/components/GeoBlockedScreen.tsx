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
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] samar-canvas flex flex-col justify-between px-6 py-8 transition-colors duration-200">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between border-b border-[#dfe6e3] dark:border-[#223238] pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleLogoTap}
            className="text-xl font-bold tracking-tight text-[#0d746b] dark:text-[#2dd4bf] whitespace-nowrap shrink-0 select-none cursor-default"
          >
            سمَر
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
            title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="w-8 h-8 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#2dd4bf] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <span className="text-xs font-mono text-[#526562] dark:text-[#94aba7] tabular-nums whitespace-nowrap shrink-0">
          IQ-ONLY GATE
        </span>
      </header>

      <main className="max-w-2xl w-full mx-auto my-auto py-10">
        <div className="space-y-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-red-700 dark:text-red-300">
              تم حظر الوصول من الخادم · خارج النطاق الجغرافي المسموح
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0f1f1d] dark:text-[#eef4f2] leading-tight [text-wrap:balance]">
              الدخول متاح من داخل العراق فقط
            </h1>
            <p className="text-base text-[#526562] dark:text-[#a6bbb7] leading-relaxed max-w-xl">
              منصة سمَر مخصصة للمتواجدين داخل جمهورية العراق. إذا كنت مغترباً خارج العراق، يمكنك الدخول
              عبر إدخال كود الدعوة الخاص بالمغتربين أدناه.
            </p>
          </div>

          <form
            onSubmit={handleRedeem}
            className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-5 shadow-xs space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
              <KeyRound className="w-4 h-4 text-[#0d746b] dark:text-[#2dd4bf] shrink-0" aria-hidden="true" />
              <span>بوابة المغتربين — كود الدعوة لمرة واحدة</span>
            </div>
            <p className="text-xs text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
              أدخل الكود الذي حصلت عليه؛ يُستخدم الكود مرة واحدة فقط ويُحفظ تصريح الدخول في متصفحك بشكل
              دائم.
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
                placeholder="SM-XXXX-XXXX"
                maxLength={32}
                autoComplete="off"
                className="flex-1 min-w-0 h-11 bg-[#f6f8f7] dark:bg-[#0b1214] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3.5 text-base font-mono tracking-wider text-center sm:text-left text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
              />
              <button
                type="submit"
                disabled={submitting || !code.trim()}
                className="h-11 px-5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? 'جاري التحقق...' : 'تفعيل الكود والدخول'}
              </button>
            </div>
            {error && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                {error}
              </p>
            )}
          </form>

          <div className="border-t border-b border-[#dfe6e3] dark:border-[#223238] py-5 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-[#526562] dark:text-[#94aba7] mb-1">الموقع المكتشف</p>
              <p className="text-sm font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
                {geo.countryName}{' '}
                <span className="font-mono text-[#526562] dark:text-[#94aba7]">({geo.countryCode})</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#526562] dark:text-[#94aba7] mb-1">العنوان الشبكي</p>
              <p className="text-sm font-mono tabular-nums text-[#0f1f1d] dark:text-[#eef4f2]" dir="ltr">
                {geo.ipMasked}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#526562] dark:text-[#94aba7] mb-1">حالة التحقق</p>
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                مرفوض — خارج العراق
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#0f1f1d] dark:text-[#eef4f2] font-bold text-xs sm:text-sm hover:border-[#0d746b]/60 dark:hover:border-[#2dd4bf]/60 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{retrying ? 'جاري التحقق...' : 'إعادة فحص الاتصال'}</span>
            </button>
            <span className="text-xs text-[#526562] dark:text-[#94aba7]">
              إذا كنت داخل العراق وتستخدم VPN، أوقفه ثم أعد الفحص.
            </span>
          </div>
        </div>
      </main>

      <footer className="max-w-3xl w-full mx-auto border-t border-[#dfe6e3] dark:border-[#223238] pt-5 flex items-center justify-between text-xs text-[#526562] dark:text-[#94aba7]">
        <span>سمَر · العراق فقط</span>
        <span className="font-mono">HTTP 403</span>
      </footer>
    </div>
  );
}
