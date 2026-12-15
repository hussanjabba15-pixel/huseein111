import { useCallback, useEffect, useRef, useState } from 'react';
import AdminModal from './components/AdminModal';
import ChatRoom from './components/ChatRoom';
import FriendsModal from './components/FriendsModal';
import GenderModal from './components/GenderModal';
import GeoBlockedScreen from './components/GeoBlockedScreen';
import LandingPage from './components/LandingPage';
import {
  buildApiHeaders,
  clearExpatPass,
  getExpatPass,
  getInitialTheme,
  getOrCreateUserUuid,
  getStoredFriends,
  getStoredGender,
  getStoredInterests,
  getStoredShortCode,
  getStoredUserToken,
  mergeFriendsLists,
  renameFriendInList,
  saveExpatPass,
  saveShortCode,
  saveStoredFriends,
  saveStoredInterests,
  saveTheme,
  saveUserToken,
  upsertFriend,
} from './lib/storage';
import type {
  DmMessage,
  FriendItem,
  Gender,
  GeoAccess,
  PendingFriendRequest,
  ThemeMode,
} from './types';

export default function App() {
  const [loadingGeo, setLoadingGeo] = useState(true);
  const [retryingGeo, setRetryingGeo] = useState(false);
  const [geoAccess, setGeoAccess] = useState<GeoAccess | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [view, setView] = useState<'landing' | 'chat'>('landing');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(() =>
    typeof window !== 'undefined' ? getStoredInterests() : []
  );
  const [userGender, setUserGender] = useState<Gender | null>(() => getStoredGender());
  const [adminOpen, setAdminOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/admin'
  );

  const [userUuid] = useState<string>(() => getOrCreateUserUuid());
  const [userShortCode, setUserShortCode] = useState<string | null>(() => getStoredShortCode());
  const [friends, setFriends] = useState<FriendItem[]>(() => getStoredFriends());
  const [pendingRequests, setPendingRequests] = useState<PendingFriendRequest[]>([]);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [activeDmFriend, setActiveDmFriend] = useState<FriendItem | null>(null);
  const [dmHistory, setDmHistory] = useState<DmMessage[]>([]);
  const [dmError, setDmError] = useState<string | null>(null);
  const [unreadFriendIds, setUnreadFriendIds] = useState<string[]>([]);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  const wsSenderRef = useRef<((payload: unknown) => boolean) | null>(null);
  const activeDmFriendRef = useRef<FriendItem | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    activeDmFriendRef.current = activeDmFriend;
  }, [activeDmFriend]);

  const handleServerFriendsList = useCallback(
    (serverFriends: FriendItem[], serverPending: PendingFriendRequest[]) => {
      setFriends((prev) => {
        const merged = mergeFriendsLists(
          prev.length > 0 ? prev : getStoredFriends(),
          serverFriends || []
        );
        saveStoredFriends(merged);
        return merged;
      });
      setPendingRequests(serverPending || []);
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
    if (activeDmFriendRef.current?.userId === friendUserId) {
      setDmHistory(messages || []);
    }
  }, []);

  const handleServerDmMessage = useCallback(
    (friendUserId: string, message: DmMessage, notifyUnread: boolean) => {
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
        const localFriends = getStoredFriends();
        const res = await fetch('/api/friends/sync', {
          method: 'POST',
          cache: 'no-store',
          headers: buildApiHeaders(),
          body: JSON.stringify({
            userUuid,
            userToken: getStoredUserToken(),
            gender: userGender,
            friends: localFriends,
            touchPresence,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.ok) return;
        if (typeof data.userToken === 'string') saveUserToken(data.userToken);
        if (typeof data.shortCode === 'string') {
          saveShortCode(data.shortCode);
          setUserShortCode(data.shortCode);
        }
        handleServerFriendsList(data.friends || [], data.pending || []);
      } catch {}
    },
    [handleServerFriendsList, userGender, userUuid]
  );

  const handleSelectGender = useCallback((gender: Gender) => {
    setUserGender(gender);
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

  const handleCloseAdmin = useCallback(() => {
    setAdminOpen(false);
    if (window.location.pathname === '/admin') {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  const checkAccess = useCallback(async (isRetry = false, overrideToken?: string) => {
    if (isRetry) setRetryingGeo(true);
    else setLoadingGeo(true);
    setGeoError(null);

    const token = overrideToken ?? getExpatPass();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      headers['x-expat-pass'] = token;
      headers.Authorization = `Bearer ${token}`;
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
      setGeoAccess(data);
    } catch {
      setGeoError('تعذر الاتصال بخادم التحقق الجغرافي. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoadingGeo(false);
      setRetryingGeo(false);
    }
  }, []);

  useEffect(() => {
    checkAccess(false);
  }, [checkAccess]);

  useEffect(() => {
    if (geoAccess?.allowed) {
      syncFriendsHttp(true);
    }
  }, [geoAccess?.allowed, syncFriendsHttp]);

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
            userUuid,
            userToken: getStoredUserToken(),
            friendUserId: targetId,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && activeDmFriendRef.current?.userId === targetId) {
          setDmHistory(data.messages || []);
        }
      } catch {}
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, 3500);
    return () => window.clearInterval(id);
  }, [activeDmFriend, friendsModalOpen, geoAccess?.allowed, userUuid, view]);

  useEffect(() => {
    const onPageHide = () => {
      if (!geoAccess?.allowed) return;
      try {
        const payload = JSON.stringify({
          userUuid,
          userToken: getStoredUserToken(),
        });
        navigator.sendBeacon(
          '/api/friends/offline',
          new Blob([payload], { type: 'application/json' })
        );
      } catch {}
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [geoAccess?.allowed, userUuid]);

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
    if (!wsSenderRef.current?.({ type: 'friend:sync', friends: getStoredFriends() })) {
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
              userUuid,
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
    [handleServerFriendsList, userUuid]
  );

  const handleOpenDm = useCallback(
    async (friend: FriendItem) => {
      setActiveDmFriend(friend);
      setDmHistory([]);
      setDmError(null);
      setUnreadFriendIds((prev) => prev.filter((id) => id !== friend.userId));
      if (!wsSenderRef.current?.({ type: 'friend:dm_history', friendUserId: friend.userId })) {
        try {
          const res = await fetch('/api/friends/dm/history', {
            method: 'POST',
            cache: 'no-store',
            headers: buildApiHeaders(),
            body: JSON.stringify({
              userUuid,
              userToken: getStoredUserToken(),
              friendUserId: friend.userId,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          if (data.ok && activeDmFriendRef.current?.userId === friend.userId) {
            setDmHistory(data.messages || []);
          }
        } catch {}
      }
    },
    [userUuid]
  );

  const handleCloseDm = useCallback(() => {
    setActiveDmFriend(null);
    setDmHistory([]);
    setDmError(null);
  }, []);

  const handleSendDm = useCallback(
    async (friendUserId: string, text: string) => {
      setDmError(null);
      if (!wsSenderRef.current?.({ type: 'friend:dm_send', friendUserId, text })) {
        try {
          const res = await fetch('/api/friends/dm/send', {
            method: 'POST',
            cache: 'no-store',
            headers: buildApiHeaders(),
            body: JSON.stringify({
              userUuid,
              userToken: getStoredUserToken(),
              friendUserId,
              text,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            setDmError(
              typeof data.message === 'string' ? data.message : 'تعذر إرسال الرسالة.'
            );
            return;
          }
          if (data.message && typeof data.message === 'object') {
            const msg: DmMessage = data.message;
            setDmHistory((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        } catch {
          setDmError('تعذر الاتصال بالخادم لإرسال الرسالة.');
        }
      }
    },
    [userUuid]
  );

  const handleRenameFriend = useCallback((userId: string, nickname: string) => {
    setFriends((prev) => renameFriendInList(prev, userId, nickname));
  }, []);

  const handleDmError = useCallback((err: string) => {
    setDmError(err);
  }, []);

  const handleExitHome = useCallback(() => {
    setView('landing');
    syncFriendsHttp(true);
  }, [syncFriendsHttp]);

  const handleGeoBlockedFromWs = useCallback((geo: GeoAccess) => {
    clearExpatPass();
    setView('landing');
    setGeoAccess(geo);
  }, []);

  const onlineFriendsCount = friends.filter((f) => f.online).length;

  let mainContent: React.ReactNode;
  if (loadingGeo) {
    mainContent = (
      <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] flex flex-col items-center justify-center px-6">
        <div className="space-y-4 text-center">
          <div className="w-7 h-7 mx-auto rounded-full border-2 border-[#dfe6e3] dark:border-[#223238] border-t-[#0d746b] dark:border-t-[#2dd4bf] animate-spin" />
          <p className="text-sm text-[#526562] dark:text-[#94aba7]">
            جاري التحقق من الموقع الجغرافي...
          </p>
        </div>
      </div>
    );
  } else if (geoError || !geoAccess) {
    mainContent = (
      <div className="min-h-screen bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] flex flex-col items-center justify-center px-6">
        <div className="max-w-md text-center space-y-4">
          <p className="text-base font-bold text-[#0f1f1d] dark:text-[#eef4f2]">تعذر إتمام الفحص</p>
          <p className="text-sm text-[#526562] dark:text-[#94aba7]">
            {geoError || 'حدث خطأ غير متوقع أثناء التحقق من اتصالك.'}
          </p>
          <button
            type="button"
            onClick={() => checkAccess(true)}
            disabled={retryingGeo}
            className="px-5 py-2.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-sm font-bold transition-colors cursor-pointer"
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
  } else if (view === 'chat') {
    mainContent = (
      <ChatRoom
        initialOnlineCount={geoAccess.onlineCount}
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
        onExitHome={handleExitHome}
        onGeoBlocked={handleGeoBlockedFromWs}
      />
    );
  } else {
    mainContent = (
      <LandingPage
        onlineCount={geoAccess.onlineCount}
        selectedInterests={selectedInterests}
        userShortCode={userShortCode}
        friendsCount={friends.length}
        onlineFriendsCount={onlineFriendsCount}
        pendingRequestsCount={pendingRequests.length + unreadFriendIds.length}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onToggleInterest={handleToggleInterest}
        onStartChat={handleStartChat}
        onOpenFriends={handleOpenFriends}
        onSecretAdminTrigger={handleOpenAdmin}
      />
    );
  }

  return (
    <>
      {mainContent}
      {geoAccess?.allowed && (
        <FriendsModal
          isOpen={friendsModalOpen}
          friends={friends}
          pendingRequests={pendingRequests}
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
        />
      )}
      {!userGender && geoAccess?.allowed && <GenderModal onSelectGender={handleSelectGender} />}
      {adminOpen && <AdminModal onClose={handleCloseAdmin} />}
    </>
  );
}
