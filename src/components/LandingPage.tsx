import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Heart,
  Lock,
  Moon,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTERESTS,
  ROLE_OPTIONS,
  buildApiHeaders,
  checkClientModeration,
  getStoredUserToken,
  saveUserToken,
} from '../lib/storage';
import { createCloudVent, fetchCloudVents } from '../lib/cloudStore';
import { downloadVentStoryCard } from '../lib/storyCard';
import type {
  ChatRole,
  PublicAdsPayload,
  PublicVentPost,
  ReflectionResult,
  StaffRole,
  ThemeMode,
  UserBadge,
} from '../types';
import AdBanner from './AdBanner';
import UserBadgeWidget from './UserBadgeWidget';

const FAQ_ITEMS = [
  {
    q: 'شلون يشتغل نظام المطابقة حسب الدور في فضفض؟',
    a: 'تكدر تختار دورك قبل الدخول: إذا اخترت «أريد أفضفض» النظام يعطيك أولوية يربطك وية شخص اختار «مستعد أسمع»، وإذا اخترت «سوالف عامة» يربطك بأقرب جلسة بنفس اهتمامك أو مزاجك.',
  },
  {
    q: 'شنو الجديد بنظام الحماية المتطور؟',
    a: 'فضفض يفحص الرسائل بعد تطبيع الحروف العربية وإزالة التمديد والزخرفة حتى يكشف التحايل، ويمنع الروابط وأرقام الهواتف والابتزاز والتكرار السريع، مع قفل تلقائي ضد محاولات التخمين وحظر الشبكات المسيئة من لوحة الإدارة.',
  },
  {
    q: 'هل تنحفظ المحادثات أو يطلب تسجيل حساب؟',
    a: 'ماكو تسجيل حساب ولا رقم هاتف. المحادثات العشوائية تعيش بالذاكرة فقط وتنمسح بمجرد إنهاء الجلسة أو التخطي، وما تنحفظ إلا لقطة قصيرة فقط إذا أحد الطرفين أرسل بلاغ رسمي للمراجعة.',
  },
  {
    q: 'شنو فائدة وضع الخصوصية السريع داخل الشات؟',
    a: 'إذا كنت بمكان عام أو أحد مرّ يمك، اضغط زر «إخفاء» أو زر Esc بلوحة المفاتيح حتى تنضبّ الشاشة فوراً، وبضغطة ثانية ترجع لمحادثتك بكل هدوء.',
  },
];

function formatRelativeArabic(ts: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `قبل ${diffMin} د`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `قبل ${diffH} س`;
  const diffD = Math.floor(diffH / 24);
  return `قبل ${diffD} ي`;
}

interface LandingPageProps {
  onlineCount: number;
  activeRooms?: number;
  ventWallEnabled?: boolean;
  maintenanceMode?: boolean;
  userUuid: string;
  selectedRole: ChatRole;
  selectedInterests: string[];
  userShortCode?: string | null;
  selfBadge?: UserBadge | null;
  selfStaffRole?: StaffRole | null;
  selfBio?: string;
  selfDisplayName?: string;
  selfSecretMode?: boolean;
  invitesCount?: number;
  dailyQuestion?: string;
  adsData?: PublicAdsPayload | null;
  secretNameBanMinutes?: number;
  friendsCount?: number;
  onlineFriendsCount?: number;
  pendingRequestsCount?: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectRole: (role: ChatRole) => void;
  onToggleInterest: (id: string) => void;
  onStartChat: () => void;
  onOpenFriends: () => void;
  onSecretAdminTrigger: () => void;
  onBioUpdated?: (bio: string) => void;
  onProfileSettingsUpdated?: (settings: { displayName?: string; secretMode?: boolean }) => void;
  updatesCount?: number;
  onOpenUpdates?: () => void;
}

