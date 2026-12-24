import {
  Ban,
  Check,
  Flag,
  Lock,
  MessageSquare,
  Pencil,
  Pin,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildApiHeaders, defaultFriendLabel, getStoredUserToken } from '../lib/storage';
import type {
  BlockedUserItem,
  DmMessage,
  FriendItem,
  HarmonyResult,
  PendingFriendRequest,
} from '../types';
import HarmonyCard from './HarmonyCard';
import UserBadgeWidget from './UserBadgeWidget';

interface FriendsModalProps {
  isOpen: boolean;
  friends: FriendItem[];
  pendingRequests: PendingFriendRequest[];
  blockedUsers?: BlockedUserItem[];
  activeDmFriend: FriendItem | null;
  dmHistory: DmMessage[];
  currentUserId: string;
  unreadFriendIds: string[];
  dmError: string | null;
  onClose: () => void;
  onOpenDm: (friend: FriendItem) => void;
  onCloseDm: () => void;
  onSendDm: (friendUserId: string, text: string) => void;
  onRespondRequest: (fromUserId: string, accept: boolean) => void;
  onRenameFriend?: (userId: string, nickname: string) => void;
  onFriendsUpdated?: (
    friends: FriendItem[],
    pending: PendingFriendRequest[],
    blocked?: BlockedUserItem[]
  ) => void;
}

const REPORT_REASONS = [
  'إساءة أو ألفاظ غير لائقة',
  'محاولة ابتزاز أو طلب معلومات شخصية',
  'السؤال عن الاسم رغم الوضع السري',
  'محتوى مزعج أو سبام',
];

function formatFriendshipDays(addedAt?: number): string | null {
  if (!addedAt) return null;
  const days = Math.max(0, Math.floor((Date.now() - addedAt) / (24 * 60 * 60 * 1000)));
  if (days === 0) return 'اليوم';
  if (days === 1) return 'منذ يوم';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}

function friendDisplayTitle(f: {
  nickname?: string | null;
  displayName?: string;
  secretMode?: boolean;
  gender: FriendItem['gender'];
}): string {
  if (f.nickname) return f.nickname;
  if (!f.secretMode && f.displayName) return f.displayName;
  return defaultFriendLabel(f.gender);
}

