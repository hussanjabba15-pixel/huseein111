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
    window.setTimeout(() => setNudge(false), 500);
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
    }, 150);
  };

  return (
    <div
      onClick={triggerNudge}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 dark:bg-black/75 backdrop-blur-xs select-none overscroll-contain"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-6 text-center shadow-lg space-y-5 transition-transform duration-200 ${
          nudge ? 'animate-bounce' : ''
        }`}
      >
        <div className="space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0d746b]/10 dark:bg-[#14b8a6]/15 border border-[#0d746b]/25 dark:border-[#2dd4bf]/30 flex items-center justify-center text-2xl">
            👋
          </div>
          <h2 className="text-lg font-bold text-[#0f1f1d] dark:text-[#eef4f2] tracking-tight leading-snug">
            حتى نختصر السؤال المكرر بالشات.. إنت؟
          </h2>
          <p className="text-xs text-[#526562] dark:text-[#94aba7] leading-relaxed">
            يجب تحديد جنسك للمتابعة وبدء المحادثة داخل سمَر. اختيارك سيظهر للطرف الآخر لتسهيل التعارف.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => choose('boy')}
            className={`flex flex-col items-center justify-center gap-1.5 py-4 px-4 rounded-xl border font-bold text-sm transition-all cursor-pointer ${
              selected === 'boy'
                ? 'border-[#0d746b] dark:border-[#2dd4bf] bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615] scale-95'
                : 'border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf]'
            }`}
          >
            <span className="text-2xl">👦</span>
            <span className="text-base font-bold">ولد</span>
          </button>

          <button
            type="button"
            onClick={() => choose('girl')}
            className={`flex flex-col items-center justify-center gap-1.5 py-4 px-4 rounded-xl border font-bold text-sm transition-all cursor-pointer ${
              selected === 'girl'
                ? 'border-[#0d746b] dark:border-[#2dd4bf] bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615] scale-95'
                : 'border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf]'
            }`}
          >
            <span className="text-2xl">👧</span>
            <span className="text-base font-bold">بنية</span>
          </button>
        </div>
      </div>
    </div>
  );
}
