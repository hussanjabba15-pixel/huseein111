import {
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Gamepad2,
  Gift,
  HeartHandshake,
  Home,
  Lock,
  Moon,
  RefreshCw,
  Reply,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  INTEREST_LABELS,
  ROLE_BADGE_LABELS,
  buildApiHeaders,
  checkClientModeration,
  defaultFriendLabel,
  getExpatPass,
  getStoredShortCode,
  getStoredUserToken,
  saveShortCode,
  saveUserToken,
} from '../lib/storage';
import type {
  BlockedUserItem,
  ChatMessageItem,
  ChatRole,
  DmMessage,
  FriendItem,
  GameState,
  Gender,
  GeoAccess,
  HarmonyResult,
  LaunchPublicConfig,
  LiveHarmonyMetrics,
  PendingFriendRequest,
  PendingGameInvite,
  PublicAdsPayload,
  ReplyPreview,
  SiteAnnouncement,
  StaffRole,
  ThemeMode,
  UserBadge,
} from '../types';
import AdBanner from './AdBanner';
import GameDrawer from './GameDrawer';
import HarmonyCard from './HarmonyCard';
import UserBadgeWidget from './UserBadgeWidget';

const MAX_RECONNECT_ATTEMPTS = 5;
const QUICK_REACTIONS = ['❤️', '👍', '🫂', '😂', '🤝'];
const REPORT_REASONS = [
  'كلام مسيء أو سبّ',
  'محتوى غير لائق أو جنسي',
  'ابتزاز أو تهديد أو أرقام',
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
  onReply,
  onReact,
}: {
  msg: ChatMessageItem;
  partnerLabel: string;
  onReply: (preview: ReplyPreview) => void;
  onReact: (messageId: string, emoji: string) => void;
}) {
  const [showActions, setShowActions] = useState(false);

  if (msg.type === 'system') {
    if (msg.isMatchReason) {
      return (
        <div className="py-2 flex justify-center">
          <div className="rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] px-4 py-2 text-center">
            <span className="text-xs sm:text-sm font-bold text-[#3b4cca] dark:text-[#a5b4fc]">
              {msg.text}
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className="py-1.5 text-center">
        <span className="text-xs font-medium text-[#64748b] dark:text-[#9aa7c2]">{msg.text}</span>
      </div>
    );
  }

  if (msg.type === 'icebreaker') {
    return (
      <div className="py-2.5 flex justify-center">
        <div className="max-w-md w-full rounded-2xl border border-[#3b4cca]/30 dark:border-[#818cf8]/30 bg-white dark:bg-[#131926] px-5 py-3.5 text-center space-y-1.5">
          <p className="text-[11px] font-bold text-[#3b4cca] dark:text-[#818cf8]">سؤال لفتح الفضفضة</p>
          <p className="text-sm sm:text-[15px] font-bold text-[#111827] dark:text-[#eef2ff] leading-relaxed">
            {msg.text}
          </p>
        </div>
      </div>
    );
  }

  const isSelf = msg.sender === 'self';
  return (
    <div
      className={`group flex flex-col ${isSelf ? 'items-start' : 'items-end'}`}
      onMouseLeave={() => setShowActions(false)}
    >
      <div className="flex flex-wrap items-center gap-1.5 mb-1 text-[11px] text-[#64748b] dark:text-[#9aa7c2]">
        <span className="font-semibold text-[#374151] dark:text-[#c7d0e6]">
          {isSelf ? 'أنت' : partnerLabel}
        </span>
        <UserBadgeWidget badge={msg.senderBadge} staffRole={msg.senderStaffRole} compact />
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{formatChatTime(msg.timestamp)}</span>
      </div>

      <div className={`flex items-end gap-1.5 max-w-[88%] sm:max-w-[75%] ${isSelf ? 'flex-row' : 'flex-row-reverse'}`}>
        <div
          onClick={() => setShowActions((v) => !v)}
          className={`rounded-2xl px-3.5 py-2.5 text-[15px] leading-[1.48] break-words whitespace-pre-wrap cursor-pointer ${
            isSelf
              ? 'bg-[#3b4cca] dark:bg-[#4f46e5] text-white font-medium rounded-br-xs'
              : 'bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-[#111827] dark:text-[#eef2ff] font-medium rounded-bl-xs'
          }`}
        >
          {msg.replyTo && (
            <div
              className={`mb-1.5 px-2.5 py-1 rounded-lg text-[11px] border ${
                isSelf
                  ? 'bg-white/15 border-white/25 text-white/90'
                  : 'bg-[#f4f6fa] dark:bg-[#0d111a] border-[#dde3ee] dark:border-[#1f293d] text-[#4b5565] dark:text-[#a8b3cc]'
              }`}
            >
              <span className="font-bold">
                {msg.replyTo.sender === 'self' ? 'أنت: ' : `${partnerLabel}: `}
              </span>
              <span className="line-clamp-1">{msg.replyTo.text}</span>
            </div>
          )}
          {msg.text}
        </div>

        <button
          type="button"
          onClick={() =>
            onReply({
              id: msg.id,
              text: msg.text.slice(0, 100),
              sender: isSelf ? 'self' : 'stranger',
            })
          }
          title="رد على الرسالة"
          aria-label="رد على الرسالة"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg text-[#64748b] hover:text-[#3b4cca] dark:hover:text-[#818cf8] transition-opacity shrink-0 cursor-pointer"
        >
          <Reply className="w-3.5 h-3.5" />
        </button>
      </div>

      {((msg.reactions && msg.reactions.length > 0) || showActions) && (
        <div className={`mt-1 flex items-center gap-1 ${isSelf ? 'justify-start' : 'justify-end'}`}>
          {msg.reactions && msg.reactions.length > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs">
              {Array.from(new Set(msg.reactions)).slice(0, 4).join(' ')}
            </span>
          )}
          {showActions && (
            <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d]">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(msg.id, emoji);
                    setShowActions(false);
                  }}
                  className="px-1 py-0.5 text-sm hover:scale-110 transition-transform cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

interface ChatRoomProps {
  initialOnlineCount: number;
  selectedRole: ChatRole;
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
  onServerFriendsList: (
    friends: FriendItem[],
    pending: PendingFriendRequest[],
    blocked?: BlockedUserItem[]
  ) => void;
  onServerFriendConnected: (friend: FriendItem) => void;
  onServerFriendPresence: (friendUserId: string, online: boolean) => void;
  onServerDmHistory: (friendUserId: string, messages: DmMessage[]) => void;
  onServerDmMessage: (friendUserId: string, message: DmMessage, notifyUnread: boolean) => void;
  onServerDmError: (error: string) => void;
  onExitHome: () => void;
  onGeoBlocked: (geo: GeoAccess) => void;
  onAnnouncement?: (announcement: SiteAnnouncement | null) => void;
  adsData?: PublicAdsPayload | null;
  onAdsUpdated?: (ads: PublicAdsPayload) => void;
  onLaunchUpdated?: (launch: LaunchPublicConfig) => void;
  onUpdatesCount?: (count: number) => void;
  onMaintenance?: (payload: {
    maintenanceMode: boolean;
    maintenanceMessage?: string;
    maintenanceEta?: string;
  }) => void;
  onSelfProfileUpdated?: (meta: {
    badge?: UserBadge | null;
    staffRole?: StaffRole | null;
    bio?: string;
    displayName?: string;
    secretMode?: boolean;
    shortCode?: string;
    gender?: Gender | null;
    role?: ChatRole;
  }) => void;
}

export default function ChatRoom({
  initialOnlineCount,
  selectedRole,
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
  onAnnouncement,
  adsData = null,
  onAdsUpdated,
  onLaunchUpdated,
  onUpdatesCount,
  onMaintenance,
  onSelfProfileUpdated,
}: ChatRoomProps) {
  const [phase, setPhase] = useState<'connecting' | 'searching' | 'chatting' | 'ended' | 'idle'>(
    'connecting'
  );
  const [onlineCount, setOnlineCount] = useState(initialOnlineCount);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [partnerReconnecting, setPartnerReconnecting] = useState(false);
  const [partnerGender, setPartnerGender] = useState<Gender | null>(null);
  const [partnerRole, setPartnerRole] = useState<ChatRole>('chat');
  const [partnerShortCode, setPartnerShortCode] = useState<string | null>(null);
  const [partnerBadge, setPartnerBadge] = useState<UserBadge | null>(null);
  const [partnerStaffRole, setPartnerStaffRole] = useState<StaffRole | null>(null);
  const [partnerBio, setPartnerBio] = useState<string>('');
  const [partnerDisplayName, setPartnerDisplayName] = useState<string>('');
  const [partnerSecretMode, setPartnerSecretMode] = useState(false);
  const [partnerOwnerTagline, setPartnerOwnerTagline] = useState('');
  const [partnerTrustScore, setPartnerTrustScore] = useState<number>(100);
  const [selfStaffRole, setSelfStaffRole] = useState<StaffRole | null>(null);
  const [liveHarmony, setLiveHarmony] = useState<LiveHarmonyMetrics | null>(null);
  const [skipUnlockAt, setSkipUnlockAt] = useState(0);
  const [skipLockSecondsLeft, setSkipLockSecondsLeft] = useState(0);
  const [harmony, setHarmony] = useState<{ result: HarmonyResult; sharedBy?: string | null } | null>(null);
  const [harmonyLoading, setHarmonyLoading] = useState(false);
  const [sparkLoading, setSparkLoading] = useState(false);
  const [gratitudeSent, setGratitudeSent] = useState(false);
  const [showGratitudeBar, setShowGratitudeBar] = useState(false);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [bannedMsg, setBannedMsg] = useState<string | null>(null);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [tempBanUntil, setTempBanUntil] = useState<number>(0);
  const [tempBanReason, setTempBanReason] = useState<string | null>(null);
  const [tempBanSecondsLeft, setTempBanSecondsLeft] = useState<number>(0);
  const [shortCode, setShortCode] = useState<string | null>(() => getStoredShortCode());
  const [copiedCode, setCopiedCode] = useState(false);
  const [modAlert, setModAlert] = useState<{ text: string; isSupport?: boolean } | null>(null);
  const [reconnectStatus, setReconnectStatus] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const [showBreath, setShowBreath] = useState(false);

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
  const roleRef = useRef(selectedRole);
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
    phaseRef.current = phase;
  }, [phase]);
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

  // Quick privacy blur toggle via Esc key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !reportModalOpen) {
        setPrivacyBlur((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reportModalOpen]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping, partnerReconnecting, showBreath]);

  const onSelfProfileRef = useRef(onSelfProfileUpdated);
  useEffect(() => {
    onSelfProfileRef.current = onSelfProfileUpdated;
  }, [onSelfProfileUpdated]);

  const onAnnouncementRef = useRef(onAnnouncement);
  useEffect(() => {
    onAnnouncementRef.current = onAnnouncement;
  }, [onAnnouncement]);

  const onAdsUpdatedRef = useRef(onAdsUpdated);
  useEffect(() => {
    onAdsUpdatedRef.current = onAdsUpdated;
  }, [onAdsUpdated]);

  const onLaunchUpdatedRef = useRef(onLaunchUpdated);
  useEffect(() => {
    onLaunchUpdatedRef.current = onLaunchUpdated;
  }, [onLaunchUpdated]);

  const onUpdatesCountRef = useRef(onUpdatesCount);
  useEffect(() => {
    onUpdatesCountRef.current = onUpdatesCount;
  }, [onUpdatesCount]);

  const onMaintenanceRef = useRef(onMaintenance);
  useEffect(() => {
    onMaintenanceRef.current = onMaintenance;
  }, [onMaintenance]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTopicSecondsLeft(topicCooldownUntil > now ? Math.ceil((topicCooldownUntil - now) / 1000) : 0);
      setSkipSecondsLeft(skipCooldownUntil > now ? Math.ceil((skipCooldownUntil - now) / 1000) : 0);
      setSkipLockSecondsLeft(skipUnlockAt > now ? Math.ceil((skipUnlockAt - now) / 1000) : 0);
      setTempBanSecondsLeft(tempBanUntil > now ? Math.ceil((tempBanUntil - now) / 1000) : 0);
    }, 300);
    return () => window.clearInterval(timer);
  }, [topicCooldownUntil, skipCooldownUntil, skipUnlockAt, tempBanUntil]);

  const sendWs = useCallback((payload: unknown): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    wsSenderRef.current = sendWs;
    return () => {
      wsSenderRef.current = null;
    };
  }, [sendWs, wsSenderRef]);

  const showModAlert = useCallback((text: string, isSupport = false) => {
    setModAlert({ text, isSupport });
    if (modAlertTimerRef.current) window.clearTimeout(modAlertTimerRef.current);
    modAlertTimerRef.current = window.setTimeout(
      () => setModAlert(null),
      isSupport ? 14000 : 5500
    );
  }, []);

  const resetRoomUi = useCallback(() => {
    setMessages([]);
    setPartnerTyping(false);
    setPartnerReconnecting(false);
    setPartnerGender(null);
    setPartnerRole('chat');
    setPartnerShortCode(null);
    setPartnerBadge(null);
    setPartnerStaffRole(null);
    setPartnerBio('');
    setPartnerDisplayName('');
    setPartnerSecretMode(false);
    setPartnerOwnerTagline('');
    setPartnerTrustScore(100);
    setLiveHarmony(null);
    setSkipUnlockAt(0);
    setSkipLockSecondsLeft(0);
    setHarmony(null);
    setGratitudeSent(false);
    setShowGratitudeBar(false);
    setSkipConfirm(false);
    setReported(false);
    setReplyingTo(null);
    setGameState(null);
    setPendingInvite(null);
    setGameDrawerOpen(false);
    setFriendEligible(false);
    setFriendReqSent(false);
    setIncomingFriendReq(null);
    setBecameFriends(false);
    setTopicCooldownUntil(0);
    setTopicSecondsLeft(0);
  }, []);

  const connectWs = useCallback(
    (isReconnect = false) => {
      if (unmountedRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams();
      params.set('userUuid', userUuid);
      const tok = getStoredUserToken();
      if (tok) params.set('userToken', tok);
      const expat = getExpatPass();
      if (expat) params.set('expatPass', expat);
      if (isReconnect && resumeInfoRef.current) {
        params.set('resumeId', resumeInfoRef.current.clientId);
        params.set('token', resumeInfoRef.current.reconnectToken);
      }

      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?${params.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        setSocketError(null);
        setReconnectStatus(null);
        if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = window.setInterval(() => {
          sendWs({ type: 'ping' });
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }
        const type = typeof data.type === 'string' ? data.type : '';

        switch (type) {
          case 'stats:online':
            if (typeof data.count === 'number') setOnlineCount(data.count);
            break;

          case 'session:ready': {
            if (typeof data.clientId === 'string' && typeof data.reconnectToken === 'string') {
              resumeInfoRef.current = { clientId: data.clientId, reconnectToken: data.reconnectToken };
            }
            if (typeof data.userToken === 'string') saveUserToken(data.userToken);
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (data.announcement !== undefined) {
              onAnnouncementRef.current?.((data.announcement as SiteAnnouncement) || null);
            }
            if (data.ads) {
              onAdsUpdatedRef.current?.(data.ads as PublicAdsPayload);
            }
            if (data.launch) {
              onLaunchUpdatedRef.current?.(data.launch as LaunchPublicConfig);
            }
            const readyStaff = (data.selfStaffRole as StaffRole) || null;
            setSelfStaffRole(readyStaff);
            onSelfProfileRef.current?.({
              badge: (data.selfBadge as UserBadge) || null,
              staffRole: readyStaff,
              bio: typeof data.selfBio === 'string' ? data.selfBio : '',
              displayName: typeof data.selfDisplayName === 'string' ? data.selfDisplayName : undefined,
              secretMode: typeof data.selfSecretMode === 'boolean' ? data.selfSecretMode : undefined,
            });
            if (genderRef.current) sendWs({ type: 'gender:set', gender: genderRef.current });
            sendWs({ type: 'role:set', role: roleRef.current });
            sendWs({ type: 'friend:list' });
            resetRoomUi();
            setPhase('searching');
            sendWs({
              type: 'queue:join',
              role: roleRef.current,
              interests: interestsRef.current,
            });
            break;
          }

          case 'session:resumed': {
            if (typeof data.userToken === 'string') saveUserToken(data.userToken);
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (data.announcement !== undefined) {
              onAnnouncementRef.current?.((data.announcement as SiteAnnouncement) || null);
            }
            if (data.ads) {
              onAdsUpdatedRef.current?.(data.ads as PublicAdsPayload);
            }
            if (data.launch) {
              onLaunchUpdatedRef.current?.(data.launch as LaunchPublicConfig);
            }
            const resumedStaff = (data.selfStaffRole as StaffRole) || null;
            setSelfStaffRole(resumedStaff);
            const resumedPhase = data.phase as typeof phase;
            if (resumedPhase === 'chatting') {
              setPhase('chatting');
              setPartnerGender((data.partnerGender as Gender) || null);
              setPartnerRole((data.partnerRole as ChatRole) || 'chat');
              setPartnerShortCode(typeof data.partnerShortCode === 'string' ? data.partnerShortCode : null);
              setPartnerBadge((data.partnerBadge as UserBadge) || null);
              setPartnerStaffRole((data.partnerStaffRole as StaffRole) || null);
              setPartnerBio(typeof data.partnerBio === 'string' ? data.partnerBio : '');
              setPartnerSecretMode(Boolean(data.partnerSecretMode));
              setPartnerDisplayName(
                !data.partnerSecretMode && typeof data.partnerDisplayName === 'string'
                  ? data.partnerDisplayName
                  : ''
              );
              setPartnerOwnerTagline(
                typeof data.partnerOwnerTagline === 'string' ? data.partnerOwnerTagline : ''
              );
              setLiveHarmony((data.liveHarmony as LiveHarmonyMetrics) || null);
              setPartnerTrustScore(typeof data.partnerTrustScore === 'number' ? data.partnerTrustScore : 100);
              setSkipUnlockAt(typeof data.skipUnlockAt === 'number' ? data.skipUnlockAt : 0);
              setGameState((data.game as GameState) || null);
              setPendingInvite((data.pendingInvite as PendingGameInvite) || null);
            } else {
              setPhase('searching');
              sendWs({ type: 'queue:join', role: roleRef.current, interests: interestsRef.current });
            }
            onSelfProfileRef.current?.({
              badge: (data.selfBadge as UserBadge) || null,
              staffRole: resumedStaff,
              bio: typeof data.selfBio === 'string' ? data.selfBio : '',
              displayName: typeof data.selfDisplayName === 'string' ? data.selfDisplayName : undefined,
              secretMode: typeof data.selfSecretMode === 'boolean' ? data.selfSecretMode : undefined,
            });
            break;
          }

          case 'site:announcement':
            onAnnouncementRef.current?.((data.announcement as SiteAnnouncement) || null);
            break;

          case 'site:ads':
            if (data.ads) {
              onAdsUpdatedRef.current?.(data.ads as PublicAdsPayload);
            }
            break;

          case 'site:launch':
            if (data.launch) {
              onLaunchUpdatedRef.current?.(data.launch as LaunchPublicConfig);
            }
            break;

          case 'site:updates':
            if (typeof data.count === 'number') {
              onUpdatesCountRef.current?.(data.count);
            }
            break;

          case 'site:broadcast':
            if (typeof data.message === 'string' && data.message.trim()) {
              showModAlert(`📢 تنبيه من الإدارة: ${data.message}`, true);
            }
            break;

          case 'site:maintenance':
            onMaintenanceRef.current?.({
              maintenanceMode: Boolean(data.maintenanceMode),
              maintenanceMessage:
                typeof data.maintenanceMessage === 'string' ? data.maintenanceMessage : undefined,
              maintenanceEta:
                typeof data.maintenanceEta === 'string' ? data.maintenanceEta : undefined,
            });
            break;

          case 'profile:updated': {
            const nextStaff =
              'staffRole' in data ? ((data.staffRole as StaffRole) || null) : undefined;
            if (nextStaff !== undefined) setSelfStaffRole(nextStaff);
            if (typeof data.shortCode === 'string' && data.shortCode) {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            if ('gender' in data) {
              const g = data.gender === 'boy' || data.gender === 'girl' ? data.gender : null;
              genderRef.current = g;
            }
            if (data.role === 'venter' || data.role === 'listener' || data.role === 'chat') {
              roleRef.current = data.role;
            }
            onSelfProfileRef.current?.({
              ...('badge' in data ? { badge: (data.badge as UserBadge) || null } : {}),
              ...(nextStaff !== undefined ? { staffRole: nextStaff } : {}),
              ...(typeof data.bio === 'string' ? { bio: data.bio } : {}),
              ...(typeof data.displayName === 'string' ? { displayName: data.displayName } : {}),
              ...(typeof data.secretMode === 'boolean' ? { secretMode: data.secretMode } : {}),
              ...(typeof data.shortCode === 'string' && data.shortCode ? { shortCode: data.shortCode } : {}),
              ...('gender' in data
                ? { gender: data.gender === 'boy' || data.gender === 'girl' ? data.gender : null }
                : {}),
              ...(data.role === 'venter' || data.role === 'listener' || data.role === 'chat'
                ? { role: data.role }
                : {}),
            });
            break;
          }

          case 'owner:action_done':
            if (typeof data.message === 'string') showModAlert(data.message, true);
            break;

          case 'session:temp_banned': {
            const until =
              typeof data.until === 'number'
                ? data.until
                : Date.now() + (typeof data.remainingSec === 'number' ? data.remainingSec : 900) * 1000;
            setTempBanUntil(until);
            setTempBanSecondsLeft(Math.max(1, Math.ceil((until - Date.now()) / 1000)));
            setTempBanReason(
              typeof data.reason === 'string'
                ? data.reason
                : 'تم حظرك مؤقتاً من الموقع بسبب مخالفة قواعد الخصوصية أو الوضع السري.'
            );
            setPhase('ended');
            break;
          }

          case 'session:banned':
            setBannedMsg(
              typeof data.message === 'string' ? data.message : 'تم حظر حسابك بسبب مخالفة القوانين.'
            );
            setBanReason(typeof data.banReason === 'string' ? data.banReason : null);
            if (typeof data.shortCode === 'string') {
              saveShortCode(data.shortCode);
              setShortCode(data.shortCode);
            }
            setPhase('ended');
            break;

          case 'queue:searching':
            setPhase('searching');
            break;

          case 'queue:cooldown':
            setSkipCooldownUntil(typeof data.cooldownUntil === 'number' ? data.cooldownUntil : Date.now() + 15000);
            showModAlert(typeof data.message === 'string' ? data.message : 'يرجى الانتظار قليلاً.');
            setPhase('ended');
            break;

          case 'chat:skip_locked':
            if (typeof data.unlockAt === 'number') setSkipUnlockAt(data.unlockAt);
            showModAlert(
              typeof data.message === 'string'
                ? data.message
                : 'امنح الجلسة فرصة قصيرة قبل التخطي.'
            );
            break;

          case 'chat:harmony_live':
            if (data.liveHarmony) {
              setLiveHarmony(data.liveHarmony as LiveHarmonyMetrics);
            }
            break;

          case 'ai:harmony_result':
            if (data.result) {
              setHarmony({
                result: data.result as HarmonyResult,
                sharedBy: typeof data.sharedBy === 'string' ? data.sharedBy : null,
              });
            }
            break;

          case 'chat:gratitude_sent':
            setGratitudeSent(true);
            setShowGratitudeBar(false);
            showModAlert(`تم إرسال ختم التقدير: ${String(data.label || '')}`, true);
            break;

          case 'chat:gratitude_received':
            showModAlert(`تلقّيت ختم تقدير من شريكك: «${String(data.label || '')}»`, true);
            break;

          case 'match:found':
            resetRoomUi();
            setPartnerGender((data.partnerGender as Gender) || null);
            setPartnerRole((data.partnerRole as ChatRole) || 'chat');
            setPartnerShortCode(typeof data.partnerShortCode === 'string' ? data.partnerShortCode : null);
            setPartnerBadge((data.partnerBadge as UserBadge) || null);
            setPartnerStaffRole((data.partnerStaffRole as StaffRole) || null);
            setPartnerBio(typeof data.partnerBio === 'string' ? data.partnerBio : '');
            setPartnerSecretMode(Boolean(data.partnerSecretMode));
            setPartnerDisplayName(
              !data.partnerSecretMode && typeof data.partnerDisplayName === 'string'
                ? data.partnerDisplayName
                : ''
            );
            setPartnerOwnerTagline(
              typeof data.partnerOwnerTagline === 'string' ? data.partnerOwnerTagline : ''
            );
            setLiveHarmony((data.liveHarmony as LiveHarmonyMetrics) || null);
            setPartnerTrustScore(typeof data.partnerTrustScore === 'number' ? data.partnerTrustScore : 100);
            setSkipUnlockAt(typeof data.skipUnlockAt === 'number' ? data.skipUnlockAt : 0);
            setPhase('chatting');
            if (typeof data.matchReason === 'string' && data.matchReason) {
              setMessages([
                {
                  id: `sys_${Date.now()}`,
                  type: 'system',
                  text: data.matchReason,
                  timestamp: Date.now(),
                  isMatchReason: true,
                },
              ]);
            }
            window.setTimeout(() => inputRef.current?.focus(), 100);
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

          case 'chat:message': {
            const msgId = String(data.id || `m_${Date.now()}`);
            setPartnerTyping(false);
            setMessages((prev) =>
              prev.some((m) => m.id === msgId)
                ? prev
                : [
                    ...prev,
                    {
                      id: msgId,
                      type: 'message',
                      sender: data.sender === 'self' ? 'self' : 'stranger',
                      text: String(data.text || ''),
                      timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
                      replyTo: data.replyTo as ReplyPreview | undefined,
                      senderBadge: (data.senderBadge as UserBadge) || null,
                      senderStaffRole: (data.senderStaffRole as StaffRole) || null,
                    },
                  ]
            );
            break;
          }

          case 'chat:reaction': {
            const messageId = String(data.messageId || '');
            const emoji = String(data.emoji || '');
            if (!messageId || !emoji) break;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === messageId ? { ...m, reactions: [...(m.reactions || []), emoji] } : m
              )
            );
            break;
          }

          case 'chat:message_blocked':
            showModAlert(
              typeof data.message === 'string'
                ? data.message
                : 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.',
              Boolean(data.supportNotice)
            );
            break;

          case 'chat:icebreaker':
            if (typeof data.cooldownUntil === 'number') setTopicCooldownUntil(data.cooldownUntil);
            setMessages((prev) => [
              ...prev,
              {
                id: String(data.id || `ice_${Date.now()}`),
                type: 'icebreaker',
                text: String(data.text || ''),
                timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
              },
            ]);
            break;

          case 'chat:topic_cooldown':
            if (typeof data.cooldownUntil === 'number') setTopicCooldownUntil(data.cooldownUntil);
            break;

          case 'chat:partner_left':
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            setPhase('ended');
            setMessages((prev) => [
              ...prev,
              {
                id: `sys_left_${Date.now()}`,
                type: 'system',
                text:
                  data.reason === 'secret_mode_violation' && typeof data.message === 'string'
                    ? data.message
                    : 'غادر الطرف الآخر الجلسة.',
                timestamp: Date.now(),
              },
            ]);
            if (data.reason === 'secret_mode_violation') {
              showModAlert(
                typeof data.message === 'string'
                  ? data.message
                  : 'درع الوضع السري حماك وحظر الطرف المقابل مؤقتاً.',
                true
              );
            }
            break;

          case 'chat:ended':
            setPartnerTyping(false);
            setPartnerReconnecting(false);
            if (data.reason === 'reported') setReported(true);
            setPhase('ended');
            break;

          case 'game:invite':
            setPendingInvite({ game: data.game as 'xo' | 'rps', from: data.from as 'self' | 'stranger' });
            setGameDrawerOpen(true);
            break;

          case 'game:invite_cleared':
            setPendingInvite(null);
            break;

          case 'game:state':
            setGameState((data.game as GameState) || null);
            if (data.game) setGameDrawerOpen(true);
            break;

          case 'friend:eligible':
            setFriendEligible(true);
            break;

          case 'friend:request_sent':
            setFriendReqSent(true);
            break;

          case 'friend:request_received':
            setIncomingFriendReq({
              fromUserId: String(data.fromUserId || ''),
              fromShortCode: typeof data.fromShortCode === 'string' ? data.fromShortCode : null,
              fromGender: (data.fromGender as Gender) || null,
            });
            break;

          case 'friend:connected':
            setBecameFriends(true);
            setIncomingFriendReq(null);
            if (typeof data.friendUserId === 'string') {
              onFriendConnectedRef.current({
                userId: data.friendUserId,
                shortCode: typeof data.friendShortCode === 'string' ? data.friendShortCode : undefined,
                gender: (data.friendGender as Gender) || null,
                nickname: null,
                online: true,
                addedAt: typeof data.addedAt === 'number' ? data.addedAt : Date.now(),
              });
            }
            break;

          case 'friend:list':
            onFriendsListRef.current(
              (data.friends as FriendItem[]) || [],
              (data.pending as PendingFriendRequest[]) || [],
              Array.isArray(data.blocked) ? (data.blocked as BlockedUserItem[]) : undefined
            );
            break;

          case 'friend:presence':
            if (typeof data.friendUserId === 'string') {
              onFriendPresenceRef.current(data.friendUserId, Boolean(data.online));
            }
            break;

          case 'friend:dm_history':
            if (typeof data.friendUserId === 'string') {
              onDmHistoryRef.current(data.friendUserId, (data.messages as DmMessage[]) || []);
            }
            break;

          case 'friend:dm_sent':
            if (typeof data.friendUserId === 'string' && data.message) {
              onDmMessageRef.current(data.friendUserId, data.message as DmMessage, false);
            }
            break;

          case 'friend:dm_received':
            if (typeof data.friendUserId === 'string' && data.message) {
              onDmMessageRef.current(data.friendUserId, data.message as DmMessage, true);
            }
            break;

          case 'error':
            if (typeof data.message === 'string') onDmErrorRef.current(data.message);
            break;
        }
      };

      ws.onclose = (ev) => {
        if (unmountedRef.current) return;
        if (pingTimerRef.current) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (ev.code === 1008) {
          setSocketError('تم إنهاء الاتصال بواسطة درع الحماية.');
          onGeoBlockedRef.current({
            allowed: false,
            countryCode: '',
            countryName: '',
            city: '',
            ipMasked: '',
            reason: ev.reason && ev.reason.toLowerCase().includes('ip') ? 'IP_BLOCKED' : 'GEO_BLOCKED',
            onlineCount: 0,
          });
          return;
        }
        if (reconnectAttemptRef.current < MAX_RECONNECT_ATTEMPTS && phaseRef.current !== 'ended') {
          reconnectAttemptRef.current += 1;
          setReconnectStatus(`انقطع الاتصال — جاري إعادة الربط (${reconnectAttemptRef.current}/${MAX_RECONNECT_ATTEMPTS})...`);
          reconnectTimerRef.current = window.setTimeout(() => {
            connectWs(true);
          }, 1200 * reconnectAttemptRef.current);
        } else if (phaseRef.current !== 'ended') {
          setSocketError('تعذر الاتصال بخادم الجلسات المباشرة. تحقق من الإنترنت وحاول مجدداً.');
        }
      };
    },
    [resetRoomUi, sendWs, showModAlert, userUuid]
  );

  useEffect(() => {
    unmountedRef.current = false;
    connectWs(false);
    return () => {
      unmountedRef.current = true;
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (skipConfirmTimerRef.current) window.clearTimeout(skipConfirmTimerRef.current);
      if (modAlertTimerRef.current) window.clearTimeout(modAlertTimerRef.current);
      try {
        wsRef.current?.send(JSON.stringify({ type: 'session:bye' }));
        wsRef.current?.close();
      } catch {}
    };
  }, [connectWs]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputText.trim();
    if (!clean || phase !== 'chatting') return;

    const clientCheck = checkClientModeration(clean);
    if (!clientCheck.allowed) {
      showModAlert(
        clientCheck.reason || 'تم منع إرسال الرسالة لاحتوائها على محتوى مخالف.',
        Boolean(clientCheck.supportNotice)
      );
      if (!clientCheck.supportNotice) {
        sendWs({ type: 'chat:moderation_hit' });
      }
      setInputText('');
      return;
    }

    sendWs({
      type: 'chat:message',
      clientMsgId: `c_${Date.now()}`,
      text: clean,
      replyTo: replyingTo || undefined,
    });
    setInputText('');
    setReplyingTo(null);
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      sendWs({ type: 'chat:typing', isTyping: false });
    }
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    if (phase !== 'chatting') return;
    if (!isTypingSentRef.current && val.trim()) {
      isTypingSentRef.current = true;
      sendWs({ type: 'chat:typing', isTyping: true });
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (isTypingSentRef.current) {
        isTypingSentRef.current = false;
        sendWs({ type: 'chat:typing', isTyping: false });
      }
    }, 1500);
  };

  const handleSkip = () => {
    if (skipLockSecondsLeft > 0) {
      showModAlert(`امنح الجلسة فرصة قصيرة! التخطي متاح بعد ${skipLockSecondsLeft} ثانية.`);
      return;
    }
    if (phase === 'chatting' && !skipConfirm) {
      setSkipConfirm(true);
      if (skipConfirmTimerRef.current) window.clearTimeout(skipConfirmTimerRef.current);
      skipConfirmTimerRef.current = window.setTimeout(() => setSkipConfirm(false), 3500);
      return;
    }
    setSkipConfirm(false);
    sendWs({ type: 'chat:skip' });
  };

  const handleAnalyzeHarmony = async () => {
    if (harmonyLoading || phase !== 'chatting') return;
    setHarmonyLoading(true);
    try {
      const res = await fetch('/api/ai/harmony', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          interests: interestsRef.current.map((id) => INTEREST_LABELS.get(id) || id),
          share: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.harmony) {
        showModAlert(data.message || 'تعذر تحليل التناغم حالياً.');
        return;
      }
      if (typeof data.userToken === 'string') saveUserToken(data.userToken);
      setHarmony({ result: data.harmony, sharedBy: shortCode });
    } catch {
      showModAlert('تعذر الاتصال بمحرك التناغم بالذكاء الاصطناعي.');
    } finally {
      setHarmonyLoading(false);
    }
  };

  const handleAiSpark = async () => {
    if (sparkLoading || phase !== 'chatting') return;
    setSparkLoading(true);
    try {
      const res = await fetch('/api/ai/spark', {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
          category: 'عميق ولطيف',
          moods: interestsRef.current.map((id) => INTEREST_LABELS.get(id) || id),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.spark?.question) {
        showModAlert(data.message || 'تعذر توليد السؤال الذكي.');
        return;
      }
      if (typeof data.userToken === 'string') saveUserToken(data.userToken);
      setInputText(data.spark.question);
      inputRef.current?.focus();
    } catch {
      showModAlert('تعذر الاتصال بالذكاء الاصطناعي.');
    } finally {
      setSparkLoading(false);
    }
  };

  const handleNewSearch = () => {
    if (skipSecondsLeft > 0) return;
    resetRoomUi();
    setReported(false);
    setPhase('searching');
    sendWs({ type: 'queue:join', role: roleRef.current, interests: interestsRef.current });
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    sendWs({ type: 'chat:report', reason: reportReason, details: reportDetails.trim() });
    setReportModalOpen(false);
    setReportDetails('');
    setReportReason(REPORT_REASONS[0]);
  };

  const handleCopyShortCode = async () => {
    if (!shortCode) return;
    try {
      await navigator.clipboard.writeText(`#${shortCode}`);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const basePartnerName =
    !partnerSecretMode && partnerDisplayName
      ? partnerDisplayName
      : defaultFriendLabel(partnerGender);
  const partnerLabel = partnerShortCode
    ? `${basePartnerName} · ${ROLE_BADGE_LABELS[partnerRole]} #${partnerShortCode}`
    : `${basePartnerName} · ${ROLE_BADGE_LABELS[partnerRole]}`;

  if (tempBanSecondsLeft > 0) {
    const mins = Math.floor(tempBanSecondsLeft / 60);
    const secs = tempBanSecondsLeft % 60;
    return (
      <div className="min-h-[100dvh] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-white dark:bg-[#131926] p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/60 flex items-center justify-center text-amber-700 dark:text-amber-300">
            <Clock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#111827] dark:text-[#eef2ff]">حظر مؤقت تلقائي</h1>
          <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">
            {tempBanReason || 'تم تفعيل حظر مؤقت لحماية خصوصية الأعضاء والوضع السري.'}
          </p>
          <div className="py-3 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50">
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1">
              الوقت المتبقي للعودة
            </p>
            <p className="text-2xl font-mono font-extrabold tabular-nums text-amber-700 dark:text-amber-200" dir="ltr">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </p>
          </div>
          <button
            type="button"
            onClick={onExitHome}
            className="w-full py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] text-white text-sm font-bold cursor-pointer touch-manipulation"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  if (bannedMsg) {
    return (
      <div className="min-h-[100dvh] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#131926] p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-700 dark:text-red-300">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#111827] dark:text-[#eef2ff]">حساب محظور</h1>
          <p className="text-sm text-[#4b5565] dark:text-[#a8b3cc] leading-relaxed">{bannedMsg}</p>
          {banReason && (
            <p className="text-xs font-semibold text-red-700 dark:text-red-300">السبب: {banReason}</p>
          )}
          {shortCode && (
            <p className="text-xs font-mono text-[#64748b] dark:text-[#9aa7c2]" dir="ltr">
              #{shortCode}
            </p>
          )}
          <button
            type="button"
            onClick={onExitHome}
            className="w-full py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] text-white text-sm font-bold cursor-pointer touch-manipulation"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] relative overflow-hidden">
      {/* Instant Privacy Blur Overlay (lightweight GPU-friendly surface on mobile) */}
      {privacyBlur && (
        <div
          onClick={() => setPrivacyBlur(false)}
          className="fixed inset-0 z-[70] bg-[#f4f6fa]/98 dark:bg-[#0d111a]/98 md:backdrop-blur-xl flex flex-col items-center justify-center gap-4 p-6 text-center cursor-pointer select-none touch-manipulation"
        >
          <EyeOff className="w-10 h-10 text-[#3b4cca] dark:text-[#818cf8]" />
          <p className="text-lg font-bold text-[#111827] dark:text-[#eef2ff]">
            وضع الخصوصية السريع مفعّل
          </p>
          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
            اضغط في أي مكان أو اضغط Esc للعودة إلى جلستك
          </p>
        </div>
      )}

      {/* Compact Chat Header */}
      <header className="h-14 border-b border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitHome}
            className="font-display text-lg font-extrabold text-[#4353e5] dark:text-[#818cf8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            فضفض
          </button>
          <button
            type="button"
            onClick={onExitHome}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d] text-xs font-bold text-[#1e293b] dark:text-[#e2e8f0] hover:border-[#4353e5] hover:text-[#4353e5] dark:hover:text-[#818cf8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="العودة إلى الصفحة الرئيسية"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>الرئيسية</span>
          </button>
          <span className="hidden sm:inline text-[#cbd5e1] dark:text-[#2a3650]" aria-hidden="true">|</span>
          <span className="hidden sm:inline text-xs font-medium text-[#64748b] dark:text-[#9aa7c2] whitespace-nowrap tabular-nums">
            متصلون: {onlineCount}
          </span>
          {shortCode && (
            <button
              type="button"
              onClick={handleCopyShortCode}
              title="نسخ معرّفك"
              className="hidden md:inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#111827] dark:text-[#eef2ff] hover:text-[#3b4cca] dark:hover:text-[#818cf8] cursor-pointer"
              dir="ltr"
            >
              <span>#{shortCode}</span>
              {copiedCode ? <Check className="w-3 h-3 text-[#2e7d6b]" /> : <Copy className="w-3 h-3 opacity-60" />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPrivacyBlur(true)}
            title="إخفاء سريع للشاشة (Esc)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs font-semibold text-[#374151] dark:text-[#c7d0e6] hover:border-[#3b4cca] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">إخفاء</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBreath((v) => !v)}
            title="تمرين تنفس هادئ"
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              showBreath
                ? 'border-[#2e7d6b] bg-[#2e7d6b]/10 text-[#2e7d6b] dark:text-[#5eead4]'
                : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#9aa7c2]'
            }`}
            aria-label="تمرين تنفس هادئ"
          >
            <Wind className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenFriends}
            title="الأصدقاء"
            className="relative p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer"
          >
            <Users className="w-4 h-4" />
            {pendingRequestsCount + unreadFriendsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#3b4cca] dark:bg-[#818cf8]" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="تبديل المظهر"
            className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#9aa7c2] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#fbbf24]" /> : <Moon className="w-4 h-4 text-[#3b4cca]" />}
          </button>
        </div>
      </header>

      {/* Optional Compact Sponsored Ad Strip at Top of Chat */}
      <div className="px-3 sm:px-5 pt-2 shrink-0 empty:hidden">
        <div className="max-w-3xl mx-auto">
          <AdBanner adsData={adsData} placement="chatTop" />
        </div>
      </div>

      {/* Active Partner Sub-Bar (streamlined classic chat layout) */}
      <div className="px-3 sm:px-5 py-2 border-b border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] shrink-0">
        <div className="max-w-3xl mx-auto flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-col gap-0.5 min-w-0">
              {phase === 'chatting' ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#111827] dark:text-[#eef2ff] truncate max-w-[200px] sm:max-w-none">
                      {partnerLabel}
                    </span>
                    <UserBadgeWidget badge={partnerBadge} staffRole={partnerStaffRole} compact />
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#2e7d6b] dark:text-[#5eead4] tabular-nums">
                      <ShieldCheck className="w-3 h-3" />
                      {partnerTrustScore}
                    </span>
                    {partnerReconnecting && (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">· إعادة اتصال...</span>
                    )}
                    {partnerTyping && (
                      <span className="text-[#3b4cca] dark:text-[#818cf8] font-semibold">· يكتب...</span>
                    )}
                  </div>
                  {partnerBio && (
                    <span className="text-[11px] text-[#64748b] dark:text-[#9aa7c2] truncate max-w-md">
                      «{partnerBio}»
                    </span>
                  )}
                </>
              ) : phase === 'searching' ? (
                <span className="text-[#4b5565] dark:text-[#9aa7c2]">
                  دورك: {ROLE_BADGE_LABELS[selectedRole]} · جاري البحث...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#2e7d6b] dark:text-[#5eead4] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>درع الحماية نشط ومباشر</span>
                </span>
              )}
            </div>

            {phase === 'chatting' && liveHarmony && (
              <button
                type="button"
                disabled={harmonyLoading}
                onClick={handleAnalyzeHarmony}
                title="تحليل التناغم بالذكاء الاصطناعي"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eef1ff] dark:bg-[#1a223e] text-[11px] font-bold text-[#3b4cca] dark:text-[#c7d2fe] cursor-pointer touch-manipulation shrink-0"
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="font-mono tabular-nums">{liveHarmony.score}%</span>
                <span className="hidden md:inline font-medium opacity-85">{liveHarmony.label}</span>
              </button>
            )}
          </div>

          {phase === 'chatting' && (
            <div className="flex items-center gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none]">
              <button
                type="button"
                disabled={harmonyLoading}
                onClick={handleAnalyzeHarmony}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[#eef1ff] dark:hover:bg-[#1a223e] text-[11px] font-bold text-[#3b4cca] dark:text-[#a5b4fc] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{harmonyLoading ? 'جاري...' : 'تناغم'}</span>
              </button>

              <button
                type="button"
                disabled={sparkLoading}
                onClick={handleAiSpark}
                className="px-2 py-1 rounded-md hover:bg-[#f4f6fa] dark:hover:bg-[#0d111a] text-[11px] font-semibold text-[#374151] dark:text-[#c7d0e6] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                {sparkLoading ? '...' : 'سؤال ذكي'}
              </button>

              <button
                type="button"
                disabled={topicSecondsLeft > 0}
                onClick={() => sendWs({ type: 'chat:open_topic' })}
                className="px-2 py-1 rounded-md hover:bg-[#f4f6fa] dark:hover:bg-[#0d111a] text-[11px] font-semibold text-[#374151] dark:text-[#c7d0e6] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                {topicSecondsLeft > 0 ? `${topicSecondsLeft}ث` : 'موضوع'}
              </button>

              <button
                type="button"
                onClick={() => setGameDrawerOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[#f4f6fa] dark:hover:bg-[#0d111a] text-[11px] font-semibold text-[#374151] dark:text-[#c7d0e6] cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[#3b4cca] dark:text-[#818cf8]" />
                <span>ألعاب</span>
              </button>

              {!gratitudeSent && (
                <button
                  type="button"
                  onClick={() => setShowGratitudeBar((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[#eff6f4] dark:hover:bg-[#101f1c] text-[11px] font-semibold text-[#2e7d6b] dark:text-[#5eead4] cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>تقدير</span>
                </button>
              )}

              <span className="flex-1 min-w-[8px]" />

              <button
                type="button"
                onClick={() => sendWs({ type: 'chat:block_partner' })}
                title="حظر المقابل وتخطي الجلسة فوراً"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>حظر</span>
              </button>

              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-semibold text-red-700 dark:text-red-300 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>إبلاغ</span>
              </button>

              {selfStaffRole === 'owner' && (
                <>
                  <span className="text-[#cbd5e1] dark:text-[#2a3650] px-0.5 shrink-0">|</span>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'owner:quick_action', action: 'warn' })}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100/80 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  >
                    <Crown className="w-3 h-3" />
                    <span>تنبيه</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'owner:quick_action', action: 'temp_ban_15' })}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-100/80 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  >
                    <Clock className="w-3 h-3" />
                    <span>حظر 15د</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'owner:quick_action', action: 'gift_vip' })}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  >
                    <Gift className="w-3 h-3" />
                    <span>VIP</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Golden Owner Aura Greeting Banner */}
      {phase === 'chatting' && partnerStaffRole === 'owner' && (
        <div className="px-4 py-2 bg-gradient-to-l from-amber-500/20 via-yellow-400/15 to-amber-500/20 border-b border-amber-400/50 dark:border-amber-500/40 flex items-center justify-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200 shrink-0">
          <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{partnerOwnerTagline || 'أنت تتحدث الآن مع راعي ومؤسس منصة فضفض'}</span>
        </div>
      )}

      {/* Secret Mode Shield Banner */}
      {phase === 'chatting' && partnerSecretMode && (
        <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-300/70 dark:border-emerald-800/60 flex items-center justify-center gap-2 text-[11px] sm:text-xs font-semibold text-emerald-800 dark:text-emerald-200 shrink-0 text-center">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>الوضع السري مفعّل عند الطرف المقابل — السؤال عن الاسم يعرّضك لحظر مؤقت تلقائي من الموقع.</span>
        </div>
      )}

      {/* Mini-Games Drawer */}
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

      {/* Optional Calm Breathing Card */}
      {showBreath && (
        <div className="bg-[#eff6f4] dark:bg-[#101c1a] border-b border-[#cfe0db] dark:border-[#1e3531] px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs sm:text-sm text-[#1e4a41] dark:text-[#99f6e4]">
            <span className="w-3.5 h-3.5 rounded-full bg-[#2e7d6b] dark:bg-[#2dd4bf] animate-breathe shrink-0" />
            <span>خذ شهيقاً هادئاً (4 ثوانٍ) ... احبسه لحظة ... ثم ازفر ببطء. كل شي يمر.</span>
          </div>
          <button
            type="button"
            onClick={() => setShowBreath(false)}
            className="p-1 text-[#2e7d6b] dark:text-[#5eead4] cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Gratitude Stamp Bar */}
      {phase === 'chatting' && showGratitudeBar && !gratitudeSent && (
        <div className="bg-[#eff6f4] dark:bg-[#101c1a] border-b border-[#cfe0db] dark:border-[#1e3531] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <span className="font-bold text-[#1e4a41] dark:text-[#99f6e4]">اترك ختم تقدير يرفع طاقة ثقة شريكك:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'heard', label: 'سمعني بصدق' },
              { id: 'kind', label: 'كلامه مريح' },
              { id: 'funny', label: 'دمه خفيف' },
              { id: 'wise', label: 'كلامه حكيم' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => sendWs({ type: 'chat:gratitude', tag: item.id })}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#131926] border border-[#2e7d6b]/30 text-[#1e4a41] dark:text-[#99f6e4] font-semibold hover:bg-[#2e7d6b] hover:text-white transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shared AI Harmony Card */}
      {phase === 'chatting' && harmony && (
        <div className="px-3 sm:px-5 pt-2.5 max-w-3xl w-full mx-auto shrink-0">
          <HarmonyCard
            harmony={harmony.result}
            sharedBy={harmony.sharedBy}
            onClose={() => setHarmony(null)}
            onUsePrompt={(prompt) => {
              sendWs({ type: 'chat:message', text: prompt });
              setHarmony(null);
            }}
          />
        </div>
      )}

      {/* Friend eligibility banner after 5 minutes */}
      {phase === 'chatting' && (friendEligible || incomingFriendReq || becameFriends) && (
        <div className="px-4 py-2 bg-[#3b4cca]/8 dark:bg-[#6366f1]/15 border-b border-[#3b4cca]/20 dark:border-[#818cf8]/25 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          {becameFriends ? (
            <span className="font-bold text-[#2e7d6b] dark:text-[#5eead4]">
              أصبحتما أصدقاء! يمكنك مراسلته لاحقاً من قائمة الأصدقاء.
            </span>
          ) : incomingFriendReq ? (
            <>
              <span className="font-semibold text-[#111827] dark:text-[#eef2ff]">
                أرسل لك الطرف الآخر طلب صداقة دائمة!
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onRespondFriendRequest(incomingFriendReq.fromUserId, true);
                    setIncomingFriendReq(null);
                  }}
                  className="px-3 py-1 rounded-lg bg-[#3b4cca] text-white font-bold cursor-pointer"
                >
                  قبول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRespondFriendRequest(incomingFriendReq.fromUserId, false);
                    setIncomingFriendReq(null);
                  }}
                  className="px-3 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] font-semibold cursor-pointer"
                >
                  لاحقاً
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-[#111827] dark:text-[#eef2ff] font-medium">
                مضت 5 دقائق من الجلسة الهادئة — يمكنك إضافته لقائمة الأصدقاء.
              </span>
              <button
                type="button"
                disabled={friendReqSent}
                onClick={() => sendWs({ type: 'friend:request' })}
                className="px-3 py-1 rounded-lg bg-[#3b4cca] dark:bg-[#6366f1] text-white dark:text-[#0b0f19] font-bold disabled:opacity-60 cursor-pointer"
              >
                {friendReqSent ? 'تم إرسال الطلب' : 'إضافة صديق'}
              </button>
            </>
          )}
        </div>
      )}

      {/* Alerts (Moderation or Compassionate Support) */}
      {(modAlert || reconnectStatus || socketError) && (
        <div
          className={`px-4 py-2.5 border-b text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shrink-0 ${
            modAlert?.isSupport
              ? 'bg-[#eef2ff] dark:bg-[#1a1f36] border-[#c7d2fe] dark:border-[#3730a3] text-[#1e1b4b] dark:text-[#e0e7ff]'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {modAlert?.isSupport ? (
              <HeartHandshake className="w-4 h-4 shrink-0 text-[#3b4cca] dark:text-[#818cf8]" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{modAlert?.text || reconnectStatus || socketError}</span>
          </div>
          {modAlert && (
            <button type="button" onClick={() => setModAlert(null)} className="cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Messages Area */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 chat-scroll-area">
        <div className="max-w-3xl mx-auto h-full flex flex-col">
          {(phase === 'connecting' || phase === 'searching') && (
            <div className="my-auto py-16 text-center space-y-4">
              <div className="w-9 h-9 mx-auto rounded-full border-2 border-[#dde3ee] dark:border-[#1f293d] border-t-[#3b4cca] dark:border-t-[#818cf8] animate-spin" />
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#111827] dark:text-[#eef2ff]">
                  {phase === 'connecting'
                    ? 'جاري تجهيز الغرفة المحمية...'
                    : `جاري البحث عن جلسة (${ROLE_BADGE_LABELS[selectedRole]})`}
                </h2>
                <p className="text-xs sm:text-sm text-[#64748b] dark:text-[#9aa7c2]">
                  {selectedInterests.length > 0
                    ? `المواضيع المختارة: ${selectedInterests.map((id) => INTEREST_LABELS.get(id) || id).join(' · ')}`
                    : 'نربطك بأقرب شخص داخل العراق بكل خصوصية.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onExitHome}
                className="px-4 py-2 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold text-[#4b5565] dark:text-[#a8b3cc] cursor-pointer"
              >
                إلغاء والعودة
              </button>
            </div>
          )}

          {phase === 'chatting' && (
            <div className="space-y-3 pb-2">
              {messages.length === 0 && (
                <div className="py-8 text-center text-xs sm:text-sm text-[#64748b] dark:text-[#9aa7c2]">
                  بدأت الجلسة بأمان. ابدأ بالتحية أو اضغط «سؤال للفضفضة» لفتح الحوار.
                </div>
              )}
              {messages.map((m) => (
                <MessageBubble
                  key={m.id}
                  msg={m}
                  partnerLabel={partnerLabel}
                  onReply={(preview) => {
                    setReplyingTo(preview);
                    inputRef.current?.focus();
                  }}
                  onReact={(messageId, emoji) => sendWs({ type: 'chat:react', messageId, emoji })}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          {phase === 'ended' && (
            <div className="space-y-4">
              {messages.map((m) => (
                <MessageBubble
                  key={m.id}
                  msg={m}
                  partnerLabel={partnerLabel}
                  onReply={() => {}}
                  onReact={() => {}}
                />
              ))}
              <div className="my-6 rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-6 text-center space-y-4">
                <p className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  {reported ? 'تم إرسال البلاغ لمراجعة الإدارة وإغلاق الجلسة.' : 'انتهت الجلسة.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={skipSecondsLeft > 0}
                    onClick={handleNewSearch}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{skipSecondsLeft > 0 ? `انتظر ${skipSecondsLeft}ث` : 'جلسة جديدة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExitHome}
                    className="px-5 py-2.5 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-sm font-semibold text-[#111827] dark:text-[#eef2ff] cursor-pointer"
                  >
                    الرئيسية
                  </button>
                </div>
              </div>
              <AdBanner adsData={adsData} placement="chatEnded" className="my-4" />
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </main>

      {/* Reply Preview + Message Input Bar */}
      {phase === 'chatting' && (
        <footer className="border-t border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] px-3 sm:px-5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shrink-0">
          <div className="max-w-3xl mx-auto space-y-2">
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs">
                <span className="truncate text-[#4b5565] dark:text-[#a8b3cc]">
                  رد على: <strong className="text-[#111827] dark:text-[#eef2ff]">{replyingTo.text}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-[#64748b] hover:text-red-600 cursor-pointer"
                  aria-label="إلغاء الرد"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSkip}
                disabled={skipLockSecondsLeft > 0}
                title={
                  skipLockSecondsLeft > 0
                    ? `التخطي متاح بعد ${skipLockSecondsLeft} ثانية`
                    : 'الانتقال لشخص آخر'
                }
                className={`h-11 px-3 sm:px-4 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  skipLockSecondsLeft > 0
                    ? 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#8492a6] dark:text-[#5d6b85] cursor-not-allowed'
                    : skipConfirm
                    ? 'border-red-300 bg-red-600 text-white cursor-pointer'
                    : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#374151] dark:text-[#c7d0e6] hover:border-[#3b4cca] cursor-pointer'
                }`}
              >
                {skipLockSecondsLeft > 0
                  ? `تخطي (${skipLockSecondsLeft}ث)`
                  : skipConfirm
                  ? 'تأكيد؟'
                  : 'تخطي'}
              </button>

              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="اكتب رسالتك هنا بهدوء..."
                maxLength={1000}
                className="flex-1 min-w-0 h-11 px-4 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-sm sm:text-[15px] text-[#111827] dark:text-[#eef2ff] placeholder:text-[#8492a6] dark:placeholder:text-[#5d6b85] focus:outline-none focus:border-[#3b4cca] dark:focus:border-[#818cf8]"
              />

              <button
                type="submit"
                disabled={!inputText.trim()}
                className="h-11 px-4 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
              >
                <span className="hidden sm:inline">إرسال</span>
                <Send className="w-4 h-4 rotate-180" />
              </button>
            </form>
          </div>
        </footer>
      )}

      {/* Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-red-600 dark:text-red-400" />
                <h2 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                  الإبلاغ عن الطرف الآخر
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="p-1 text-[#64748b] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
              تُغلق الجلسة فوراً ويُرفع البلاغ مع آخر رسائل المحادثة إلى الإدارة لمراجعتها واتخاذ الإجراء المناسب.
            </p>
            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    reportReason === r
                      ? 'border-[#3b4cca] bg-[#3b4cca]/8 text-[#111827] dark:text-[#eef2ff]'
                      : 'border-[#dde3ee] dark:border-[#1f293d] text-[#4b5565] dark:text-[#a8b3cc]'
                  }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    checked={reportReason === r}
                    onChange={() => setReportReason(r)}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="تفاصيل إضافية تساعد في المراجعة (اختياري)"
              rows={2}
              maxLength={400}
              className="w-full rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] px-3 py-2 text-xs text-[#111827] dark:text-[#eef2ff] focus:outline-none focus:border-[#3b4cca]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                إرسال البلاغ وإنهاء الجلسة
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
