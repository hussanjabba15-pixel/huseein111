import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { subscribeCloudAuth } from '../lib/firebase';
import {
  deleteCloudAd,
  fetchCloudAdsConfig,
  saveCloudAd,
  saveCloudAdsMeta,
} from '../lib/cloudStore';
import type { AdBannerStyle, AdItem, AdPlacement, AdTheme, AdsConfig } from '../types';
import { AdBannerCard } from './AdBanner';

const THEME_OPTIONS: Array<{ id: AdTheme; label: string; swatch: string }> = [
  { id: 'gold', label: 'ذهبي', swatch: 'bg-amber-500' },
  { id: 'indigo', label: 'نيلي', swatch: 'bg-[#4353e5]' },
  { id: 'teal', label: 'تركوازي', swatch: 'bg-[#0f8b76]' },
  { id: 'rose', label: 'وردي', swatch: 'bg-rose-500' },
  { id: 'violet', label: 'بنفسجي', swatch: 'bg-violet-500' },
  { id: 'slate', label: 'رمادي', swatch: 'bg-slate-500' },
];

const STYLE_OPTIONS: Array<{ id: AdBannerStyle; label: string }> = [
  { id: 'dashed', label: 'إطار متقطع' },
  { id: 'solid', label: 'إطار صلب' },
  { id: 'gradient', label: 'تدرج ناعم' },
];

const PLACEMENT_OPTIONS: Array<{ id: AdPlacement; label: string }> = [
  { id: 'home', label: 'الرئيسية (فوق حائط الفضفضة)' },
  { id: 'chatEnded', label: 'بعد انتهاء المحادثة' },
  { id: 'chatTop', label: 'شريط أعلى المحادثة' },
  { id: 'footer', label: 'أسفل الصفحة الرئيسية' },
];

interface DraftAd {
  id: string | null;
  enabled: boolean;
  badgeText: string;
  title: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  openInNewTab: boolean;
  imageUrl: string;
  theme: AdTheme;
  style: AdBannerStyle;
  placements: AdPlacement[];
  dismissible: boolean;
  priority: number;
  startsAtInput: string;
  endsAtInput: string;
}

