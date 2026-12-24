import { useEffect, useMemo, useState } from 'react';
import { Pin, RefreshCw, ShieldCheck, Sparkles, Wrench, X, Zap } from 'lucide-react';
import type { UpdateCategory, UpdateItem } from '../types';
import { fetchCloudUpdates } from '../lib/cloudStore';

const CATEGORY_META: Record<
  UpdateCategory,
  { label: string; cls: string; dot: string; icon: typeof Sparkles }
> = {
  feature: {
    label: 'ميزة جديدة',
    cls: 'border-[#4353e5]/35 bg-[#4353e5]/12 text-[#3340b8] dark:text-[#a5b4fc]',
    dot: 'bg-[#4353e5] dark:bg-[#818cf8]',
    icon: Sparkles,
  },
  improvement: {
    label: 'تحسين',
    cls: 'border-[#0f8b76]/35 bg-[#0f8b76]/12 text-[#0b6959] dark:text-[#5eead4]',
    dot: 'bg-[#0f8b76] dark:bg-[#2dd4bf]',
    icon: Zap,
  },
  security: {
    label: 'أمان وحماية',
    cls: 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    dot: 'bg-amber-500',
    icon: ShieldCheck,
  },
  fix: {
    label: 'إصلاح',
    cls: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    icon: Wrench,
  },
};

export default function UpdatesModal({ onClose }: { onClose: () => void }) {
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | UpdateCategory>('all');

  const fetchUpdates = () => {
    setLoading(true);
    fetchCloudUpdates(false)
      .then((cloudItems) => {
        if (cloudItems.length > 0) {
          setUpdates(cloudItems);
          return null;
        }
        return fetch('/api/updates', { cache: 'no-store' }).then((r) => r.json());
      })
      .then((d) => {
        if (d && d.ok && Array.isArray(d.updates)) {
          setUpdates(d.updates);
        }
      })
      .catch(() => {
        fetch('/api/updates', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => {
            if (d && d.ok && Array.isArray(d.updates)) setUpdates(d.updates);
          })
          .catch(() => {});
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchUpdates();
  }, []);

  const filtered = useMemo(() => {
    if (filter === 'all') return updates;
    return updates.filter((u) => u.category === filter);
  }, [filter, updates]);

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-5 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] text-[#0f172a] dark:text-[#eef2ff] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] flex items-center justify-between gap-3 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#4353e5] dark:text-[#818cf8]" />
              <h2 className="font-display text-lg font-extrabold truncate">سجل تحديثات فضفض</h2>
            </div>
            <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
              كل جديد وتحسين وتطوير أمان في المنصة لحظة بلحظة.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={fetchUpdates}
              aria-label="تحديث القائمة"
              className="p-2 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] hover:border-[#4353e5] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق صفحة التحديثات"
              className="p-2 rounded-xl text-[#64748b] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-5 py-3 border-b border-[#dde3ee] dark:border-[#1e2a42] bg-white/70 dark:bg-[#111829]/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {([
            { id: 'all', label: `الكل (${updates.length})` },
            { id: 'feature', label: 'ميزة جديدة' },
            { id: 'improvement', label: 'تحسين' },
            { id: 'security', label: 'أمان وحماية' },
            { id: 'fix', label: 'إصلاح' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'bg-[#4353e5] text-white'
                  : 'border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] text-[#475569] dark:text-[#9aa7c2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Timeline Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
          {loading ? (
            <p className="text-center text-sm text-[#64748b] py-12">جاري تحميل التحديثات...</p>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#cbd5e1] dark:border-[#1e2a42] p-10 text-center space-y-1">
              <p className="text-sm font-bold">لا توجد تحديثات في هذا التصنيف حالياً.</p>
              <p className="text-xs text-[#64748b]">ارجع قريباً لمتابعة آخر الإضافات!</p>
            </div>
          ) : (
            <div className="relative space-y-5 before:content-[''] before:absolute before:top-3 before:bottom-3 before:right-[11px] before:w-[2px] before:bg-[#dde3ee] dark:before:bg-[#1e2a42]">
              {filtered.map((item) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.feature;
                const Icon = meta.icon;
                return (
                  <article key={item.id} className="relative pr-9">
                    <span
                      aria-hidden="true"
                      className={`absolute right-1 top-5 w-4 h-4 rounded-full ring-4 ring-[#f5f7fc] dark:ring-[#0a0f1d] ${meta.dot}`}
                    />
                    <div
                      className={`rounded-2xl border p-4 sm:p-5 bg-white dark:bg-[#111829] space-y-3 ${
                        item.pinned
                          ? 'border-[#4353e5]/45 shadow-sm'
                          : 'border-[#dde3ee] dark:border-[#1e2a42]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            dir="ltr"
                            className="px-2 py-0.5 rounded-md bg-[#0f172a] dark:bg-[#eef2ff] text-white dark:text-[#0f172a] font-mono text-[11px] font-bold"
                          >
                            {item.version}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.cls}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{meta.label}</span>
                          </span>
                          {item.pinned && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                              <Pin className="w-3 h-3" />
                              <span>مثبّت</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-[#64748b] dark:text-[#9aa7c2]">
                          {item.dateLabel}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-display text-base font-extrabold text-[#0f172a] dark:text-[#f8fafc]">
                          {item.title}
                        </h3>
                        {item.summary && (
                          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#a8b3cc] leading-relaxed">
                            {item.summary}
                          </p>
                        )}
                      </div>

                      {item.details && item.details.length > 0 && (
                        <ul className="space-y-1.5 pt-2 border-t border-[#dde3ee]/70 dark:border-[#1e2a42]/70">
                          {item.details.map((line, i) => (
                            <li
                              key={`${item.id}-${i}`}
                              className="flex items-start gap-2 text-xs text-[#334155] dark:text-[#cbd5e1] leading-relaxed"
                            >
                              <span
                                aria-hidden="true"
                                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`}
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
