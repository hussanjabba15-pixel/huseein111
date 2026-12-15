import { ArrowLeft, Check, ChevronDown, Copy, Moon, Sun, Users } from 'lucide-react';
import { useRef, useState } from 'react';
import { INTERESTS } from '../lib/storage';
import type { ThemeMode } from '../types';

const FAQ_ITEMS = [
  {
    q: 'كيف يتحقق سمَر من أن المتصل داخل العراق؟',
    a: 'يفحص الخادم عنوان الشبكة عند فتح الموقع وعند إنشاء اتصال المحادثة المباشر (WebSocket). أي اتصال من خارج العراق يُمنع فوراً ما لم يحمل تصريح مغترب فعّال.',
  },
  {
    q: 'هل يتم حفظ المحادثات أو طلب تسجيل حساب؟',
    a: 'لا يوجد تسجيل حسابات أو كلمات مرور. الرسائل العشوائية تمر في الذاكرة فقط وتُمسح تلقائياً بمجرد تخطي المحادثة أو مغادرتها، ولا يُحتفظ بأي سجل إلا عند إرسال بلاغ للمراجعة.',
  },
  {
    q: 'ما هو رقم المعرّف الخاص بي وما فائدته؟',
    a: 'يمنحك سمَر معرّفاً رقمياً قصيراً مثل #4821 يميّز جلستك دون كشف هويتك، ويساعدك في متابعة أصدقائك أو التواصل مع الإدارة لمراجعة البلاغات.',
  },
  {
    q: 'كيف يعمل نظام الإبلاغ ومراجعة المخالفات؟',
    a: 'عند الضغط على زر الإبلاغ يمكنك تحديد السبب وإرساله مباشرة؛ تُغلق المحادثة فوراً ويُرفع البلاغ مع مقتطف من المحادثة إلى فريق الإدارة لمراجعته واتخاذ الإجراء المناسب.',
  },
];

interface LandingPageProps {
  onlineCount: number;
  selectedInterests: string[];
  userShortCode?: string | null;
  friendsCount?: number;
  onlineFriendsCount?: number;
  pendingRequestsCount?: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleInterest: (id: string) => void;
  onStartChat: () => void;
  onOpenFriends: () => void;
  onSecretAdminTrigger: () => void;
}

