import { Check, MessageSquare, Pencil, Send, UserCheck, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { defaultFriendLabel } from '../lib/storage';
import type { DmMessage, FriendItem, PendingFriendRequest } from '../types';

interface FriendsModalProps {
  isOpen: boolean;
  friends: FriendItem[];
  pendingRequests: PendingFriendRequest[];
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
}

export default function FriendsModal({
  isOpen,
  friends,
  pendingRequests,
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
}: FriendsModalProps) {
  const [text, setText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dmHistory, activeDmFriend]);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setNicknameInput('');
    }
  }, [isOpen]);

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
    if (onRenameFriend) {
      onRenameFriend(userId, nicknameInput);
    }
    setEditingId(null);
    setNicknameInput('');
  };

  const unreadSet = new Set(unreadFriendIds);
  const currentFriend = activeDmFriend
    ? friends.find((f) => f.userId === activeDmFriend.userId) || activeDmFriend
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 dark:bg-black/75 backdrop-blur-xs animate-fadeIn">
      <div className="w-full max-w-lg h-[85vh] max-h-[640px] rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] shadow-xl flex flex-col overflow-hidden text-[#0f1f1d] dark:text-[#eef4f2]">
        <div className="h-14 border-b border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] px-4 sm:px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            {currentFriend ? (
              <button
                type="button"
                onClick={onCloseDm}
                className="text-xs font-bold text-[#0d746b] dark:text-[#2dd4bf] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>← العودة للأصدقاء</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">أصدقاء سمَر</h2>
                <span className="text-xs font-mono font-bold text-[#526562] dark:text-[#94aba7] tabular-nums">
                  ({friends.length})
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:bg-[#f6f8f7] dark:hover:bg-[#19262b] transition-colors cursor-pointer"
            aria-label="إغلاق النافذة"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {currentFriend ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#f6f8f7] dark:bg-[#0b1214]">
            <div className="px-4 py-2.5 bg-white dark:bg-[#121c20] border-b border-[#dfe6e3] dark:border-[#223238] flex items-center justify-between text-xs font-semibold">
              <div className="flex items-center gap-2 min-w-0">
                <span>
                  {currentFriend.gender === 'boy'
                    ? '👦'
                    : currentFriend.gender === 'girl'
                      ? '👧'
                      : '👤'}
                </span>
                <span className="font-bold text-[#0f1f1d] dark:text-[#eef4f2] truncate">
                  {currentFriend.nickname || defaultFriendLabel(currentFriend.gender)}
                </span>
                <span className="text-[11px] font-mono text-[#0d746b] dark:text-[#2dd4bf]" dir="ltr">
                  #{currentFriend.shortCode || currentFriend.userId.slice(2, 6)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`w-2 h-2 rounded-full ${
                    currentFriend.online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400 dark:bg-slate-600'
                  }`}
                />
                <span className="text-[11px] text-[#526562] dark:text-[#94aba7]">
                  {currentFriend.online ? 'متصل الآن' : 'غير متصل'}
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 chat-scroll-area">
              {dmHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2 text-[#526562] dark:text-[#94aba7]">
                  <MessageSquare className="w-8 h-8 opacity-40" />
                  <p className="text-sm font-semibold">بداية المحادثة المباشرة</p>
                  <p className="text-xs">رسائلكم هنا خاصة ومحفوظة لكما فقط. اكتب رسالة لبدء الدردشة!</p>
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
                      <div className="text-[10px] text-[#526562] dark:text-[#94aba7] mb-1 font-mono">
                        {timeStr}
                      </div>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                          isSelf
                            ? 'bg-[#0d746b] dark:bg-[#134e4a] text-white dark:text-[#eef4f2] font-medium rounded-br-xs'
                            : 'bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] text-[#0f1f1d] dark:text-[#eef4f2] font-medium rounded-bl-xs'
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
              <div className="px-4 py-1.5 bg-red-50 dark:bg-red-950/60 border-t border-red-200 dark:border-red-900/60 text-[11px] font-semibold text-red-700 dark:text-red-300">
                {dmError}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] flex items-center gap-2"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="اكتب رسالة لصديقك..."
                maxLength={1000}
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#f6f8f7] dark:bg-[#0b1214] border border-[#dfe6e3] dark:border-[#223238] text-sm text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                className="h-10 px-4 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <span>إرسال</span>
                <Send className="w-3.5 h-3.5 rotate-180" />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {pendingRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0d746b] dark:text-[#2dd4bf] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>طلبات صداقة بانتظار موافقتك ({pendingRequests.length})</span>
                </p>
                <div className="space-y-2">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.fromUserId}
                      className="p-3 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg">
                          {req.gender === 'boy' ? '👦' : req.gender === 'girl' ? '👧' : '👤'}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                            {req.gender === 'boy' ? 'ولد' : req.gender === 'girl' ? 'بنية' : 'مستخدم'}
                          </p>
                          <p className="text-[11px] font-mono text-[#0d746b] dark:text-[#2dd4bf]" dir="ltr">
                            #{req.shortCode || req.fromUserId.slice(2, 6)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRespondRequest(req.fromUserId, true)}
                          className="px-3 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-xs font-bold text-white dark:text-[#071615] cursor-pointer flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>قبول</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondRequest(req.fromUserId, false)}
                          className="px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-semibold text-[#526562] dark:text-[#94aba7] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                        >
                          رفض
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#526562] dark:text-[#94aba7]">الأصدقاء المضافون</p>
              {friends.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-xl border border-dashed border-[#dfe6e3] dark:border-[#223238] space-y-2">
                  <p className="text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">لا يوجد أصدقاء بعد</p>
                  <p className="text-xs text-[#526562] dark:text-[#94aba7] leading-relaxed max-w-xs mx-auto">
                    عندما تستمر المحادثة لأكثر من 5 دقائق مع شخص راقٍ، سيظهر لكما زر طلب الصداقة لتبقى
                    على تواصل معه دائماً.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {friends.map((friend) => {
                    const isEditing = editingId === friend.userId;
                    const displayName = friend.nickname || defaultFriendLabel(friend.gender);
                    const hasUnread = unreadSet.has(friend.userId);
                    return (
                      <div
                        key={friend.userId}
                        className="p-3 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] flex items-center justify-between gap-3 hover:border-[#0d746b]/50 dark:hover:border-[#2dd4bf]/50 transition-all"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <span className="text-xl">
                              {friend.gender === 'boy'
                                ? '👦'
                                : friend.gender === 'girl'
                                  ? '👧'
                                  : '👤'}
                            </span>
                            <span
                              className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border border-white dark:border-[#121c20] ${
                                friend.online
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-400 dark:bg-slate-600'
                              }`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleSaveNickname(friend.userId);
                                }}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  value={nicknameInput}
                                  onChange={(e) => setNicknameInput(e.target.value)}
                                  maxLength={32}
                                  placeholder="اكتب لقباً لصديقك..."
                                  autoFocus
                                  className="h-7 px-2 rounded-md border border-[#0d746b] dark:border-[#2dd4bf] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] w-full max-w-[160px] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  className="px-2 py-1 rounded-md bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615] text-[10px] font-bold cursor-pointer"
                                >
                                  حفظ
                                </button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] truncate">
                                  {displayName}
                                </p>
                                {onRenameFriend && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(friend.userId);
                                      setNicknameInput(friend.nickname || '');
                                    }}
                                    className="text-[#526562] dark:text-[#94aba7] hover:text-[#0d746b] dark:hover:text-[#2dd4bf] p-0.5 cursor-pointer shrink-0"
                                    title="تعديل اللقب"
                                    aria-label="تعديل لقب الصديق"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                <span
                                  className="text-[11px] font-mono text-[#0d746b] dark:text-[#2dd4bf] shrink-0"
                                  dir="ltr"
                                >
                                  #{friend.shortCode || friend.userId.slice(2, 6)}
                                </span>
                              </div>
                            )}
                            <p className="text-[10px] text-[#526562] dark:text-[#94aba7]">
                              {friend.online ? 'متصل الآن' : 'غير متصل'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenDm(friend)}
                          className="relative px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] hover:bg-[#0d746b] hover:text-white hover:border-[#0d746b] dark:hover:bg-[#14b8a6] dark:hover:text-[#071615] transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>محادثة</span>
                          {hasUnread && (
                            <span className="w-2 h-2 rounded-full bg-red-600 dark:bg-red-400 animate-pulse" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
