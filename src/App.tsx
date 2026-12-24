import { useCallback, useEffect, useRef, useState } from 'react';
import AdminModal from './components/AdminModal';
import ChatRoom from './components/ChatRoom';
import FriendsModal from './components/FriendsModal';
import GenderModal from './components/GenderModal';
import GeoBlockedScreen from './components/GeoBlockedScreen';
import LandingPage from './components/LandingPage';
import LaunchScreen from './components/LaunchScreen';
import MaintenanceScreen from './components/MaintenanceScreen';
import UpdatesModal from './components/UpdatesModal';
import {
  buildApiHeaders,
  clearExpatPass,
  clearLaunchPass,
  getCachedDmHistory,
  getExpatPass,
  getInitialTheme,
  getLaunchPass,
  getOrCreateUserUuid,
  getStoredFriends,
  getStoredGender,
  getStoredInterests,
  getStoredRole,
  getStoredShortCode,
  getStoredUserToken,
  mergeFriendsLists,
  renameFriendInList,
  saveCachedDmHistory,
  saveExpatPass,
  saveLaunchPass,
  saveShortCode,
  saveStoredFriends,
  saveStoredGender,
  saveStoredInterests,
  saveStoredRole,
  saveTheme,
  saveUserToken,
  saveUserUuid,
  upsertFriend,
} from './lib/storage';
import { KeyRound, Megaphone, X } from 'lucide-react';
import {
  fetchCloudAdsConfig,
  fetchCloudLaunchConfig,
  fetchCloudSiteSettings,
  fetchCloudUpdates,
  toPublicAnnouncement,
} from './lib/cloudStore';
import type {
  BlockedUserItem,
  ChatRole,
  DmMessage,
  FriendItem,
  Gender,
  GeoAccess,
  LaunchAccessSession,
  LaunchPublicConfig,
  PendingFriendRequest,
  PublicAdsPayload,
  SiteAnnouncement,
  StaffRole,
  ThemeMode,
  UserBadge,
} from './types';