function toDatetimeLocal(ts: number | null): string {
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

function makeEmptyDraft(): DraftAd {
  return {
    id: null,
    enabled: true,
    badgeText: 'إعلان • Ad',
    title: '',
    description: '',
    ctaText: 'اكتشف المزيد',
    ctaUrl: '',
    openInNewTab: true,
    imageUrl: '',
    theme: 'gold',
    style: 'dashed',
    placements: ['home', 'chatEnded'],
    dismissible: false,
    priority: 10,
    startsAtInput: '',
    endsAtInput: '',
  };
}

function adToDraft(ad: AdItem): DraftAd {
  return {
    id: ad.id,
    enabled: ad.enabled,
    badgeText: ad.badgeText,
    title: ad.title,
    description: ad.description,
    ctaText: ad.ctaText,
    ctaUrl: ad.ctaUrl,
    openInNewTab: ad.openInNewTab,
    imageUrl: ad.imageUrl,
    theme: ad.theme,
    style: ad.style,
    placements: ad.placements.length > 0 ? [...ad.placements] : ['home'],
    dismissible: ad.dismissible,
    priority: ad.priority,
    startsAtInput: toDatetimeLocal(ad.startsAt),
    endsAtInput: toDatetimeLocal(ad.endsAt),
  };
}

function getAdStatusMeta(ad: AdItem): { label: string; cls: string } {
  const now = Date.now();
  if (!ad.enabled) {
    return {
      label: 'مخفي',
      cls: 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    };
  }
  if (ad.startsAt && now < ad.startsAt) {
    return {
      label: 'مجدول لاحقاً',
      cls: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    };
  }
  if (ad.endsAt && now > ad.endsAt) {
    return {
      label: 'منتهي',
      cls: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
    };
  }
  return {
    label: 'نشط الآن',
    cls: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
  };
}

export default function AdminAdsTab({
  adminToken,
  showToast,
}: {
  adminToken: string;
  showToast: (msg: string) => void;
}) {
  const [config, setConfig] = useState<AdsConfig | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<DraftAd | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeCloudAuth(setCloudUser);
  }, []);

  const loadAds = useCallback(async () => {
    setLoading(true);
    try {
      const [res, cloudAds] = await Promise.all([
        fetch('/api/admin/ads', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${adminToken}` },
        }).catch(() => null),
        cloudUser ? fetchCloudAdsConfig(true).catch(() => null) : Promise.resolve(null),
      ]);
      if (cloudAds && (cloudAds.ads.length > 0 || cloudAds.masterEnabled)) {
        setConfig(cloudAds);
        return;
      }
      if (res?.ok) {
        const data = await res.json();
        if (data.ok) {
          setConfig({
            masterEnabled: Boolean(data.masterEnabled),
            rotateSeconds: typeof data.rotateSeconds === 'number' ? data.rotateSeconds : 8,
            ads: Array.isArray(data.ads) ? data.ads : [],
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, cloudUser]);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

  const applyResponseConfig = (data: Partial<AdsConfig>) => {
    setConfig({
      masterEnabled: Boolean(data.masterEnabled),
      rotateSeconds: typeof data.rotateSeconds === 'number' ? data.rotateSeconds : 8,
      ads: Array.isArray(data.ads) ? data.ads : [],
    });
  };

  const handleUpdateSettings = async (patch: { masterEnabled?: boolean; rotateSeconds?: number }) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/ads/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        applyResponseConfig(data);
        if (cloudUser) {
          await saveCloudAdsMeta(Boolean(data.masterEnabled), Number(data.rotateSeconds ?? 8)).catch(
            () => {}
          );
        }
        showToast(
          patch.masterEnabled !== undefined
            ? patch.masterEnabled
              ? 'تم تشغيل جميع الإعلانات فوراً.'
              : 'تم إخفاء جميع الإعلانات عن الزوار.'
            : 'تم تحديث سرعة تبديل الإعلانات.'
        );
      } else {
        showToast(data.message || 'تعذر حفظ الإعداد.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAdEnabled = async (ad: AdItem) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/ads/${encodeURIComponent(ad.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ enabled: !ad.enabled }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        applyResponseConfig(data);
        if (cloudUser) {
          const updated = (data.ads as AdItem[] | undefined)?.find((x) => x.id === ad.id) || {
            ...ad,
            enabled: !ad.enabled,
          };
          await saveCloudAd(updated, false).catch(() => {});
        }
        showToast(!ad.enabled ? 'تم إظهار الإعلان.' : 'تم إخفاء الإعلان.');
      } else {
        showToast(data.message || 'تعذر تغيير حالة الإعلان.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || busy) return;
    setFormError(null);
    if (!draft.title.trim() && !draft.description.trim() && !draft.imageUrl.trim()) {
      setFormError('أضف عنواناً أو وصفاً أو صورة للإعلان.');
      return;
    }
    if (draft.placements.length === 0) {
      setFormError('اختر مكاناً واحداً على الأقل لظهور الإعلان.');
      return;
    }
    const payload = {
      enabled: draft.enabled,
      badgeText: draft.badgeText,
      title: draft.title,
      description: draft.description,
      ctaText: draft.ctaText,
      ctaUrl: draft.ctaUrl.trim(),
      openInNewTab: draft.openInNewTab,
      imageUrl: draft.imageUrl.trim(),
      theme: draft.theme,
      style: draft.style,
      placements: draft.placements,
      dismissible: draft.dismissible,
      priority: Number(draft.priority) || 0,
      startsAt: fromDatetimeLocal(draft.startsAtInput),
      endsAt: fromDatetimeLocal(draft.endsAtInput),
    };
    setBusy(true);
    try {
      const res = await fetch(
        draft.id ? `/api/admin/ads/${encodeURIComponent(draft.id)}` : '/api/admin/ads',
        {
          method: draft.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFormError(data.message || 'تعذر حفظ الإعلان.');
        return;
      }
      applyResponseConfig(data);
      if (cloudUser) {
        await saveCloudAdsMeta(Boolean(data.masterEnabled), Number(data.rotateSeconds ?? 8)).catch(
          () => {}
        );
        const adsList = Array.isArray(data.ads) ? (data.ads as AdItem[]) : [];
        const saved = draft.id ? adsList.find((x) => x.id === draft.id) : adsList[0];
        if (saved) await saveCloudAd(saved, !draft.id).catch(() => {});
      }
      setDraft(null);
      showToast(draft.id ? 'تم حفظ تعديلات الإعلان ونشرها مباشرة.' : 'تم إضافة الإعلان الجديد.');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/ads/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        applyResponseConfig(data);
        if (cloudUser && Array.isArray(data.ads)) {
          for (const adItem of data.ads as AdItem[]) {
            await saveCloudAd(adItem, false).catch(() => {});
          }
        }
        showToast('تم نسخ الإعلان (بحالة مخفي لتعدله قبل النشر).');
      } else {
        showToast(data.message || 'تعذر نسخ الإعلان.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetStats = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/ads/${encodeURIComponent(id)}/reset-stats`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        applyResponseConfig(data);
        if (cloudUser && Array.isArray(data.ads)) {
          const found = (data.ads as AdItem[]).find((x) => x.id === id);
          if (found) await saveCloudAd(found, false).catch(() => {});
        }
        showToast('تم تصفير عدّاد المشاهدات والنقرات.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        applyResponseConfig(data);
        if (cloudUser) {
          await deleteCloudAd(id).catch(() => {});
        }
        setConfirmDeleteId(null);
        showToast('تم حذف المساحة الإعلانية.');
      }
    } finally {
      setBusy(false);
    }
  };

  const stats = useMemo(() => {
    const ads = config?.ads || [];
    const now = Date.now();
    const activeCount = config?.masterEnabled
      ? ads.filter(
          (a) =>
            a.enabled &&
            (!a.startsAt || now >= a.startsAt) &&
            (!a.endsAt || now <= a.endsAt)
        ).length
      : 0;
    const totalImpressions = ads.reduce((acc, a) => acc + (a.impressions || 0), 0);
    const totalClicks = ads.reduce((acc, a) => acc + (a.clicks || 0), 0);
    const ctr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0';
    return { activeCount, totalImpressions, totalClicks, ctr };
  }, [config]);

  const toggleDraftPlacement = (p: AdPlacement) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.placements.includes(p);
      return {
        ...prev,
        placements: exists
          ? prev.placements.filter((x) => x !== p)
          : [...prev.placements, p],
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Master Control Bar */}
      <div
        className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          config?.masterEnabled
            ? 'border-amber-400/60 bg-amber-50/70 dark:bg-[#1a150a]'
            : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829]'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone
              className={`w-5 h-5 ${
                config?.masterEnabled ? 'text-amber-600 dark:text-amber-400' : 'text-[#64748b]'
              }`}
            />
            <h3 className="text-base font-extrabold">
              {config?.masterEnabled
                ? 'نظام الإعلانات مفعّل الآن'
                : 'جميع الإعلانات مخفية عن الزوار'}
            </h3>
          </div>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
            تحكم كامل بتشغيل/إخفاء كل الإعلانات أو تعديل كل إعلان وأماكن ظهوره وألوانه وجدولته مع معاينة مباشرة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || !config}
            onClick={() => handleUpdateSettings({ masterEnabled: !config?.masterEnabled })}
            className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
              config?.masterEnabled
                ? 'bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900'
                : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
            }`}
          >
            {config?.masterEnabled ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{config?.masterEnabled ? 'إخفاء كل الإعلانات' : 'تشغيل الإعلانات'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setDraft(makeEmptyDraft());
            }}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إعلان جديد</span>
          </button>

          <button
            type="button"
            onClick={loadAds}
            aria-label="تحديث"
            className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#0a0f1d] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs + Rotate Speed */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'إعلانات نشطة', val: stats.activeCount },
          { label: 'إجمالي الظهور', val: stats.totalImpressions },
          { label: 'إجمالي النقرات', val: stats.totalClicks },
          { label: 'نسبة النقر CTR', val: `${stats.ctr}%` },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-3.5"
          >
            <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">{k.label}</p>
            <p className="mt-1 text-xl font-mono font-bold tabular-nums">{k.val}</p>
          </div>
        ))}

        <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-3.5 space-y-1.5">
          <label htmlFor="ads-rotate-speed" className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] block">
            سرعة التبديل التلقائي
          </label>
          <select
            id="ads-rotate-speed"
            value={config?.rotateSeconds ?? 8}
            disabled={busy || !config}
            onChange={(e) => handleUpdateSettings({ rotateSeconds: Number(e.target.value) })}
            className="w-full h-8 px-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-bold"
          >
            <option value={0}>ثابت (بدون تدوير)</option>
            <option value={5}>كل 5 ثوانٍ</option>
            <option value={8}>كل 8 ثوانٍ</option>
            <option value={12}>كل 12 ثانية</option>
            <option value={20}>كل 20 ثانية</option>
            <option value={30}>كل 30 ثانية</option>
          </select>
        </div>
      </div>

      {/* Live Editor Form */}
      {draft && (
        <form
          onSubmit={handleSaveDraft}
          className="rounded-2xl border border-[#4353e5]/40 bg-white dark:bg-[#111829] p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#dde3ee] dark:border-[#1e2a42] pb-3">
            <h4 className="text-sm font-extrabold">
              {draft.id ? 'تعديل الإعلان' : 'إنشاء مساحة إعلانية جديدة'}
            </h4>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="p-1 rounded-lg text-[#64748b] hover:text-[#111827] dark:hover:text-white cursor-pointer"
              aria-label="إغلاق المحرر"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Preview */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-[#64748b] dark:text-[#9aa7c2]">
              معاينة حية للشكل الفعلي على الموقع:
            </p>
            <AdBannerCard
              preview
              compact={draft.placements.length === 1 && draft.placements[0] === 'chatTop'}
              ad={{
                id: draft.id || 'preview',
                enabled: draft.enabled,
                badgeText: draft.badgeText,
                title: draft.title || 'عنوان الإعلان يظهر هنا',
                description: draft.description || 'وصف مختصر واضح يظهر أسفل العنوان.',
                ctaText: draft.ctaText,
                ctaUrl: draft.ctaUrl,
                openInNewTab: draft.openInNewTab,
                imageUrl: draft.imageUrl,
                theme: draft.theme,
                style: draft.style,
                placements: draft.placements,
                dismissible: draft.dismissible,
                priority: draft.priority,
                startsAt: null,
                endsAt: null,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold block">نص الشارة (فارغ لإخفائها)</span>
              <input
                type="text"
                maxLength={32}
                value={draft.badgeText}
                onChange={(e) => setDraft({ ...draft, badgeText: e.target.value })}
                placeholder="إعلان • Ad"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="font-semibold block">العنوان الرئيسي</span>
              <input
                type="text"
                maxLength={120}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="مساحة إعلانية متاحة لمتجرك أو مشروعك"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>

            <label className="md:col-span-3 space-y-1">
              <span className="font-semibold block">الوصف الفرعي</span>
              <textarea
                rows={2}
                maxLength={260}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="اوصل بعلامتك التجارية إلى مجتمع فضفض النشط يومياً..."
                className="w-full px-3 py-2 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] resize-none"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold block">نص الزر (فارغ لإخفائه)</span>
              <input
                type="text"
                maxLength={50}
                value={draft.ctaText}
                onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
                placeholder="تواصل للإعلان"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="font-semibold block">رابط الزر (اختياري — https://)</span>
              <input
                type="text"
                dir="ltr"
                value={draft.ctaUrl}
                onChange={(e) => setDraft({ ...draft, ctaUrl: e.target.value })}
                placeholder="https://x.com/yourpage"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
              />
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="font-semibold block">رابط صورة/شعار (اختياري — https://)</span>
              <input
                type="text"
                dir="ltr"
                value={draft.imageUrl}
                onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold block">الأولوية (الأعلى يظهر أولاً)</span>
              <input
                type="number"
                min={0}
                max={999}
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono"
              />
            </label>
          </div>

          {/* Theme + Style */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#dde3ee] dark:border-[#1e2a42] text-xs">
            <div className="space-y-2">
              <span className="font-semibold block">لون الإعلان</span>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, theme: t.id })}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      draft.theme === t.id
                        ? 'border-[#4353e5] bg-[#4353e5]/10 text-[#4353e5] dark:text-[#a5b4fc]'
                        : 'border-[#dde3ee] dark:border-[#1e2a42]'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${t.swatch}`} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-semibold block">نمط البطاقة</span>
              <div className="flex flex-wrap gap-2">
                {STYLE_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, style: st.id })}
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      draft.style === st.id
                        ? 'border-[#4353e5] bg-[#4353e5]/10 text-[#4353e5] dark:text-[#a5b4fc]'
                        : 'border-[#dde3ee] dark:border-[#1e2a42]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Placements */}
          <div className="space-y-2 text-xs">
            <span className="font-semibold block">أماكن الظهور</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PLACEMENT_OPTIONS.map((p) => {
                const checked = draft.placements.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer ${
                      checked
                        ? 'border-[#4353e5]/60 bg-[#4353e5]/8'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDraftPlacement(p.id)}
                      className="w-4 h-4 accent-[#4353e5]"
                    />
                    <span className="font-semibold">{p.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Schedule + Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#dde3ee] dark:border-[#1e2a42]">
            <label className="space-y-1">
              <span className="font-semibold block">تاريخ البدء (اختياري)</span>
              <input
                type="datetime-local"
                value={draft.startsAtInput}
                onChange={(e) => setDraft({ ...draft, startsAtInput: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold block">تاريخ الانتهاء (اختياري)</span>
              <input
                type="datetime-local"
                value={draft.endsAtInput}
                onChange={(e) => setDraft({ ...draft, endsAtInput: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">مفعّل وظاهر الآن</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.openInNewTab}
                onChange={(e) => setDraft({ ...draft, openInNewTab: e.target.checked })}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">فتح الرابط في تبويب جديد</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.dismissible}
                onChange={(e) => setDraft({ ...draft, dismissible: e.target.checked })}
                className="w-4 h-4 accent-[#4353e5]"
              />
              <span className="font-semibold">السماح للمستخدم بإغلاق الإعلان</span>
            </label>
          </div>

          {formError && (
            <p className="text-xs font-bold text-red-600 dark:text-red-400" role="alert">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-xl bg-[#4353e5] hover:bg-[#3340b8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'جاري الحفظ...' : draft.id ? 'حفظ التعديلات' : 'إنشاء الإعلان'}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="h-10 px-4 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-semibold cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* Existing Ads List */}
      <div className="space-y-3">
        {!config || config.ads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#cbd5e1] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-8 text-center space-y-2">
            <p className="text-sm font-bold">لا توجد مساحات إعلانية بعد.</p>
            <p className="text-xs text-[#64748b]">اضغط «إعلان جديد» لإضافة أول إعلان وتحكم به بالكامل.</p>
          </div>
        ) : (
          config.ads.map((ad) => {
            const st = getAdStatusMeta(ad);
            const ctr =
              ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(1) : '0.0';
            return (
              <div
                key={ad.id}
                className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className="text-[11px] font-mono text-[#64748b]">
                      أولوية {ad.priority}
                    </span>
                    <span className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
                      · ظهور: <strong className="font-mono">{ad.impressions}</strong> · نقرات:{' '}
                      <strong className="font-mono">{ad.clicks}</strong> ({ctr}%)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleAdEnabled(ad)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        ad.enabled
                          ? 'border border-[#dde3ee] dark:border-[#1e2a42] text-[#334155] dark:text-[#cbd5e1]'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {ad.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{ad.enabled ? 'إخفاء' : 'تشغيل'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setDraft(adToDraft(ad));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] text-[11px] font-bold cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDuplicate(ad.id)}
                      title="نسخ الإعلان"
                      className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResetStats(ad.id)}
                      title="تصفير الإحصائيات"
                      className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === ad.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(ad.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          تأكيد الحذف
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
                        onClick={() => setConfirmDeleteId(ad.id)}
                        title="حذف الإعلان"
                        className="p-1.5 rounded-lg border border-red-300/60 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <AdBannerCard preview ad={ad} />

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
                  <span>الأماكن:</span>
                  {ad.placements.map((p) => (
                    <span
                      key={p}
                      className="px-2 py-0.5 rounded bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-semibold"
                    >
                      {PLACEMENT_OPTIONS.find((opt) => opt.id === p)?.label || p}
                    </span>
                  ))}
                  {ad.dismissible && <span>· قابل للإغلاق</span>}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