export default function FriendsModal({
  isOpen,
  friends,
  pendingRequests,
  blockedUsers = [],
  activeDmFriend,
  dmHistory,
  currentUserId,
  unreadFriendIds,
  dmError,
  onClose,
  onOpenDm,
  onCloseDm,
  onSendDm,
  onRespondRequest,
  onRenameFriend,
  onFriendsUpdated,
}: FriendsModalProps) {
  const [text, setText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'online' | 'pinned' | 'blocked'>('all');

  // Add friend by #shortCode
  const [codeInput, setCodeInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Confirm delete / block / report
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmBlockId, setConfirmBlockId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<FriendItem | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSending, setReportSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // AI Harmony inside DM
  const [harmonyLoading, setHarmonyLoading] = useState(false);
  const [harmonyError, setHarmonyError] = useState<string | null>(null);
  const [harmonyByFriend, setHarmonyByFriend] = useState<Record<string, HarmonyResult>>({});

  const endRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dmHistory, activeDmFriend]);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setNicknameInput('');
      setCodeFeedback(null);
      setHarmonyError(null);
      setConfirmRemoveId(null);
      setConfirmBlockId(null);
      setReportTarget(null);
    }
  }, [isOpen]);

  useEffect(() => {
    setHarmonyError(null);
    setConfirmRemoveId(null);
    setConfirmBlockId(null);
  }, [activeDmFriend?.userId]);

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    return friends.filter((f) => {
      if (filterTab === 'online' && !f.online) return false;
      if (filterTab === 'pinned' && !f.pinned) return false;
      if (!q) return true;
      return (
        (f.shortCode || '').includes(q) ||
        (f.nickname || '').toLowerCase().includes(q) ||
        (!f.secretMode && (f.displayName || '').toLowerCase().includes(q)) ||
        (f.bio || '').toLowerCase().includes(q)
      );
    });
  }, [filterTab, friends, searchQuery]);

  if (!isOpen) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDmFriend) return;
    const clean = text.trim();
    if (!clean) return;
    onSendDm(activeDmFriend.userId, clean);
    setText('');
  };

  const handleSaveNickname = (userId: string) => {
    if (onRenameFriend) onRenameFriend(userId, nicknameInput);
    setEditingId(null);
    setNicknameInput('');
  };

  const handleAddByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.replace(/^#/, '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,10}$/.test(cleaned)) {
      setCodeFeedback({ type: 'err', text: 'أدخل معرّف صحيح (2 إلى 10 أحرف أو أرقام، مثال: 4821 أو VIP1).' });
      return;
    }
    setCodeBusy(true);
    setCodeFeedback(null);
    try {
      const res = await fetch('/api/friends/request-by-code', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid: currentUserId,
          userToken: getStoredUserToken(),
          shortCode: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCodeFeedback({ type: 'err', text: data.message || 'تعذر إرسال الطلب.' });
        return;
      }
      setCodeInput('');
      setCodeFeedback({ type: 'ok', text: data.message || 'تم إرسال طلب الصداقة!' });
    } catch {
      setCodeFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم حالياً.' });
    } finally {
      setCodeBusy(false);
    }
  };

  const handlePinToggle = async (friendUserId: string) => {
    setActionBusyId(friendUserId);
    try {
      const res = await fetch('/api/friends/pin', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({ userToken: getStoredUserToken(), friendUserId }),
      });
      const data = await res.json();
      if (data.ok) {
        onFriendsUpdated?.(data.friends || [], data.pending || [], data.blocked);
        showToast(data.pinned ? 'تم تثبيت الصديق في الأعلى.' : 'تم إلغاء التثبيت.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRemoveFriend = async (friendUserId: string) => {
    setActionBusyId(friendUserId);
    try {
      const res = await fetch('/api/friends/remove', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({ userToken: getStoredUserToken(), friendUserId }),
      });
      const data = await res.json();
      if (data.ok) {
        onFriendsUpdated?.(data.friends || [], data.pending || [], data.blocked);
        if (activeDmFriend?.userId === friendUserId) onCloseDm();
        setConfirmRemoveId(null);
        showToast('تم حذف الصديق من قائمتك.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleBlockUser = async (targetUserId: string) => {
    setActionBusyId(targetUserId);
    try {
      const res = await fetch('/api/friends/block', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({ userToken: getStoredUserToken(), targetUserId }),
      });
      const data = await res.json();
      if (data.ok) {
        onFriendsUpdated?.(data.friends || [], data.pending || [], data.blocked);
        if (activeDmFriend?.userId === targetUserId) onCloseDm();
        setConfirmBlockId(null);
        showToast('تم حظر المستخدم ولن يظهر لك مجدداً.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUnblockUser = async (targetUserId: string) => {
    setActionBusyId(targetUserId);
    try {
      const res = await fetch('/api/friends/unblock', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({ userToken: getStoredUserToken(), targetUserId }),
      });
      const data = await res.json();
      if (data.ok) {
        onFriendsUpdated?.(data.friends || [], data.pending || [], data.blocked);
        showToast('تم رفع الحظر عن المستخدم.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportSending(true);
    try {
      const res = await fetch('/api/friends/report', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userToken: getStoredUserToken(),
          friendUserId: reportTarget.userId,
          reason: reportReason,
          details: reportDetails.trim(),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setReportTarget(null);
        setReportDetails('');
        showToast(data.message || 'تم إرسال البلاغ لمراجعة الإدارة.');
      } else {
        showToast(data.message || 'تعذر إرسال البلاغ.');
      }
    } finally {
      setReportSending(false);
    }
  };

  const handleAnalyzeHarmony = async (friendUserId: string) => {
    if (harmonyLoading) return;
    setHarmonyLoading(true);
    setHarmonyError(null);
    try {
      const res = await fetch('/api/ai/harmony', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid: currentUserId,
          userToken: getStoredUserToken(),
          friendUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.harmony) {
        setHarmonyError(data.message || 'تعذر حساب التناغم حالياً.');
        return;
      }
      setHarmonyByFriend((prev) => ({ ...prev, [friendUserId]: data.harmony }));
    } catch {
      setHarmonyError('تعذر الاتصال بمحرك التناغم.');
    } finally {
      setHarmonyLoading(false);
    }
  };

  const unreadSet = new Set(unreadFriendIds);
  const currentFriend = activeDmFriend
    ? friends.find((f) => f.userId === activeDmFriend.userId) || activeDmFriend
    : null;
  const activeHarmony = currentFriend ? harmonyByFriend[currentFriend.userId] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 animate-fadeIn">
      <div className="w-full max-w-lg h-[92dvh] sm:h-[88dvh] max-h-[720px] rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] shadow-xl flex flex-col overflow-hidden text-[#111827] dark:text-[#eef2ff]">
        {/* Header */}
        <div className="h-14 border-b border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {currentFriend ? (
              <button
                type="button"
                onClick={onCloseDm}
                className="text-xs font-bold text-[#3b4cca] dark:text-[#818cf8] hover:underline flex items-center gap-1 cursor-pointer touch-manipulation"
              >
                <span>← الأصدقاء</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" aria-hidden="true" />
                <h2 className="text-base font-bold">أصدقاء فضفض</h2>
                <span className="text-xs font-mono font-bold text-[#64748b] dark:text-[#9aa7c2] tabular-nums">
                  ({friends.length})
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer touch-manipulation"
            aria-label="إغلاق النافذة"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {toast && (
          <div className="px-4 py-2 bg-[#2e7d6b]/15 border-b border-[#2e7d6b]/30 text-xs font-bold text-[#1f5c4e] dark:text-[#5eead4] shrink-0">
            {toast}
          </div>
        )}

        {reportTarget ? (
          <form onSubmit={handleSubmitReport} className="flex-1 p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5 text-red-700 dark:text-red-300">
                <Flag className="w-4 h-4" />
                <span>إبلاغ عن #{reportTarget.shortCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="text-xs text-[#64748b] hover:underline cursor-pointer"
              >
                إلغاء
              </button>
            </div>
            <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
              سيتم إرفاق آخر رسائل المحادثة بسرية تامة لمراجعة الإدارة.
            </p>
            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold cursor-pointer"
                >
                  <input
                    type="radio"
                    name="dmReportReason"
                    checked={reportReason === r}
                    onChange={() => setReportReason(r)}
                    className="accent-red-600"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              maxLength={350}
              rows={3}
              placeholder="تفاصيل إضافية (اختياري)..."
              className="w-full p-3 rounded-xl bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs resize-none"
            />
            <button
              type="submit"
              disabled={reportSending}
              className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {reportSending ? 'جاري الإرسال...' : 'إرسال البلاغ بسرية'}
            </button>
          </form>
        ) : currentFriend ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#f4f6fa] dark:bg-[#0d111a]">
            {/* Active DM Header */}
            <div className="px-3 sm:px-4 py-2.5 bg-white dark:bg-[#131926] border-b border-[#dde3ee] dark:border-[#1f293d] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold truncate">{friendDisplayTitle(currentFriend)}</span>
                  <span className="text-[11px] font-mono text-[#3b4cca] dark:text-[#818cf8]" dir="ltr">
                    #{currentFriend.shortCode || currentFriend.userId.slice(2, 6)}
                  </span>
                  {currentFriend.secretMode && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/12 border border-amber-400/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                      title="الوضع السري مفعّل — يُمنع السؤال عن الاسم"
                    >
                      <Lock className="w-2.5 h-2.5" />
                      <span>سري</span>
                    </span>
                  )}
                  <UserBadgeWidget badge={currentFriend.badge} staffRole={currentFriend.staffRole} compact />
                </div>
                {currentFriend.bio && (
                  <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] truncate mt-0.5 font-normal">
                    {currentFriend.bio}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={harmonyLoading}
                  onClick={() => handleAnalyzeHarmony(currentFriend.userId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#3b4cca]/30 dark:border-[#818cf8]/35 bg-[#eef1ff] dark:bg-[#1b2340] text-[11px] font-bold text-[#3b4cca] dark:text-[#c7d2fe] cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{harmonyLoading ? 'جاري...' : 'تناغم'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget(currentFriend)}
                  title="إبلاغ"
                  className="p-1.5 rounded-lg text-[#64748b] hover:text-amber-600 cursor-pointer"
                  aria-label="إبلاغ عن الصديق"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBlockId(currentFriend.userId)}
                  title="حظر المستخدم"
                  className="p-1.5 rounded-lg text-[#64748b] hover:text-red-600 cursor-pointer"
                  aria-label="حظر الصديق"
                >
                  <Ban className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {currentFriend.secretMode && (
              <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-400/25 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5 shrink-0">
                <Lock className="w-3 h-3 shrink-0" />
                <span>الوضع السري مفعّل لهذا الشخص — السؤال عن الاسم يعرّضك لحظر مؤقت تلقائي.</span>
              </div>
            )}

            {confirmBlockId === currentFriend.userId && (
              <div className="px-4 py-2.5 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900/60 flex items-center justify-between gap-2 text-xs shrink-0">
                <span className="font-bold text-red-700 dark:text-red-300">حظر وحذف نهائياً؟</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={actionBusyId === currentFriend.userId}
                    onClick={() => handleBlockUser(currentFriend.userId)}
                    className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                  >
                    نعم، احظر
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBlockId(null)}
                    className="px-2.5 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 chat-scroll-area">
              {harmonyError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 text-xs font-semibold text-red-700 dark:text-red-300">
                  {harmonyError}
                </div>
              )}

              {activeHarmony && (
                <HarmonyCard
                  harmony={activeHarmony}
                  onClose={() =>
                    setHarmonyByFriend((prev) => {
                      const next = { ...prev };
                      delete next[currentFriend.userId];
                      return next;
                    })
                  }
                  onUsePrompt={(prompt) => onSendDm(currentFriend.userId, prompt)}
                />
              )}

              {dmHistory.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center p-6 space-y-2 text-[#64748b] dark:text-[#9aa7c2]">
                  <MessageSquare className="w-8 h-8 opacity-40" />
                  <p className="text-sm font-semibold">بداية المحادثة الخاصة</p>
                  <p className="text-xs">رسائلكما محمية بدرع فحص فضفض ومحصورة بينكما فقط.</p>
                </div>
              ) : (
                dmHistory.map((m) => {
                  const isSelf = m.senderId === currentUserId;
                  const timeStr = new Date(m.timestamp).toLocaleTimeString('ar-IQ', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div key={m.id} className={`flex flex-col ${isSelf ? 'items-start' : 'items-end'}`}>
                      <div className="text-[10px] text-[#64748b] dark:text-[#9aa7c2] mb-1 font-mono tabular-nums">
                        {timeStr}
                      </div>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                          isSelf
                            ? 'bg-[#3b4cca] dark:bg-[#4f46e5] text-white font-medium rounded-br-xs'
                            : 'bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-[#111827] dark:text-[#eef2ff] font-medium rounded-bl-xs'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {dmError && (
              <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-t border-red-200 dark:border-red-900/60 text-[11px] font-semibold text-red-700 dark:text-red-300 shrink-0">
                {dmError}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="اكتب رسالة لصديقك..."
                maxLength={1000}
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-sm focus:outline-none focus:border-[#3b4cca] dark:focus:border-[#818cf8]"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                className="h-10 px-4 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0 touch-manipulation"
              >
                <span>إرسال</span>
                <Send className="w-3.5 h-3.5 rotate-180" />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
            {/* Add friend by #shortCode */}
            <form
              onSubmit={handleAddByCode}
              className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] space-y-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <UserPlus className="w-3.5 h-3.5 text-[#3b4cca] dark:text-[#818cf8]" />
                <span>إضافة صديق مباشرة بالمعرّف</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="مثال: #4821 أو #VIP1"
                  maxLength={12}
                  dir="ltr"
                  className="flex-1 h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono text-xs focus:outline-none focus:border-[#3b4cca]"
                />
                <button
                  type="submit"
                  disabled={codeBusy || !codeInput.trim()}
                  className="h-9 px-4 rounded-lg bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white text-xs font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {codeBusy ? 'جاري...' : 'إرسال'}
                </button>
              </div>
              {codeFeedback && (
                <p
                  className={`text-[11px] font-semibold ${
                    codeFeedback.type === 'ok'
                      ? 'text-[#2e7d6b] dark:text-[#5eead4]'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {codeFeedback.text}
                </p>
              )}
            </form>

            {/* Search & Filter Tabs */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو #المعرف..."
                  className="w-full h-9 pr-8 pl-3 rounded-xl bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all' as const, label: `الكل (${friends.length})` },
                  { id: 'online' as const, label: `متصل (${friends.filter((f) => f.online).length})` },
                  { id: 'pinned' as const, label: `المثبتون (${friends.filter((f) => f.pinned).length})` },
                  { id: 'blocked' as const, label: `المحظورون (${blockedUsers.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      filterTab === t.id
                        ? 'bg-[#3b4cca] text-white'
                        : 'bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-[#64748b] dark:text-[#9aa7c2]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pending Requests */}
            {filterTab !== 'blocked' && pendingRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#3b4cca] dark:text-[#818cf8] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>طلبات صداقة بانتظار موافقتك ({pendingRequests.length})</span>
                </p>
                {pendingRequests.map((req) => (
                  <div
                    key={req.fromUserId}
                    className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold">{friendDisplayTitle(req)}</p>
                        <p className="text-[11px] font-mono text-[#3b4cca] dark:text-[#818cf8]" dir="ltr">
                          #{req.shortCode || req.fromUserId.slice(2, 6)}
                        </p>
                        <UserBadgeWidget badge={req.badge} staffRole={req.staffRole} compact />
                      </div>
                      {req.bio && (
                        <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] truncate mt-0.5">
                          {req.bio}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRespondRequest(req.fromUserId, true)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#3b4cca] text-xs font-bold text-white cursor-pointer flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondRequest(req.fromUserId, false)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold text-[#64748b] cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Blocked Users Tab */}
            {filterTab === 'blocked' ? (
              blockedUsers.length === 0 ? (
                <div className="py-10 text-center space-y-2 text-[#64748b]">
                  <Ban className="w-8 h-8 mx-auto opacity-35" />
                  <p className="text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                    لا يوجد أشخاص محظورون
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {blockedUsers.map((bu) => (
                    <div
                      key={bu.userId}
                      className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <Ban className="w-3.5 h-3.5 text-red-500" />
                        <span className="font-bold">{defaultFriendLabel(bu.gender)}</span>
                        <span className="font-mono text-[#64748b]" dir="ltr">
                          #{bu.shortCode}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusyId === bu.userId}
                        onClick={() => handleUnblockUser(bu.userId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2e7d6b] text-white text-xs font-bold cursor-pointer"
                      >
                        <Unlock className="w-3 h-3" />
                        <span>فك الحظر</span>
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : filteredFriends.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-[#64748b] dark:text-[#9aa7c2]">
                <Users className="w-8 h-8 mx-auto opacity-40" />
                <p className="text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                  {friends.length === 0 ? 'قائمة الأصدقاء فارغة' : 'لا توجد نتائج مطابقة'}
                </p>
                <p className="text-xs max-w-xs mx-auto leading-relaxed">
                  أضف صديقك بمعرّفه من الأعلى أو من حائط الفضفضة، أو بعد مرور 5 دقائق في أي جلسة.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFriends.map((friend) => {
                  const hasUnread = unreadSet.has(friend.userId);
                  const isEditing = editingId === friend.userId;
                  const daysLabel = formatFriendshipDays(friend.addedAt);
                  const showConfirmRemove = confirmRemoveId === friend.userId;
                  const showConfirmBlock = confirmBlockId === friend.userId;

                  return (
                    <div
                      key={friend.userId}
                      className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={nicknameInput}
                                onChange={(e) => setNicknameInput(e.target.value)}
                                maxLength={40}
                                placeholder="اسم مستعار..."
                                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNickname(friend.userId)}
                                className="px-2.5 h-8 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer"
                              >
                                حفظ
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {friend.pinned && (
                                  <Pin className="w-3 h-3 text-amber-500 shrink-0" />
                                )}
                                <span className="text-sm font-bold truncate">
                                  {friendDisplayTitle(friend)}
                                </span>
                                <span className="text-[11px] font-mono text-[#3b4cca] dark:text-[#818cf8]" dir="ltr">
                                  #{friend.shortCode || friend.userId.slice(2, 6)}
                                </span>
                                {friend.secretMode && (
                                  <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                                )}
                                <UserBadgeWidget badge={friend.badge} staffRole={friend.staffRole} compact />
                              </div>
                              {friend.lastMessage ? (
                                <p className="text-[11px] text-[#475569] dark:text-[#94a3b8] truncate mt-0.5">
                                  {friend.lastMessage}
                                </p>
                              ) : friend.bio ? (
                                <p className="text-[11px] text-[#4b5565] dark:text-[#a8b3cc] truncate mt-0.5">
                                  «{friend.bio}»
                                </p>
                              ) : null}
                              <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span
                                  className={
                                    friend.online
                                      ? 'text-[#2e7d6b] dark:text-[#5eead4] font-semibold'
                                      : ''
                                  }
                                >
                                  {friend.online ? 'متصل الآن' : 'غير متصل'}
                                </span>
                                {daysLabel && <span>· {daysLabel}</span>}
                                {typeof friend.trustScore === 'number' && (
                                  <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                                    · <ShieldCheck className="w-3 h-3 text-[#2e7d6b] dark:text-[#5eead4]" />
                                    {friend.trustScore}
                                  </span>
                                )}
                                {hasUnread && (
                                  <span className="text-[#3b4cca] dark:text-[#818cf8] font-bold">
                                    · رسالة جديدة
                                  </span>
                                )}
                              </p>
                            </>
                          )}
                        </div>

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => onOpenDm(friend)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
                              hasUnread
                                ? 'bg-[#3b4cca] text-white'
                                : 'border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] hover:border-[#3b4cca]/60'
                            }`}
                          >
                            محادثة
                          </button>
                        )}
                      </div>

                      {/* Quick Management Actions */}
                      {!isEditing && (
                        <div className="pt-2 border-t border-[#dde3ee]/70 dark:border-[#1f293d]/80 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            disabled={actionBusyId === friend.userId}
                            onClick={() => handlePinToggle(friend.userId)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer ${
                              friend.pinned
                                ? 'border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold'
                                : 'border-[#dde3ee] dark:border-[#1f293d] text-[#64748b]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                            <span>{friend.pinned ? 'مثبّت' : 'تثبيت'}</span>
                          </button>
                          {onRenameFriend && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(friend.userId);
                                setNicknameInput(friend.nickname || '');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] text-[#64748b] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>لقب</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReportTarget(friend)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] text-[#64748b] hover:text-amber-600 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                            <span>إبلاغ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmBlockId(null);
                              setConfirmRemoveId(showConfirmRemove ? null : friend.userId);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] text-[#64748b] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>حذف</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmRemoveId(null);
                              setConfirmBlockId(showConfirmBlock ? null : friend.userId);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>حظر</span>
                          </button>
                        </div>
                      )}

                      {showConfirmRemove && (
                        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold">متأكد من حذف الصديق؟</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRemoveFriend(friend.userId)}
                              className="px-2.5 py-1 rounded-md bg-red-600 text-white font-bold cursor-pointer"
                            >
                              حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      )}

                      {showConfirmBlock && (
                        <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-red-700 dark:text-red-300">
                            حظر المستخدم وحذفه؟
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleBlockUser(friend.userId)}
                              className="px-2.5 py-1 rounded-md bg-red-600 text-white font-bold cursor-pointer"
                            >
                              تأكيد الحظر
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmBlockId(null)}
                              className="px-2 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
