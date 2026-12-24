import { useEffect, useState } from 'react';
import { saveStoredGender } from '../lib/storage';
import type { Gender } from '../types';

interface GenderModalProps {
  onSelectGender: (gender: Gender) => void;
}

export default function GenderModal({ onSelectGender }: GenderModalProps) {
  const [selected, setSelected] = useState<Gender | null>(null);
  const [nudge, setNudge] = useState(false);

  const triggerNudge = () => {
    setNudge(true);
    window.setTimeout(() => setNudge(false), 450);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        triggerNudge();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, []);

  const choose = (gender: Gender) => {
    setSelected(gender);
    saveStoredGender(gender);
    window.setTimeout(() => {
      onSelectGender(gender);
    }, 140);
  };

  return (
    <div
      onClick={triggerNudge}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 dark:bg-black/75 backdrop-blur-xs select-none overscroll-contain"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-6 text-center shadow-lg space-y-5 transition-transform duration-200 ${
          nudge ? 'scale-[1.02]' : ''
        }`}
      >
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#111827] dark:text-[#eef2ff] tracking-tight leading-snug">
            أهلاً بيك في فضفض
          </h2>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
            حدد جنسك مرة واحدة فقط لتسهيل التعارف داخل الجلسات، وتبقى هويتك الشخصية مخفية بالكامل.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => choose('boy')}
            className={`flex flex-col items-center justify-center gap-1 py-4 px-4 rounded-xl border font-bold text-sm transition-all cursor-pointer ${
              selected === 'boy'
                ? 'border-[#3b4cca] dark:border-[#818cf8] bg-[#3b4cca] dark:bg-[#6366f1] text-white dark:text-[#0b0f19]'
                : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca] dark:hover:border-[#818cf8]'
            }`}
          >
            <span className="text-base font-bold">ولد</span>
          </button>

          <button
            type="button"
            onClick={() => choose('girl')}
            className={`flex flex-col items-center justify-center gap-1 py-4 px-4 rounded-xl border font-bold text-sm transition-all cursor-pointer ${
              selected === 'girl'
                ? 'border-[#3b4cca] dark:border-[#818cf8] bg-[#3b4cca] dark:bg-[#6366f1] text-white dark:text-[#0b0f19]'
                : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca] dark:hover:border-[#818cf8]'
            }`}
          >
            <span className="text-base font-bold">بنية</span>
          </button>
        </div>
      </div>
    </div>
  );
}
