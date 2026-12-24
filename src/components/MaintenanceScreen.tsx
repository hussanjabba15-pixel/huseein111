import { Clock, Moon, RefreshCw, Sun, Wrench } from 'lucide-react';
import { useRef } from 'react';
import type { ThemeMode } from '../types';

interface MaintenanceScreenProps {
  message?: string;
  eta?: string;
  retrying?: boolean;
  theme: ThemeMode;
  onRetry: () => void;
  onToggleTheme: () => void;
  onSecretAdminTrigger: () => void;
}

export default function MaintenanceScreen({
  message,
  eta,
  retrying = false,
  theme,
  onRetry,
  onToggleTheme,
  onSecretAdminTrigger,
}: MaintenanceScreenProps) {
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleSecretTap = () => {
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

  return (
    <div className="min-h-[100dvh] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] flex flex-col">
      <header className="h-14 border-b border-[#dde3ee] dark:border-[#1f293d] bg-white/90 dark:bg-[#131926]/90 px-4 sm:px-6 flex items-center justify-between">
        <button
          type="button"
          onClick={handleSecretTap}
          className="font-display text-lg font-extrabold text-[#3b4cca] dark:text-[#818cf8] select-none cursor-default"
        >
          فضفض
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="تبديل المظهر"
          className="p-2 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#9aa7c2] cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[#fbbf24]" /> : <Moon className="w-4 h-4 text-[#3b4cca]" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-7 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-600 dark:text-amber-300">
            <Wrench className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#eef2ff]">
              الموقع قيد التحديث الآن
            </h1>
            <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
              {message?.trim() ||
                'نعمل حالياً على تحسينات وتحديثات جديدة لمنصة فضفض لنقدم لك تجربة أسرع وأكثر أماناً. نرجعلك بعد قليل!'}
            </p>
          </div>

          {eta?.trim() && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs font-bold text-[#3b4cca] dark:text-[#a5b4fc]">
              <Clock className="w-4 h-4 shrink-0" />
              <span>الوقت المتوقع للعودة: {eta.trim()}</span>
            </div>
          )}

          <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white dark:text-[#0b0f19] text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
              <span>{retrying ? 'جاري التحقق...' : 'تحقق الآن'}</span>
            </button>
          </div>

          <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
            دردشاتك وأصدقاؤك محفوظون بالكامل ولا يتأثرون بالتحديث.
          </p>
        </div>
      </main>
    </div>
  );
}
