import { Download, Send, Sparkles, X } from 'lucide-react';
import { downloadHarmonyStoryCard } from '../lib/storyCard';
import type { HarmonyResult } from '../types';

interface HarmonyCardProps {
  harmony: HarmonyResult;
  sharedBy?: string | null;
  onClose?: () => void;
  onUsePrompt?: (prompt: string) => void;
}

const BREAKDOWN_LABELS: Array<{ key: keyof NonNullable<HarmonyResult['breakdown']>; label: string }> = [
  { key: 'intellectual', label: 'الانسجام الفكري' },
  { key: 'warmth', label: 'دفء التفاعل' },
  { key: 'balance', label: 'توازن الحوار' },
  { key: 'listening', label: 'طاقة الاستماع' },
];

export default function HarmonyCard({
  harmony,
  sharedBy,
  onClose,
  onUsePrompt,
}: HarmonyCardProps) {
  const score = Math.max(0, Math.min(100, harmony.score));
  const strokeDash = 2 * Math.PI * 24;
  const dashOffset = strokeDash * (1 - score / 100);

  return (
    <div className="rounded-xl border border-[#3b4cca]/30 dark:border-[#818cf8]/35 bg-gradient-to-br from-[#eef1ff] via-white to-[#f0faf7] dark:from-[#161e34] dark:via-[#131926] dark:to-[#112422] p-3.5 shadow-sm space-y-3">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                strokeWidth="4.5"
                className="stroke-[#dde3ee] dark:stroke-[#232f48]"
              />
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={strokeDash}
                strokeDashoffset={dashOffset}
                className="stroke-[#3b4cca] dark:stroke-[#5eead4] transition-all duration-700"
              />
            </svg>
            <span className="absolute text-xs font-mono font-extrabold text-[#111827] dark:text-[#eef2ff] tabular-nums">
              {score}%
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#3b4cca] dark:text-[#818cf8]">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">تحليل التناغم الاحترافي</span>
              {sharedBy && (
                <span className="text-[#64748b] dark:text-[#9aa7c2] font-mono shrink-0">
                  · #{sharedBy}
                </span>
              )}
            </div>
            <h4 className="text-sm font-extrabold text-[#111827] dark:text-[#eef2ff] truncate">
              {harmony.title}
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => downloadHarmonyStoryCard(harmony)}
            title="تحميل بطاقة للمشاركة على ستوري إنستا/تيك توك"
            className="p-1.5 rounded-lg border border-[#3b4cca]/25 dark:border-[#818cf8]/30 bg-white/80 dark:bg-[#0d111a]/70 text-[#3b4cca] dark:text-[#a5b4fc] hover:bg-[#3b4cca] hover:text-white transition-colors cursor-pointer"
            aria-label="تحميل بطاقة التناغم"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer"
              aria-label="إغلاق بطاقة التناغم"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {harmony.summary && (
        <p className="text-xs text-[#334155] dark:text-[#cbd5e1] leading-relaxed">
          {harmony.summary}
        </p>
      )}

      {harmony.breakdown && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">
          {BREAKDOWN_LABELS.map((item) => {
            const val = Math.max(0, Math.min(100, harmony.breakdown?.[item.key] ?? score));
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-[#475569] dark:text-[#94a3b8]">{item.label}</span>
                  <span className="font-mono text-[#3b4cca] dark:text-[#5eead4] tabular-nums">
                    {val}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#dde3ee] dark:bg-[#1f293d] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#3b4cca] to-[#2e7d6b] dark:from-[#818cf8] dark:to-[#5eead4] transition-all duration-700"
                    style={{ width: `${val}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {harmony.sharedVibes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {harmony.sharedVibes.map((vibe, idx) => (
            <span
              key={idx}
              className="px-2 py-0.5 rounded-md border border-[#3b4cca]/20 dark:border-[#818cf8]/25 bg-white/80 dark:bg-[#0d111a]/60 text-[10px] font-bold text-[#3b4cca] dark:text-[#c7d2fe]"
            >
              {vibe}
            </span>
          ))}
        </div>
      )}

      {harmony.nextPrompt && (
        <div className="rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white/85 dark:bg-[#0d111a]/70 p-2.5 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#111827] dark:text-[#eef2ff] leading-relaxed">
            «{harmony.nextPrompt}»
          </p>
          {onUsePrompt && (
            <button
              type="button"
              onClick={() => onUsePrompt(harmony.nextPrompt)}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3 rotate-180" />
              <span>أرسلها</span>
            </button>
          )}
        </div>
      )}

      {harmony.tip && (
        <p className="text-[11px] text-[#2e7d6b] dark:text-[#5eead4] font-semibold">
          نصيحة الجلسة: {harmony.tip}
        </p>
      )}
    </div>
  );
}
