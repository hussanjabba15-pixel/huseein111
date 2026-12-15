import {
  Check,
  Copy,
  Flag,
  Gamepad2,
  Moon,
  RefreshCw,
  Send,
  ShieldAlert,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  INTEREST_LABELS,
  checkClientModeration,
  defaultFriendLabel,
  getExpatPass,
  getStoredFriends,
  getStoredShortCode,
  getStoredUserToken,
  saveShortCode,
  saveUserToken,
} from '../lib/storage';
import type {
  ChatMessageItem,
  DmMessage,
  FriendItem,
  GameState,
  Gender,
  GeoAccess,
  PendingFriendRequest,
  PendingGameInvite,
  ThemeMode,
} from '../types';
import GameDrawer from './GameDrawer';

const MAX_RECONNECT_ATTEMPTS = 5;
const REPORT_REASONS = [
  'كلام مسيء أو سبّ',
  'محتوى غير لائق أو جنسي',
  'روابط مشبوهة أو احتيال',
  'إزعاج وتكرار',
  'سبب آخر',
];

const timeFormatter = new Intl.DateTimeFormat('ar-IQ', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatChatTime(ts: number): string {
  try {
    return timeFormatter.format(new Date(ts));
  } catch {
    return '';
  }
}

const MessageBubble = memo(function MessageBubble({
  msg,
  partnerLabel,
}: {
  msg: ChatMessageItem;
  partnerLabel: string;
}) {
  if (msg.type === 'system') {
    if (msg.isMatchReason) {
      return (
        <div className="py-2 flex justify-center">
          <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] px-4 py-2 text-center shadow-xs">
            <span className="text-xs sm:text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
              {msg.text}
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className="py-2 text-center">
        <span className="text-xs font-medium text-[#526562] dark:text-[#94aba7]">{msg.text}</span>
      </div>
    );
  }

  if (msg.type === 'icebreaker') {
    return (
      <div className="py-2.5 flex justify-center">
        <div className="max-w-md w-full rounded-2xl border border-[#0d746b]/30 dark:border-[#2dd4bf]/30 bg-white dark:bg-[#121c20] px-5 py-3.5 text-center shadow-xs space-y-1.5">
          <p className="text-[11px] font-bold text-[#0d746b] dark:text-[#2dd4bf]">🎲 افتح سالفة</p>
          <p className="text-sm sm:text-[15px] font-bold text-[#0f1f1d] dark:text-[#eef4f2] leading-relaxed">
            {msg.text}
          </p>
        </div>
      </div>
    );
  }

  const isSelf = msg.sender === 'self';
  return (
    <div className={`flex flex-col ${isSelf ? 'items-start' : 'items-end'}`}>
      <div className="flex items-center gap-1.5 mb-1 text-[11px] text-[#526562] dark:text-[#94aba7]">
        <span className="font-semibold text-[#3d4f4c] dark:text-[#c7d7d4]">
          {isSelf ? 'أنت' : partnerLabel}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{formatChatTime(msg.timestamp)}</span>
      </div>
      <div
        className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-[1.45] break-words whitespace-pre-wrap ${
          isSelf
            ? 'bg-[#0d746b] dark:bg-[#134e4a] text-white dark:text-[#eef4f2] font-medium rounded-br-xs shadow-xs'
            : 'bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] text-[#0f1f1d] dark:text-[#eef4f2] font-medium rounded-bl-xs'
        }`}
      >
        {msg.text}
      </div>
    </div>
  );
});

interface ChatRoomProps {
  initialOnlineCount: number;
  selectedInterests: string[];
  userGender: Gender | null;
  userUuid: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  pendingRequestsCount: number;
  unreadFriendsCount: number;
  wsSenderRef: React.MutableRefObject<((payload: unknown) => boolean) | null>;
  onOpenFriends: () => void;
  onRespondFriendRequest: (fromUserId: string, accept: boolean) => void;
  onServerFriendsList: (friends: FriendItem[], pending: PendingFriendRequest[]) => void;
  onServerFriendConnected: (friend: FriendItem) => void;
  onServerFriendPresence: (friendUserId: string, online: boolean) => void;
  onServerDmHistory: (friendUserId: string, messages: DmMessage[]) => void;
  onServerDmMessage: (friendUserId: string, message: DmMessage, notifyUnread: boolean) => void;
  onServerDmError: (error: string) => void;
  onExitHome: () => void;
  onGeoBlocked: (geo: GeoAccess) => void;
}

export default function ChatRoom({
  initialOnlineCount,
  selectedInterests,
  userGender,
  userUuid,
  theme,
  onToggleTheme,
  pendingRequestsCount,
  unreadFriendsCount,
  wsSenderRef,
  onOpenFriends,
  onRespondFriendRequest,
  onServerFriendsList,
  onServerFriendConnected,
  onServerFriendPresence,
  onServerDmHistory,
  onServerDmMessage,
  onServerDmError,
  onExitHome,
  onGeoBlocked,
}: ChatRoomProps) {
  const [phase, setPhase] = useState<'connecting' | 'searching' | 'chatting' | 'ended' | 'idle'>(
    'connecting'
  );
  const [onlineCount, setOnlineCount] = useState(initialOnlineCount);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [partnerReconnecting, setPartnerReconnecting] = useState(false);
  const [partnerGender, setPartnerGender] = useState<Gender | null>(null);
  const [partnerShortCode, setPartnerShortCode] = useState<string | null>(null);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [bannedMsg, setBannedMsg] = useState<string | null>(null);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [shortCode, setShortCode] = useState<string | null>(() => getStoredShortCode());
  const [copiedCode, setCopiedCode] = useState(false);
  const [modAlert, setModAlert] = useState<string | null>(null);
  const [reconnectStatus, setReconnectStatus] = useState<string | null>(null);
  const [reported, setReported] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');

  const [topicCooldownUntil, setTopicCooldownUntil] = useState(0);
  const [topicSecondsLeft, setTopicSecondsLeft] = useState(0);
  const [skipCooldownUntil, setSkipCooldownUntil] = useState(0);
  const [skipSecondsLeft, setSkipSecondsLeft] = useState(0);

  const [gameDrawerOpen, setGameDrawerOpen] = useState(false);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [pendingInvite, setPendingInvite] = useState<PendingGameInvite | null>(null);

  const [friendEligible, setFriendEligible] = useState(false);
  const [friendReqSent, setFriendReqSent] = useState(false);
  const [incomingFriendReq, setIncomingFriendReq] = useState<{
    fromUserId: string;
    fromShortCode?: string | null;
    fromGender: Gender | null;
  } | null>(null);
  const [becameFriends, setBecameFriends] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingSentRef = useRef(false);
  const skipConfirmTimerRef = useRef<number | null>(null);
  const modAlertTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const resumeInfoRef = useRef<{ clientId: string; reconnectToken: string } | null>(null);
  const reconnectAttemptRef = useRef(0);
  const phaseRef = useRef(phase);
  const queuedMsgsRef = useRef<Array<{ clientMsgId: string; text: string; timestamp: number }>>([]);
  const interestsRef = useRef(selectedInterests);
  const genderRef = useRef(userGender);

  const onGeoBlockedRef = useRef(onGeoBlocked);
  const onDmErrorRef = useRef(onServerDmError);
  const onDmHistoryRef = useRef(onServerDmHistory);
  const onDmMessageRef = useRef(onServerDmMessage);
  const onFriendConnectedRef = useRef(onServerFriendConnected);
  const onFriendPresenceRef = useRef(onServerFriendPresence);
  const onFriendsListRef = useRef(onServerFriendsList);

  useEffect(() => {
    onGeoBlockedRef.current = onGeoBlocked;
  }, [onGeoBlocked]);
  useEffect(() => {
    onDmErrorRef.current = onServerDmError;
  }, [onServerDmError]);
  useEffect(() => {
    onDmHistoryRef.current = onServerDmHistory;
  }, [onServerDmHistory]);
  useEffect(() => {
    onDmMessageRef.current = onServerDmMessage;
  }, [onServerDmMessage]);
  useEffect(() => {
    onFriendConnectedRef.current = onServerFriendConnected;
  }, [onServerFriendConnected]);
  useEffect(() => {
    onFriendPresenceRef.current = onServerFriendPresence;
  }, [onServerFriendPresence]);
  useEffect(() => {
    onFriendsListRef.current = onServerFriendsList;
  }, [onServerFriendsList]);

  useEffect(() => {
    genderRef.current = userGender;
    const ws = wsRef.current;
    if (userGender && ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'gender:set', gender: userGender }));
      } catch {}
    }
  }, [userGender]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    interestsRef.current = selectedInterests;
  }, [selectedInterests]);

  useEffect(() => {
    if (topicCooldownUntil <= Date.now()) {
      setTopicSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = topicCooldownUntil - Date.now();
      if (diff <= 0) {
        setTopicSecondsLeft(0);
        setTopicCooldownUntil(0);
        return false;
      }
      setTopicSecondsLeft(Math.ceil(diff / 1000));
      return true;
    };
    tick();
    const id = window.setInterval(() => {
      if (!tick()) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [topicCooldownUntil]);

  useEffect(() => {
    if (skipCooldownUntil <= Date.now()) {
      setSkipSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = skipCooldownUntil - Date.now();
      if (diff <= 0) {
        setSkipSecondsLeft(0);
        setSkipCooldownUntil(0);
        return false;
      }
      setSkipSecondsLeft(Math.ceil(diff / 1000));
      return true;
    };
    tick();
    const id = window.setInterval(() => {
      if (!tick()) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [skipCooldownUntil]);

  useEffect(() => {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      document.documentElement.style.setProperty('--chat-vh', `${height}px`);
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      if (vv && vv.offsetTop !== 0) window.scrollTo(0, 0);
    };
    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      document.documentElement.style.removeProperty('--chat-vh');
    };
  }, []);

  const addSystemMessage = useCallback((text: string, isMatchReason = false) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'system',
        text,
        timestamp: Date.now(),
        isMatchReason,
      },
    ]);
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  useEffect(() => {
    wsSenderRef.current = sendWs;
    return () => {
      wsSenderRef.current = null;
    };
  }, [sendWs, wsSenderRef]);

  const flushQueuedMessages = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || queuedMsgsRef.current.length === 0) return;
    const pending = [...queuedMsgsRef.current];
    const failed: typeof pending = [];
    for (const item of pending) {
      try {
        ws.send(
          JSON.stringify({
            type: 'chat:message',
            text: item.text,
            clientMsgId: item.clientMsgId,
          })
        );
      } catch {
        failed.push(item);
      }
    }
    queuedMsgsRef.current = failed;
  }, []);

  const resetRoomExtras = useCallback(() => {
    setGameDrawerOpen(false);
    setGameState(null);
    setPendingInvite(null);
    setFriendEligible(false);
    setFriendReqSent(false);
    setIncomingFriendReq(null);
    setBecameFriends(false);
    setReportModalOpen(false);
  }, []);

  const showModAlert = useCallback((msg: string) => {
    setModAlert(msg);
    if (modAlertTimerRef.current) window.clearTimeout(modAlertTimerRef.current);
    modAlertTimerRef.current = window.setTimeout(() => {
      setModAlert(null);
    }, 6500);
  }, []);

  const startNewSearch = useCallback(() => {
    if (bannedMsg || skipCooldownUntil > Date.now()) return;
    queuedMsgsRef.current = [];
    setMessages([]);
    setPartnerTyping(false);
    setPartnerReconnecting(false);
    setPartnerShortCode(null);
    setSkipConfirm(false);
    setSocketError(null);
    setModAlert(null);
    setReported(false);
    setTopicCooldownUntil(0);
    resetRoomExtras();
    setPhase('searching');
    sendWs({ type: 'queue:join', interests: interestsRef.current });
  }, [bannedMsg, resetRoomExtras, sendWs, skipCooldownUntil]);

  const handleSkipOrCancel = useCallback(() => {
    if (reportModalOpen) {
      setReportModalOpen(false);
      return;
    }
    if (phase === 'searching') {
      sendWs({ type: 'queue:leave' });
      setPhase('idle');
      addSystemMessage('تم إيقاف البحث.');
    } else if (phase === 'chatting') {
      if (!skipConfirm) {
        setSkipConfirm(true);
        if (skipConfirmTimerRef.current) window.clearTimeout(skipConfirmTimerRef.current);
        skipConfirmTimerRef.current = window.setTimeout(() => {
          setSkipConfirm(false);
        }, 3500);
        return;
      }
      if (skipConfirmTimerRef.current) window.clearTimeout(skipConfirmTimerRef.current);
      setSkipConfirm(false);
      resetRoomExtras();
      sendWs({ type: 'chat:skip' });
    } else if (phase === 'ended' || phase === 'idle') {
      startNewSearch();
    }
  }, [reportModalOpen, skipConfirm, phase, addSystemMessage, resetRoomExtras, sendWs, startNewSearch]);

  const connectWs = useCallback(
    (resume: boolean) => {
      if (unmountedRef.current) return;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }

      const prevWs = wsRef.current;
      wsRef.current = null;
      if (prevWs) {
        try {
          if (prevWs.readyState === WebSocket.OPEN || prevWs.readyState === WebSocket.CONNECTING) {
            prevWs.close();
          }
        } catch {}
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const resumeInfo = resumeInfoRef.current;
      const params = new URLSearchParams();
      if (resume && resumeInfo) {
        params.set('resumeId', resumeInfo.clientId);
        params.set('token', resumeInfo.reconnectToken);
      }
      const userToken = getStoredUserToken();
      if (userToken) params.set('userToken', userToken);
      if (userUuid) params.set('userUuid', userUuid);
      const expatPass = getExpatPass();
      if (expatPass) params.set('expatPass', expatPass);

      const qs = params.toString();
      const url = `${proto}//${window.location.host}/ws${qs ? `?${qs}` : ''}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      let opened = false;

      ws.onopen = () => {
        if (wsRef.current !== ws || unmountedRef.current) {
          try {
            ws.close();
          } catch {}
          return;
        }
        opened = true;
        reconnectAttemptRef.current = 0;
        setReconnectStatus(null);
        setSocketError(null);
        pingTimerRef.current = window.setInterval(() => {
          if (wsRef.current === ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {}
          }
        }, 15_000);
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws || unmountedRef.current) return;
        let data: Record<string, any>;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        switch (data.type) {
          case 'pong':
            break;

          case 'session:ready': {
            if (typeof data.clientId === 'string' && typeof data.reconnectToken === 'string') {
              resumeInfoRef.current = {
                clientId: data.clientId,
                reconnectToken: data.reconnectToken,
              };
            }
            if (typeof data.userToken === 'string') saveUserToken(data.userToken);
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            setBannedMsg(null);
            setBanReason(null);
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (genderRef.current) {
              ws.send(JSON.stringify({ type: 'gender:set', gender: genderRef.current }));
            }
            const localFriends = getStoredFriends().map((f) => ({
              userId: f.userId,
              gender: f.gender ?? null,
              addedAt: f.addedAt,
            }));
            ws.send(JSON.stringify({ type: 'friend:sync', friends: localFriends }));
            setPhase('searching');
            ws.send(JSON.stringify({ type: 'queue:join', interests: interestsRef.current }));
            break;
          }

          case 'session:resumed': {
            if (typeof data.clientId === 'string' && typeof data.reconnectToken === 'string') {
              resumeInfoRef.current = {
                clientId: data.clientId,
                reconnectToken: data.reconnectToken,
              };
            }
            if (typeof data.userToken === 'string') saveUserToken(data.userToken);
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            setBannedMsg(null);
            setBanReason(null);
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (genderRef.current) {
              ws.send(JSON.stringify({ type: 'gender:set', gender: genderRef.current }));
            }
            const localFriends = getStoredFriends().map((f) => ({
              userId: f.userId,
              gender: f.gender ?? null,
              addedAt: f.addedAt,
            }));
            ws.send(JSON.stringify({ type: 'friend:sync', friends: localFriends }));
            setReconnectStatus(null);
            setSocketError(null);

            if (data.phase === 'chatting') {
              setPhase('chatting');
              if (data.partnerGender) setPartnerGender(data.partnerGender);
              if (typeof data.partnerShortCode === 'string') {
                setPartnerShortCode(data.partnerShortCode);
              }
              setGameState(data.game ?? null);
              setPendingInvite(data.pendingInvite ?? null);
              flushQueuedMessages();
            } else if (data.phase === 'searching') {
              queuedMsgsRef.current = [];
              setPhase('searching');
            } else {
              queuedMsgsRef.current = [];
              setPhase('searching');
              ws.send(JSON.stringify({ type: 'queue:join', interests: interestsRef.current }));
            }
            break;
          }

          case 'session:banned': {
            unmountedRef.current = true;
            if (reconnectTimerRef.current) {
              window.clearTimeout(reconnectTimerRef.current);
              reconnectTimerRef.current = null;
            }
            if (pingTimerRef.current) {
              window.clearInterval(pingTimerRef.current);
              pingTimerRef.current = null;
            }
            setReconnectStatus(null);
            setPhase('ended');
            setPartnerTyping(false);
            resetRoomExtras();
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            setBanReason(
              typeof data.banReason === 'string' && data.banReason.trim()
                ? data.banReason.trim()
                : null
            );
            setBannedMsg(
              typeof data.message === 'string'
                ? data.message
                : 'تم حظر وصولك نهائياً بسبب مخالفة قواعد المجتمع.'
            );
            break;
          }

          case 'stats:online':
            if (typeof data.count === 'number') setOnlineCount(data.count);
            break;

          case 'queue:searching':
            queuedMsgsRef.current = [];
            setSkipCooldownUntil(0);
            setSkipSecondsLeft(0);
            setPhase('searching');
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setSkipConfirm(false);
            setPartnerGender(null);
            setPartnerShortCode(null);
            resetRoomExtras();
            break;

          case 'queue:cooldown': {
            const until =
              typeof data.cooldownUntil === 'number' ? data.cooldownUntil : Date.now() + 15_000;
            setSkipCooldownUntil(until);
            setSkipSecondsLeft(Math.max(1, Math.ceil((until - Date.now()) / 1000)));
            setPhase('ended');
            setSocketError(null);
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setSkipConfirm(false);
            resetRoomExtras();
            addSystemMessage(
              typeof data.message === 'string'
                ? data.message
                : 'تتخطى المحادثات بسرعة شديدة. يرجى الانتظار 15 ثانية قبل البحث مجدداً.'
            );
            break;
          }

          case 'match:found': {
            queuedMsgsRef.current = [];
            setPhase('chatting');
            setMessages([]);
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setSkipConfirm(false);
            setSocketError(null);
            setReported(false);
            setTopicCooldownUntil(0);
            setPartnerGender(data.partnerGender || null);
            setPartnerShortCode(
              typeof data.partnerShortCode === 'string' ? data.partnerShortCode : null
            );
            resetRoomExtras();
            const matchReason =
              typeof data.matchReason === 'string' && data.matchReason.trim()
                ? data.matchReason.trim()
                : null;
            if (matchReason) {
              addSystemMessage(matchReason, true);
            } else {
              addSystemMessage('تم ربطك بشخص عشوائي داخل العراق. ابدأ السوالف!');
            }
            if (window.matchMedia('(pointer: fine)').matches) {
              window.setTimeout(() => inputRef.current?.focus(), 60);
            }
            break;
          }

          case 'chat:message': {
            const msgId = typeof data.id === 'string' ? data.id : `${Date.now()}`;
            const clientMsgId = typeof data.clientMsgId === 'string' ? data.clientMsgId : null;
            const text = typeof data.text === 'string' ? data.text : '';
            const sender = data.sender === 'self' ? 'self' : 'stranger';
            const ts = typeof data.timestamp === 'number' ? data.timestamp : Date.now();
            if (sender === 'stranger') setPartnerTyping(false);
            if (clientMsgId) {
              queuedMsgsRef.current = queuedMsgsRef.current.filter(
                (q) => q.clientMsgId !== clientMsgId
              );
            }
            setMessages((prev) => {
              if (prev.some((m) => m.id === msgId)) return prev;
              if (clientMsgId && prev.some((m) => m.id === clientMsgId)) {
                return prev.map((m) =>
                  m.id === clientMsgId ? { ...m, id: msgId, timestamp: ts } : m
                );
              }
              return [...prev, { id: msgId, type: 'message', sender, text, timestamp: ts }];
            });
            break;
          }

          case 'chat:message_blocked': {
            const clientMsgId = typeof data.clientMsgId === 'string' ? data.clientMsgId : null;
            const reason =
              typeof data.message === 'string'
                ? data.message
                : 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.';
            if (clientMsgId) {
              queuedMsgsRef.current = queuedMsgsRef.current.filter(
                (q) => q.clientMsgId !== clientMsgId
              );
              setMessages((prev) => prev.filter((m) => m.id !== clientMsgId));
            }
            showModAlert(reason);
            onDmErrorRef.current(reason);
            break;
          }

          case 'chat:icebreaker': {
            const id = typeof data.id === 'string' ? data.id : `ice-${Date.now()}`;
            const text = typeof data.text === 'string' ? data.text : '';
            const ts = typeof data.timestamp === 'number' ? data.timestamp : Date.now();
            setTopicCooldownUntil(
              typeof data.cooldownUntil === 'number' ? data.cooldownUntil : Date.now() + 10_000
            );
            setGameDrawerOpen(false);
            setMessages((prev) =>
              prev.some((m) => m.id === id)
                ? prev
                : [...prev, { id, type: 'icebreaker', text, timestamp: ts }]
            );
            break;
          }

          case 'chat:topic_cooldown':
            if (typeof data.cooldownUntil === 'number') {
              setTopicCooldownUntil(data.cooldownUntil);
            }
            break;

          case 'chat:typing':
            setPartnerTyping(Boolean(data.isTyping));
            break;

          case 'chat:partner_reconnecting':
            setPartnerReconnecting(true);
            break;

          case 'chat:partner_reconnected':
            setPartnerReconnecting(false);
            break;

          case 'chat:partner_left':
            setPhase('ended');
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setSkipConfirm(false);
            resetRoomExtras();
            addSystemMessage('غادر الطرف الآخر المحادثة.');
            break;

          case 'chat:ended':
            setPhase('ended');
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setSkipConfirm(false);
            resetRoomExtras();
            if (data.reason === 'reported') {
              setReported(true);
              addSystemMessage('تم إنهاء المحادثة وإرسال البلاغ لمراجعة الإدارة.');
            } else {
              addSystemMessage('لقد غادرت المحادثة.');
            }
            break;

          case 'game:invite': {
            const g = data.game === 'xo' || data.game === 'rps' ? data.game : null;
            const from = data.from === 'self' ? 'self' : 'stranger';
            if (g) {
              setPendingInvite({ game: g, from });
              setGameDrawerOpen(false);
            }
            break;
          }

          case 'game:invite_cleared':
            setPendingInvite(null);
            if (data.declined) {
              addSystemMessage('تم إلغاء دعوة اللعبة.');
            }
            break;

          case 'game:state':
            setGameState(data.game ?? null);
            break;

          case 'friend:eligible':
            setFriendEligible(true);
            break;

          case 'friend:request_sent':
            setFriendReqSent(true);
            addSystemMessage('تم إرسال طلب الصداقة للطرف الآخر.');
            break;

          case 'friend:request_received':
            setIncomingFriendReq({
              fromUserId: typeof data.fromUserId === 'string' ? data.fromUserId : '',
              fromShortCode: typeof data.fromShortCode === 'string' ? data.fromShortCode : null,
              fromGender: typeof data.fromGender === 'string' ? (data.fromGender as Gender) : null,
            });
            break;

          case 'friend:connected': {
            setBecameFriends(true);
            setIncomingFriendReq(null);
            const fid = typeof data.friendUserId === 'string' ? data.friendUserId : '';
            const fShortCode =
              typeof data.friendShortCode === 'string' ? data.friendShortCode : undefined;
            const fGender: Gender | null =
              data.friendGender === 'boy' || data.friendGender === 'girl' ? data.friendGender : null;
            const addedAt = typeof data.addedAt === 'number' ? data.addedAt : Date.now();
            if (fid) {
              onFriendConnectedRef.current({
                userId: fid,
                shortCode: fShortCode,
                gender: fGender,
                nickname: defaultFriendLabel(fGender),
                online: true,
                addedAt,
              });
            }
            addSystemMessage(
              '🎉 أصبحتم أصدقاء داخل سمَر! يمكنكما الآن مراسلة بعضكما من قائمة الأصدقاء.'
            );
            sendWs({ type: 'friend:list' });
            break;
          }

          case 'friend:request_declined':
            setIncomingFriendReq(null);
            break;

          case 'friend:list':
            onFriendsListRef.current(data.friends || [], data.pending || []);
            break;

          case 'friend:presence':
            if (typeof data.friendUserId === 'string') {
              onFriendPresenceRef.current(data.friendUserId, Boolean(data.online));
            }
            break;

          case 'friend:dm_history': {
            const fid = typeof data.friendUserId === 'string' ? data.friendUserId : '';
            if (fid) onDmHistoryRef.current(fid, data.messages || []);
            break;
          }

          case 'friend:dm_sent': {
            const fid = typeof data.friendUserId === 'string' ? data.friendUserId : '';
            if (fid && data.message) onDmMessageRef.current(fid, data.message, false);
            break;
          }

          case 'friend:dm_received': {
            const fid = typeof data.friendUserId === 'string' ? data.friendUserId : '';
            if (fid && data.message) onDmMessageRef.current(fid, data.message, true);
            break;
          }

          case 'error':
            if (typeof data.message === 'string') setSocketError(data.message);
            break;
        }
      };

      ws.onclose = async () => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        if (pingTimerRef.current) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (unmountedRef.current) return;

        if (!opened) {
          try {
            const headers: Record<string, string> = { Accept: 'application/json' };
            const pass = getExpatPass();
            if (pass) {
              headers['x-expat-pass'] = pass;
              headers.Authorization = `Bearer ${pass}`;
            }
            const res = await fetch('/api/access-check', { cache: 'no-store', headers });
            if (wsRef.current !== null || unmountedRef.current) return;
            if ((res.headers.get('content-type') || '').includes('application/json')) {
              const geo = await res.json();
              if (!geo.allowed) {
                onGeoBlockedRef.current(geo);
                return;
              }
            }
          } catch {}
        }

        if (wsRef.current !== null || unmountedRef.current) return;

        const attempt = reconnectAttemptRef.current;
        if (attempt < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptRef.current = attempt + 1;
          const delay = attempt === 0 ? 450 : Math.min(900 * 1.6 ** attempt, 5500);
          setReconnectStatus('انقطع الاتصال مؤقتاً، جاري إعادة الربط تلقائياً...');
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = window.setTimeout(() => {
            connectWs(Boolean(resumeInfoRef.current));
          }, delay);
        } else {
          setReconnectStatus(null);
          setPhase('ended');
          setPartnerTyping(false);
          setSocketError('تعذر استعادة الاتصال بالخادم. اضغط إعادة الاتصال للمحاولة.');
        }
      };
    },
    [flushQueuedMessages, addSystemMessage, resetRoomExtras, sendWs, showModAlert, userUuid]
  );

  useEffect(() => {
    unmountedRef.current = false;
    connectWs(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const ws = wsRef.current;
        if (
          (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) &&
          !unmountedRef.current &&
          phaseRef.current !== 'ended'
        ) {
          reconnectAttemptRef.current = 0;
          connectWs(Boolean(resumeInfoRef.current));
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      unmountedRef.current = true;
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (skipConfirmTimerRef.current) window.clearTimeout(skipConfirmTimerRef.current);
      if (modAlertTimerRef.current) window.clearTimeout(modAlertTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'session:bye' }));
          }
          ws.close();
        } catch {}
      }
    };
  }, [connectWs]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping, phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkipOrCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSkipOrCancel]);

  const handleManualReconnect = () => {
    unmountedRef.current = false;
    reconnectAttemptRef.current = 0;
    setSocketError(null);
    setReconnectStatus('جاري الاتصال بالخادم...');
    connectWs(false);
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    if (phase !== 'chatting') return;
    const hasText = val.trim().length > 0;
    if (hasText && !isTypingSentRef.current) {
      isTypingSentRef.current = true;
      sendWs({ type: 'chat:typing', isTyping: true });
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    if (hasText) {
      typingTimerRef.current = window.setTimeout(() => {
        if (isTypingSentRef.current) {
          isTypingSentRef.current = false;
          sendWs({ type: 'chat:typing', isTyping: false });
        }
      }, 1500);
    } else if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      sendWs({ type: 'chat:typing', isTyping: false });
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'chatting') return;
    const text = inputText.trim();
    if (!text) return;

    const mod = checkClientModeration(text);
    if (!mod.allowed) {
      showModAlert(mod.reason || 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.');
      sendWs({ type: 'chat:moderation_hit', category: mod.category });
      return;
    }

    setModAlert(null);
    const clientMsgId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: clientMsgId, type: 'message', sender: 'self', text, timestamp: now },
    ]);
    setInputText('');

    if (!sendWs({ type: 'chat:message', text, clientMsgId })) {
      queuedMsgsRef.current.push({ clientMsgId, text, timestamp: now });
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        reconnectAttemptRef.current = 0;
        connectWs(Boolean(resumeInfoRef.current));
      }
    }

    if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      sendWs({ type: 'chat:typing', isTyping: false });
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
  };

  const handleIcebreaker = () => {
    if (phase !== 'chatting' || topicSecondsLeft > 0) return;
    setTopicCooldownUntil(Date.now() + 10_000);
    sendWs({ type: 'chat:open_topic' });
  };

  const handleOpenReportModal = () => {
    if (phase !== 'chatting') return;
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
    setReportModalOpen(true);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'chatting') return;
    resetRoomExtras();
    sendWs({
      type: 'chat:report',
      reason: reportReason,
      details: reportDetails.trim(),
    });
  };

  const handleExit = () => {
    unmountedRef.current = true;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'session:bye' }));
    }
    wsRef.current?.close();
    onExitHome();
  };

  const handleSendFriendRequest = () => {
    if (phase !== 'chatting' || friendReqSent) return;
    sendWs({ type: 'friend:request' });
  };

  const handleRespondFriend = (fromUserId: string, accept: boolean) => {
    onRespondFriendRequest(fromUserId, accept);
    setIncomingFriendReq(null);
  };

  const handleCopyShortCode = async () => {
    if (!shortCode) return;
    try {
      await navigator.clipboard.writeText(`#${shortCode}`);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const handleCheckUnban = () => {
    unmountedRef.current = false;
    reconnectAttemptRef.current = 0;
    setBannedMsg(null);
    setSocketError(null);
    setReconnectStatus('جاري التحقق من حالة الحساب...');
    connectWs(false);
  };

  const actionLabel =
    phase === 'searching'
      ? 'إلغاء'
      : phase === 'chatting'
        ? skipConfirm
          ? 'تأكيد؟'
          : 'تخطي'
        : 'جديد';

  const partnerBubbleLabel = partnerShortCode ? `المقابل #${partnerShortCode}` : 'الطرف الآخر';

  return (
    <div className="h-[var(--chat-vh,100dvh)] overflow-hidden overscroll-none bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] flex flex-col transition-colors duration-200">
      <header className="h-14 border-b border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] shrink-0">
        <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExit}
              className="text-base sm:text-lg font-bold tracking-tight text-[#0d746b] dark:text-[#2dd4bf] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              سمَر
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#526562] dark:text-[#2dd4bf] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              )}
            </button>
            {shortCode && (
              <span
                dir="ltr"
                className="hidden sm:inline font-mono text-xs font-semibold text-[#526562] dark:text-[#94aba7] tabular-nums"
                title="معرّفك"
              >
                #{shortCode}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 text-xs text-[#526562] dark:text-[#94aba7] font-semibold tabular-nums shrink-0">
            <button
              type="button"
              onClick={onOpenFriends}
              className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
              <span>أصدقائي</span>
              {(pendingRequestsCount > 0 || unreadFriendsCount > 0) && (
                <span className="w-2 h-2 rounded-full bg-red-600 dark:bg-red-400 animate-pulse" />
              )}
            </button>
            <span>
              متصل:{' '}
              <span className="font-mono text-[#0d746b] dark:text-[#2dd4bf]">{onlineCount}</span>
            </span>
            <button
              type="button"
              onClick={handleExit}
              className="text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              الرئيسية
            </button>
          </div>
        </div>
      </header>

      <div className="border-b border-[#dfe6e3] dark:border-[#223238] bg-white/75 dark:bg-[#121c20]/85 shrink-0">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4 text-xs">
          <div className="text-[#526562] dark:text-[#a6bbb7] font-medium truncate">
            {reconnectStatus ||
              (partnerReconnecting && phase === 'chatting'
                ? 'اتصال الطرف الآخر ضعيف — بانتظار عودته...'
                : phase === 'connecting'
                  ? 'جاري الاتصال الآمن بالخادم...'
                  : phase === 'searching'
                    ? 'جاري البحث عن شخص عشوائي داخل العراق...'
                    : phase === 'chatting'
                      ? `${
                          partnerGender
                            ? `تتحدث الآن مع: ${partnerGender === 'boy' ? '👦 ولد' : '👧 بنية'}`
                            : 'متصل مع شخص من العراق'
                        }${partnerShortCode ? ` · معرّف #${partnerShortCode}` : ''}`
                      : phase === 'ended'
                        ? reported
                          ? 'تم إنهاء المحادثة وإرسال البلاغ لمراجعة الإدارة'
                          : 'انتهت المحادثة'
                        : 'توقف البحث')}
          </div>

          {phase === 'chatting' && (
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => setGameDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gameDrawerOpen || gameState
                    ? 'text-[#0f1f1d] dark:text-[#eef4f2] underline underline-offset-4'
                    : 'text-[#0d746b] dark:text-[#2dd4bf] hover:opacity-80'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ألعاب</span>
              </button>
              <button
                type="button"
                onClick={handleOpenReportModal}
                className="inline-flex items-center gap-1.5 text-[#526562] dark:text-[#94aba7] hover:text-red-700 dark:hover:text-red-300 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="تقديم بلاغ ومراجعة إدارية"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إبلاغ</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {phase === 'chatting' && (
        <GameDrawer
          isOpen={gameDrawerOpen}
          gameState={gameState}
          pendingInvite={pendingInvite}
          onCloseDrawer={() => setGameDrawerOpen(false)}
          onInvite={(game) => sendWs({ type: 'game:invite', game })}
          onAcceptInvite={() => sendWs({ type: 'game:accept' })}
          onDeclineInvite={() => sendWs({ type: 'game:decline' })}
          onCloseGame={() => sendWs({ type: 'game:close' })}
          onXoMove={(index) => sendWs({ type: 'game:xo_move', index })}
          onXoRematch={() => sendWs({ type: 'game:xo_rematch' })}
          onRpsPick={(choice) => sendWs({ type: 'game:rps_pick', choice })}
          onRpsRematch={() => sendWs({ type: 'game:rps_rematch' })}
        />
      )}

      <main className="flex-1 min-h-0 overflow-y-auto chat-scroll-area">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 min-h-full flex flex-col">
          {bannedMsg && (
            <div className="my-auto mx-auto max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#121c20] p-6 text-center shadow-md space-y-4">
              <ShieldAlert className="w-8 h-8 mx-auto text-red-600 dark:text-red-400" aria-hidden="true" />
              <div className="space-y-1.5">
                <p className="text-base font-bold text-red-700 dark:text-red-300">تم حظر الحساب</p>
                <p className="text-xs sm:text-sm text-[#526562] dark:text-[#a6bbb7] leading-relaxed">
                  {bannedMsg}
                </p>
                {banReason && (
                  <p className="text-xs font-semibold text-red-700/90 dark:text-red-300/90">
                    السبب: {banReason}
                  </p>
                )}
              </div>

              {shortCode && (
                <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-[#526562] dark:text-[#94aba7]">
                    رقم المعرّف الخاص بك للمراجعة:
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <span
                      dir="ltr"
                      className="text-2xl font-mono font-bold tracking-wider text-[#0d746b] dark:text-[#2dd4bf] tabular-nums select-all"
                    >
                      #{shortCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyShortCode}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>نسخ الرقم</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#526562] dark:text-[#94aba7] leading-relaxed">
                    استخدم هذا الرقم عند التواصل مع الإدارة لطلب مراجعة الحظر وإعادة التفعيل.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCheckUnban}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>التحقق من رفع الحظر</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="px-4 py-2 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] text-xs font-bold hover:border-[#0d746b] dark:hover:border-[#2dd4bf] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  العودة للرئيسية
                </button>
              </div>
            </div>
          )}

          {!bannedMsg && phase === 'searching' && messages.length === 0 && (
            <div className="my-auto mx-auto max-w-md text-center space-y-3 py-10">
              <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#dfe6e3] dark:border-[#223238] border-t-[#0d746b] dark:border-t-[#2dd4bf] animate-spin" />
              <p className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                جاري البحث عن شخص داخل العراق...
              </p>
              {selectedInterests.length > 0 && (
                <p className="text-xs font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                  البحث حسب اهتماماتك:{' '}
                  {selectedInterests.map((id) => INTEREST_LABELS.get(id) || id).join(' · ')}
                </p>
              )}
              <p className="text-xs text-[#526562] dark:text-[#94aba7] leading-relaxed">
                بمجرد دخول مستخدم آخر من العراق إلى قائمة الانتظار، سيتم ربطكما تلقائياً في محادثة نصية
                خاصة.
              </p>
            </div>
          )}

          {phase === 'idle' && messages.length === 0 && (
            <div className="my-auto mx-auto max-w-md text-center space-y-4 py-10">
              <p className="text-sm font-medium text-[#526562] dark:text-[#94aba7]">
                {skipSecondsLeft > 0
                  ? `تتخطى المحادثات بسرعة شديدة. يرجى الانتظار ${skipSecondsLeft} ثانية قبل البحث مجدداً.`
                  : 'توقف البحث مؤقتاً.'}
              </p>
              <button
                type="button"
                onClick={startNewSearch}
                disabled={skipSecondsLeft > 0}
                className="px-5 py-2.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
              >
                {skipSecondsLeft > 0 ? `يرجى الانتظار (${skipSecondsLeft}ث)` : 'ابحث عن شخص جديد'}
              </button>
            </div>
          )}

          <div className="space-y-2.5" aria-live="polite">
            {messages.map((m) => (
              <MessageBubble key={m.id} msg={m} partnerLabel={partnerBubbleLabel} />
            ))}
          </div>

          {phase === 'chatting' && (friendEligible || becameFriends) && (
            <div className="my-3 flex justify-center">
              {becameFriends ? (
                <div className="rounded-xl border border-emerald-500/35 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2 text-center text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>أصبحتم أصدقاء في سمَر! يمكنكما التواصل في أي وقت من قائمة الأصدقاء.</span>
                </div>
              ) : incomingFriendReq ? (
                <div className="max-w-md w-full rounded-2xl border border-[#0d746b]/40 dark:border-[#2dd4bf]/40 bg-white dark:bg-[#121c20] p-4 text-center shadow-sm space-y-2">
                  <p className="text-xs sm:text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                    🤝 طلب الطرف الآخر{' '}
                    {incomingFriendReq.fromShortCode ? `(#${incomingFriendReq.fromShortCode}) ` : ''}
                    صداقتك داخل سمَر! هل توافق؟
                  </p>
                  <p className="text-xs text-[#526562] dark:text-[#94aba7]">
                    بالموافقة ستتمكنان من رؤية حالة الاتصال ومراسلة بعضكما بأمان في قائمة الأصدقاء.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleRespondFriend(incomingFriendReq.fromUserId, true)}
                      className="px-4 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-xs font-bold text-white dark:text-[#071615] cursor-pointer"
                    >
                      قبول الصداقة 🤝
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespondFriend(incomingFriendReq.fromUserId, false)}
                      className="px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-semibold text-[#526562] dark:text-[#94aba7] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                    >
                      تخطي
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSendFriendRequest}
                  disabled={friendReqSent}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    friendReqSent
                      ? 'border-[#dfe6e3] dark:border-[#223238] bg-[#eef2f0] dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7]'
                      : 'border-[#0d746b] dark:border-[#2dd4bf] bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                  }`}
                >
                  <span>
                    {friendReqSent
                      ? '✓ تم إرسال طلب الصداقة (بانتظار موافقة الطرف الآخر)'
                      : '🤝 طلب صداقة داخل الموقع (محادثة أطول من 5 دقائق)'}
                  </span>
                </button>
              )}
            </div>
          )}

          {socketError && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300 text-center space-y-2.5">
              <p>{socketError}</p>
              <button
                type="button"
                onClick={handleManualReconnect}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615] text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إعادة الاتصال الآن</span>
              </button>
            </div>
          )}

          {!bannedMsg && phase === 'ended' && !socketError && (
            <div className="mt-6 flex flex-col items-center gap-2">
              {skipSecondsLeft > 0 && (
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  يرجى الانتظار {skipSecondsLeft} ثانية قبل البحث مجدداً...
                </p>
              )}
              <button
                type="button"
                onClick={startNewSearch}
                disabled={skipSecondsLeft > 0}
                className="px-5 py-2.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
              >
                {skipSecondsLeft > 0 ? `انتظر (${skipSecondsLeft}ث)` : 'ابحث عن شخص جديد (Esc)'}
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </main>

      {modAlert && (
        <div role="alert" className="max-w-3xl w-full mx-auto px-3 sm:px-6 pb-1.5 shrink-0">
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/60 px-3 py-2 flex items-center justify-between gap-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{modAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setModAlert(null)}
              className="p-0.5 opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="max-w-3xl w-full mx-auto px-3 sm:px-6 min-h-[34px] py-1 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          {partnerTyping && phase === 'chatting' && (
            <p className="text-xs font-medium text-[#526562] dark:text-[#94aba7]" aria-live="polite">
              الطرف الآخر يكتب...
            </p>
          )}
        </div>

        {phase === 'chatting' && !bannedMsg && (
          <button
            type="button"
            onClick={handleIcebreaker}
            disabled={topicSecondsLeft > 0}
            className={`min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              topicSecondsLeft > 0
                ? 'border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#8aa09c] dark:text-[#556f6c] cursor-not-allowed'
                : 'border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] cursor-pointer'
            }`}
          >
            <span>{topicSecondsLeft > 0 ? `🎲 افتح سالفة (${topicSecondsLeft}ث)` : '🎲 افتح سالفة'}</span>
          </button>
        )}
      </div>

      <form
        onSubmit={handleSendMessage}
        autoComplete="off"
        className="border-t border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] shrink-0"
      >
        <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] flex items-stretch gap-2">
          <button
            type="button"
            onClick={handleSkipOrCancel}
            disabled={
              phase === 'connecting' ||
              Boolean(bannedMsg) ||
              ((phase === 'ended' || phase === 'idle') && skipSecondsLeft > 0)
            }
            className={`h-11 px-3.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums ${
              skipConfirm
                ? 'border-red-600 dark:border-red-500 bg-red-600 dark:bg-red-500 text-white'
                : 'border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf]'
            }`}
          >
            <span>
              {(phase === 'ended' || phase === 'idle') && skipSecondsLeft > 0
                ? `${skipSecondsLeft}ث`
                : actionLabel}
            </span>
            <span className="hidden sm:inline text-[11px] font-mono opacity-65 mr-1.5" dir="ltr">
              (Esc)
            </span>
          </button>

          <input
            ref={inputRef}
            type="text"
            enterKeyHint="send"
            value={inputText}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => {
              window.setTimeout(() => {
                if (window.scrollY !== 0) window.scrollTo(0, 0);
                bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
              }, 80);
            }}
            disabled={phase !== 'chatting' || Boolean(bannedMsg)}
            maxLength={1000}
            placeholder={
              bannedMsg
                ? 'تم تقييد المحادثة'
                : phase === 'chatting'
                  ? 'اكتب رسالتك...'
                  : phase === 'searching'
                    ? 'بانتظار شخص من العراق...'
                    : 'اضغط جديد للبحث'
            }
            className="flex-1 min-w-0 h-11 bg-[#f6f8f7] dark:bg-[#0b1214] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3.5 text-base text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf] disabled:opacity-55"
          />

          <button
            type="submit"
            onMouseDown={(e) => e.preventDefault()}
            disabled={phase !== 'chatting' || Boolean(bannedMsg) || inputText.trim().length === 0}
            className="h-11 inline-flex items-center gap-1.5 px-4 sm:px-5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs sm:text-sm font-bold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>إرسال</span>
            <Send className="w-4 h-4 rotate-180" aria-hidden="true" />
          </button>
        </div>
      </form>

      {reportModalOpen && phase === 'chatting' && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تقديم بلاغ عن المحادثة"
        >
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-5 shadow-xl space-y-4 text-[#0f1f1d] dark:text-[#eef4f2]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-base text-red-700 dark:text-red-300">
                <Flag className="w-4 h-4" aria-hidden="true" />
                <span>إبلاغ عن الطرف الآخر {partnerShortCode ? `(#${partnerShortCode})` : ''}</span>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="p-1 rounded-lg text-[#526562] dark:text-[#94aba7] hover:bg-[#f6f8f7] dark:hover:bg-[#19262b] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#526562] dark:text-[#94aba7]">
                اختر سبب البلاغ:
              </p>
              <div className="flex flex-wrap gap-2">
                {REPORT_REASONS.map((reason) => {
                  const selected = reportReason === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setReportReason(reason)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-red-600 dark:border-red-400 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-200'
                          : 'border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#526562] dark:text-[#a6bbb7] hover:border-[#0d746b]'
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#526562] dark:text-[#94aba7]">
                تفاصيل إضافية (اختياري)
              </label>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={3}
                maxLength={350}
                placeholder="اكتب ملاحظة تساعد فريق المراجعة..."
                className="w-full rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] px-3 py-2 text-sm text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
              />
            </div>

            <p className="text-[11px] text-[#526562] dark:text-[#94aba7] leading-relaxed">
              سيتم إنهاء المحادثة فوراً وإرفاق آخر رسائل الجلسة لمراجعتها من قِبل الإدارة.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-semibold text-[#526562] dark:text-[#a6bbb7] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                إرسال البلاغ وإنهاء المحادثة
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