export default function LandingPage({
  onlineCount,
  selectedInterests,
  userShortCode = null,
  friendsCount = 0,
  onlineFriendsCount = 0,
  pendingRequestsCount = 0,
  theme,
  onToggleTheme,
  onToggleInterest,
  onStartChat,
  onOpenFriends,
  onSecretAdminTrigger,
}: LandingPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [imgError, setImgError] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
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

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] samar-canvas flex flex-col transition-colors duration-200">
      <header className="w-full border-b border-[#dfe6e3] dark:border-[#223238] bg-white/80 dark:bg-[#0b1214]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={handleLogoTap}
            className="text-xl font-bold tracking-tight text-[#0d746b] dark:text-[#2dd4bf] whitespace-nowrap shrink-0 select-none"
          >
            سمَر
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526562] dark:text-[#94aba7]"
            aria-label="التنقل الرئيسي"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              آلية العمل
            </a>
            <a
              href="#privacy"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              الخصوصية
            </a>
            <a
              href="#rules"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              القوانين
            </a>
            <a
              href="#faq"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              الأسئلة
            </a>
          </nav>

          <button
            type="button"
            onClick={onStartChat}
            className="px-4 py-2 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs sm:text-sm font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ابدأ الدردشة
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="max-w-6xl mx-auto px-6 pt-8 pb-16 lg:pt-12 lg:pb-24 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#dfe6e3] dark:border-[#223238] text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-3 text-[#526562] dark:text-[#94aba7]">
              <span>مقتصر على المتواجدين داخل العراق</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                متصلون الآن:{' '}
                <strong className="font-mono text-[#0d746b] dark:text-[#2dd4bf]">
                  {onlineCount}
                </strong>
              </span>
              {userShortCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleCopyMyId}
                    title="اضغط لنسخ معرّفك"
                    className="inline-flex items-center gap-1.5 font-medium text-[#0f1f1d] dark:text-[#eef4f2] hover:text-[#0d746b] dark:hover:text-[#2dd4bf] transition-colors cursor-pointer"
                  >
                    <span>معرّفك:</span>
                    <span dir="ltr" className="font-mono font-bold tabular-nums">
                      #{userShortCode}
                    </span>
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                    )}
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-semibold text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:border-[#0d746b]/50 dark:hover:border-[#2dd4bf]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#fbbf24]" aria-hidden="true" />
                  <span>الوضع النهاري</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#0d746b]" aria-hidden="true" />
                  <span>الوضع الليلي</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs sm:text-sm font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                  مجلس سمَر الرقمي <span aria-hidden="true">·</span> دردشة نصية مجهولة
                </p>

                <h1 className="text-[clamp(2.15rem,4vw,3.45rem)] font-bold tracking-tight text-[#0f1f1d] dark:text-[#eef4f2] leading-[1.18] [text-wrap:balance]">
                  سوالف عراقية هادئة مع شخص جديد في كل لحظة.
                </h1>

                <p className="text-base text-[#526562] dark:text-[#a6bbb7] leading-relaxed max-w-xl">
                  ادخل بضغطة واحدة وتحدّث مع شخص عشوائي داخل العراق في غرفة خاصة، مع ألعاب ثنائية مباشرة
                  واقتراح مواضيع تلقائية لفتح الحوار بدون حسابات أو قيود.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-semibold text-[#526562] dark:text-[#94aba7]">
                  اختر اهتماماتك (اختياري — اتركها فارغة للمطابقة العامة)
                </p>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="اختيار الاهتمامات">
                  {INTERESTS.map((interest) => {
                    const active = selectedInterests.includes(interest.id);
                    return (
                      <button
                        key={interest.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleInterest(interest.id)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border border-[#0d746b] dark:border-[#2dd4bf] bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615] font-bold shadow-xs'
                            : 'border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#3d4f4c] dark:text-[#c7d7d4] font-semibold hover:border-[#0d746b]/60 dark:hover:border-[#2dd4bf]/60'
                        }`}
                      >
                        {interest.fullLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={onStartChat}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] font-bold text-base shadow-sm transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ابدأ الدردشة الآن</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="inline-flex items-center gap-2.5 px-4 py-3.5 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#0f1f1d] dark:text-[#eef4f2] text-sm font-bold hover:border-[#0d746b]/60 dark:hover:border-[#2dd4bf]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                  <span>قائمة الأصدقاء</span>
                  <span className="font-mono text-xs tabular-nums text-[#526562] dark:text-[#94aba7]">
                    ({friendsCount})
                  </span>
                  {(onlineFriendsCount > 0 || pendingRequestsCount > 0) && (
                    <span className="text-[11px] font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                      {pendingRequestsCount > 0 ? '· طلب جديد' : '· متصل'}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] shadow-sm">
                {imgError ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0d746b]/10 to-[#f59e0b]/10 dark:from-[#121c20] dark:to-[#0b1214]">
                    <p className="text-lg font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                      شبكة سمَر داخل العراق
                    </p>
                    <p className="text-xs text-[#526562] dark:text-[#94aba7] mt-1.5">
                      بغداد · البصرة · أربيل · النجف · الموصل · كربلاء
                    </p>
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/samar_baghdad_shanasheel_twilight_1797371070528.jpg"
                    alt="شناشيل بغداد التراثية المطلة على نهر دجلة وقت الغسق"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5">
                  <p className="text-xs sm:text-sm font-medium text-[#eef4f2]">
                    نطاق التحقق: جمهورية العراق <span aria-hidden="true">·</span> حماية ورقابة نشطة
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="border-t border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
            <div className="max-w-2xl mb-12 space-y-2">
              <p className="text-xs text-[#0d746b] dark:text-[#2dd4bf] font-semibold">كيف يعمل سمَر</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f1f1d] dark:text-[#eef4f2] [text-wrap:balance]">
                تجربة دردشة عراقية صُممت للخصوصية والبساطة
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] p-6 space-y-2.5">
                <h3 className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                  01. بوابة عراقية ومعرّف واضح
                </h3>
                <p className="text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
                  يتحقق الخادم تلقائياً من الاتصال داخل العراق، ويمنحك معرّفاً رقمياً فريداً (#XXXX) يسهل
                  التعرف عليك في الأصدقاء ومراجعات الإدارة دون كشف اسمك.
                </p>
              </div>

              <div className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] p-6 space-y-2.5">
                <h3 className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                  02. مطابقة حسب الاهتمامات وألعاب
                </h3>
                <p className="text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
                  اختر المواضيع التي تفضلها ليتم ربطك بشخص يشاركك الاهتمام نفسه، مع ألعاب إكس أو
                  وحجر ورقة مقص وميزة «افتح سالفة» لكسر الجمود.
                </p>
              </div>

              <div className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] p-6 space-y-2.5">
                <h3 className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                  03. صداقة دائمة ومراجعة بلاغات
                </h3>
                <p className="text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
                  بعد 5 دقائق من الحوار الراقي يمكنك إضافة الطرف الآخر لقائمة الأصدقاء، وفي حال أي
                  إساءة يصل بلاغك مع السبب للمراجعة الإدارية الفورية.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="privacy" className="border-t border-[#dfe6e3] dark:border-[#223238]">
          <div className="max-w-6xl mx-auto px-6 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div id="rules" className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <p className="text-xs text-[#0d746b] dark:text-[#2dd4bf] font-semibold">
                  ميثاق الجلسة
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#0f1f1d] dark:text-[#eef4f2]">
                  قواعد المجتمع داخل سمَر
                </h2>
                <p className="text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
                  بنينا سمَر ليكون مساحة حوار محترمة وآمنة للجميع. التزامك بهذه الضوابط يحافظ على سمعة
                  معرّفك واستمرار وصولك.
                </p>
              </div>

              <ol className="space-y-4 border-t border-[#dfe6e3] dark:border-[#223238] pt-6 text-sm">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#0d746b] dark:text-[#2dd4bf] font-bold pt-0.5 tabular-nums">
                    01.
                  </span>
                  <span className="text-[#3d4f4c] dark:text-[#c7d7d4] leading-relaxed">
                    الاحترام المتبادل أساس السوالف؛ يُحظر السب أو التنمر أو التحرش نهائياً.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#0d746b] dark:text-[#2dd4bf] font-bold pt-0.5 tabular-nums">
                    02.
                  </span>
                  <span className="text-[#3d4f4c] dark:text-[#c7d7d4] leading-relaxed">
                    حافظ على خصوصيتك ولا تشارك أرقام الهواتف أو الحسابات الشخصية مع غرباء.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#0d746b] dark:text-[#2dd4bf] font-bold pt-0.5 tabular-nums">
                    03.
                  </span>
                  <span className="text-[#3d4f4c] dark:text-[#c7d7d4] leading-relaxed">
                    تُمنع الروابط الخارجية والإعلانات والتكرار المزعج؛ النظام يحجبها ويسجّل مخالفة.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#0d746b] dark:text-[#2dd4bf] font-bold pt-0.5 tabular-nums">
                    04.
                  </span>
                  <span className="text-[#3d4f4c] dark:text-[#c7d7d4] leading-relaxed">
                    أي بلاغ يُرسل يخضع لمراجعة دقيقة من الإدارة لضمان الإنصاف وحماية المجتمع.
                  </span>
                </li>
              </ol>
            </div>

            <div id="faq" className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <p className="text-xs text-[#0d746b] dark:text-[#2dd4bf] font-semibold">إجابات واضحة</p>
                <h2 className="text-2xl font-bold tracking-tight text-[#0f1f1d] dark:text-[#eef4f2]">
                  الأسئلة الشائعة
                </h2>
              </div>

              <div className="divide-y divide-[#dfe6e3] dark:divide-[#223238] border-t border-b border-[#dfe6e3] dark:border-[#223238]">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q} className="py-4">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-4 text-right text-sm sm:text-base font-semibold text-[#0f1f1d] dark:text-[#eef4f2] hover:text-[#0d746b] dark:hover:text-[#2dd4bf] transition-colors cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[#526562] dark:text-[#94aba7] transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-3 text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-sm font-bold text-white dark:text-[#071615] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>دخول المحادثة الآن</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#526562] dark:text-[#94aba7]">
          <div className="space-y-1">
            <p className="text-[#0f1f1d] dark:text-[#eef4f2] font-bold">
              سمَر <span aria-hidden="true">·</span> سوالف عراقية نظيفة ومجهولة
            </p>
            <p>منصة محادثة نصية فورية مخصصة للمتواجدين داخل جمهورية العراق.</p>
          </div>
          <nav className="flex items-center gap-6" aria-label="روابط التذييل">
            <a
              href="#how-it-works"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] transition-colors whitespace-nowrap shrink-0"
            >
              آلية العمل
            </a>
            <a
              href="#privacy"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] transition-colors whitespace-nowrap shrink-0"
            >
              الخصوصية
            </a>
            <a
              href="#rules"
              className="hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] transition-colors whitespace-nowrap shrink-0"
            >
              القوانين
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