export default function LandingPage({
  onlineCount,
  activeRooms = 0,
  ventWallEnabled = true,
  maintenanceMode = false,
  userUuid,
  selectedRole,
  selectedInterests,
  userShortCode = null,
  selfBadge = null,
  selfStaffRole = null,
  selfBio = '',
  selfDisplayName = '',
  selfSecretMode = false,
  invitesCount = 0,
  dailyQuestion = '',
  adsData = null,
  secretNameBanMinutes = 15,
  friendsCount = 0,
  onlineFriendsCount = 0,
  pendingRequestsCount = 0,
  theme,
  onToggleTheme,
  onSelectRole,
  onToggleInterest,
  onStartChat,
  onOpenFriends,
  onSecretAdminTrigger,
  onBioUpdated,
  onProfileSettingsUpdated,
  updatesCount = 0,
  onOpenUpdates,
}: LandingPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgError, setHeroImgError] = useState(false);
  const [shieldImgError, setShieldImgError] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Daily vibe bio editor
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(selfBio);
  const [bioSaving, setBioSaving] = useState(false);

  // Optional display name & secret mode
  const [nameInput, setNameInput] = useState(selfDisplayName);
  const [editingName, setEditingName] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Vent wall state
  const [vents, setVents] = useState<PublicVentPost[]>([]);
  const [loadingVents, setLoadingVents] = useState(false);
  const [ventText, setVentText] = useState('');
  const [ventMood, setVentMood] = useState(INTERESTS[0].label);
  const [postingVent, setPostingVent] = useState(false);
  const [ventFeedback, setVentFeedback] = useState<{
    type: 'ok' | 'err' | 'support';
    text: string;
  } | null>(null);
  const [reflectLoading, setReflectLoading] = useState(false);
  const [reflection, setReflection] = useState<ReflectionResult | null>(null);
  const [sentFriendCodes, setSentFriendCodes] = useState<string[]>([]);

  useEffect(() => {
    setBioInput(selfBio);
  }, [selfBio]);

  useEffect(() => {
    setNameInput(selfDisplayName);
  }, [selfDisplayName]);

  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const handleLogoTap = (e: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTapRef.current > 2500) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 5) {
      e.preventDefault();
      tapCountRef.current = 0;
      onSecretAdminTrigger();
    }
  };

  const handleCopyMyId = async () => {
    if (!userShortCode) return;
    try {
      await navigator.clipboard.writeText(`#${userShortCode}`);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {}
  };

  const handleCopyInviteLink = async () => {
    if (!userShortCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?ref=${encodeURIComponent(userShortCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {}
  };

  const fetchVents = useCallback(async () => {
    if (!ventWallEnabled) return;
    setLoadingVents(true);
    try {
      const [res, cloudVents] = await Promise.all([
        fetch('/api/vents', {
          cache: 'no-store',
          headers: buildApiHeaders(),
        }).catch(() => null),
        fetchCloudVents().catch(() => []),
      ]);
      if (res?.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.vents) && data.vents.length > 0) {
          setVents(data.vents);
          return;
        }
      }
      if (cloudVents.length > 0) {
        setVents(cloudVents);
      }
    } catch {
      // Quiet fallback
    } finally {
      setLoadingVents(false);
    }
  }, [ventWallEnabled]);

  useEffect(() => {
    fetchVents();
  }, [fetchVents]);

  const handlePostVent = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = ventText.trim();
    if (clean.length < 4 || postingVent) return;

    const precheck = checkClientModeration(clean);
    if (!precheck.allowed) {
      setVentFeedback({
        type: precheck.supportNotice ? 'support' : 'err',
        text: precheck.reason || 'تم حجب المنشور لاحتوائه على محتوى مخالف.',
      });
      return;
    }

    setPostingVent(true);
    setVentFeedback(null);
    try {
      const res = await fetch('/api/vents', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          mood: ventMood,
          text: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setVentFeedback({
          type: data.supportNotice ? 'support' : 'err',
          text: data.message || 'تعذر نشر الفضفضة حالياً.',
        });
        return;
      }
      if (typeof data.userToken === 'string') saveUserToken(data.userToken);
      if (data.vent) {
        setVents((prev) => [data.vent, ...prev]);
        void createCloudVent({
          id: data.vent.id,
          authorShortCode: data.vent.authorShortCode || '',
          mood: data.vent.mood || ventMood,
          text: data.vent.text || clean,
          hearts: 0,
        }).catch(() => {});
      }
      setVentText('');
      setVentFeedback({ type: 'ok', text: 'وصلت فضفضتك على الحائط بهدوء وبدون كشف هويتك.' });
    } catch {
      setVentFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم حالياً.' });
    } finally {
      setPostingVent(false);
    }
  };

  const handleToggleHeart = async (ventId: string) => {
    try {
      const res = await fetch(`/api/vents/${encodeURIComponent(ventId)}/heart`, {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
        }),
      });
      const data = await res.json();
      if (data.ok && data.vent) {
        if (typeof data.userToken === 'string') saveUserToken(data.userToken);
        setVents((prev) => prev.map((v) => (v.id === ventId ? data.vent : v)));
      }
    } catch {}
  };

  const handleRequestFriendFromVent = async (shortCode: string) => {
    if (!shortCode || sentFriendCodes.includes(shortCode)) return;
    try {
      const res = await fetch('/api/friends/request-by-code', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          shortCode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSentFriendCodes((prev) => [...prev, shortCode]);
        setVentFeedback({ type: 'ok', text: data.message || `تم إرسال طلب صداقة إلى #${shortCode}.` });
      } else {
        setVentFeedback({ type: 'err', text: data.message || 'تعذر إرسال طلب الصداقة.' });
      }
    } catch {
      setVentFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم حالياً.' });
    }
  };

  const handleAiReflect = async () => {
    const clean = ventText.trim();
    if (clean.length < 8 || reflectLoading) return;
    setReflectLoading(true);
    setVentFeedback(null);
    setReflection(null);
    try {
      const res = await fetch('/api/ai/reflect', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          text: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setVentFeedback({ type: 'err', text: data.message || 'تعذر توليد الانعكاس الذكي.' });
        return;
      }
      if (typeof data.userToken === 'string') saveUserToken(data.userToken);
      setReflection(data.result);
    } catch {
      setVentFeedback({ type: 'err', text: 'تعذر الاتصال بمحرك الذكاء حالياً.' });
    } finally {
      setReflectLoading(false);
    }
  };

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bioSaving) return;
    setBioSaving(true);
    try {
      const res = await fetch('/api/profile/bio', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          bio: bioInput.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onBioUpdated?.(data.bio || '');
        setEditingBio(false);
      }
    } finally {
      setBioSaving(false);
    }
  };

  const handleSaveProfileSettings = async (patch: { displayName?: string; secretMode?: boolean }) => {
    if (settingsSaving) return;
    setSettingsSaving(true);
    setSettingsMsg(null);
    try {
      const res = await fetch('/api/profile/settings', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsMsg({ ok: false, text: data.message || 'تعذر حفظ الإعدادات.' });
        return;
      }
      onProfileSettingsUpdated?.({
        displayName: data.displayName ?? selfDisplayName,
        secretMode: typeof data.secretMode === 'boolean' ? data.secretMode : selfSecretMode,
      });
      if ('displayName' in patch) {
        setEditingName(false);
        setSettingsMsg({ ok: true, text: 'تم تحديث اسمك الاختياري.' });
      } else {
        setSettingsMsg({
          ok: true,
          text: data.secretMode
            ? `تم تفعيل الوضع السري! اسمك مخفي وأي سؤال عنه يحظر السائل ${secretNameBanMinutes} د تلقائياً.`
            : 'تم إيقاف الوضع السري.',
        });
      }
      window.setTimeout(() => setSettingsMsg(null), 4000);
    } catch {
      setSettingsMsg({ ok: false, text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setSettingsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] fadfad-canvas flex flex-col transition-colors duration-200">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="w-full border-b border-[#dde3ee] dark:border-[#1f293d] bg-white/85 dark:bg-[#0d111a]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={handleLogoTap}
            className="font-display text-xl font-extrabold tracking-tight text-[#3b4cca] dark:text-[#818cf8] whitespace-nowrap shrink-0 select-none"
          >
            فضفض
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4b5565] dark:text-[#9aa7c2]"
            aria-label="التنقل الرئيسي"
          >
            <a
              href="#vent-wall"
              className="hover:text-[#111827] dark:hover:text-[#eef2ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              حائط الفضفضة
            </a>
            <a
              href="#protection"
              className="hover:text-[#111827] dark:hover:text-[#eef2ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              درع الحماية
            </a>
            <a
              href="#rules"
              className="hover:text-[#111827] dark:hover:text-[#eef2ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              القوانين
            </a>
            <a
              href="#faq"
              className="hover:text-[#111827] dark:hover:text-[#eef2ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              الأسئلة
            </a>
            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                className="inline-flex items-center gap-1.5 hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>التحديثات</span>
                {updatesCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#3b4cca]/12 dark:bg-[#818cf8]/20 text-[#3b4cca] dark:text-[#c7d2fe] font-mono text-[10px] font-bold leading-none">
                    {updatesCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                className="md:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-bold text-[#3b4cca] dark:text-[#a5b4fc] whitespace-nowrap cursor-pointer"
              >
                <span>التحديثات</span>
              </button>
            )}
            <button
              type="button"
              onClick={onStartChat}
              className="px-4 py-2 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ابدأ الجلسة
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {maintenanceMode && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/60 px-6 py-2.5 text-center text-xs font-semibold text-amber-800 dark:text-amber-200">
            المنصة تمر بتحديث أمني قصير حالياً — قد تتوقف المطابقة مؤقتاً لدقائق.
          </div>
        )}

        {/* Section 1: Asymmetric Launchpad Hero */}
        <section className="max-w-6xl mx-auto px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="space-y-3.5">
                <p className="text-xs sm:text-sm font-semibold text-[#3b4cca] dark:text-[#818cf8]">
                  مساحة عراقية هادئة <span aria-hidden="true">·</span> بدون تسجيل وبدون أحكام
                </p>

                <h1 className="text-[clamp(2.1rem,4vw,3.35rem)] font-bold tracking-tight text-[#111827] dark:text-[#eef2ff] leading-[1.2] [text-wrap:balance]">
                  فضفض براحتك، أو كون أنت اللي يسمع اليوم.
                </h1>

                <p className="text-base text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed max-w-xl">
                  منصة مخصصة للعراق تتيح لك تختار دورك ومزاجك قبل الدخول، فتربطك بشخص مستعد يسمعك
                  أو يشاركك نفس الجو داخل غرفة محمية بدرع فحص فوري ووضع إخفاء سريع.
                </p>
              </div>

              {/* Role Switcher */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4b5565] dark:text-[#9aa7c2]">
                  1. اختر دورك في الجلسة
                </p>
                <div
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                  role="group"
                  aria-label="اختيار الدور"
                >
                  {ROLE_OPTIONS.map((role) => {
                    const active = selectedRole === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelectRole(role.id)}
                        className={`text-right px-4 py-3 rounded-xl border transition-all duration-150 cursor-pointer ${
                          active
                            ? 'border-[#3b4cca] dark:border-[#818cf8] bg-[#3b4cca] dark:bg-[#6366f1] text-white dark:text-[#0b0f19]'
                            : 'border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca]/60 dark:hover:border-[#818cf8]/60'
                        }`}
                      >
                        <p className="text-sm font-bold whitespace-nowrap">{role.label}</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            active
                              ? 'text-white/85 dark:text-[#0b0f19]/80'
                              : 'text-[#64748b] dark:text-[#9aa7c2]'
                          }`}
                        >
                          {role.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mood / Topic Selector */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4b5565] dark:text-[#9aa7c2]">
                  2. شنو موضوع أو مزاج جلستك؟ (اختياري)
                </p>
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="group"
                  aria-label="اختيار المزاج أو الموضوع"
                >
                  {INTERESTS.map((interest) => {
                    const active = selectedInterests.includes(interest.id);
                    return (
                      <button
                        key={interest.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleInterest(interest.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg border text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-[#3b4cca] dark:border-[#818cf8] bg-[#3b4cca]/10 dark:bg-[#6366f1]/20 text-[#28359b] dark:text-[#c7d2fe] font-bold'
                            : 'border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-[#374151] dark:text-[#c7d0e6] font-medium hover:border-[#3b4cca]/50 dark:hover:border-[#818cf8]/50'
                        }`}
                      >
                        {interest.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={onStartChat}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] font-bold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ابدأ جلسة الآن</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-[#111827] dark:text-[#eef2ff] text-sm font-bold hover:border-[#3b4cca]/60 dark:hover:border-[#818cf8]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" aria-hidden="true" />
                  <span>الأصدقاء</span>
                  <span className="font-mono text-xs tabular-nums text-[#64748b] dark:text-[#9aa7c2]">
                    ({friendsCount})
                  </span>
                  {(onlineFriendsCount > 0 || pendingRequestsCount > 0) && (
                    <span className="text-[11px] font-semibold text-[#2e7d6b] dark:text-[#5eead4]">
                      {pendingRequestsCount > 0 ? '· طلب جديد' : '· متصل'}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative h-full min-h-[290px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-[#dde3ee] dark:border-[#1f293d] bg-[#131926]">
                {heroImgError ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#1e2640] to-[#0d111a] text-[#eef2ff]">
                    <p className="font-display text-lg font-bold">نافذة فضفض الليلية</p>
                    <p className="text-xs text-[#9aa7c2] mt-1.5">
                      بغداد · البصرة · أربيل · الموصل · النجف · كربلاء
                    </p>
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/fadfad_hero_window_1797979560068.jpg"
                    alt="ركن هادئ يطل على أضواء مدينة عراقية وقت الغسق مع كوب شاي ومفكرة"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5">
                  <p className="text-xs sm:text-sm font-medium text-[#eef2ff]">
                    جلسات فورية داخل العراق <span aria-hidden="true">·</span> مطابقة ذكية بين المتحدث والمستمع
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Live Telemetry & Controls Strip below the Hero */}
          <div className="mt-10 border-t border-b border-[#dde3ee] dark:border-[#1f293d] py-4 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#4b5565] dark:text-[#9aa7c2]">
              <span className="tabular-nums">
                متصلون الآن:{' '}
                <strong className="font-mono text-[#111827] dark:text-[#eef2ff]">
                  {onlineCount}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1] dark:text-[#2a3650]">
                |
              </span>
              <span className="tabular-nums">
                جلسات نشطة:{' '}
                <strong className="font-mono text-[#111827] dark:text-[#eef2ff]">
                  {activeRooms}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1] dark:text-[#2a3650]">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#2e7d6b] dark:text-[#5eead4] font-semibold">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>درع الحماية مفعّل</span>
              </span>
              {userShortCode && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1] dark:text-[#2a3650]">
                    |
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMyId}
                    title="اضغط لنسخ معرّفك"
                    className="inline-flex items-center gap-1.5 font-medium text-[#111827] dark:text-[#eef2ff] hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-colors cursor-pointer"
                  >
                    <span>معرّفك:</span>
                    <span dir="ltr" className="font-mono font-bold tabular-nums">
                      #{userShortCode}
                    </span>
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-[#2e7d6b] dark:text-[#5eead4]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                    )}
                  </button>
                  <UserBadgeWidget badge={selfBadge} staffRole={selfStaffRole} />
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold text-[#4b5565] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#fbbf24]" aria-hidden="true" />
                  <span>نهاري</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#3b4cca]" aria-hidden="true" />
                  <span>ليلي</span>
                </>
              )}
            </button>
          </div>

          {/* Daily Vibe Line + Optional Display Name & Secret Mode + Invite Link */}
          {userShortCode && (
            <div className="mt-4 rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Optional Display Name */}
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveProfileSettings({ displayName: nameInput.trim() });
                    }}
                    className="flex flex-wrap items-center gap-2 flex-1 min-w-[210px]"
                  >
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={22}
                      placeholder="اسم اختياري أو لقب..."
                      className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs text-[#111827] dark:text-[#eef2ff]"
                    />
                    <button
                      type="submit"
                      disabled={settingsSaving}
                      className="h-9 px-3 rounded-lg bg-[#3b4cca] text-white font-bold cursor-pointer touch-manipulation"
                    >
                      حفظ
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="h-9 px-2.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] cursor-pointer touch-manipulation"
                    >
                      إلغاء
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-[#eef2ff] hover:text-[#3b4cca] dark:hover:text-[#818cf8] cursor-pointer touch-manipulation"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#3b4cca] dark:text-[#818cf8]" />
                    <span>
                      {selfDisplayName
                        ? `الاسم الاختياري: «${selfDisplayName}» (تعديل)`
                        : 'إضافة اسم اختياري أو لقب'}
                    </span>
                  </button>
                )}

                {/* Secret Mode Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={selfSecretMode}
                  disabled={settingsSaving}
                  onClick={() => handleSaveProfileSettings({ secretMode: !selfSecretMode })}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-bold transition-colors cursor-pointer touch-manipulation ${
                    selfSecretMode
                      ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#9aa7c2]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{selfSecretMode ? 'الوضع السري مفعّل' : 'تفعيل الوضع السري'}</span>
                </button>

                {/* Referral Invite Link */}
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#3b4cca]/30 bg-[#eef1ff] dark:bg-[#1a223e] text-[#3b4cca] dark:text-[#c7d2fe] font-bold hover:opacity-90 cursor-pointer touch-manipulation"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>
                    {copiedInvite
                      ? 'تم نسخ رابط الدعوة'
                      : invitesCount > 0
                        ? `رابط الدعوة (${invitesCount})`
                        : 'نسخ رابط الدعوة'}
                  </span>
                </button>
              </div>

              {selfSecretMode && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  درع السرية مفعّل: اسمك مخفي تماماً عن المقابل، وأي سؤال عن اسمك داخل الجلسة أو الخاص يفعّل حظراً مؤقتاً تلقائياً لمدة {secretNameBanMinutes} دقيقة.
                </p>
              )}

              {settingsMsg && (
                <p className={`text-[11px] font-semibold ${settingsMsg.ok ? 'text-[#2e7d6b] dark:text-[#5eead4]' : 'text-red-600 dark:text-red-400'}`}>
                  {settingsMsg.text}
                </p>
              )}

              <div className="pt-2 border-t border-[#dde3ee]/70 dark:border-[#1f293d]/70 flex flex-wrap items-center justify-between gap-2 text-[#4b5565] dark:text-[#9aa7c2]">
                {editingBio ? (
                  <form onSubmit={handleSaveBio} className="flex flex-wrap items-center gap-2 w-full">
                    <input
                      type="text"
                      value={bioInput}
                      onChange={(e) => setBioInput(e.target.value)}
                      maxLength={90}
                      placeholder="اكتب سطر حالتك اليوم ليقرأه محرك التناغم AI..."
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs text-[#111827] dark:text-[#eef2ff]"
                    />
                    <button
                      type="submit"
                      disabled={bioSaving}
                      className="h-9 px-3 rounded-lg bg-[#3b4cca] text-white font-bold text-xs cursor-pointer touch-manipulation"
                    >
                      {bioSaving ? 'جاري...' : 'حفظ'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBio(false)}
                      className="h-9 px-2.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] text-xs cursor-pointer touch-manipulation"
                    >
                      إلغاء
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingBio(true)}
                    className="inline-flex items-center gap-1.5 text-xs hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-colors cursor-pointer touch-manipulation"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#3b4cca] dark:text-[#818cf8]" aria-hidden="true" />
                    <span>
                      {selfBio ? `حالتك اليوم: «${selfBio}» (اضغط للتعديل)` : 'أضف سطر حالتك اليوم لتزيد دقة التناغم بالذكاء الاصطناعي'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Daily Trending Mood Question */}
          {dailyQuestion && (
            <div className="mt-4 rounded-2xl border border-[#3b4cca]/25 dark:border-[#818cf8]/30 bg-gradient-to-l from-[#eef1ff] to-white dark:from-[#171f38] dark:to-[#131926] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-bold text-[#3b4cca] dark:text-[#a5b4fc]">سؤال اليوم في فضفض</p>
                <p className="text-sm sm:text-[15px] font-bold text-[#111827] dark:text-[#eef2ff] leading-relaxed">
                  «{dailyQuestion}»
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {ventWallEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setVentText(`${dailyQuestion}\n`);
                      document.getElementById('vent-wall')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#3b4cca]/30 bg-white dark:bg-[#0d111a] text-xs font-bold text-[#3b4cca] dark:text-[#a5b4fc] cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    جاوب على الحائط
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartChat}
                  className="px-3.5 py-2 rounded-xl bg-[#3b4cca] text-white text-xs font-bold cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  ناقشه الآن
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Sponsored Ad Slot: Home (above Vent Wall — matches requested layout) */}
        <div className="max-w-6xl mx-auto px-6 pb-8 empty:hidden">
          <AdBanner adsData={adsData} placement="home" />
        </div>

        {/* Section 2: Anonymous Vent Wall (حائط الفضفضة) */}
        {ventWallEnabled && (
          <section
            id="vent-wall"
            className="border-t border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#111622]"
          >
            <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20 space-y-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <p className="text-xs font-semibold text-[#3b4cca] dark:text-[#818cf8]">
                    حائط الفضفضة المجهول
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#eef2ff] [text-wrap:balance]">
                    اكتب اللي بخاطرك بسطر واحد بدون ما يعرف أحد منو إنت.
                  </h2>
                  <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                    كل منشور يمر على درع الحماية قبل النشر لمنع الأرقام والروابط والألفاظ المسيئة.
                    شارك شعورك، أو اضغط «أحس بيك» لتساند غيرك.
                  </p>
                </div>

                <form
                  onSubmit={handlePostVent}
                  className="lg:col-span-7 border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] rounded-2xl p-5 space-y-3.5"
                >
                  <textarea
                    value={ventText}
                    onChange={(e) => {
                      setVentText(e.target.value);
                      if (ventFeedback) setVentFeedback(null);
                    }}
                    placeholder="شنو اللي شاغل بالك اليوم؟ اكتبها بصدق وبهدوء..."
                    rows={3}
                    maxLength={260}
                    className="w-full resize-none bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] rounded-xl px-4 py-3 text-sm text-[#111827] dark:text-[#eef2ff] placeholder:text-[#8492a6] dark:placeholder:text-[#5d6b85] focus:outline-none focus:border-[#3b4cca] dark:focus:border-[#818cf8]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor="vent-mood" className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                        المزاج:
                      </label>
                      <select
                        id="vent-mood"
                        value={ventMood}
                        onChange={(e) => setVentMood(e.target.value)}
                        className="h-9 px-3 rounded-lg bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold text-[#111827] dark:text-[#eef2ff] focus:outline-none focus:border-[#3b4cca] dark:focus:border-[#818cf8]"
                      >
                        {INTERESTS.map((item) => (
                          <option key={item.id} value={item.label}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      <span className="font-mono text-[11px] tabular-nums text-[#64748b] dark:text-[#9aa7c2]">
                        {ventText.length}/260
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAiReflect}
                        disabled={reflectLoading || ventText.trim().length < 8}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#3b4cca]/35 dark:border-[#818cf8]/35 bg-[#eef1ff] dark:bg-[#1a223e] text-[#3b4cca] dark:text-[#c7d2fe] text-xs font-bold disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{reflectLoading ? 'جاري...' : 'احتواء ذكي'}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={postingVent || ventText.trim().length < 4}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-xs sm:text-sm font-bold disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>{postingVent ? 'جاري النشر...' : 'انشر بهدوء'}</span>
                        <Send className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {reflection && (
                    <div className="rounded-xl border border-[#3b4cca]/25 dark:border-[#818cf8]/30 bg-white dark:bg-[#131926] p-3.5 space-y-2 text-xs">
                      <p className="font-bold text-[#3b4cca] dark:text-[#a5b4fc] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>ردّ هادئ من فضفض AI</span>
                      </p>
                      <p className="text-[#334155] dark:text-[#cbd5e1] leading-relaxed">{reflection.reflection}</p>
                      {reflection.gentleOpening && (
                        <p className="text-[11px] font-semibold text-[#2e7d6b] dark:text-[#5eead4]">
                          جملة جاهزة تبدأ بها جلستك: «{reflection.gentleOpening}»
                        </p>
                      )}
                    </div>
                  )}

                  {ventFeedback && (
                    <p
                      role="alert"
                      className={`text-xs font-semibold leading-relaxed ${
                        ventFeedback.type === 'ok'
                          ? 'text-[#2e7d6b] dark:text-[#5eead4]'
                          : ventFeedback.type === 'support'
                            ? 'text-[#3b4cca] dark:text-[#a5b4fc]'
                            : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      {ventFeedback.text}
                    </p>
                  )}
                </form>
              </div>

              {loadingVents && vents.length === 0 ? (
                <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">جاري تحميل حائط الفضفضة...</p>
              ) : vents.length === 0 ? (
                <div className="border-t border-[#dde3ee] dark:border-[#1f293d] pt-8 text-center text-sm text-[#64748b] dark:text-[#9aa7c2]">
                  كن أول شخص يشارك فضفضة هادئة على الحائط اليوم.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 border-t border-[#dde3ee] dark:border-[#1f293d] pt-8">
                  {vents.slice(0, 6).map((v) => (
                    <article
                      key={v.id}
                      className="flex flex-col justify-between pb-6 border-b border-[#dde3ee] dark:border-[#1f293d] space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748b] dark:text-[#9aa7c2]">
                          <span className="font-semibold text-[#3b4cca] dark:text-[#a5b4fc]">
                            {v.mood}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono tabular-nums">
                            #{v.authorShortCode}
                          </span>
                          <UserBadgeWidget badge={v.authorBadge} staffRole={v.authorStaffRole} compact />
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeArabic(v.createdAt)}</span>
                        </div>
                        <p className="text-sm sm:text-[15px] text-[#111827] dark:text-[#eef2ff] leading-relaxed whitespace-pre-wrap break-words">
                          {v.text}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleHeart(v.id)}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                            v.heartedByMe
                              ? 'text-[#3b4cca] dark:text-[#a5b4fc]'
                              : 'text-[#64748b] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff]'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${v.heartedByMe ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                          <span>أحس بيك</span>
                          <span className="font-mono tabular-nums">({v.hearts})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => downloadVentStoryCard(v.text, v.mood)}
                          title="تحميل كبطاقة ستوري"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748b] dark:text-[#9aa7c2] hover:text-[#3b4cca] dark:hover:text-[#818cf8] cursor-pointer touch-manipulation"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ستوري</span>
                        </button>

                        {userShortCode && v.authorShortCode !== userShortCode && (
                          <button
                            type="button"
                            onClick={() => handleRequestFriendFromVent(v.authorShortCode)}
                            disabled={sentFriendCodes.includes(v.authorShortCode)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748b] dark:text-[#9aa7c2] hover:text-[#3b4cca] dark:hover:text-[#818cf8] disabled:text-[#2e7d6b] cursor-pointer touch-manipulation"
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {sentFriendCodes.includes(v.authorShortCode) ? 'تم الإرسال' : 'أضفه صديق'}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Section 3: Advanced Protection System Showcase */}
        <section id="protection" className="border-t border-[#dde3ee] dark:border-[#1f293d]">
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-3">
                <p className="text-xs font-semibold text-[#2e7d6b] dark:text-[#5eead4]">
                  نظام الحماية المتطور
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#eef2ff] [text-wrap:balance]">
                  أربع طبقات أمان تشتغل بصمت حتى تبقى مساحتك نظيفة.
                </h2>
                <p className="text-sm sm:text-base text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                  صممنا درع حماية متكامل على الخادم والمتصفح يكتشف التحايل النصي والابتزاز والتكرار
                  المزعج دون حفظ محادثاتك اليومية، مع صلاحيات مراجعة فورية للإدارة.
                </p>
              </div>
              <div className="lg:col-span-6">
                <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-[#dde3ee] dark:border-[#1f293d] bg-[#131926]">
                  {shieldImgError ? (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1b2438] to-[#0d111a] text-[#eef2ff] text-sm font-semibold">
                      درع خصوصية فضفض
                    </div>
                  ) : (
                    <img
                      src="/src/assets/images/fadfad_privacy_glass_1797979558933.jpg"
                      alt="ألواح زجاجية مموجة للخصوصية تعكس أضواء المساء بهدوء على صفحة ماء ساكنة"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setShieldImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="border-t border-[#dde3ee] dark:border-[#1f293d] pt-5 space-y-2">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  01. فحص لغة ذكي ضد التحايل
                </h3>
                <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                  يزيل التمديد والتشكيل والأحرف المخفية ويوحد الحروف العراقية والفارسية لرصد الألفاظ
                  المسيئة والمحتوى غير اللائق.
                </p>
              </div>

              <div className="border-t border-[#dde3ee] dark:border-[#1f293d] pt-5 space-y-2">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  02. منع الروابط والأرقام
                </h3>
                <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                  يحجب الروابط المختصرة وأرقام الهواتف العراقية والمعرّفات الخارجية ومحاولات التهديد
                  والابتزاز تلقائياً.
                </p>
              </div>

              <div className="border-t border-[#dde3ee] dark:border-[#1f293d] pt-5 space-y-2">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  03. صد التكرار وتخمين الدخول
                </h3>
                <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                  محددات سرعة ذكية لكل اتصال، حماية ضد إغراق الرسائل، وقفل تلقائي مؤقت عند تكرار
                  المحاولات الخاطئة.
                </p>
              </div>

              <div className="border-t border-[#dde3ee] dark:border-[#1f293d] pt-5 space-y-2">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  04. سجل أمني وحظر شبكات
                </h3>
                <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                  تحكم مباشر للإدارة بإعدادات الدرع، قائمة كلمات محظورة ديناميكية، ومراجعة البلاغات مع
                  إمكانية حظر تجزئة الشبكة.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Rules & FAQ Split */}
        <section
          id="rules"
          className="border-t border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#111622]"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#3b4cca] dark:text-[#818cf8]">
                  ميثاق فضفض
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#eef2ff]">
                  كيف نحافظ على مساحة محترمة
                </h2>
              </div>

              <ol className="space-y-4 border-t border-[#dde3ee] dark:border-[#1f293d] pt-6 text-sm">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#3b4cca] dark:text-[#818cf8] font-bold pt-0.5 tabular-nums">
                    01.
                  </span>
                  <span className="text-[#374151] dark:text-[#c7d0e6] leading-relaxed">
                    استمع بتعاطف واحترم خصوصية الطرف الآخر؛ لا تسخر من مشاعر أحد أو تجربته.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#3b4cca] dark:text-[#818cf8] font-bold pt-0.5 tabular-nums">
                    02.
                  </span>
                  <span className="text-[#374151] dark:text-[#c7d0e6] leading-relaxed">
                    لا تطلب أو تشارك أرقام الهواتف أو حسابات التواصل أو الصور الشخصية.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#3b4cca] dark:text-[#818cf8] font-bold pt-0.5 tabular-nums">
                    03.
                  </span>
                  <span className="text-[#374151] dark:text-[#c7d0e6] leading-relaxed">
                    تُمنع الإهانات والمحتوى غير اللائق والروابط والتهديد؛ النظام يرصدها ويحجبها فوراً.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#3b4cca] dark:text-[#818cf8] font-bold pt-0.5 tabular-nums">
                    04.
                  </span>
                  <span className="text-[#374151] dark:text-[#c7d0e6] leading-relaxed">
                    إن شعرت بعدم ارتياح، اضغط «إخفاء» أو «تخطي» أو «إبلاغ» مباشرة.
                  </span>
                </li>
              </ol>
            </div>

            <div id="faq" className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#3b4cca] dark:text-[#818cf8]">
                  إجابات مختصرة
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#eef2ff]">
                  الأسئلة الشائعة
                </h2>
              </div>

              <div className="divide-y divide-[#dde3ee] dark:divide-[#1f293d] border-t border-b border-[#dde3ee] dark:border-[#1f293d]">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q} className="py-4">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-4 text-right text-sm sm:text-base font-semibold text-[#111827] dark:text-[#eef2ff] hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-colors cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[#64748b] dark:text-[#9aa7c2] transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-3 text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartChat}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-sm font-bold text-white dark:text-[#0b0f19] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>دخول جلسة فضفضة</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Sponsored Ad Slot: Footer */}
        <div className="max-w-6xl mx-auto px-6 pb-10 empty:hidden">
          <AdBanner adsData={adsData} placement="footer" />
        </div>
      </main>

      <footer className="border-t border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748b] dark:text-[#9aa7c2]">
          <div className="space-y-1">
            <p className="text-[#111827] dark:text-[#eef2ff] font-display font-bold">
              فضفض <span aria-hidden="true">·</span> مساحة عراقية آمنة للفضفضة والاستماع
            </p>
            <p>بدون تسجيل حساب، ومحمية بدرع فحص فوري وإدارة نشطة للبلاغات.</p>
          </div>
          <nav className="flex items-center gap-6" aria-label="روابط التذييل">
            <a href="#vent-wall" className="hover:text-[#111827] dark:hover:text-[#eef2ff] transition-colors">
              حائط الفضفضة
            </a>
            <a href="#protection" className="hover:text-[#111827] dark:hover:text-[#eef2ff] transition-colors">
              درع الحماية
            </a>
            <a href="#rules" className="hover:text-[#111827] dark:hover:text-[#eef2ff] transition-colors">
              القوانين
            </a>
            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                className="hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-colors cursor-pointer"
              >
                سجل التحديثات
              </button>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