export default function App() {
  const [loadingGeo, setLoadingGeo] = useState(true);
  const [retryingGeo, setRetryingGeo] = useState(false);
  const [geoAccess, setGeoAccess] = useState<GeoAccess | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [view, setView] = useState<'landing' | 'chat'>('landing');
  const [selectedRole, setSelectedRole] = useState<ChatRole>(() => getStoredRole());
  const [selectedInterests, setSelectedInterests] = useState<string[]>(() =>
    typeof window !== 'undefined' ? getStoredInterests() : []
  );
  const [userGender, setUserGender] = useState<Gender | null>(() => getStoredGender());
  const [adminOpen, setAdminOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.pathname === '/admin') return true;
    try {
      return window.sessionStorage.getItem('fadfad_cloud_redirect_pending') === '1';
    } catch {
      return false;
    }
  });

  const [userUuid, setUserUuid] = useState<string>(() => getOrCreateUserUuid());
  const [userShortCode, setUserShortCode] = useState<string | null>(() => getStoredShortCode());
  const [selfBadge, setSelfBadge] = useState<UserBadge | null>(null);
  const [selfStaffRole, setSelfStaffRole] = useState<StaffRole | null>(null);
  const [selfBio, setSelfBio] = useState('');
  const [selfDisplayName, setSelfDisplayName] = useState('');
  const [selfSecretMode, setSelfSecretMode] = useState(false);
  const [invitesCount, setInvitesCount] = useState(0);
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState<number>(0);
  const [adsData, setAdsData] = useState<PublicAdsPayload | null>(null);
  const [launchConfig, setLaunchConfig] = useState<LaunchPublicConfig | null>(null);
  const [launchAccess, setLaunchAccess] = useState<LaunchAccessSession | null>(null);
  const [dismissedVipBanner, setDismissedVipBanner] = useState(false);
  const [updatesCount, setUpdatesCount] = useState<number>(0);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [previewingLaunch, setPreviewingLaunch] = useState(false);
  const [dailyQuestion, setDailyQuestion] = useState('');
  const [friends, setFriends] = useState<FriendItem[]>(() => getStoredFriends());
  const [pendingRequests, setPendingRequests] = useState<PendingFriendRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [activeDmFriend, setActiveDmFriend] = useState<FriendItem | null>(null);
  const [dmHistory, setDmHistory] = useState<DmMessage[]>([]);
  const [dmError, setDmError] = useState<string | null>(null);
  const [unreadFriendIds, setUnreadFriendIds] = useState<string[]>([]);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  const wsSenderRef = useRef<((payload: unknown) => boolean) | null>(null);
  const activeDmFriendRef = useRef<FriendItem | null>(null);
  const referralSentRef = useRef(false);
  const magicAccessTriedRef = useRef(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSelectRole = useCallback((role: ChatRole) => {
    setSelectedRole(role);
    saveStoredRole(role);
  }, []);

  useEffect(() => {
    activeDmFriendRef.current = activeDmFriend;
  }, [activeDmFriend]);

  const handleServerFriendsList = useCallback(
    (
      serverFriends: FriendItem[],
      serverPending: PendingFriendRequest[],
      serverBlocked?: BlockedUserItem[]
    ) => {
      const normalized = serverFriends || [];
      saveStoredFriends(normalized);
      setFriends((prev) => {
        if (normalized.length === 0 && prev.length > 0 && serverBlocked !== undefined) {
          return [];
        }
        return serverBlocked !== undefined
          ? normalized
          : mergeFriendsLists(prev.length > 0 ? prev : getStoredFriends(), normalized);
      });
      setPendingRequests(serverPending || []);
      if (Array.isArray(serverBlocked)) {
        setBlockedUsers(serverBlocked);
      }
    },
    []
  );

  const handleServerFriendConnected = useCallback((friend: FriendItem) => {
    setFriends((prev) => upsertFriend(prev.length > 0 ? prev : getStoredFriends(), friend));
  }, []);

  const handleServerFriendPresence = useCallback((friendUserId: string, online: boolean) => {
    setFriends((prev) => {
      const idx = prev.findIndex((f) => f.userId === friendUserId);
      if (idx === -1 || prev[idx].online === online) return prev;
      return prev
        .map((f) => (f.userId === friendUserId ? { ...f, online } : f))
        .sort((a, b) =>
          a.online === b.online ? (b.addedAt || 0) - (a.addedAt || 0) : a.online ? -1 : 1
        );
    });
  }, []);

  const handleServerDmHistory = useCallback((friendUserId: string, messages: DmMessage[]) => {
    const safe = messages || [];
    saveCachedDmHistory(friendUserId, safe);
    if (activeDmFriendRef.current?.userId === friendUserId) {
      setDmHistory(safe);
    }
  }, []);

  const handleServerDmMessage = useCallback(
    (friendUserId: string, message: DmMessage, notifyUnread: boolean) => {
      const existingCached = getCachedDmHistory(friendUserId) as DmMessage[];
      if (!existingCached.some((m) => m.id === message.id)) {
        saveCachedDmHistory(friendUserId, [...existingCached, message]);
      }
      if (activeDmFriendRef.current?.userId === friendUserId) {
        setDmHistory((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message]
        );
      } else if (notifyUnread) {
        setUnreadFriendIds((prev) => (prev.includes(friendUserId) ? prev : [...prev, friendUserId]));
      }
    },
    []
  );

  const syncFriendsHttp = useCallback(
    async (touchPresence = true) => {
      try {
        const res = await fetch('/api/friends/sync', {
          method: 'POST',
          cache: 'no-store',
          headers: buildApiHeaders(),
          body: JSON.stringify({
            userUuid,
            userToken: getStoredUserToken(),
            gender: userGender,
            touchPresence,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.ok) return;
        if (typeof data.reissuedUserId === 'string') {
          saveUserUuid(data.reissuedUserId);
          setUserUuid(data.reissuedUserId);
        }
        if (typeof data.userToken === 'string') saveUserToken(data.userToken);
        if (typeof data.shortCode === 'string') {
          saveShortCode(data.shortCode);
          setUserShortCode(data.shortCode);
        }
        handleServerFriendsList(
          data.friends || [],
          data.pending || [],
          Array.isArray(data.blocked) ? data.blocked : undefined
        );
      } catch {}
    },
    [handleServerFriendsList, userGender, userUuid]
  );

  const syncProfileHttp = useCallback(async () => {
    const tok = getStoredUserToken();
    if (!tok) return;
    try {
      const res = await fetch('/api/profile/me', {
        cache: 'no-store',
        headers: { ...buildApiHeaders(), 'x-user-token': tok },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && data.profile) {
        setSelfBadge(data.profile.badge || null);
        setSelfStaffRole(data.profile.staffRole || null);
        setSelfBio(data.profile.bio || '');
        setSelfDisplayName(data.profile.displayName || '');
        setSelfSecretMode(Boolean(data.profile.secretMode));
        setInvitesCount(typeof data.profile.invitesCount === 'number' ? data.profile.invitesCount : 0);
        if (typeof data.profile.shortCode === 'string') {
          saveShortCode(data.profile.shortCode);
          setUserShortCode(data.profile.shortCode);
        }
      }
    } catch {}
  }, []);

  const handleSelfProfileUpdated = useCallback(
    (payload: {
      badge?: UserBadge | null;
      staffRole?: StaffRole | null;
      bio?: string;
      displayName?: string;
      secretMode?: boolean;
      shortCode?: string;
      gender?: Gender | null;
      role?: ChatRole;
    }) => {
      if ('badge' in payload) setSelfBadge(payload.badge || null);
      if ('staffRole' in payload) setSelfStaffRole(payload.staffRole || null);
      if (typeof payload.bio === 'string') setSelfBio(payload.bio);
      if (typeof payload.displayName === 'string') setSelfDisplayName(payload.displayName);
      if (typeof payload.secretMode === 'boolean') setSelfSecretMode(payload.secretMode);
      if (typeof payload.shortCode === 'string' && payload.shortCode) {
        saveShortCode(payload.shortCode);
        setUserShortCode(payload.shortCode);
      }
      if ('gender' in payload) {
        const nextGender = payload.gender === 'boy' || payload.gender === 'girl' ? payload.gender : null;
        setUserGender(nextGender);
        saveStoredGender(nextGender);
      }
      if (payload.role === 'venter' || payload.role === 'listener' || payload.role === 'chat') {
        setSelectedRole(payload.role);
        saveStoredRole(payload.role);
      }
    },
    []
  );

  const handleMaintenanceFromWs = useCallback(
    (payload: { maintenanceMode: boolean; maintenanceMessage?: string; maintenanceEta?: string }) => {
      setGeoAccess((prev) =>
        prev
          ? {
              ...prev,
              maintenanceMode: payload.maintenanceMode,
              maintenanceMessage: payload.maintenanceMessage ?? prev.maintenanceMessage,
              maintenanceEta: payload.maintenanceEta ?? prev.maintenanceEta,
            }
          : prev
      );
    },
    []
  );

  const handleSelectGender = useCallback((gender: Gender) => {
    setUserGender(gender);
    saveStoredGender(gender);
  }, []);

  const handleStartChat = useCallback(() => {
    if (userGender) setView('chat');
  }, [userGender]);

  const handleToggleInterest = useCallback((id: string) => {
    setSelectedInterests((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      saveStoredInterests(next);
      return next;
    });
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setAdminOpen(true);
  }, []);

  const refreshAdsHttp = useCallback(async () => {
    try {
      const cloudAds = await fetchCloudAdsConfig(false).catch(() => null);
      if (cloudAds) {
        const now = Date.now();
        const activeAds = cloudAds.ads.filter(
          (a) =>
            a.enabled &&
            (!a.startsAt || now >= a.startsAt) &&
            (!a.endsAt || now <= a.endsAt)
        );
        setAdsData({
          masterEnabled: cloudAds.masterEnabled,
          rotateSeconds: cloudAds.rotateSeconds,
          ads: activeAds,
        });
        return;
      }
      const res = await fetch('/api/ads', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        setAdsData({
          masterEnabled: Boolean(data.masterEnabled),
          rotateSeconds: typeof data.rotateSeconds === 'number' ? data.rotateSeconds : 8,
          ads: Array.isArray(data.ads) ? data.ads : [],
        });
      }
    } catch {}
  }, []);

  const refreshCloudSettingsHttp = useCallback(async () => {
    try {
      const cloudSettings = await fetchCloudSiteSettings().catch(() => null);
      if (!cloudSettings) return;
      const ann = toPublicAnnouncement(cloudSettings);
      if (ann) setAnnouncement(ann);
      else setAnnouncement(null);
      setGeoAccess((prev) =>
        prev
          ? {
              ...prev,
              maintenanceMode: cloudSettings.maintenanceMode,
              maintenanceMessage: cloudSettings.maintenanceMessage || prev.maintenanceMessage,
              maintenanceEta: cloudSettings.maintenanceEta || prev.maintenanceEta,
            }
          : prev
      );
    } catch {}
  }, []);

  const refreshLaunchHttp = useCallback(async () => {
    try {
      const [cloudLaunch, cloudUpdates] = await Promise.all([
        fetchCloudLaunchConfig().catch(() => null),
        fetchCloudUpdates(false).catch(() => []),
      ]);
      if (cloudLaunch) {
        const isZeroAutoOpen = cloudLaunch.autoOpenOnZero && Date.now() >= cloudLaunch.targetAt;
        setLaunchConfig({
          ...cloudLaunch,
          enabled: cloudLaunch.enabled && !isZeroAutoOpen,
          waitlistCount: 0,
        });
      }
      if (cloudUpdates.length > 0) {
        setUpdatesCount(cloudUpdates.length);
      }
      const [lRes, uRes] = await Promise.all([
        fetch('/api/launch', { cache: 'no-store' }),
        fetch('/api/updates', { cache: 'no-store' }),
      ]);
      if (!cloudLaunch && lRes.ok) {
        const lData = await lRes.json();
        if (lData && lData.ok && lData.launch) setLaunchConfig(lData.launch);
      }
      if (cloudUpdates.length === 0 && uRes.ok) {
        const uData = await uRes.json();
        if (uData && uData.ok && Array.isArray(uData.updates)) {
          setUpdatesCount(uData.updates.length);
        }
      }
    } catch {}
  }, []);

  const handleCloseAdmin = useCallback(() => {
    setAdminOpen(false);
    setPreviewingLaunch(false);
    syncProfileHttp();
    refreshAdsHttp();
    refreshLaunchHttp();
    refreshCloudSettingsHttp();
    if (window.location.pathname === '/admin') {
      window.history.replaceState(null, '', '/');
    }
  }, [refreshAdsHttp, refreshCloudSettingsHttp, refreshLaunchHttp, syncProfileHttp]);

  const checkAccess = useCallback(async (isRetry = false, overrideToken?: string) => {
    if (isRetry) setRetryingGeo(true);
    else setLoadingGeo(true);
    setGeoError(null);

    const token = overrideToken ?? getExpatPass();
    const launchPass = getLaunchPass();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      headers['x-expat-pass'] = token;
      headers.Authorization = `Bearer ${token}`;
    }
    if (launchPass) {
      headers['x-launch-pass'] = launchPass;
    }

    try {
      const res = await fetch('/api/access-check', { cache: 'no-store', headers });
      if (!(res.headers.get('content-type') || '').includes('application/json')) {
        throw new Error('UNEXPECTED_NON_JSON');
      }
      const data: GeoAccess = await res.json();
      if (!data.allowed && token) {
        clearExpatPass();
      }
      if (data.launchUnlocked && data.launchAccess) {
        setLaunchAccess(data.launchAccess);
      } else {
        setLaunchAccess(null);
        if (launchPass) clearLaunchPass();
      }
      setGeoAccess(data);
      setAnnouncement(data.announcement || null);
      if (data.ads) setAdsData(data.ads);
      if (data.launch) setLaunchConfig(data.launch);
      if (typeof data.updatesCount === 'number') setUpdatesCount(data.updatesCount);
      setDailyQuestion(typeof data.dailyQuestion === 'string' ? data.dailyQuestion : '');
    } catch {
      setGeoError('تعذر الاتصال بخادم التحقق الجغرافي. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoadingGeo(false);
      setRetryingGeo(false);
    }
  }, []);

  useEffect(() => {
    const runBoot = async () => {
      // Auto-redeem personal early-access magic link (?access=FDFD-XXXX)
      if (!magicAccessTriedRef.current && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const accessCode = params.get('access')?.replace(/^#+/, '').trim().toUpperCase();
        if (accessCode && accessCode.length >= 2) {
          magicAccessTriedRef.current = true;
          try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            const existingPass = getLaunchPass();
            if (existingPass) headers['x-launch-pass'] = existingPass;
            const r = await fetch('/api/launch/redeem-code', {
              method: 'POST',
              headers,
              body: JSON.stringify({ code: accessCode }),
            });
            const d = await r.json();
            if (r.ok && d.ok && d.token) {
              saveLaunchPass(d.token);
              setLaunchAccess({
                code: d.code || accessCode,
                label: d.label || '',
                welcomeMessage: d.welcomeMessage || '',
              });
            }
          } catch {}
          params.delete('access');
          const nextSearch = params.toString();
          const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
          window.history.replaceState(null, '', nextUrl);
        }
      }
      await checkAccess(false);
      void refreshAdsHttp();
      void refreshCloudSettingsHttp();
    };
    void runBoot();
    void refreshLaunchHttp();
  }, [checkAccess, refreshAdsHttp, refreshCloudSettingsHttp, refreshLaunchHttp]);

  useEffect(() => {
    if (geoAccess?.allowed) {
      syncFriendsHttp(true).then(async () => {
        await syncProfileHttp();
        if (referralSentRef.current || typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const ref = params.get('ref')?.trim();
        if (!ref) return;
        referralSentRef.current = true;
        try {
          await fetch('/api/referral', {
            method: 'POST',
            headers: buildApiHeaders(),
            body: JSON.stringify({
              userUuid,
              userToken: getStoredUserToken(),
              ref,
            }),
          });
          params.delete('ref');
          const nextQs = params.toString();
          const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}${window.location.hash}`;
          window.history.replaceState(null, '', nextUrl);
        } catch {}
      });
    }
  }, [geoAccess?.allowed, syncFriendsHttp, syncProfileHttp, userUuid]);

  useEffect(() => {
    if (!geoAccess?.allowed || view !== 'landing') return;
    const intervalMs = friendsModalOpen ? 8_000 : friends.length > 0 ? 22_000 : 0;
    if (intervalMs <= 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFriendsHttp(true);
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [friends.length, friendsModalOpen, geoAccess?.allowed, syncFriendsHttp, view]);

  useEffect(() => {
    if (!geoAccess?.allowed || view !== 'landing' || !friendsModalOpen || !activeDmFriend) {
      return;
    }
    const targetId = activeDmFriend.userId;
    const poll = async () => {
      try {
        const res = await fetch('/api/friends/dm/history', {
          method: 'POST',
          cache: 'no-store',
          headers: buildApiHeaders(),
          body: JSON.stringify({
            userToken: getStoredUserToken(),
            friendUserId: targetId,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && activeDmFriendRef.current?.userId === targetId) {
          const serverMsgs: DmMessage[] = data.messages || [];
          saveCachedDmHistory(targetId, serverMsgs);
          setDmHistory(serverMsgs);
        }
      } catch {}
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, 3500);
    return () => window.clearInterval(id);
  }, [activeDmFriend, friendsModalOpen, geoAccess?.allowed, view]);

  useEffect(() => {
    const onPageHide = () => {
      if (!geoAccess?.allowed) return;
      const tok = getStoredUserToken();
      if (!tok) return;
      try {
        const payload = JSON.stringify({ userToken: tok });
        navigator.sendBeacon(
          '/api/friends/offline',
          new Blob([payload], { type: 'application/json' })
        );
      } catch {}
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [geoAccess?.allowed]);

  const handleExpatUnlocked = useCallback(
    (token: string, access?: GeoAccess) => {
      saveExpatPass(token);
      if (access && access.allowed) {
        setGeoAccess(access);
        setLoadingGeo(false);
        setRetryingGeo(false);
        setGeoError(null);
      } else {
        checkAccess(true, token);
      }
    },
    [checkAccess]
  );

  const handleOpenFriends = useCallback(() => {
    setFriendsModalOpen(true);
    setDmError(null);
    if (!wsSenderRef.current?.({ type: 'friend:sync' })) {
      syncFriendsHttp(true);
    }
  }, [syncFriendsHttp]);

  const handleRespondFriendRequest = useCallback(
    async (fromUserId: string, accept: boolean) => {
      const sentViaWs = wsSenderRef.current?.({
        type: 'friend:respond',
        fromUserId,
        accept,
      });
      setPendingRequests((prev) => prev.filter((r) => r.fromUserId !== fromUserId));
      if (!sentViaWs) {
        try {
          const res = await fetch('/api/friends/respond', {
            method: 'POST',
            cache: 'no-store',
            headers: buildApiHeaders(),
            body: JSON.stringify({
              userToken: getStoredUserToken(),
              fromUserId,
              accept,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          handleServerFriendsList(data.friends || [], data.pending || []);
        } catch {}
      }
    },
    [handleServerFriendsList]
  );

  const handleOpenDm = useCallback(async (friend: FriendItem) => {
    setActiveDmFriend(friend);
    const cached = getCachedDmHistory(friend.userId) as DmMessage[];
    setDmHistory(cached);
    setDmError(null);
    setUnreadFriendIds((prev) => prev.filter((id) => id !== friend.userId));
    wsSenderRef.current?.({ type: 'friend:dm_history', friendUserId: friend.userId });
    try {
      const res = await fetch('/api/friends/dm/history', {
        method: 'POST',
        cache: 'no-store',
        headers: buildApiHeaders(),
        body: JSON.stringify({
          userToken: getStoredUserToken(),
          friendUserId: friend.userId,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        const msgs: DmMessage[] = data.messages || [];
        saveCachedDmHistory(friend.userId, msgs);
        if (activeDmFriendRef.current?.userId === friend.userId) {
          setDmHistory(msgs);
        }
      }
    } catch {}
  }, []);

  const handleCloseDm = useCallback(() => {
    setActiveDmFriend(null);
    setDmHistory([]);
    setDmError(null);
  }, []);

  const handleSendDm = useCallback(async (friendUserId: string, text: string) => {
    setDmError(null);
    if (!wsSenderRef.current?.({ type: 'friend:dm_send', friendUserId, text })) {
      try {
        const res = await fetch('/api/friends/dm/send', {
          method: 'POST',
          cache: 'no-store',
          headers: buildApiHeaders(),
          body: JSON.stringify({
            userToken: getStoredUserToken(),
            friendUserId,
            text,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setDmError(typeof data.message === 'string' ? data.message : 'تعذر إرسال الرسالة.');
          return;
        }
        if (data.message && typeof data.message === 'object') {
          const msg: DmMessage = data.message;
          const cached = getCachedDmHistory(friendUserId) as DmMessage[];
          if (!cached.some((m) => m.id === msg.id)) {
            saveCachedDmHistory(friendUserId, [...cached, msg]);
          }
          setDmHistory((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      } catch {
        setDmError('تعذر الاتصال بالخادم لإرسال الرسالة.');
      }
    }
  }, []);

  const handleRenameFriend = useCallback((userId: string, nickname: string) => {
    setFriends((prev) => renameFriendInList(prev, userId, nickname));
  }, []);

  const handleDmError = useCallback((err: string) => {
    setDmError(err);
  }, []);

  const handleExitHome = useCallback(() => {
    setView('landing');
    syncFriendsHttp(true).then(() => syncProfileHttp());
    checkAccess(true);
  }, [checkAccess, syncFriendsHttp, syncProfileHttp]);

  const handleGeoBlockedFromWs = useCallback((geo: GeoAccess) => {
    clearExpatPass();
    setView('landing');
    setGeoAccess(geo);
  }, []);

  const onlineFriendsCount = friends.filter((f) => f.online).length;

  let mainContent: React.ReactNode;
  if (loadingGeo) {
    mainContent = (
      <div className="min-h-screen bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] flex flex-col items-center justify-center px-6">
        <div className="space-y-4 text-center">
          <div className="w-7 h-7 mx-auto rounded-full border-2 border-[#dde3ee] dark:border-[#1f293d] border-t-[#3b4cca] dark:border-t-[#818cf8] animate-spin" />
          <p className="text-sm text-[#64748b] dark:text-[#9aa7c2]">جاري فحص الاتصال بدرع الحماية...</p>
        </div>
      </div>
    );
  } else if (geoError || !geoAccess) {
    mainContent = (
      <div className="min-h-screen bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] flex flex-col items-center justify-center px-6">
        <div className="max-w-md text-center space-y-4">
          <p className="text-base font-bold">تعذر إتمام الفحص</p>
          <p className="text-sm text-[#64748b] dark:text-[#9aa7c2]">
            {geoError || 'حدث خطأ غير متوقع أثناء التحقق من اتصالك.'}
          </p>
          <button
            type="button"
            onClick={() => checkAccess(true)}
            disabled={retryingGeo}
            className="px-5 py-2.5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white dark:text-[#0b0f19] text-sm font-bold transition-colors cursor-pointer"
          >
            {retryingGeo ? 'جاري المحاولة...' : 'إعادة المحاولة'}
          </button>
        </div>
      </div>
    );
  } else if (!geoAccess.allowed) {
    mainContent = (
      <GeoBlockedScreen
        geo={geoAccess}
        onRetry={() => checkAccess(true)}
        retrying={retryingGeo}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onExpatUnlocked={handleExpatUnlocked}
        onSecretAdminTrigger={handleOpenAdmin}
      />
    );
  } else if (
    geoAccess.maintenanceMode &&
    !adminOpen &&
    selfStaffRole !== 'owner' &&
    selfStaffRole !== 'admin'
  ) {
    mainContent = (
      <MaintenanceScreen
        message={geoAccess.maintenanceMessage}
        eta={geoAccess.maintenanceEta}
        retrying={retryingGeo}
        theme={theme}
        onRetry={() => checkAccess(true)}
        onToggleTheme={handleToggleTheme}
        onSecretAdminTrigger={handleOpenAdmin}
      />
    );
  } else if (
    launchConfig?.enabled &&
    !launchAccess &&
    !adminOpen &&
    selfStaffRole !== 'owner' &&
    selfStaffRole !== 'admin'
  ) {
    mainContent = (
      <LaunchScreen
        config={launchConfig}
        theme={theme}
        userShortCode={userShortCode}
        onToggleTheme={handleToggleTheme}
        onSecretAdminTrigger={handleOpenAdmin}
        onOpenUpdates={() => setUpdatesOpen(true)}
        onAccessUnlocked={(session) => {
          setLaunchAccess(session);
          setDismissedVipBanner(false);
          void checkAccess(true);
        }}
        onEnterPreviewDone={() => checkAccess(true)}
      />
    );
  } else if (view === 'chat') {
    mainContent = (
      <ChatRoom
        initialOnlineCount={geoAccess.onlineCount}
        selectedRole={selectedRole}
        selectedInterests={selectedInterests}
        userGender={userGender}
        userUuid={userUuid}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        pendingRequestsCount={pendingRequests.length}
        unreadFriendsCount={unreadFriendIds.length}
        wsSenderRef={wsSenderRef}
        onOpenFriends={handleOpenFriends}
        onRespondFriendRequest={handleRespondFriendRequest}
        onServerFriendsList={handleServerFriendsList}
        onServerFriendConnected={handleServerFriendConnected}
        onServerFriendPresence={handleServerFriendPresence}
        onServerDmHistory={handleServerDmHistory}
        onServerDmMessage={handleServerDmMessage}
        onServerDmError={handleDmError}
        onSelfProfileUpdated={handleSelfProfileUpdated}
        onAnnouncement={(ann) => setAnnouncement(ann)}
        adsData={adsData}
        onAdsUpdated={(nextAds) => setAdsData(nextAds)}
        onLaunchUpdated={(nextLaunch) => setLaunchConfig(nextLaunch)}
        onUpdatesCount={(count) => setUpdatesCount(count)}
        onMaintenance={handleMaintenanceFromWs}
        onExitHome={handleExitHome}
        onGeoBlocked={handleGeoBlockedFromWs}
      />
    );
  } else {
    mainContent = (
      <LandingPage
        onlineCount={geoAccess.onlineCount}
        activeRooms={geoAccess.activeRooms || 0}
        ventWallEnabled={geoAccess.ventWallEnabled !== false}
        maintenanceMode={Boolean(geoAccess.maintenanceMode)}
        userUuid={userUuid}
        selectedRole={selectedRole}
        selectedInterests={selectedInterests}
        userShortCode={userShortCode}
        selfBadge={selfBadge}
        selfStaffRole={selfStaffRole}
        selfBio={selfBio}
        selfDisplayName={selfDisplayName}
        selfSecretMode={selfSecretMode}
        invitesCount={invitesCount}
        dailyQuestion={dailyQuestion}
        adsData={adsData}
        secretNameBanMinutes={geoAccess.secretNameBanMinutes || 15}
        friendsCount={friends.length}
        onlineFriendsCount={onlineFriendsCount}
        pendingRequestsCount={pendingRequests.length + unreadFriendIds.length}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSelectRole={handleSelectRole}
        onToggleInterest={handleToggleInterest}
        onBioUpdated={(bio) => setSelfBio(bio)}
        onProfileSettingsUpdated={(settings) => {
          if (typeof settings.displayName === 'string') setSelfDisplayName(settings.displayName);
          if (typeof settings.secretMode === 'boolean') setSelfSecretMode(settings.secretMode);
        }}
        onStartChat={handleStartChat}
        onOpenFriends={handleOpenFriends}
        onSecretAdminTrigger={handleOpenAdmin}
        updatesCount={updatesCount}
        onOpenUpdates={() => setUpdatesOpen(true)}
      />
    );
  }

  const showAnnouncement = Boolean(
    geoAccess?.allowed &&
      announcement?.text &&
      announcement.updatedAt !== dismissedAnnouncementAt
  );

  const showVipLaunchBanner = Boolean(
    launchConfig?.enabled && launchAccess && !dismissedVipBanner && !adminOpen
  );

  return (
    <>
      {showVipLaunchBanner && launchAccess && (
        <div
          role="status"
          className="relative z-40 bg-gradient-to-l from-emerald-700 via-emerald-600 to-teal-600 text-white px-4 py-2 text-xs sm:text-sm font-bold flex flex-wrap items-center justify-center gap-2 shadow-xs"
        >
          <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="text-center leading-snug">
            {launchAccess.welcomeMessage || 'تم تفعيل دخولك المبكر بنجاح!'}
            {launchAccess.label ? ` — أهلاً ${launchAccess.label}` : ''}
          </span>
          <span className="px-2 py-0.5 rounded bg-black/20 font-mono text-[11px]" dir="ltr">
            {launchAccess.code}
          </span>
          <button
            type="button"
            onClick={() => {
              clearLaunchPass();
              setLaunchAccess(null);
            }}
            className="underline text-[11px] opacity-90 hover:opacity-100 cursor-pointer"
          >
            خروج
          </button>
          <button
            type="button"
            onClick={() => setDismissedVipBanner(true)}
            aria-label="إغلاق الشريط"
            className="absolute left-3 p-1 rounded-lg hover:bg-black/15 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {showAnnouncement && announcement && (
        <div
          role="status"
          className="relative z-40 bg-gradient-to-l from-amber-600 via-amber-500 to-yellow-500 text-slate-950 px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs"
        >
          <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="text-center leading-snug">{announcement.text}</span>
          {announcement.authorShortCode && (
            <span className="hidden sm:inline text-[11px] font-mono opacity-80" dir="ltr">
              — #{announcement.authorShortCode}
            </span>
          )}
          <button
            type="button"
            onClick={() => setDismissedAnnouncementAt(announcement.updatedAt)}
            aria-label="إغلاق الإعلان"
            className="absolute left-3 p-1 rounded-lg hover:bg-black/10 transition-colors cursor-pointer touch-manipulation"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {mainContent}
      {geoAccess?.allowed && (
        <FriendsModal
          isOpen={friendsModalOpen}
          friends={friends}
          pendingRequests={pendingRequests}
          blockedUsers={blockedUsers}
          activeDmFriend={activeDmFriend}
          dmHistory={dmHistory}
          currentUserId={userUuid}
          unreadFriendIds={unreadFriendIds}
          dmError={dmError}
          onClose={() => {
            setFriendsModalOpen(false);
            setActiveDmFriend(null);
            setDmError(null);
          }}
          onOpenDm={handleOpenDm}
          onCloseDm={handleCloseDm}
          onSendDm={handleSendDm}
          onRespondRequest={handleRespondFriendRequest}
          onRenameFriend={handleRenameFriend}
          onFriendsUpdated={handleServerFriendsList}
        />
      )}
      {!userGender &&
        geoAccess?.allowed &&
        !(geoAccess.maintenanceMode && selfStaffRole !== 'owner' && selfStaffRole !== 'admin') &&
        !(launchConfig?.enabled && !launchAccess && selfStaffRole !== 'owner' && selfStaffRole !== 'admin') && (
          <GenderModal onSelectGender={handleSelectGender} />
        )}
      {adminOpen && (
        <AdminModal
          onClose={handleCloseAdmin}
          currentUserId={userUuid}
          onPreviewLaunch={async () => {
            await refreshLaunchHttp();
            setPreviewingLaunch(true);
          }}
          onSelfBadgeUpdated={(badge, staffRole) => {
            setSelfBadge(badge);
            setSelfStaffRole(staffRole);
          }}
        />
      )}
      {previewingLaunch && launchConfig && (
        <div className="fixed inset-0 z-[90] overflow-y-auto">
          <LaunchScreen
            config={launchConfig}
            isPreview
            theme={theme}
            userShortCode={userShortCode}
            onToggleTheme={handleToggleTheme}
            onOpenUpdates={() => setUpdatesOpen(true)}
            onEnterPreviewDone={() => setPreviewingLaunch(false)}
          />
        </div>
      )}
      {updatesOpen && <UpdatesModal onClose={() => setUpdatesOpen(false)} />}
    </>
  );
}
