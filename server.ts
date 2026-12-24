import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import { checkRequestGeo, extractClientIp, maskIp } from './server/geo.js';
import {
  INTEREST_MAP,
  ROLE_LABELS,
  pickRandomIcebreaker,
  type ChatRole,
} from './server/icebreakers.js';
import { checkMessageModeration, checkNameQuestionViolation } from './server/moderation.js';
import {
  MessageFloodGuard,
  SlidingWindowLimiter,
  apiSecurityHeadersMiddleware,
  hashIpAddress,
  isAllowedOrigin,
  sanitizePlainText,
  securityHeadersMiddleware,
  strictOriginMiddleware,
} from './server/security.js';
import {
  analyzeHarmony,
  generateSmartSpark,
  generateVentReflection,
  getAiProviderStatus,
} from './server/ai.js';
import { getEmailStatus, isValidEmail, sendEmail } from './server/email.js';
import {
  addBlockedIpHash,
  addCustomBannedWord,
  addLaunchWaitlistEntry,
  addPendingFriendRequest,
  appendDmMessage,
  areFriends,
  banUserByAdmin,
  blockUserForUser,
  changeAdminPassword,
  claimOwnerAccount,
  clearLaunchWaitlist,
  createAd,
  createCustomInvite,
  createLaunchAccessCode,
  createReportRecord,
  createUpdateItem,
  createVentPost,
  deleteAd,
  deleteInvite,
  deleteLaunchAccessCode,
  deleteLaunchWaitlistEntry,
  deleteUpdateItem,
  deleteVentPost,
  duplicateAd,
  editUpdateItem,
  findUserByShortCode,
  generateBatchInvites,
  generateInvite,
  getActiveTempBan,
  getAdminStatus,
  getAdsConfig,
  getAnnouncement,
  getDmHistory,
  getFriendsSnapshot,
  getLaunchConfig,
  getModerationPolicy,
  getOrCreateUser,
  getOwnerTagline,
  getOwnerUserId,
  getPublicAds,
  getPublicLaunchConfig,
  getSecurityConfig,
  getSecurityOverview,
  getStoreSecret,
  getUser,
  grantAdminToUser,
  isBlockedBetween,
  isIpHashBlocked,
  isValidUserId,
  listAllUsers,
  listBannedUsers,
  listDelegatedAdmins,
  listInvites,
  listKnownFriendCodeUsers,
  listLaunchAccessCodes,
  listLaunchWaitlist,
  listPublicVents,
  listReports,
  listTempBannedUsers,
  listUpdates,
  logSecurityEvent,
  lookupWaitlistCodeByEmail,
  normalizeFriendCodeStr,
  normalizeUserBadge,
  parseAdminToken,
  purgeNonOwnerUsers,
  recordAdClick,
  recordAdImpression,
  recordGratitudeStamp,
  recordModerationStrike,
  recordReferral,
  recordUserReport,
  redeemInvite,
  redeemLaunchAccessCode,
  removeBlockedIpHash,
  removeCustomBannedWord,
  removeFriend,
  resetAdStats,
  resetDatabase,
  resetUserByAdmin,
  respondFriendRequest,
  reviewReport,
  revokeAdminFromUser,
  setAnnouncement,
  setOwnerTagline,
  setUserBadge,
  setUserBio,
  setUserProfileSettings,
  setUserRole,
  setUserShortCode,
  setUserTempBan,
  setupAdminPassword,
  signAdminToken,
  signUserToken,
  toggleHeartVent,
  togglePinFriend,
  touchUser,
  transferOwnerAccount,
  unbanAllUsers,
  unbanUser,
  unblockUserForUser,
  sanitizeAdUrl,
  updateAd,
  updateAdsSettings,
  updateDelegatedAdmin,
  updateInviteCode,
  updateLaunchAccessCode,
  updateLaunchConfig,
  updateSecurityConfig,
  updateUserByAdmin,
  updateWaitlistWelcomeEmailStatus,
  upsertLaunchCodesFromCloud,
  verifyExpatToken,
  verifyLaunchPassToken,
  verifyStaffLogin,
  verifyUserToken,
  OWNER_PERMISSIONS,
  type AdminPermissions,
  type AdminTokenPayload,
  type Gender,
  type ReportTranscriptEntry,
  type SecurityConfig,
} from './server/store.js';

dotenv.config();

type GameType = 'xo' | 'rps';
type RpsChoice = 'rock' | 'paper' | 'scissors';
type XoCell = 'X' | 'O' | null;

const ALLOWED_REACTIONS = new Set(['❤️', '👍', '🫂', '😂', '🤝']);
const ALLOWED_ROLES = new Set<ChatRole>(['venter', 'listener', 'chat']);

interface XoGameInternal {
  type: 'xo';
  symbols: Record<string, 'X' | 'O'>;
  turn: 'X' | 'O';
  board: XoCell[];
  winner: 'X' | 'O' | 'draw' | null;
  winningLine: number[] | null;
  scores: Record<string, number>;
}

interface RpsGameInternal {
  type: 'rps';
  round: number;
  picks: Record<string, RpsChoice | null>;
  winnerClientId: string | 'draw' | null;
  scores: Record<string, number>;
}

interface RoomState {
  id: string;
  clients: [string, string];
  matchedAt: number;
  lastIcebreakerText?: string;
  topicCooldownUntil: number;
  pendingInvite: { game: GameType; fromClientId: string } | null;
  game: XoGameInternal | RpsGameInternal | null;
  friendEligibilityTimer: NodeJS.Timeout | null;
  friendEligible: boolean;
  friendRequestFrom: string | null;
  transcript: ReportTranscriptEntry[];
  gratitudeGivenBy: string[];
  reactionsCount?: number;
}

const DAILY_QUESTIONS = [
  'شنو أكثر موقف صغير صارلك هالأسبوع وغيّر مزاجك للأحسن؟',
  'لو كدرت تمحي ذكرى وحدة أو تحفظها للأبد، شنو تختار؟',
  'شنو الشغلة اللي ما تگولها للناس بس تتمنى أحد يسمعها منك؟',
  'آخر مرة ضحكت بيها من كل گلبك، شجان السبب؟',
  'شنو النصيحة اللي چنت تتمنى تسمعها قبل سنتين؟',
  'شلون تفرّغ ضغطك لما يضيق خلكك بنهاية اليوم؟',
  'إذا لكيت شخص يفهمك بدون ما تحجي، شنو أول سالفة تحجيله؟',
];

function getDailyQuestion(): string {
  try {
    const dayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad' }).format(new Date());
    let hash = 0;
    for (let i = 0; i < dayStr.length; i++) hash = (hash * 31 + dayStr.charCodeAt(i)) >>> 0;
    return DAILY_QUESTIONS[hash % DAILY_QUESTIONS.length];
  } catch {
    return DAILY_QUESTIONS[0];
  }
}

const WARM_WORDS_RE =
  /شكر|يعطيك|الله|تستاهل|لطيف|مرتاح|فاهمني|حلو|رائع|صادق|حبيبي|خوش|ونسه|ضحك|ابتسم|تطمن|يسعد|عاش|معك|وياك|اسمعك|حقك|طبيعي|ان\s*شاء\s*الله|❤️|🫂|😊|😂|👍|🤝/;

function computeLiveHarmony(room: RoomState, a?: ClientSession, b?: ClientSession) {
  const count = room.transcript.length;
  const userAId = a?.userId || '';
  const userBId = b?.userId || '';
  let aCount = 0;
  let bCount = 0;
  let aChars = 0;
  let bChars = 0;
  let warmHits = 0;
  let questionHits = 0;
  for (const m of room.transcript) {
    if (m.senderUserId === userAId) {
      aCount++;
      aChars += m.text.length;
    } else if (m.senderUserId === userBId) {
      bCount++;
      bChars += m.text.length;
    }
    if (WARM_WORDS_RE.test(m.text)) warmHits++;
    if (m.text.includes('؟') || m.text.includes('?')) questionHits++;
  }

  const sharedInterests =
    a && b ? a.interests.filter((i) => b.interests.includes(i)).length : 0;
  const complementary =
    a && b
      ? (a.role === 'venter' && b.role === 'listener') ||
        (a.role === 'listener' && b.role === 'venter')
      : false;

  const baseIntel = 54 + (complementary ? 14 : 0) + Math.min(18, sharedInterests * 9);
  const intellectual = Math.max(
    30,
    Math.min(99, Math.round(baseIntel + Math.min(14, questionHits * 4 + count * 0.6)))
  );

  const reactionsBonus = Math.min(16, (room.reactionsCount || 0) * 4);
  const gratitudeBonus = Math.min(14, room.gratitudeGivenBy.length * 7);
  const warmth = Math.max(
    32,
    Math.min(99, Math.round(52 + Math.min(20, warmHits * 5) + reactionsBonus + gratitudeBonus))
  );

  let balance = 60;
  if (count >= 2) {
    const ratio = Math.min(aCount, bCount) / Math.max(1, Math.max(aCount, bCount));
    balance = Math.round(45 + ratio * 52);
  }
  balance = Math.max(30, Math.min(99, balance));

  let listening = 56;
  if (count >= 2) {
    const avgA = aCount > 0 ? aChars / aCount : 0;
    const avgB = bCount > 0 ? bChars / bCount : 0;
    const avg = (avgA + avgB) / 2;
    listening = Math.round(50 + Math.min(30, avg * 0.6) + (complementary ? 12 : 0) + Math.min(7, count * 0.5));
  }
  listening = Math.max(35, Math.min(99, listening));

  const score = Math.max(
    28,
    Math.min(98, Math.round(intellectual * 0.25 + warmth * 0.3 + balance * 0.22 + listening * 0.23))
  );

  let label = 'بداية تعارف';
  if (score >= 88) label = 'تناغم استثنائي';
  else if (score >= 76) label = 'كيمياء عالية';
  else if (score >= 62) label = 'انسجام جميل';

  return {
    score,
    label,
    messageCount: count,
    breakdown: { intellectual, warmth, balance, listening },
  };
}

interface ClientSession {
  clientId: string;
  reconnectToken: string;
  userId: string;
  userToken: string;
  shortCode: string;
  gender: Gender | null;
  role: ChatRole;
  interests: string[];
  ipHash: string;
  ipMasked: string;
  ws: WebSocket | null;
  phase: 'idle' | 'searching' | 'chatting' | 'ended';
  roomId: string | null;
  lastPartnerUserId: string | null;
  skipTimestamps: number[];
  cooldownUntil: number;
  queuedAt: number;
  disconnectTimer: NodeJS.Timeout | null;
}

const PORT = Number(process.env.PORT || 3000);
const FRIEND_ELIGIBILITY_MS = 5 * 60 * 1000;
const RECONNECT_GRACE_MS = 20 * 1000;
const PRESENCE_TTL_MS = 35 * 1000;
const MAX_WS_CONNECTIONS_PER_IP = 8;

const sessions = new Map<string, ClientSession>();
const userToClients = new Map<string, Set<string>>();
const rooms = new Map<string, RoomState>();
const waitingQueue: string[] = [];
const httpOnlinePresence = new Map<string, number>();

// Security rate limiters
const apiGeneralLimiter = new SlidingWindowLimiter(90, 60_000, 30_000);
const adminLoginLimiter = new SlidingWindowLimiter(5, 5 * 60_000, 10 * 60_000);
const expatRedeemLimiter = new SlidingWindowLimiter(6, 5 * 60_000, 10 * 60_000);
const ventPostLimiter = new SlidingWindowLimiter(3, 10 * 60_000, 60_000);
const friendCodeLimiter = new SlidingWindowLimiter(8, 10 * 60_000, 120_000);
const aiLimiter = new SlidingWindowLimiter(12, 5 * 60_000, 60_000);
const wsUpgradeLimiter = new SlidingWindowLimiter(25, 60_000, 60_000);
const reportLimiter = new SlidingWindowLimiter(5, 10 * 60_000, 120_000);
const dmSendLimiter = new SlidingWindowLimiter(25, 60_000, 30_000);
const reactionLimiter = new SlidingWindowLimiter(30, 60_000, 30_000);
const adTrackLimiter = new SlidingWindowLimiter(45, 60_000, 30_000);
const waitlistLimiter = new SlidingWindowLimiter(5, 10 * 60_000, 60_000);
const floodGuard = new MessageFloodGuard(6, 4000);

// Periodic limiter garbage collection
setInterval(() => {
  apiGeneralLimiter.cleanup();
  adminLoginLimiter.cleanup();
  expatRedeemLimiter.cleanup();
  ventPostLimiter.cleanup();
  friendCodeLimiter.cleanup();
  aiLimiter.cleanup();
  wsUpgradeLimiter.cleanup();
  reportLimiter.cleanup();
  dmSendLimiter.cleanup();
  reactionLimiter.cleanup();
  adTrackLimiter.cleanup();
  waitlistLimiter.cleanup();
}, 60_000);

function getIpIdentity(req: http.IncomingMessage): { ip: string; ipHash: string; ipMasked: string } {
  const ip = extractClientIp(req);
  const ipHash = hashIpAddress(ip, getStoreSecret());
  const ipMasked = maskIp(ip);
  return { ip, ipHash, ipMasked };
}

function isUserOnline(userId: string): boolean {
  const clientSet = userToClients.get(userId);
  if (clientSet) {
    for (const cid of clientSet) {
      const sess = sessions.get(cid);
      if (sess?.ws && sess.ws.readyState === WebSocket.OPEN) {
        return true;
      }
    }
  }
  const expires = httpOnlinePresence.get(userId);
  return Boolean(expires && expires > Date.now());
}

function getOnlineCount(): number {
  const activeUsers = new Set<string>();
  for (const sess of sessions.values()) {
    if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      activeUsers.add(sess.userId);
    }
  }
  const now = Date.now();
  for (const [uid, exp] of httpOnlinePresence.entries()) {
    if (exp > now) activeUsers.add(uid);
    else httpOnlinePresence.delete(uid);
  }
  return activeUsers.size;
}

function countWsByIpHash(ipHash: string): number {
  let count = 0;
  for (const sess of sessions.values()) {
    if (sess.ipHash === ipHash && sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      count += 1;
    }
  }
  return count;
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore socket send errors
  }
}

function sendToClient(clientId: string, payload: unknown): void {
  const sess = sessions.get(clientId);
  if (sess?.ws) sendJson(sess.ws, payload);
}

function sendToUser(userId: string, payload: unknown): void {
  const clientSet = userToClients.get(userId);
  if (!clientSet) return;
  for (const cid of clientSet) {
    sendToClient(cid, payload);
  }
}

function broadcastOnlineCount(): void {
  const count = getOnlineCount();
  const activeRooms = rooms.size;
  const payload = { type: 'stats:online', count, activeRooms };
  for (const sess of sessions.values()) {
    if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      sendJson(sess.ws, payload);
    }
  }
}

function broadcastPresenceToFriends(userId: string, online: boolean): void {
  const stored = getUser(userId);
  if (!stored) return;
  for (const fid of stored.friendIds) {
    sendToUser(fid, {
      type: 'friend:presence',
      friendUserId: userId,
      online,
    });
  }
}

function getPartnerClientId(room: RoomState, myClientId: string): string {
  return room.clients[0] === myClientId ? room.clients[1] : room.clients[0];
}

function personalizeGameState(room: RoomState, viewerClientId: string): unknown {
  const g = room.game;
  if (!g) return null;
  const partnerId = getPartnerClientId(room, viewerClientId);

  if (g.type === 'xo') {
    return {
      type: 'xo',
      mySymbol: g.symbols[viewerClientId],
      turn: g.turn,
      board: g.board,
      winner: g.winner,
      winningLine: g.winningLine,
      scores: {
        self: g.scores[viewerClientId] || 0,
        stranger: g.scores[partnerId] || 0,
      },
    };
  }

  const myPick = g.picks[viewerClientId] ?? null;
  const partnerPick = g.picks[partnerId] ?? null;
  const bothPicked = Boolean(myPick && partnerPick);

  let winner: 'self' | 'stranger' | 'draw' | null = null;
  if (bothPicked) {
    if (g.winnerClientId === 'draw') winner = 'draw';
    else if (g.winnerClientId === viewerClientId) winner = 'self';
    else if (g.winnerClientId === partnerId) winner = 'stranger';
  }

  return {
    type: 'rps',
    round: g.round,
    myPick,
    strangerPick: bothPicked ? partnerPick : null,
    strangerPicked: Boolean(partnerPick),
    winner,
    scores: {
      self: g.scores[viewerClientId] || 0,
      stranger: g.scores[partnerId] || 0,
    },
  };
}

function broadcastGameState(room: RoomState): void {
  for (const cid of room.clients) {
    sendToClient(cid, {
      type: 'game:state',
      game: personalizeGameState(room, cid),
    });
  }
}

const XO_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateXoBoard(board: XoCell[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] | null } {
  for (const line of XO_WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

function evaluateRps(a: RpsChoice, b: RpsChoice): 'a' | 'b' | 'draw' {
  if (a === b) return 'draw';
  if (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  ) {
    return 'a';
  }
  return 'b';
}

function removeFromQueue(clientId: string): void {
  const idx = waitingQueue.indexOf(clientId);
  if (idx !== -1) waitingQueue.splice(idx, 1);
}

function cleanupRoom(roomId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.friendEligibilityTimer) {
    clearTimeout(room.friendEligibilityTimer);
    room.friendEligibilityTimer = null;
  }
  rooms.delete(roomId);
}

function endChatForClient(
  clientId: string,
  reason: 'skip' | 'report' | 'bye' | 'disconnect',
  reportPayload?: { reason: string; details: string }
): void {
  const sess = sessions.get(clientId);
  if (!sess) return;

  removeFromQueue(clientId);

  if (!sess.roomId) {
    if (reason === 'skip') sess.phase = 'idle';
    return;
  }

  const room = rooms.get(sess.roomId);
  if (!room) {
    sess.roomId = null;
    sess.phase = 'ended';
    return;
  }

  const partnerId = getPartnerClientId(room, clientId);
  const partner = sessions.get(partnerId);
  const roomTranscript = [...room.transcript];

  cleanupRoom(room.id);

  sess.roomId = null;
  sess.phase = 'ended';

  if (partner) {
    partner.roomId = null;
    partner.phase = 'ended';
    sendToClient(partnerId, { type: 'chat:partner_left' });
  }

  if (reason === 'report') {
    sendToClient(clientId, { type: 'chat:ended', reason: 'reported' });
    if (partner) {
      createReportRecord({
        reporterUserId: sess.userId,
        reporterShortCode: sess.shortCode,
        reportedUserId: partner.userId,
        reportedShortCode: partner.shortCode,
        reportedGender: partner.gender,
        reason: sanitizePlainText(reportPayload?.reason, 120) || 'سلوك غير لائق',
        details: sanitizePlainText(reportPayload?.details, 400),
        transcript: roomTranscript,
      });
      const banRes = recordUserReport(partner.userId);
      if (banRes.banned) {
        partner.phase = 'ended';
        sendToClient(partnerId, {
          type: 'session:banned',
          message: 'تم حظر حسابك بسبب تعدد البلاغات من المستخدمين.',
          banReason: banRes.banReason,
          shortCode: partner.shortCode,
        });
      }
    }
  } else if (reason === 'skip') {
    sendToClient(clientId, { type: 'chat:ended' });
  }

  broadcastOnlineCount();
}

function enforceActiveBanOnUser(userId: string, banReason: string | null): void {
  const clientSet = userToClients.get(userId);
  if (!clientSet) return;
  const user = getUser(userId);
  for (const cid of [...clientSet]) {
    const sess = sessions.get(cid);
    if (!sess) continue;
    endChatForClient(cid, 'bye');
    sess.phase = 'ended';
    sendToClient(cid, {
      type: 'session:banned',
      message: 'تم حظر حسابك من قبل الإدارة بعد مراجعة البلاغات.',
      banReason: banReason || 'مخالفة قواعد المجتمع',
      shortCode: user?.shortCode || sess.shortCode,
    });
  }
}

function enforceBlockedIpHash(ipHash: string): void {
  for (const sess of [...sessions.values()]) {
    if (sess.ipHash === ipHash) {
      endChatForClient(sess.clientId, 'bye');
      sendToClient(sess.clientId, {
        type: 'session:banned',
        message: 'تم حظر هذه الشبكة بواسطة درع الحماية.',
        banReason: 'عنوان الشبكة محظور إدارياً',
        shortCode: sess.shortCode,
      });
      try {
        sess.ws?.close(1008, 'IP blocked');
      } catch {
        // ignore
      }
    }
  }
}

function pairClients(
  a: ClientSession,
  b: ClientSession,
  sharedInterestId: string | null,
  roleBanner: string | null
): void {
  removeFromQueue(a.clientId);
  removeFromQueue(b.clientId);

  const roomId = `r_${crypto.randomBytes(8).toString('hex')}`;
  const room: RoomState = {
    id: roomId,
    clients: [a.clientId, b.clientId],
    matchedAt: Date.now(),
    topicCooldownUntil: 0,
    pendingInvite: null,
    game: null,
    friendEligibilityTimer: null,
    friendEligible: false,
    friendRequestFrom: null,
    transcript: [],
    gratitudeGivenBy: [],
  };

  room.friendEligibilityTimer = setTimeout(() => {
    const activeRoom = rooms.get(roomId);
    if (!activeRoom) return;
    activeRoom.friendEligible = true;
    sendToClient(activeRoom.clients[0], { type: 'friend:eligible' });
    sendToClient(activeRoom.clients[1], { type: 'friend:eligible' });
  }, FRIEND_ELIGIBILITY_MS);

  rooms.set(roomId, room);

  a.roomId = roomId;
  b.roomId = roomId;
  a.phase = 'chatting';
  b.phase = 'chatting';
  a.lastPartnerUserId = b.userId;
  b.lastPartnerUserId = a.userId;

  const secCfg = getSecurityConfig();
  const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);
  const skipUnlockAt = room.matchedAt + minSkipSec * 1000;

  const userA = getUser(a.userId);
  const userB = getUser(b.userId);

  const interestBanner = sharedInterestId ? INTEREST_MAP.get(sharedInterestId)?.matchBanner || null : null;
  const matchReason = roleBanner && interestBanner
    ? `${roleBanner} · ${interestBanner}`
    : roleBanner || interestBanner;

  const ownerTagline = getOwnerTagline();
  const aIsSecret = Boolean(userA?.secretMode);
  const bIsSecret = Boolean(userB?.secretMode);

  sendToClient(a.clientId, {
    type: 'match:found',
    partnerGender: b.gender,
    partnerRole: b.role,
    partnerShortCode: b.shortCode,
    partnerBadge: userB?.badge || null,
    partnerStaffRole: userB?.staffRole || null,
    partnerBio: userB?.bio || '',
    partnerDisplayName: bIsSecret ? '' : userB?.displayName || '',
    partnerSecretMode: bIsSecret,
    partnerOwnerTagline: userB?.staffRole === 'owner' ? ownerTagline : '',
    partnerTrustScore: userB?.reputation ?? 100,
    partnerGratitudeCount: userB?.gratitudeCount || 0,
    skipUnlockAt,
    minChatSecondsBeforeSkip: minSkipSec,
    matchReason,
    liveHarmony: computeLiveHarmony(room, a, b),
  });
  sendToClient(b.clientId, {
    type: 'match:found',
    partnerGender: a.gender,
    partnerRole: a.role,
    partnerShortCode: a.shortCode,
    partnerBadge: userA?.badge || null,
    partnerStaffRole: userA?.staffRole || null,
    partnerBio: userA?.bio || '',
    partnerDisplayName: aIsSecret ? '' : userA?.displayName || '',
    partnerSecretMode: aIsSecret,
    partnerOwnerTagline: userA?.staffRole === 'owner' ? ownerTagline : '',
    partnerTrustScore: userA?.reputation ?? 100,
    partnerGratitudeCount: userA?.gratitudeCount || 0,
    skipUnlockAt,
    minChatSecondsBeforeSkip: minSkipSec,
    matchReason,
    liveHarmony: computeLiveHarmony(room, a, b),
  });
  broadcastOnlineCount();
}

function tryMatchmaking(): void {
  if (waitingQueue.length < 2) return;

  for (let i = waitingQueue.length - 1; i >= 0; i--) {
    const sess = sessions.get(waitingQueue[i]);
    if (!sess || sess.phase !== 'searching' || !sess.ws || sess.ws.readyState !== WebSocket.OPEN) {
      waitingQueue.splice(i, 1);
    }
  }
  if (waitingQueue.length < 2) return;

  const isFreshPair = (a: ClientSession, b: ClientSession, allowRepeat: boolean) => {
    if (a.userId === b.userId) return false;
    if (isBlockedBetween(a.userId, b.userId)) return false;
    if (!allowRepeat && a.lastPartnerUserId === b.userId && b.lastPartnerUserId === a.userId) {
      return false;
    }
    return true;
  };

  // Pass 1: Ideal complementary venting pairing (venter <-> listener) with optional shared mood
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || !isFreshPair(a, b, false)) continue;
      const complementary =
        (a.role === 'venter' && b.role === 'listener') ||
        (a.role === 'listener' && b.role === 'venter');
      if (complementary) {
        const shared = a.interests.find((int) => b.interests.includes(int)) || null;
        pairClients(a, b, shared, 'مطابقة فضفضة: متحدث ومستمع');
        tryMatchmaking();
        return;
      }
    }
  }

  // Pass 2: Shared mood/topic
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || !isFreshPair(a, b, false)) continue;
      const shared = a.interests.find((int) => b.interests.includes(int));
      if (shared) {
        pairClients(a, b, shared, null);
        tryMatchmaking();
        return;
      }
    }
  }

  // Pass 3: Fallback after 2.5s (or either empty interests); allow repeat only after 6s
  const now = Date.now();
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b) continue;
      const waitedMs = now - Math.min(a.queuedAt, b.queuedAt);
      if (!isFreshPair(a, b, waitedMs >= 6000)) continue;
      const eitherEmpty = a.interests.length === 0 || b.interests.length === 0;
      if (eitherEmpty || waitedMs >= 2500) {
        pairClients(a, b, null, null);
        tryMatchmaking();
        return;
      }
    }
  }
}

setInterval(() => {
  if (waitingQueue.length >= 2) {
    tryMatchmaking();
  }
}, 1000);

function extractExpatHeader(req: http.IncomingMessage): string | null {
  const h = req.headers['x-expat-pass'];
  if (typeof h === 'string' && h.trim()) return h.trim();
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

function extractLaunchPassHeader(req: http.IncomingMessage): string | null {
  const h = req.headers['x-launch-pass'];
  if (typeof h === 'string' && h.trim()) return h.trim();
  return null;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '64kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // Strict same-origin, anti-cache headers, and general API rate limit
  app.use('/api', apiSecurityHeadersMiddleware, strictOriginMiddleware, (req, res, next) => {
    const { ipHash } = getIpIdentity(req);
    const check = apiGeneralLimiter.check(ipHash);
    if (!check.allowed) {
      res.status(429).json({
        ok: false,
        message: 'عدد الطلبات مرتفع جداً. يرجى الانتظار قليلاً والمحاولة مجدداً.',
      });
      return;
    }
    next();
  });

  // --- Geo, IP Block & Expat Gate ---
  app.get('/api/access-check', async (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const secCfg = getSecurityConfig();

    if (isIpHashBlocked(ipHash)) {
      res.json({
        allowed: false,
        countryCode: 'BLOCKED',
        countryName: 'شبكة محظورة',
        city: '',
        ipMasked,
        isProxy: false,
        isHosting: false,
        reason: 'IP_BLOCKED',
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        maintenanceMode: secCfg.maintenanceMode,
        ventWallEnabled: secCfg.ventWallEnabled,
      });
      return;
    }

    const expatHeader = extractExpatHeader(req);
    const hasExpat = verifyExpatToken(expatHeader);
    const geo = await checkRequestGeo(req, hasExpat, {
      iraqOnlyEnabled: secCfg.iraqOnlyEnabled,
      blockVpn: secCfg.blockVpn,
    });

    if (geo.reason === 'VPN_BLOCKED') {
      logSecurityEvent({
        type: 'VPN_BLOCKED',
        severity: 'warn',
        summary: `حجب اتصال VPN/Proxy من ${geo.countryCode}`,
        ipMasked,
      });
    }

    const launchPassToken = extractLaunchPassHeader(req);
    const launchAccess = verifyLaunchPassToken(launchPassToken);

    res.json({
      ...geo,
      onlineCount: getOnlineCount(),
      activeRooms: rooms.size,
      maintenanceMode: secCfg.maintenanceMode,
      maintenanceMessage: secCfg.maintenanceMessage,
      maintenanceEta: secCfg.maintenanceEta,
      ventWallEnabled: secCfg.ventWallEnabled,
      minChatSecondsBeforeSkip: secCfg.minChatSecondsBeforeSkip,
      secretNameBanMinutes: secCfg.secretNameBanMinutes ?? 15,
      announcement: getAnnouncement(),
      dailyQuestion: getDailyQuestion(),
      ads: getPublicAds(),
      launch: getPublicLaunchConfig(),
      launchUnlocked: Boolean(launchAccess),
      launchAccess,
      updatesCount: listUpdates(false).length,
    });
  });

  app.get('/api/launch', (_req, res) => {
    res.json({ ok: true, launch: getPublicLaunchConfig() });
  });

  app.post('/api/launch/waitlist', async (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wl:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: 'محاولات كثيرة مؤقتاً. جرّب بعد قليل.' });
      return;
    }
    const cfg = getLaunchConfig();
    if (!cfg.waitlistEnabled) {
      res.status(403).json({ ok: false, message: 'قائمة الانتظار مغلقة حالياً.' });
      return;
    }
    const contact = sanitizePlainText(req.body?.contact, 120).toLowerCase();
    const note = sanitizePlainText(req.body?.note, 160);
    const friendCode = normalizeFriendCodeStr(req.body?.friendCode || '');
    const referredByCode = sanitizePlainText(req.body?.referredByCode, 32).replace(/^#+/, '').toUpperCase();
    const rawOrigin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const baseUrl = (rawOrigin && sanitizeAdUrl(rawOrigin)) || (process.env.APP_URL || '').trim();
    if (!isValidEmail(contact)) {
      res.status(400).json({
        ok: false,
        message: 'يرجى إدخال بريد إلكتروني صحيح (مثل: name@gmail.com) لنتمكن من مراسلتك لحظة الافتتاح.',
      });
      return;
    }
    const result = addLaunchWaitlistEntry(contact, note, friendCode, referredByCode);
    if (!result.ok || !result.entry) {
      res.status(400).json(result);
      return;
    }
    const personalCode = result.entry.code || result.linkedCode?.code || '';
    const savedFriendCode = result.entry.friendCode || result.linkedCode?.friendCode || '';
    const position = result.entry.position || listLaunchWaitlist().length;
    const isAlreadyExisting = Boolean(result.message);
    let emailSent = false;
    let emailError = '';
    if (!isAlreadyExisting && cfg.welcomeEmailEnabled !== false && getEmailStatus().configured) {
      const targetStr = (() => {
        try {
          return new Intl.DateTimeFormat('ar-IQ', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date(cfg.targetAt));
        } catch {
          return '';
        }
      })();
      const refShareCode = savedFriendCode || personalCode;
      const shareUrl =
        baseUrl && refShareCode && cfg.codesSystemEnabled !== false
          ? `${baseUrl.replace(/\/+$/, '')}/?ref=${encodeURIComponent(refShareCode)}`
          : undefined;
      const bodyTemplate =
        (cfg.welcomeEmailBody || '').trim() ||
        'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.';
      const sent = await sendEmail({
        to: contact,
        subject:
          (cfg.welcomeEmailSubject || '').trim() ||
          `تم تسجيلك في فضفض!${personalCode && cfg.codesSystemEnabled !== false ? ` — كودك: ${personalCode}` : ''}`,
        title: note ? `أهلاً ${note}، تم تسجيلك في فضفض!` : 'تم تسجيلك بنجاح في فضفض!',
        bodyLines: [
          ...bodyTemplate.split('\n').map((l) => l.trim()).filter(Boolean),
          `رقمك في الدور: #${position}`,
          cfg.codesSystemEnabled !== false && personalCode
            ? `كود التذكرة والدخول الخاص بك: ${personalCode}`
            : '',
          cfg.codesSystemEnabled !== false && savedFriendCode
            ? `كودك الشخصي للصداقة في فضفض: #${savedFriendCode}`
            : '',
          targetStr ? `الموعد المحدد للافتتاح: ${targetStr}.` : '',
        ].filter(Boolean),
        ctaText: shareUrl ? 'شارك رابطك مع أصدقائك' : cfg.ctaText || undefined,
        ctaUrl: shareUrl || cfg.ctaUrl || undefined,
      });
      emailSent = sent.ok;
      if (!sent.ok && sent.error) emailError = sent.error;
      updateWaitlistWelcomeEmailStatus(result.entry.id, emailSent, emailError || undefined);
    } else if (!isAlreadyExisting && cfg.welcomeEmailEnabled !== false && !getEmailStatus().configured) {
      updateWaitlistWelcomeEmailStatus(result.entry.id, false, 'خدمة Resend غير مفعّلة بعد');
    }
    res.json({
      ok: true,
      waitlistCount: listLaunchWaitlist().length,
      emailSent,
      alreadyRegistered: isAlreadyExisting,
      ...(result.message ? { message: result.message } : {}),
      code: personalCode,
      ...(savedFriendCode ? { friendCode: savedFriendCode } : {}),
      position,
      unlocked: Boolean(result.linkedCode?.enabled),
      ...(emailError ? { emailError } : {}),
    });
  });

  app.post('/api/launch/lookup-code', (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wlk:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: 'محاولات كثيرة مؤقتاً. انتظر قليلاً.' });
      return;
    }
    const email = sanitizePlainText(req.body?.email, 120).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, message: 'أدخل بريداً إلكترونياً صالحاً للبحث عن كودك.' });
      return;
    }
    const found = lookupWaitlistCodeByEmail(email);
    if (!found.found) {
      res.status(404).json({ ok: false, message: 'لم نجد كوداً مسجلاً لهذا البريد. سجّل في القائمة أولاً.' });
      return;
    }
    res.json({ ok: true, ...found });
  });

  app.post('/api/launch/redeem-code', (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wlr:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: 'محاولات كثيرة مؤقتاً. حاول بعد قليل.' });
      return;
    }
    const cfg = getLaunchConfig();
    if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) {
      res.status(403).json({ ok: false, message: 'نظام الأكواد والدخول المبكر متوقف حالياً.' });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.code, 32);
    const existingPass = extractLaunchPassHeader(req);
    const result = redeemLaunchAccessCode(rawCode, existingPass);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/updates', (_req, res) => {
    res.json({ ok: true, updates: listUpdates(false) });
  });

  app.get('/api/ads', (_req, res) => {
    res.json({ ok: true, ...getPublicAds() });
  });

  app.post('/api/ads/:id/click', (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!adTrackLimiter.check(`c:${ipKey}`).allowed) {
      res.status(429).json({ ok: false });
      return;
    }
    const ok = recordAdClick(String(req.params.id || '').slice(0, 64));
    res.json({ ok });
  });

  app.post('/api/ads/:id/impression', (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!adTrackLimiter.check(`i:${ipKey}`).allowed) {
      res.status(429).json({ ok: false });
      return;
    }
    const ok = recordAdImpression(String(req.params.id || '').slice(0, 64));
    res.json({ ok });
  });

  app.post('/api/expat/redeem', async (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const rl = expatRedeemLimiter.check(ipHash);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        message: 'محاولات كثيرة جداً لإدخال الكود. يرجى الانتظار عدة دقائق.',
      });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.code, 40);
    if (!rawCode) {
      res.status(400).json({ ok: false, message: 'يرجى إدخال كود الدعوة.' });
      return;
    }
    const token = redeemInvite(rawCode, ipMasked);
    if (!token) {
      res.status(400).json({ ok: false, message: 'كود الدعوة غير صحيح أو تم استخدامه مسبقاً.' });
      return;
    }
    expatRedeemLimiter.reset(ipHash);
    res.json({
      ok: true,
      expatPassToken: token,
      access: {
        allowed: true,
        countryCode: 'IQ',
        countryName: 'تصريح مغترب',
        city: '',
        ipMasked,
        isProxy: false,
        isHosting: false,
        reason: 'EXPAT_PASS',
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
      },
    });
  });

  // --- Friends & DMs Auth Helper ---
  function resolveAuthUser(
    body: Record<string, unknown>,
    requireSignedToken: boolean
  ): { userId: string; userToken: string } | null {
    const tokenUid = verifyUserToken(body?.userToken);
    if (tokenUid) {
      return { userId: tokenUid, userToken: String(body.userToken) };
    }
    if (requireSignedToken) return null;
    const rawUuid = typeof body?.userUuid === 'string' ? body.userUuid.trim() : '';
    if (isValidUserId(rawUuid)) {
      // Only allow unsigned bootstrap if the user does not already exist in the store
      // (prevents impersonating an existing userId without their signed token)
      const existing = getUser(rawUuid);
      if (existing) {
        return null;
      }
      return { userId: rawUuid, userToken: signUserToken(rawUuid) };
    }
    return null;
  }

  // --- Anonymous Vent Wall (حائط الفضفضة) ---
  app.get('/api/vents', (req, res) => {
    const tokenParam = typeof req.headers['x-user-token'] === 'string' ? req.headers['x-user-token'] : '';
    const viewerUid = verifyUserToken(tokenParam);
    const secCfg = getSecurityConfig();
    res.json({
      ok: true,
      enabled: secCfg.ventWallEnabled,
      vents: listPublicVents(viewerUid),
      onlineCount: getOnlineCount(),
      activeRooms: rooms.size,
    });
  });

  app.post('/api/vents', (req, res) => {
    const secCfg = getSecurityConfig();
    if (!secCfg.ventWallEnabled) {
      res.status(403).json({ ok: false, message: 'حائط الفضفضة متوقف مؤقتاً.' });
      return;
    }
    const { ipHash, ipMasked } = getIpIdentity(req);
    if (isIpHashBlocked(ipHash)) {
      res.status(403).json({ ok: false, message: 'غير مسموح بالنشر من هذه الشبكة.' });
      return;
    }
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'يرجى تحديث الصفحة لتأكيد جلستك قبل النشر.' });
      return;
    }
    const stored = getOrCreateUser(auth.userId);
    if (stored.banned) {
      res.status(403).json({ ok: false, message: 'حسابك محظور من النشر.' });
      return;
    }
    const rl = ventPostLimiter.check(`${ipHash}:${auth.userId}`);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        message: 'يمكنك نشر 3 فضفضات كل 10 دقائق فقط. خذ نفساً عميقاً وحاول لاحقاً.',
      });
      return;
    }

    const text = sanitizePlainText(req.body?.text, 260);
    const rawMood = sanitizePlainText(req.body?.mood, 32);
    const mood = rawMood || 'فضفضة مفتوحة';
    if (text.length < 4) {
      res.status(400).json({ ok: false, message: 'اكتب فضفضتك بكلمات واضحة (4 أحرف على الأقل).' });
      return;
    }

    const mod = checkMessageModeration(text, getModerationPolicy());
    if (!mod.allowed) {
      if (!mod.supportNotice) {
        logSecurityEvent({
          type: 'MODERATION_BLOCK',
          severity: mod.severity === 'high' ? 'high' : 'warn',
          summary: `حجب منشور فضفضة (${mod.category}) من #${stored.shortCode}`,
          actorShortCode: stored.shortCode,
          ipMasked,
        });
      }
      res.status(400).json({
        ok: false,
        message: mod.reason || 'تم حجب المنشور لمخالفته قواعد الحماية.',
        supportNotice: Boolean(mod.supportNotice),
      });
      return;
    }

    const post = createVentPost({
      authorUserId: stored.userId,
      authorShortCode: stored.shortCode,
      mood,
      text,
    });
    res.json({
      ok: true,
      userToken: auth.userToken,
      vent: {
        id: post.id,
        authorShortCode: post.authorShortCode,
        mood: post.mood,
        text: post.text,
        hearts: post.hearts,
        heartedByMe: false,
        createdAt: post.createdAt,
      },
    });
  });

  app.post('/api/vents/:id/heart', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    if (!reactionLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: 'عدد التفاعلات مرتفع. انتظر لحظات.' });
      return;
    }
    const ventId = sanitizePlainText(req.params.id, 60);
    const updated = toggleHeartVent(ventId, auth.userId);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'المنشور غير موجود.' });
      return;
    }
    res.json({ ok: true, vent: updated, userToken: auth.userToken });
  });

  // --- Profile Bio & Short-Code Friend Requests ---
  app.get('/api/profile/me', (req, res) => {
    const tokenParam = typeof req.headers['x-user-token'] === 'string' ? req.headers['x-user-token'] : '';
    const uid = verifyUserToken(tokenParam);
    if (!uid) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    const u = getOrCreateUser(uid);
    res.json({
      ok: true,
      profile: {
        userId: u.userId,
        shortCode: u.shortCode,
        staffRole: u.staffRole || null,
        badge: u.badge || null,
        bio: u.bio || '',
        displayName: u.displayName || '',
        secretMode: Boolean(u.secretMode),
        trustScore: u.reputation,
        gratitudeCount: u.gratitudeCount || 0,
        invitesCount: u.invitesCount || 0,
      },
    });
  });

  app.post('/api/profile/bio', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    const rawBio = sanitizePlainText(req.body?.bio, 90);
    if (rawBio) {
      const mod = checkMessageModeration(rawBio, getModerationPolicy());
      if (!mod.allowed) {
        res.status(400).json({ ok: false, message: mod.reason || 'الحالة اليومية تحتوي كلمات مخالفة.' });
        return;
      }
    }
    const saved = setUserBio(auth.userId, rawBio);
    res.json({ ok: true, bio: saved });
  });

  app.post('/api/profile/settings', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    const patch: { displayName?: string; secretMode?: boolean } = {};
    if (typeof req.body?.displayName === 'string') {
      const cleanName = sanitizePlainText(req.body.displayName, 22);
      if (cleanName) {
        const mod = checkMessageModeration(cleanName, getModerationPolicy());
        if (!mod.allowed) {
          res.status(400).json({ ok: false, message: 'الاسم المختار يحتوي كلمات غير مسموح بها.' });
          return;
        }
      }
      patch.displayName = cleanName;
    }
    if (typeof req.body?.secretMode === 'boolean') {
      patch.secretMode = req.body.secretMode;
    }
    const updated = setUserProfileSettings(auth.userId, patch);
    sendToUser(auth.userId, {
      type: 'profile:updated',
      displayName: updated.displayName,
      secretMode: updated.secretMode,
    });
    res.json({ ok: true, ...updated });
  });

  app.post('/api/referral', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false });
      return;
    }
    const refCode = sanitizePlainText(req.body?.ref, 12).replace(/^#/, '');
    const credited = recordReferral(refCode, auth.userId);
    res.json({ ok: true, credited });
  });

  app.post('/api/friends/request-by-code', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'يرجى تحديث الصفحة لتأكيد جلستك.' });
      return;
    }
    const rl = friendCodeLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: 'أرسلت طلبات صداقة كثيرة مؤخراً. حاول بعد دقائق.' });
      return;
    }
    const sender = getOrCreateUser(auth.userId);
    if (sender.banned) {
      res.status(403).json({ ok: false, message: 'حسابك محظور من إرسال الطلبات.' });
      return;
    }
    if (getActiveTempBan(sender.userId).active) {
      res.status(403).json({ ok: false, message: 'حسابك تحت حظر مؤقت حالياً.' });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.shortCode, 12);
    const target = findUserByShortCode(rawCode);
    if (!target) {
      res.status(404).json({ ok: false, message: 'لم نعثر على مستخدم بهذا المعرف (#XXXX).' });
      return;
    }
    if (target.userId === sender.userId) {
      res.status(400).json({ ok: false, message: 'لا يمكنك إضافة نفسك!' });
      return;
    }
    if (target.banned) {
      res.status(400).json({ ok: false, message: 'لا يمكن إرسال طلب لهذا الحساب.' });
      return;
    }
    if (areFriends(sender.userId, target.userId)) {
      res.json({ ok: true, alreadyFriends: true, message: 'أنتما أصدقاء بالفعل!' });
      return;
    }
    addPendingFriendRequest(target.userId, sender.userId, sender.gender);
    sendToUser(target.userId, {
      type: 'friend:request_received',
      fromUserId: sender.userId,
      fromShortCode: sender.shortCode,
      fromGender: sender.gender,
      fromBadge: sender.badge || null,
      fromStaffRole: sender.staffRole || null,
      fromBio: sender.bio || '',
    });
    sendToUser(target.userId, {
      type: 'friend:list',
      ...getFriendsSnapshot(target.userId, isUserOnline),
    });
    res.json({
      ok: true,
      message: `تم إرسال طلب صداقة إلى #${target.shortCode}.`,
      targetShortCode: target.shortCode,
    });
  });

  // --- AI Harmony Engine (Gemini server-side) ---
  app.post('/api/ai/harmony', async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'يرجى تحديث الصفحة لتأكيد جلستك.' });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: 'تم بلوغ الحد المؤقت لتحليلات التناغم. انتظر دقيقة.' });
      return;
    }
    const selfUser = getOrCreateUser(auth.userId);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    const clientInterests = Array.isArray(req.body?.interests)
      ? req.body.interests.map((x: unknown) => sanitizePlainText(x, 30)).filter(Boolean).slice(0, 6)
      : [];

    let partnerUser = friendUserId && isValidUserId(friendUserId) && areFriends(auth.userId, friendUserId)
      ? getUser(friendUserId)
      : undefined;
    let activeRoom: RoomState | undefined;
    let partnerSess: ClientSession | undefined;

    if (!partnerUser) {
      // Try finding active chat room for caller
      const cset = userToClients.get(auth.userId);
      if (cset) {
        for (const cid of cset) {
          const s = sessions.get(cid);
          if (s?.roomId) {
            const rm = rooms.get(s.roomId);
            if (rm) {
              activeRoom = rm;
              const pid = getPartnerClientId(rm, cid);
              partnerSess = sessions.get(pid);
              if (partnerSess) partnerUser = getUser(partnerSess.userId);
              break;
            }
          }
        }
      }
    }

    if (!partnerUser) {
      res.status(404).json({ ok: false, message: 'لا يوجد شريك محادثة أو صديق محدد للتحليل.' });
      return;
    }

    const recentSnippet = activeRoom
      ? activeRoom.transcript.slice(-10).map((t) => `${t.senderUserId === auth.userId ? 'أ' : 'ب'}: ${t.text}`)
      : getDmHistory(auth.userId, partnerUser.userId)
          .slice(-10)
          .map((m) => `${m.senderId === auth.userId ? 'أ' : 'ب'}: ${m.text}`);

    try {
      const result = await analyzeHarmony({
        personA: {
          role: ROLE_LABELS[selfUser.role || 'chat'] || 'سوالف عامة',
          moods: clientInterests,
          bio: selfUser.bio,
          trustScore: selfUser.reputation,
        },
        personB: {
          role: ROLE_LABELS[partnerSess?.role || partnerUser.role || 'chat'] || 'سوالف عامة',
          moods: partnerSess?.interests || [],
          bio: partnerUser.bio,
          trustScore: partnerUser.reputation,
        },
        recentSnippet,
        contextLabel: activeRoom ? 'جلسة فضفضة مباشرة الآن' : 'صداقة مستمرة في فضفض',
      });

      if (activeRoom && req.body?.share === true) {
        sendToClient(activeRoom.clients[0], { type: 'ai:harmony_result', result, sharedBy: selfUser.shortCode });
        sendToClient(activeRoom.clients[1], { type: 'ai:harmony_result', result, sharedBy: selfUser.shortCode });
      }
      res.json({ ok: true, harmony: result, userToken: auth.userToken });
    } catch (err) {
      const e = err as { status?: number; message?: string };
      res.status(e.status || 502).json({ ok: false, message: e.message || 'تعذر تحليل التناغم.' });
    }
  });

  app.post('/api/ai/spark', async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: 'حاول مرة أخرى بعد دقيقة.' });
      return;
    }
    const category = sanitizePlainText(req.body?.category, 32) || 'عميق وهادئ';
    const moods = Array.isArray(req.body?.moods)
      ? req.body.moods.map((m: unknown) => sanitizePlainText(m, 30)).filter(Boolean).slice(0, 5)
      : [];

    let recentSnippet: string[] = [];
    const cset = userToClients.get(auth.userId);
    if (cset) {
      for (const cid of cset) {
        const s = sessions.get(cid);
        if (s?.roomId) {
          const rm = rooms.get(s.roomId);
          if (rm) {
            recentSnippet = rm.transcript.slice(-6).map((t) => t.text);
            break;
          }
        }
      }
    }

    try {
      const spark = await generateSmartSpark({ category, moods, recentSnippet });
      res.json({ ok: true, spark, userToken: auth.userToken });
    } catch (err) {
      const e = err as { status?: number; message?: string };
      res.status(e.status || 502).json({ ok: false, message: e.message || 'تعذر توليد السؤال.' });
    }
  });

  app.post('/api/ai/reflect', async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة.' });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: 'انتظر دقيقة قبل طلب انعكاس جديد.' });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 500);
    if (text.length < 8) {
      res.status(400).json({ ok: false, message: 'اكتب بضع كلمات على الأقل لتلقي الانعكاس الهادئ.' });
      return;
    }
    try {
      const result = await generateVentReflection(text);
      res.json({ ok: true, result, userToken: auth.userToken });
    } catch (err) {
      const e = err as { status?: number; message?: string };
      res.status(e.status || 502).json({ ok: false, message: e.message || 'تعذر توليد الرد.' });
    }
  });

  // --- Admin Panel API ---
  app.get('/api/admin/status', (_req, res) => {
    res.json(getAdminStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const lock = adminLoginLimiter.isBlocked(ipHash);
    if (lock.blocked) {
      res.status(429).json({ ok: false, message: 'تم تعليق المحاولات مؤقتاً لأسباب أمنية.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ ok: false, message: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' });
      return;
    }
    if (getAdminStatus().configured) {
      res.status(409).json({ ok: false, message: 'كلمة مرور المدير معرّفة مسبقاً.' });
      return;
    }
    setupAdminPassword(password);
    logSecurityEvent({
      type: 'CONFIG_UPDATED',
      severity: 'info',
      summary: 'تم إعداد كلمة مرور راعي الموقع الأولية',
      ipMasked,
    });
    res.json({
      ok: true,
      token: signAdminToken({ staffRole: 'owner', label: 'راعي الموقع' }),
      staff: { staffRole: 'owner', userId: null, shortCode: null, label: 'راعي الموقع' },
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const lock = adminLoginLimiter.isBlocked(ipHash);
    if (lock.blocked) {
      res.status(429).json({
        ok: false,
        message: `تم قفل تسجيل الدخول مؤقتاً بسبب محاولات خاطئة. حاول بعد ${lock.retryAfterSec} ثانية.`,
      });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const staff = password ? verifyStaffLogin(password) : null;
    if (!staff) {
      const rl = adminLoginLimiter.check(ipHash);
      logSecurityEvent({
        type: rl.allowed ? 'ADMIN_LOGIN_FAILED' : 'ADMIN_LOCKOUT',
        severity: rl.allowed ? 'warn' : 'high',
        summary: rl.allowed
          ? 'محاولة دخول فاشلة للوحة الإدارة'
          : 'قفل أمني مؤقت بسبب محاولات دخول فاشلة متكررة',
        ipMasked,
      });
      res.status(rl.allowed ? 401 : 429).json({
        ok: false,
        message: rl.allowed
          ? 'كلمة المرور غير صحيحة.'
          : 'تم قفل المحاولات مؤقتاً لحماية لوحة الإدارة.',
      });
      return;
    }
    adminLoginLimiter.reset(ipHash);
    res.json({
      ok: true,
      token: signAdminToken(staff),
      staff,
    });
  });

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const parsed = parseAdminToken(req.headers.authorization);
    if (!parsed) {
      res.status(401).json({ ok: false, message: 'انتهت جلسة الدخول. يرجى إدخال كلمة المرور مجدداً.' });
      return;
    }
    (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession = parsed;
    next();
  };

  const requireOwner: express.RequestHandler = (req, res, next) => {
    const parsed = parseAdminToken(req.headers.authorization);
    if (!parsed) {
      res.status(401).json({ ok: false, message: 'انتهت جلسة الدخول.' });
      return;
    }
    if (parsed.staffRole !== 'owner') {
      res.status(403).json({ ok: false, message: 'هذه الصلاحية مخصصة لراعي الموقع فقط.' });
      return;
    }
    (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession = parsed;
    next();
  };

  const requirePerm = (perm: keyof AdminPermissions): express.RequestHandler => {
    return (req, res, next) => {
      const parsed = parseAdminToken(req.headers.authorization);
      if (!parsed) {
        res.status(401).json({ ok: false, message: 'انتهت جلسة الدخول. يرجى إدخال كلمة المرور مجدداً.' });
        return;
      }
      if (parsed.staffRole !== 'owner' && !parsed.permissions?.[perm]) {
        res.status(403).json({ ok: false, message: 'ليس لديك صلاحية تنفيذ هذا الإجراء.' });
        return;
      }
      (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession = parsed;
      next();
    };
  };

  app.get('/api/admin/me', requireAdmin, (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    res.json({
      ok: true,
      staff: {
        staffRole: s.staffRole,
        userId: s.userId,
        shortCode: s.shortCode,
        label: s.label,
        permissions: s.staffRole === 'owner' ? { ...OWNER_PERMISSIONS } : s.permissions,
      },
      ownerUserId: getOwnerUserId(),
    });
  });

  app.post('/api/admin/owner/claim', requireOwner, (req, res) => {
    const rawUserId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const userToken = typeof req.body?.userToken === 'string' ? req.body.userToken : '';
    const verifiedUid = verifyUserToken(userToken);
    if (userToken && !verifiedUid) {
      res.status(401).json({ ok: false, message: 'رمز جلسة الحساب غير صالح.' });
      return;
    }
    const targetId = verifiedUid || (isValidUserId(rawUserId) ? rawUserId : '');
    if (!targetId) {
      res.status(400).json({ ok: false, message: 'معرّف الحساب غير صالح.' });
      return;
    }
    const result = claimOwnerAccount(targetId);
    if (!result.ok || !result.owner) {
      res.status(result.locked ? 403 : 400).json({
        ok: false,
        locked: Boolean(result.locked),
        message: result.message || 'تعذر ربط الحساب.',
      });
      return;
    }
    const owner = result.owner;
    sendToUser(owner.userId, {
      type: 'profile:updated',
      badge: owner.badge,
      staffRole: 'owner',
    });
    broadcastOnlineCount();
    res.json({
      ok: true,
      ownerUserId: owner.userId,
      shortCode: owner.shortCode,
      badge: owner.badge,
      token: signAdminToken({
        staffRole: 'owner',
        userId: owner.userId,
        shortCode: owner.shortCode,
        label: 'راعي الموقع',
        permissions: { ...OWNER_PERMISSIONS },
      }),
    });
  });

  app.post('/api/admin/owner/transfer', requireOwner, (req, res) => {
    const targetRaw = sanitizePlainText(req.body?.targetUserId ?? req.body?.target, 80);
    if (!targetRaw) {
      res.status(400).json({ ok: false, message: 'أدخل معرّف أو كود المستخدم الجديد.' });
      return;
    }
    const result = transferOwnerAccount(targetRaw);
    if (!result.ok || !result.newOwner) {
      res.status(400).json({ ok: false, message: result.message || 'تعذر نقل الملكية.' });
      return;
    }
    if (result.oldOwnerId) {
      sendToUser(result.oldOwnerId, {
        type: 'profile:updated',
        badge: getUser(result.oldOwnerId)?.badge || null,
        staffRole: null,
      });
    }
    sendToUser(result.newOwner.userId, {
      type: 'profile:updated',
      badge: result.newOwner.badge,
      staffRole: 'owner',
    });
    res.json({
      ok: true,
      ownerUserId: result.newOwner.userId,
      shortCode: result.newOwner.shortCode,
    });
  });

  app.get('/api/admin/staff', requireOwner, (_req, res) => {
    res.json({ ok: true, staff: listDelegatedAdmins(), ownerUserId: getOwnerUserId() });
  });

  app.post('/api/admin/staff', requireOwner, (req, res) => {
    const userId = sanitizePlainText(req.body?.userId, 80);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const label = sanitizePlainText(req.body?.label, 32);
    const permissions =
      req.body?.permissions && typeof req.body.permissions === 'object'
        ? (req.body.permissions as Partial<AdminPermissions>)
        : undefined;
    if (!userId) {
      res.status(400).json({ ok: false, message: 'اختر مستخدماً أو أدخل كوده (#XXXX).' });
      return;
    }
    const result = grantAdminToUser({ userId, password, label, permissions });
    if (!result.ok || !result.admin) {
      res.status(400).json(result);
      return;
    }
    const promoted = getUser(result.admin.userId);
    sendToUser(result.admin.userId, {
      type: 'profile:updated',
      badge: promoted?.badge || null,
      staffRole: 'admin',
    });
    res.json({ ok: true, admin: result.admin, staff: listDelegatedAdmins() });
  });

  app.put('/api/admin/staff/:userId', requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : undefined;
    const label =
      typeof req.body?.label === 'string' ? sanitizePlainText(req.body.label, 32) : undefined;
    const permissions =
      req.body?.permissions && typeof req.body.permissions === 'object'
        ? (req.body.permissions as Partial<AdminPermissions>)
        : undefined;
    const result = updateDelegatedAdmin({ userId: targetId, password, label, permissions });
    if (!result.ok || !result.admin) {
      res.status(400).json(result);
      return;
    }
    const u = getUser(targetId);
    sendToUser(targetId, {
      type: 'profile:updated',
      badge: u?.badge || null,
      staffRole: 'admin',
    });
    res.json({ ok: true, admin: result.admin, staff: listDelegatedAdmins() });
  });

  app.delete('/api/admin/staff/:userId', requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const ok = revokeAdminFromUser(targetId);
    if (!ok) {
      res.status(400).json({ ok: false, message: 'لا يمكن سحب الصلاحية من راعي الموقع.' });
      return;
    }
    sendToUser(targetId, {
      type: 'profile:updated',
      badge: getUser(targetId)?.badge || null,
      staffRole: null,
    });
    res.json({ ok: true, staff: listDelegatedAdmins() });
  });

  app.patch('/api/admin/users/:userId/badge', requirePerm('badges'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const targetId = String(req.params.userId ?? '').trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    if (s.staffRole !== 'owner' && target.staffRole === 'owner') {
      res.status(403).json({ ok: false, message: 'لا يمكن تعديل ودجت راعي الموقع.' });
      return;
    }
    const rawBadge = req.body?.badge;
    if (rawBadge === null) {
      setUserBadge(targetId, null);
      res.json({ ok: true, badge: null });
      return;
    }
    const normalized = normalizeUserBadge(rawBadge, s.staffRole === 'owner');
    if (!normalized) {
      res.status(400).json({ ok: false, message: 'بيانات الودجت غير صالحة أو غير مصرح بها.' });
      return;
    }
    setUserBadge(targetId, normalized);
    // Live-notify the user so their widget updates immediately
    sendToUser(targetId, {
      type: 'profile:updated',
      badge: normalized,
      staffRole: target.staffRole || null,
    });
    res.json({ ok: true, badge: normalized });
  });

  app.post('/api/admin/users/:userId/temp-ban', requirePerm('bans'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const targetId = String(req.params.userId ?? '').trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    if (s.staffRole !== 'owner' && target.staffRole === 'owner') {
      res.status(403).json({ ok: false, message: 'لا يمكن حظر راعي الموقع.' });
      return;
    }
    const minutes = Number(req.body?.minutes ?? 15);
    const reason = sanitizePlainText(req.body?.reason, 140) || 'حظر مؤقت من الإدارة';
    const result = setUserTempBan(targetId, minutes, reason);
    if (!result) {
      res.status(404).json({ ok: false });
      return;
    }
    if (minutes > 0) {
      const clientSet = userToClients.get(targetId);
      if (clientSet) {
        for (const cid of [...clientSet]) {
          endChatForClient(cid, 'bye');
          sendToClient(cid, {
            type: 'session:temp_banned',
            until: result.until,
            remainingSec: result.remainingSec,
            reason: result.reason,
          });
        }
      }
    }
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/announcement', requirePerm('announcements'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const text = sanitizePlainText(req.body?.text, 160);
    const announcement = setAnnouncement(text, s.shortCode);
    const payload = JSON.stringify({ type: 'site:announcement', announcement });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {}
      }
    }
    res.json({ ok: true, announcement });
  });

  const broadcastAdsUpdate = () => {
    const payload = JSON.stringify({ type: 'site:ads', ads: getPublicAds() });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {}
      }
    }
  };

  app.get('/api/admin/ads', requirePerm('ads'), (_req, res) => {
    res.json({ ok: true, ...getAdsConfig() });
  });

  app.patch('/api/admin/ads/settings', requirePerm('ads'), (req, res) => {
    const updated = updateAdsSettings({
      masterEnabled:
        typeof req.body?.masterEnabled === 'boolean' ? req.body.masterEnabled : undefined,
      rotateSeconds:
        typeof req.body?.rotateSeconds === 'number' ? req.body.rotateSeconds : undefined,
    });
    broadcastAdsUpdate();
    res.json({ ok: true, ...updated });
  });

  app.post('/api/admin/ads', requirePerm('ads'), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === 'string' ? req.body.ctaUrl.trim() : '';
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: 'رابط الزر يجب أن يبدأ بـ https:// أو http://' });
      return;
    }
    const rawImgUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (rawImgUrl && !sanitizeAdUrl(rawImgUrl)) {
      res.status(400).json({ ok: false, message: 'رابط الصورة يجب أن يبدأ بـ https:// أو http://' });
      return;
    }
    const result = createAd(req.body || {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });

  app.put('/api/admin/ads/:id', requirePerm('ads'), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === 'string' ? req.body.ctaUrl.trim() : '';
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: 'رابط الزر يجب أن يبدأ بـ https:// أو http://' });
      return;
    }
    const rawImgUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (rawImgUrl && !sanitizeAdUrl(rawImgUrl)) {
      res.status(400).json({ ok: false, message: 'رابط الصورة يجب أن يبدأ بـ https:// أو http://' });
      return;
    }
    const result = updateAd(String(req.params.id || '').slice(0, 64), req.body || {});
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });

  app.post('/api/admin/ads/:id/duplicate', requirePerm('ads'), (req, res) => {
    const result = duplicateAd(String(req.params.id || '').slice(0, 64));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });

  app.post('/api/admin/ads/:id/reset-stats', requirePerm('ads'), (req, res) => {
    const ad = resetAdStats(String(req.params.id || '').slice(0, 64));
    if (!ad) {
      res.status(404).json({ ok: false, message: 'الإعلان غير موجود.' });
      return;
    }
    res.json({ ok: true, ad, ...getAdsConfig() });
  });

  app.delete('/api/admin/ads/:id', requirePerm('ads'), (req, res) => {
    const removed = deleteAd(String(req.params.id || '').slice(0, 64));
    if (!removed) {
      res.status(404).json({ ok: false, message: 'الإعلان غير موجود.' });
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ...getAdsConfig() });
  });

  const broadcastLaunchUpdate = () => {
    const payload = JSON.stringify({ type: 'site:launch', launch: getPublicLaunchConfig() });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {}
      }
    }
  };

  const broadcastUpdatesCount = () => {
    const payload = JSON.stringify({ type: 'site:updates', count: listUpdates(false).length });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {}
      }
    }
  };

  app.get('/api/admin/ai-status', requireAdmin, (_req, res) => {
    res.json({ ok: true, status: getAiProviderStatus() });
  });

  app.get('/api/admin/launch', requirePerm('launch'), (_req, res) => {
    res.json({
      ok: true,
      config: getLaunchConfig(),
      waitlist: listLaunchWaitlist(),
      codes: listLaunchAccessCodes(),
      knownUsers: listKnownFriendCodeUsers(),
      emailStatus: getEmailStatus(),
    });
  });

  app.patch('/api/admin/launch', requirePerm('launch'), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === 'string' ? req.body.ctaUrl.trim() : '';
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: 'رابط الزر يجب أن يبدأ بـ https:// أو http://' });
      return;
    }
    const patch = req.body && typeof req.body === 'object' ? req.body : {};
    const config = updateLaunchConfig({
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : undefined,
      badgeText: typeof patch.badgeText === 'string' ? sanitizePlainText(patch.badgeText, 50) : undefined,
      title: typeof patch.title === 'string' ? sanitizePlainText(patch.title, 120) : undefined,
      subtitle: typeof patch.subtitle === 'string' ? sanitizePlainText(patch.subtitle, 320) : undefined,
      targetAt: typeof patch.targetAt === 'number' ? patch.targetAt : undefined,
      autoOpenOnZero: typeof patch.autoOpenOnZero === 'boolean' ? patch.autoOpenOnZero : undefined,
      waitlistEnabled: typeof patch.waitlistEnabled === 'boolean' ? patch.waitlistEnabled : undefined,
      highlights: Array.isArray(patch.highlights)
        ? patch.highlights.map((h: unknown) => sanitizePlainText(h, 120)).filter(Boolean)
        : undefined,
      ctaText: typeof patch.ctaText === 'string' ? sanitizePlainText(patch.ctaText, 50) : undefined,
      ctaUrl: typeof patch.ctaUrl === 'string' ? rawCtaUrl : undefined,
      readinessMode:
        patch.readinessMode === 'time' || patch.readinessMode === 'manual' || patch.readinessMode === 'milestones'
          ? patch.readinessMode
          : undefined,
      readinessPercent: typeof patch.readinessPercent === 'number' ? patch.readinessPercent : undefined,
      readinessLabel: typeof patch.readinessLabel === 'string' ? sanitizePlainText(patch.readinessLabel, 40) : undefined,
      showReadinessBar: typeof patch.showReadinessBar === 'boolean' ? patch.showReadinessBar : undefined,
      showMilestones: typeof patch.showMilestones === 'boolean' ? patch.showMilestones : undefined,
      readinessItems: Array.isArray(patch.readinessItems) ? patch.readinessItems : undefined,
      accentTheme:
        patch.accentTheme === 'indigo' ||
        patch.accentTheme === 'emerald' ||
        patch.accentTheme === 'amber' ||
        patch.accentTheme === 'sky' ||
        patch.accentTheme === 'rose'
          ? patch.accentTheme
          : undefined,
      tickerText: typeof patch.tickerText === 'string' ? sanitizePlainText(patch.tickerText, 140) : undefined,
      showWaitlistCount: typeof patch.showWaitlistCount === 'boolean' ? patch.showWaitlistCount : undefined,
      codesSystemEnabled: typeof patch.codesSystemEnabled === 'boolean' ? patch.codesSystemEnabled : undefined,
      earlyAccessEnabled: typeof patch.earlyAccessEnabled === 'boolean' ? patch.earlyAccessEnabled : undefined,
      allowPersonalCodeUnlock:
        typeof patch.allowPersonalCodeUnlock === 'boolean' ? patch.allowPersonalCodeUnlock : undefined,
      earlyAccessTitle: typeof patch.earlyAccessTitle === 'string' ? sanitizePlainText(patch.earlyAccessTitle, 80) : undefined,
      earlyAccessHint: typeof patch.earlyAccessHint === 'string' ? sanitizePlainText(patch.earlyAccessHint, 140) : undefined,
      vipWelcomeMessage: typeof patch.vipWelcomeMessage === 'string' ? sanitizePlainText(patch.vipWelcomeMessage, 180) : undefined,
      accessDeniedMessage: typeof patch.accessDeniedMessage === 'string' ? sanitizePlainText(patch.accessDeniedMessage, 180) : undefined,
      welcomeEmailEnabled: typeof patch.welcomeEmailEnabled === 'boolean' ? patch.welcomeEmailEnabled : undefined,
      welcomeEmailSubject:
        typeof patch.welcomeEmailSubject === 'string' ? sanitizePlainText(patch.welcomeEmailSubject, 120) : undefined,
      welcomeEmailBody:
        typeof patch.welcomeEmailBody === 'string' ? String(patch.welcomeEmailBody).slice(0, 500) : undefined,
      socials: patch.socials && typeof patch.socials === 'object' ? patch.socials : undefined,
    });
    broadcastLaunchUpdate();
    res.json({
      ok: true,
      config,
      waitlist: listLaunchWaitlist(),
      codes: listLaunchAccessCodes(),
      knownUsers: listKnownFriendCodeUsers(),
      emailStatus: getEmailStatus(),
    });
  });

  app.post('/api/admin/launch/codes', requirePerm('launch'), (req, res) => {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const result = createLaunchAccessCode({
      code: typeof b.code === 'string' ? b.code : undefined,
      label: typeof b.label === 'string' ? sanitizePlainText(b.label, 80) : '',
      email: typeof b.email === 'string' ? sanitizePlainText(b.email, 120).toLowerCase() : '',
      note: typeof b.note === 'string' ? sanitizePlainText(b.note, 160) : '',
      enabled: typeof b.enabled === 'boolean' ? b.enabled : true,
      maxUses: typeof b.maxUses === 'number' ? b.maxUses : 1,
      expiresAt: typeof b.expiresAt === 'number' && b.expiresAt > 0 ? b.expiresAt : null,
      waitlistId: typeof b.waitlistId === 'string' ? b.waitlistId.slice(0, 100) : undefined,
      friendCode: typeof b.friendCode === 'string' ? b.friendCode : undefined,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({
      ok: true,
      item: result.item,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers(),
    });
  });

  app.patch('/api/admin/launch/codes/:code', requirePerm('launch'), (req, res) => {
    const code = String(req.params.code || '').slice(0, 32);
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const result = updateLaunchAccessCode(code, {
      label: typeof b.label === 'string' ? sanitizePlainText(b.label, 80) : undefined,
      email: typeof b.email === 'string' ? sanitizePlainText(b.email, 120).toLowerCase() : undefined,
      note: typeof b.note === 'string' ? sanitizePlainText(b.note, 160) : undefined,
      enabled: typeof b.enabled === 'boolean' ? b.enabled : undefined,
      maxUses: typeof b.maxUses === 'number' ? b.maxUses : undefined,
      expiresAt: b.expiresAt === null || typeof b.expiresAt === 'number' ? b.expiresAt : undefined,
      friendCode: typeof b.friendCode === 'string' ? b.friendCode : undefined,
      resetUses: Boolean(b.resetUses),
      bumpTokenVersion: Boolean(b.bumpTokenVersion),
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json({
      ok: true,
      item: result.item,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers(),
    });
  });

  app.delete('/api/admin/launch/codes/:code', requirePerm('launch'), (req, res) => {
    const code = String(req.params.code || '').slice(0, 32);
    const removed = deleteLaunchAccessCode(code);
    res.json({
      ok: removed,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers(),
    });
  });

  app.post('/api/admin/launch/codes/sync', requirePerm('launch'), (req, res) => {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const codes = Array.isArray(b.codes) ? b.codes : [];
    const waitlist = Array.isArray(b.waitlist) ? b.waitlist : [];
    const config = b.config && typeof b.config === 'object' ? b.config : null;
    const result = upsertLaunchCodesFromCloud(codes, waitlist, config);
    broadcastLaunchUpdate();
    res.json({
      ok: true,
      ...result,
      config: getLaunchConfig(),
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers(),
    });
  });

  app.post('/api/admin/launch/resend-welcome', requirePerm('launch'), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: 'خدمة البريد غير مفعّلة بعد. أضف RESEND_API_KEY و EMAIL_FROM في Hostless Secrets.',
      });
      return;
    }
    const id = typeof req.body?.id === 'string' ? req.body.id.slice(0, 100) : '';
    const entry = listLaunchWaitlist().find((w) => (id && w.id === id));
    const to = sanitizePlainText(entry?.contact || req.body?.to, 160).toLowerCase();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: 'عنوان البريد الإلكتروني غير صالح.' });
      return;
    }
    const cfg = getLaunchConfig();
    const code = entry?.code || sanitizePlainText(req.body?.code, 32).toUpperCase();
    const friendCode = entry?.friendCode || normalizeFriendCodeStr(req.body?.friendCode || '');
    const position = entry?.position || 1;
    const name = entry?.note || sanitizePlainText(req.body?.label, 80);
    const rawOrigin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const baseUrl = (rawOrigin && sanitizeAdUrl(rawOrigin)) || (process.env.APP_URL || '').trim();
    const refShare = friendCode || code;
    const shareUrl =
      baseUrl && refShare ? `${baseUrl.replace(/\/+$/, '')}/?ref=${encodeURIComponent(refShare)}` : undefined;
    const bodyTemplate =
      (cfg.welcomeEmailBody || '').trim() ||
      'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.';
    const sent = await sendEmail({
      to,
      subject:
        (cfg.welcomeEmailSubject || '').trim() ||
        `تم تسجيلك في فضفض!${code ? ` — كودك: ${code}` : ''}`,
      title: name ? `أهلاً ${name}، تم تسجيلك في فضفض!` : 'تم تسجيلك بنجاح في فضفض!',
      bodyLines: [
        ...bodyTemplate.split('\n').map((l) => l.trim()).filter(Boolean),
        `رقمك في الدور: #${position}`,
        code ? `كود التذكرة الخاص بك: ${code}` : '',
        friendCode ? `كودك الشخصي للصداقة في فضفض: #${friendCode}` : '',
      ].filter(Boolean),
      ctaText: shareUrl ? 'شارك رابطك مع أصدقائك' : undefined,
      ctaUrl: shareUrl,
    });
    if (entry) updateWaitlistWelcomeEmailStatus(entry.id, sent.ok, sent.ok ? undefined : sent.error);
    if (!sent.ok) {
      res.status(502).json({
        ok: false,
        message: sent.error || 'فشل إرسال رسالة التأكيد.',
        waitlist: listLaunchWaitlist(),
      });
      return;
    }
    res.json({ ok: true, id: sent.id, to, waitlist: listLaunchWaitlist() });
  });

  app.post('/api/admin/launch/invite-email', requirePerm('launch'), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: 'خدمة البريد غير مفعّلة بعد. أضف RESEND_API_KEY و EMAIL_FROM في إعدادات الخادم (Hostless).',
      });
      return;
    }
    const to = sanitizePlainText(req.body?.to, 160).toLowerCase();
    const code = sanitizePlainText(req.body?.code, 32).toUpperCase();
    const name = sanitizePlainText(req.body?.label, 80);
    const rawOrigin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const baseUrl = (rawOrigin && sanitizeAdUrl(rawOrigin)) || (process.env.APP_URL || '').trim();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: 'عنوان البريد الإلكتروني غير صالح.' });
      return;
    }
    if (!code) {
      res.status(400).json({ ok: false, message: 'لا يوجد كود مرتبط بهذا الشخص.' });
      return;
    }
    const magicUrl = baseUrl
      ? `${baseUrl.replace(/\/+$/, '')}/?access=${encodeURIComponent(code)}`
      : undefined;
    const result = await sendEmail({
      to,
      subject: `دعوتك الخاصة لفتح فضفض — كودك: ${code}`,
      title: name ? `أهلاً ${name}، الموقع جاهز لك!` : 'دعوتك الخاصة لفضفض جاهزة!',
      bodyLines: [
        'تم تفعيل دخولك المبكر إلى موقع فضفض قبل الافتتاح الرسمي.',
        `كود الدخول الخاص بك: ${code}`,
        'اضغط على الزر بالأسفل ليُفتح لك الموقع مباشرة، أو أدخل الكود في صفحة الافتتاح.',
      ],
      ctaText: magicUrl ? 'افتح فضفض الآن بكودك' : undefined,
      ctaUrl: magicUrl,
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, message: result.error || 'فشل إرسال الدعوة البريدية.' });
      return;
    }
    res.json({ ok: true, id: result.id, to, code });
  });

  app.post('/api/admin/launch/test-email', requirePerm('launch'), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: 'خدمة البريد غير مفعّلة بعد. أضف RESEND_API_KEY و EMAIL_FROM في إعدادات الخادم (Hostless).',
      });
      return;
    }
    const to = sanitizePlainText(req.body?.to, 160).toLowerCase();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: 'أدخل بريداً إلكترونياً صالحاً لاختبار الإرسال.' });
      return;
    }
    const result = await sendEmail({
      to,
      subject: 'رسالة اختبار من لوحة تحكم فضفض',
      title: 'نجح الربط مع Resend!',
      bodyLines: [
        'هذه رسالة تجريبية تؤكد أن إرسال البريد الإلكتروني الحقيقي يعمل بشكل سليم.',
        `المرسل الحالي: ${emailStatus.from}`,
      ],
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, message: result.error || 'فشل إرسال الرسالة التجريبية.' });
      return;
    }
    res.json({ ok: true, id: result.id, to, from: emailStatus.from });
  });

  app.post('/api/admin/launch/notify-email', requirePerm('launch'), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: 'خدمة البريد غير مفعّلة بعد. أضف RESEND_API_KEY و EMAIL_FROM في إعدادات الخادم (Hostless).',
      });
      return;
    }
    const uniqueRecipients = new Set<string>();
    for (const w of listLaunchWaitlist()) {
      const e = w.contact.trim().toLowerCase();
      if (isValidEmail(e)) uniqueRecipients.add(e);
    }
    if (Array.isArray(req.body?.emails)) {
      for (const raw of req.body.emails) {
        if (typeof raw === 'string') {
          const e = raw.trim().toLowerCase();
          if (isValidEmail(e)) uniqueRecipients.add(e);
        }
      }
    }
    const recipients = Array.from(uniqueRecipients);
    if (recipients.length === 0) {
      res.status(400).json({
        ok: false,
        message: 'لا توجد عناوين بريد إلكتروني صحيحة (مثل name@gmail.com) في قائمة الانتظار. الأسماء فقط لا يمكن مراسلتها عبر Resend.',
      });
      return;
    }
    const subject =
      sanitizePlainText(req.body?.subject, 120) || 'تم افتتاح فضفض رسمياً! أهلاً بك';
    const message =
      sanitizePlainText(req.body?.message, 600) ||
      'لحظة الانتظار انتهت — موقع فضفض مفتوح الآن للجميع. ادخل واستمتع بالمساحة الجديدة.';
    const rawLink = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const appUrl = (rawLink && sanitizeAdUrl(rawLink)) || (process.env.APP_URL || '').trim();

    let sent = 0;
    let failed = 0;
    let lastError = '';
    for (const email of recipients.slice(0, 100)) {
      const result = await sendEmail({
        to: email,
        subject,
        title: subject,
        bodyLines: message.split('\n').filter(Boolean),
        ctaText: appUrl ? 'دخول فضفض الآن' : undefined,
        ctaUrl: appUrl || undefined,
      });
      if (result.ok) sent += 1;
      else {
        failed += 1;
        if (result.error) lastError = result.error;
      }
    }
    res.json({
      ok: true,
      sent,
      failed,
      total: Math.min(recipients.length, 100),
      ...(lastError ? { lastError } : {}),
    });
  });

  app.delete('/api/admin/launch/waitlist/:id', requirePerm('launch'), (req, res) => {
    deleteLaunchWaitlistEntry(String(req.params.id || '').slice(0, 64));
    res.json({ ok: true, waitlist: listLaunchWaitlist() });
  });

  app.post('/api/admin/launch/waitlist/clear', requirePerm('launch'), (_req, res) => {
    const removed = clearLaunchWaitlist();
    res.json({ ok: true, removed, waitlist: [] });
  });

  app.get('/api/admin/updates', requirePerm('updates'), (_req, res) => {
    res.json({ ok: true, updates: listUpdates(true) });
  });

  app.post('/api/admin/updates', requirePerm('updates'), (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = createUpdateItem({
      version: sanitizePlainText(body.version, 24),
      title: sanitizePlainText(body.title, 120),
      summary: sanitizePlainText(body.summary, 320),
      details: Array.isArray(body.details)
        ? body.details.map((d: unknown) => sanitizePlainText(d, 220)).filter(Boolean)
        : [],
      category: body.category,
      pinned: Boolean(body.pinned),
      published: body.published !== false,
      dateLabel: sanitizePlainText(body.dateLabel, 48),
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, update: result.update, updates: listUpdates(true) });
  });

  app.put('/api/admin/updates/:id', requirePerm('updates'), (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = editUpdateItem(String(req.params.id || '').slice(0, 64), {
      version: typeof body.version === 'string' ? sanitizePlainText(body.version, 24) : undefined,
      title: typeof body.title === 'string' ? sanitizePlainText(body.title, 120) : undefined,
      summary: typeof body.summary === 'string' ? sanitizePlainText(body.summary, 320) : undefined,
      details: Array.isArray(body.details)
        ? body.details.map((d: unknown) => sanitizePlainText(d, 220)).filter(Boolean)
        : undefined,
      category: body.category,
      pinned: typeof body.pinned === 'boolean' ? body.pinned : undefined,
      published: typeof body.published === 'boolean' ? body.published : undefined,
      dateLabel: typeof body.dateLabel === 'string' ? sanitizePlainText(body.dateLabel, 48) : undefined,
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, update: result.update, updates: listUpdates(true) });
  });

  app.delete('/api/admin/updates/:id', requirePerm('updates'), (req, res) => {
    const ok = deleteUpdateItem(String(req.params.id || '').slice(0, 64));
    if (!ok) {
      res.status(404).json({ ok: false, message: 'التحديث غير موجود.' });
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, updates: listUpdates(true) });
  });

  app.post('/api/admin/broadcast', requirePerm('announcements'), (req, res) => {
    const text = sanitizePlainText(req.body?.text, 180);
    if (!text) {
      res.status(400).json({ ok: false, message: 'اكتب نص التنبيه قبل الإرسال.' });
      return;
    }
    const payload = JSON.stringify({ type: 'site:broadcast', message: text });
    let delivered = 0;
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
          delivered += 1;
        } catch {}
      }
    }
    logSecurityEvent({
      type: 'ANNOUNCEMENT_UPDATED',
      severity: 'info',
      summary: `إرسال تنبيه فوري إلى ${delivered} متصل: ${text.slice(0, 60)}`,
    });
    res.json({ ok: true, delivered });
  });

  app.post('/api/admin/users/:userId/kick', requirePerm('bans'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const targetId = String(req.params.userId ?? '').trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    if (s.staffRole !== 'owner' && target.staffRole === 'owner') {
      res.status(403).json({ ok: false, message: 'لا يمكن طرد راعي الموقع.' });
      return;
    }
    const reason = sanitizePlainText(req.body?.reason, 140) || 'تم إنهاء جلستك من قبل الإدارة.';
    let kicked = 0;
    const clientSet = userToClients.get(targetId);
    if (clientSet) {
      for (const cid of [...clientSet]) {
        endChatForClient(cid, 'bye');
        sendToClient(cid, {
          type: 'chat:message_blocked',
          message: reason,
        });
        kicked += 1;
      }
    }
    logSecurityEvent({
      type: 'TEMP_BAN',
      severity: 'warn',
      summary: `طرد المستخدم #${target.shortCode} من الجلسة النشطة`,
      actorShortCode: target.shortCode,
    });
    res.json({ ok: true, kicked });
  });

  app.post('/api/admin/users/purge', requireOwner, (req, res) => {
    const mode = req.body?.mode === 'all' ? 'all' : 'inactive';
    const onlineIds = new Set<string>();
    for (const [uid, cset] of userToClients.entries()) {
      for (const cid of cset) {
        const s = sessions.get(cid);
        if (s?.ws && s.ws.readyState === WebSocket.OPEN) {
          onlineIds.add(uid);
          break;
        }
      }
    }
    const now = Date.now();
    for (const [uid, exp] of httpOnlinePresence.entries()) {
      if (exp > now) onlineIds.add(uid);
    }
    const removed = purgeNonOwnerUsers(mode, onlineIds);
    if (mode === 'all') {
      for (const sess of sessions.values()) {
        const u = getUser(sess.userId);
        if (!u) {
          endChatForClient(sess.clientId, 'bye');
          try {
            sess.ws?.close(1000, 'Account cleared');
          } catch {}
        }
      }
    }
    broadcastOnlineCount();
    res.json({ ok: true, removed });
  });

  app.post('/api/admin/users/:userId/short-code', requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const rawCode = sanitizePlainText(req.body?.shortCode, 16);
    const result = setUserShortCode(targetId, rawCode);
    if (!result.ok || !result.shortCode) {
      res.status(400).json({ ok: false, message: result.message || 'تعذر تغيير الكود.' });
      return;
    }
    const newCode = result.shortCode;
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        sess.shortCode = newCode;
        if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
          sendJson(sess.ws, {
            type: 'profile:updated',
            shortCode: newCode,
          });
        }
      }
    }
    res.json({ ok: true, shortCode: newCode });
  });

  app.post('/api/admin/password', requireOwner, (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const result = changeAdminPassword(currentPassword, newPassword);
    if (!result.ok) {
      res.status(400).json({ ok: false, message: result.message || 'تعذر تغيير رمز الإدارة.' });
      return;
    }
    res.json({
      ok: true,
      token: signAdminToken({
        staffRole: 'owner',
        userId: s.userId,
        shortCode: s.shortCode,
        label: s.label,
        permissions: { ...OWNER_PERMISSIONS },
      }),
    });
  });

  app.get('/api/admin/owner/tagline', requireOwner, (_req, res) => {
    res.json({ ok: true, tagline: getOwnerTagline() });
  });

  app.post('/api/admin/owner/tagline', requireOwner, (req, res) => {
    const tagline = setOwnerTagline(sanitizePlainText(req.body?.tagline, 80));
    res.json({ ok: true, tagline });
  });

  app.put('/api/admin/users/:userId/profile', requirePerm('editProfiles'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const targetId = String(req.params.userId ?? '').trim();
    const existing = getUser(targetId);
    if (!existing) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    if (s.staffRole !== 'owner' && existing.staffRole === 'owner') {
      res.status(403).json({ ok: false, message: 'لا يمكن تعديل حساب راعي الموقع.' });
      return;
    }
    const patch: {
      gender?: 'boy' | 'girl' | null;
      displayName?: string;
      bio?: string;
      secretMode?: boolean;
      role?: ChatRole;
      reputation?: number;
    } = {};
    if ('gender' in (req.body || {})) {
      patch.gender =
        req.body.gender === 'boy' || req.body.gender === 'girl' ? req.body.gender : null;
    }
    if (typeof req.body?.displayName === 'string') {
      patch.displayName = sanitizePlainText(req.body.displayName, 22);
    }
    if (typeof req.body?.bio === 'string') {
      patch.bio = sanitizePlainText(req.body.bio, 90);
    }
    if (typeof req.body?.secretMode === 'boolean') {
      patch.secretMode = req.body.secretMode;
    }
    if (req.body?.role === 'venter' || req.body?.role === 'listener' || req.body?.role === 'chat') {
      patch.role = req.body.role;
    }
    if (typeof req.body?.reputation === 'number') {
      patch.reputation = req.body.reputation;
    }
    const updated = updateUserByAdmin(targetId, patch);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'تعذر تحديث البيانات.' });
      return;
    }
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        if ('gender' in patch) sess.gender = updated.gender;
        if (patch.role) sess.role = updated.role || 'chat';
      }
    }
    sendToUser(targetId, {
      type: 'profile:updated',
      gender: updated.gender,
      displayName: updated.displayName || '',
      bio: updated.bio || '',
      secretMode: Boolean(updated.secretMode),
      role: updated.role || 'chat',
    });
    res.json({ ok: true, user: updated });
  });

  app.post('/api/admin/users/:userId/reset', requirePerm('editProfiles'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const targetId = String(req.params.userId ?? '').trim();
    const existing = getUser(targetId);
    if (!existing) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    if (s.staffRole !== 'owner' && existing.staffRole === 'owner') {
      res.status(403).json({ ok: false, message: 'لا يمكن تصفير حساب راعي الموقع.' });
      return;
    }
    const clearFriends = Boolean(req.body?.clearFriends);
    const updated = resetUserByAdmin(targetId, clearFriends);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'تعذر تصفير الحساب.' });
      return;
    }
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        sess.gender = null;
        sess.role = 'chat';
      }
    }
    sendToUser(targetId, {
      type: 'profile:updated',
      gender: null,
      displayName: '',
      bio: '',
      secretMode: false,
      role: 'chat',
    });
    res.json({ ok: true, user: updated });
  });

  app.post('/api/admin/database/reset', requireOwner, (req, res) => {
    const confirmText = typeof req.body?.confirm === 'string' ? req.body.confirm.trim() : '';
    if (confirmText !== 'RESET') {
      res.status(400).json({ ok: false, message: 'اكتب RESET للتأكيد قبل تصفير قاعدة البيانات.' });
      return;
    }
    const preservePassword = req.body?.preserveAdminPassword !== false;
    resetDatabase(preservePassword);
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(JSON.stringify({ type: 'site:announcement', announcement: null }));
        } catch {}
      }
    }
    res.json({
      ok: true,
      token: preservePassword
        ? signAdminToken({ staffRole: 'owner', label: 'راعي الموقع', permissions: { ...OWNER_PERMISSIONS } })
        : undefined,
    });
  });

  app.get('/api/admin/security', requireAdmin, (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const overview = getSecurityOverview({ onlineCount: getOnlineCount(), activeRooms: rooms.size });
    const canViewSecurityLogs = s.staffRole === 'owner' || Boolean(s.permissions?.security);
    const canViewIpBlocks = s.staffRole === 'owner' || Boolean(s.permissions?.ipBlocks);
    res.json({
      ok: true,
      ...overview,
      events: canViewSecurityLogs ? overview.events : [],
      blockedIps: canViewIpBlocks ? overview.blockedIps : [],
    });
  });

  app.patch('/api/admin/maintenance', requirePerm('maintenance'), (req, res) => {
    const patch: Partial<SecurityConfig> = {};
    if (typeof req.body?.maintenanceMode === 'boolean') {
      patch.maintenanceMode = req.body.maintenanceMode;
    }
    if (typeof req.body?.maintenanceMessage === 'string') {
      patch.maintenanceMessage = sanitizePlainText(req.body.maintenanceMessage, 240);
    }
    if (typeof req.body?.maintenanceEta === 'string') {
      patch.maintenanceEta = sanitizePlainText(req.body.maintenanceEta, 60);
    }
    const updated = updateSecurityConfig(patch);
    const maintPayload = JSON.stringify({
      type: 'site:maintenance',
      maintenanceMode: updated.maintenanceMode,
      maintenanceMessage: updated.maintenanceMessage,
      maintenanceEta: updated.maintenanceEta,
    });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(maintPayload);
        } catch {}
      }
    }
    broadcastOnlineCount();
    res.json({ ok: true, config: updated });
  });

  app.patch('/api/admin/security/config', requirePerm('security'), (req, res) => {
    const s = (req as express.Request & { staffSession?: AdminTokenPayload }).staffSession!;
    const body = { ...(req.body || {}) };
    if (s.staffRole !== 'owner' && !s.permissions?.maintenance) {
      delete body.maintenanceMode;
      delete body.maintenanceMessage;
      delete body.maintenanceEta;
    }
    const updated = updateSecurityConfig(body);
    if ('maintenanceMode' in body || 'maintenanceMessage' in body || 'maintenanceEta' in body) {
      const maintPayload = JSON.stringify({
        type: 'site:maintenance',
        maintenanceMode: updated.maintenanceMode,
        maintenanceMessage: updated.maintenanceMessage,
        maintenanceEta: updated.maintenanceEta,
      });
      for (const sess of sessions.values()) {
        if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
          try {
            sess.ws.send(maintPayload);
          } catch {}
        }
      }
      broadcastOnlineCount();
    }
    res.json({ ok: true, config: updated });
  });

  app.post('/api/admin/security/words', requirePerm('security'), (req, res) => {
    const word = sanitizePlainText(req.body?.word, 60);
    if (word.length < 2) {
      res.status(400).json({ ok: false, message: 'أدخل كلمة أو عبارة من حرفين على الأقل.' });
      return;
    }
    const words = addCustomBannedWord(word);
    res.json({ ok: true, customBannedWords: words });
  });

  app.delete('/api/admin/security/words/:word', requirePerm('security'), (req, res) => {
    const word = String(req.params.word ?? '').trim();
    const words = removeCustomBannedWord(word);
    res.json({ ok: true, customBannedWords: words });
  });

  app.post('/api/admin/security/block-ip', requirePerm('ipBlocks'), (req, res) => {
    const ip = sanitizePlainText(req.body?.ip, 64);
    const reason = sanitizePlainText(req.body?.reason, 140);
    if (!ip) {
      res.status(400).json({ ok: false, message: 'يرجى إدخال عنوان الشبكة.' });
      return;
    }
    const ipHash = hashIpAddress(ip, getStoreSecret());
    const entry = addBlockedIpHash(ipHash, maskIp(ip), reason);
    enforceBlockedIpHash(ipHash);
    res.json({ ok: true, entry });
  });

  app.delete('/api/admin/security/block-ip/:ipHash', requirePerm('ipBlocks'), (req, res) => {
    const ipHash = sanitizePlainText(req.params.ipHash, 64);
    const ok = removeBlockedIpHash(ipHash);
    if (!ok) {
      res.status(404).json({ ok: false, message: 'العنوان غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:userId/block-ip', requirePerm('ipBlocks'), (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const reason = sanitizePlainText(req.body?.reason, 140) || 'حظر إداري للشبكة والحساب';
    const user = banUserByAdmin(targetId, reason);
    if (!user) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    let ipBlocked = false;
    const clientSet = userToClients.get(targetId);
    if (clientSet) {
      for (const cid of [...clientSet]) {
        const sess = sessions.get(cid);
        if (sess?.ipHash) {
          addBlockedIpHash(sess.ipHash, sess.ipMasked, `${reason} (#${user.shortCode})`);
          enforceBlockedIpHash(sess.ipHash);
          ipBlocked = true;
        }
      }
    }
    enforceActiveBanOnUser(targetId, user.banReason);
    res.json({ ok: true, ipBlocked });
  });

  app.delete('/api/admin/vents/:id', requirePerm('vents'), (req, res) => {
    const ventId = sanitizePlainText(req.params.id, 60);
    const ok = deleteVentPost(ventId);
    if (!ok) {
      res.status(404).json({ ok: false, message: 'المنشور غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/invites', requirePerm('invites'), (_req, res) => {
    res.json({ ok: true, ...listInvites() });
  });

  app.post('/api/admin/invites', requirePerm('invites'), (req, res) => {
    const note = sanitizePlainText(req.body?.note, 60);
    const customCode = sanitizePlainText(req.body?.customCode, 28);
    if (customCode) {
      const result = createCustomInvite(customCode, note);
      if (!result.ok || !result.invite) {
        res.status(400).json({ ok: false, message: result.message || 'تعذر إنشاء الكود.' });
        return;
      }
      res.json({ ok: true, invite: result.invite });
      return;
    }
    const invite = generateInvite(note);
    res.json({ ok: true, invite });
  });

  app.post('/api/admin/invites/batch', requirePerm('invites'), (req, res) => {
    const count = Number(req.body?.count ?? 3);
    const note = sanitizePlainText(req.body?.note, 60);
    const prefix = sanitizePlainText(req.body?.prefix, 8);
    if (!Number.isFinite(count) || count < 1 || count > 20) {
      res.status(400).json({ ok: false, message: 'يمكن توليد بين 1 و 20 كود في الدفعة الواحدة.' });
      return;
    }
    const invites = generateBatchInvites(count, note, prefix);
    res.json({ ok: true, invites });
  });

  app.put('/api/admin/invites/:code', requirePerm('invites'), (req, res) => {
    const oldCode = String(req.params.code ?? '').trim();
    const newCode = sanitizePlainText(req.body?.newCode, 28);
    const newNote = typeof req.body?.note === 'string' ? sanitizePlainText(req.body.note, 60) : undefined;
    const result = updateInviteCode(oldCode, newCode, newNote);
    if (!result.ok || !result.invite) {
      res.status(400).json({ ok: false, message: result.message || 'تعذر تعديل الكود.' });
      return;
    }
    res.json({ ok: true, invite: result.invite });
  });

  app.delete('/api/admin/invites/:code', requirePerm('invites'), (req, res) => {
    const deleted = deleteInvite(String(req.params.code));
    if (!deleted) {
      res.status(404).json({ ok: false, message: 'الكود غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/bans', requirePerm('bans'), (_req, res) => {
    res.json({ ok: true, bans: listBannedUsers(), tempBans: listTempBannedUsers() });
  });

  app.post('/api/admin/bans/:userId/ban', requirePerm('bans'), (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const reason = sanitizePlainText(req.body?.reason, 200) || undefined;
    const bannedUser = banUserByAdmin(targetId, reason);
    if (!bannedUser) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    enforceActiveBanOnUser(targetId, bannedUser.banReason);
    res.json({ ok: true });
  });

  app.post('/api/admin/bans/:userId/unban', requirePerm('bans'), (req, res) => {
    const targetId = String(req.params.userId ?? '').trim();
    const ok = unbanUser(targetId);
    if (!ok) {
      res.status(404).json({ ok: false, message: 'المستخدم غير محظور أو غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/bans/unban-all', requireOwner, (_req, res) => {
    const count = unbanAllUsers();
    res.json({ ok: true, count });
  });

  app.get('/api/admin/users', requirePerm('users'), (_req, res) => {
    res.json({ ok: true, users: listAllUsers(isUserOnline) });
  });

  app.get('/api/admin/reports', requirePerm('reports'), (_req, res) => {
    res.json({ ok: true, ...listReports() });
  });

  app.post('/api/admin/reports/:reportId/review', requirePerm('reports'), (req, res) => {
    const reportId = String(req.params.reportId ?? '').trim();
    const action = req.body?.action;
    if (action !== 'ban' && action !== 'warn' && action !== 'dismiss') {
      res.status(400).json({ ok: false, message: 'إجراء غير صالح.' });
      return;
    }
    const adminNote = sanitizePlainText(req.body?.adminNote, 300);
    const result = reviewReport(reportId, action, adminNote);
    if (!result) {
      res.status(404).json({ ok: false, message: 'البلاغ غير موجود.' });
      return;
    }
    if (result.userBanned) {
      enforceActiveBanOnUser(result.targetUserId, result.banReason);
    }
    res.json({ ok: true, report: result.report, userBanned: result.userBanned });
  });

  // --- Friends & DMs HTTP API (strictly token-authenticated for mutations & private reads) ---
  app.post('/api/friends/sync', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      // Fresh anonymous fallback token issuance if client had stale unsigned uuid
      const freshId = `u_${crypto.randomUUID()}`;
      const freshToken = signUserToken(freshId);
      const user = getOrCreateUser(freshId);
      const snap = getFriendsSnapshot(freshId, isUserOnline);
      res.json({
        ok: true,
        reissuedUserId: freshId,
        userToken: freshToken,
        shortCode: user.shortCode,
        friends: snap.friends,
        pending: snap.pending,
      });
      return;
    }
    const gender = req.body?.gender === 'boy' || req.body?.gender === 'girl' ? req.body.gender : null;
    const user = getOrCreateUser(auth.userId, gender);

    if (req.body?.touchPresence !== false) {
      const wasOnline = isUserOnline(auth.userId);
      httpOnlinePresence.set(auth.userId, Date.now() + PRESENCE_TTL_MS);
      touchUser(auth.userId);
      if (!wasOnline) {
        broadcastPresenceToFriends(auth.userId, true);
      }
    }

    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    res.json({
      ok: true,
      userToken: auth.userToken,
      shortCode: user.shortCode,
      friends: snap.friends,
      pending: snap.pending,
    });
  });

  app.post('/api/friends/offline', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (auth) {
      httpOnlinePresence.delete(auth.userId);
      if (!isUserOnline(auth.userId)) {
        broadcastPresenceToFriends(auth.userId, false);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/friends/respond', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const fromUserId = typeof req.body?.fromUserId === 'string' ? req.body.fromUserId.trim() : '';
    const accept = Boolean(req.body?.accept);
    if (!auth || !isValidUserId(fromUserId)) {
      res.status(401).json({ ok: false });
      return;
    }
    const result = respondFriendRequest(auth.userId, fromUserId, accept);
    if (result.accepted) {
      sendToUser(fromUserId, {
        type: 'friend:connected',
        friendUserId: auth.userId,
        friendGender: result.userGender,
        addedAt: result.addedAt,
      });
      const fromSnap = getFriendsSnapshot(fromUserId, isUserOnline);
      sendToUser(fromUserId, { type: 'friend:list', ...fromSnap });
    }
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    res.json({ ok: true, ...snap });
  });

  app.post('/api/friends/dm/history', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(401).json({ ok: false, messages: [] });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, messages: [], message: 'غير مصرح بعرض هذه المحادثة.' });
      return;
    }
    res.json({ ok: true, messages: getDmHistory(auth.userId, friendUserId) });
  });

  app.post('/api/friends/dm/send', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    const text = sanitizePlainText(req.body?.text, 1000);
    if (!auth || !isValidUserId(friendUserId) || !text) {
      res.status(401).json({ ok: false, message: 'بيانات غير مكتملة أو جلسة منتهية.' });
      return;
    }
    if (!dmSendLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: 'أرسلت رسائل كثيرة بسرعة. تمهّل قليلاً.' });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, message: 'لستم أصدقاء بعد.' });
      return;
    }
    const mod = checkMessageModeration(text, getModerationPolicy());
    if (!mod.allowed) {
      res.status(400).json({ ok: false, message: mod.reason, supportNotice: Boolean(mod.supportNotice) });
      return;
    }
    const tb = getActiveTempBan(auth.userId);
    if (tb.active) {
      res.status(403).json({
        ok: false,
        message: `حسابك محظور مؤقتاً لمدة ${Math.ceil(tb.remainingSec / 60)} دقيقة: ${tb.reason}`,
      });
      return;
    }
    const recipient = getUser(friendUserId);
    const sender = getUser(auth.userId);
    if (recipient?.secretMode && sender?.staffRole !== 'owner' && checkNameQuestionViolation(text)) {
      const banMin = Math.max(1, getSecurityConfig().secretNameBanMinutes || 15);
      const bannedInfo = setUserTempBan(
        auth.userId,
        banMin,
        'محاولة السؤال عن اسم مستخدم مفعّل للوضع السري',
        'SECRET_NAME_VIOLATION'
      );
      res.status(403).json({
        ok: false,
        tempBanned: true,
        until: bannedInfo?.until,
        remainingSec: bannedInfo?.remainingSec,
        message: `الوضع السري مفعّل لهذا الشخص! تم حظرك مؤقتاً لمدة ${banMin} دقيقة.`,
      });
      return;
    }
    const msg = appendDmMessage(auth.userId, friendUserId, text);
    if (!msg) {
      res.status(400).json({ ok: false, message: 'تعذر حفظ الرسالة.' });
      return;
    }
    sendToUser(friendUserId, {
      type: 'friend:dm_received',
      friendUserId: auth.userId,
      message: msg,
    });
    res.json({ ok: true, message: msg });
  });

  app.post('/api/friends/remove', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    removeFriend(auth.userId, friendUserId);
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    sendToUser(friendUserId, { type: 'friend:list', ...getFriendsSnapshot(friendUserId, isUserOnline) });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/friends/block', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    if (!auth || !isValidUserId(targetUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    blockUserForUser(auth.userId, targetUserId);
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    sendToUser(targetUserId, { type: 'friend:list', ...getFriendsSnapshot(targetUserId, isUserOnline) });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/friends/unblock', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    if (!auth || !isValidUserId(targetUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    unblockUserForUser(auth.userId, targetUserId);
    res.json({ ok: true, ...getFriendsSnapshot(auth.userId, isUserOnline) });
  });

  app.post('/api/friends/pin', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    const pinned = togglePinFriend(auth.userId, friendUserId);
    res.json({ ok: true, pinned, ...getFriendsSnapshot(auth.userId, isUserOnline) });
  });

  app.post('/api/friends/report', (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(401).json({ ok: false, message: 'جلسة غير صالحة أو بيانات غير مكتملة.' });
      return;
    }
    if (friendUserId === auth.userId) {
      res.status(400).json({ ok: false, message: 'لا يمكنك الإبلاغ عن نفسك.' });
      return;
    }
    if (!reportLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: 'تم بلوغ الحد المؤقت لإرسال البلاغات. حاول لاحقاً.' });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, message: 'يمكنك الإبلاغ عن الأصدقاء أو داخل المحادثة المباشرة فقط.' });
      return;
    }
    const reporter = getOrCreateUser(auth.userId);
    const reported = getUser(friendUserId);
    if (!reported) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    const history = getDmHistory(auth.userId, friendUserId).slice(-20).map((m) => ({
      senderUserId: m.senderId,
      senderShortCode: m.senderId === reporter.userId ? reporter.shortCode : reported.shortCode,
      text: m.text,
      timestamp: m.timestamp,
    }));
    createReportRecord({
      reporterUserId: reporter.userId,
      reporterShortCode: reporter.shortCode,
      reportedUserId: reported.userId,
      reportedShortCode: reported.shortCode,
      reportedGender: reported.gender,
      reason: sanitizePlainText(req.body?.reason, 120) || 'إساءة في رسائل الأصدقاء',
      details: sanitizePlainText(req.body?.details, 400),
      transcript: history,
    });
    recordUserReport(reported.userId);
    res.json({ ok: true, message: 'تم إرسال البلاغ لمراجعة الإدارة بسرية تامة.' });
  });

  // Block direct access to sensitive internal paths before static/SPA fallback
  app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    if (
      p === '/.env' ||
      p.startsWith('/.env') ||
      p.startsWith('/.git') ||
      p.startsWith('/data/') ||
      p === '/data' ||
      p.startsWith('/server/') ||
      p === '/server.ts' ||
      p === '/server.js' ||
      p === '/package.json' ||
      p === '/bun.lock' ||
      p === '/tsconfig.json' ||
      p === '/metadata.json' ||
      p === '/render.yaml'
    ) {
      res.status(404).json({ ok: false, message: 'غير موجود.' });
      return;
    }
    next();
  });

  // Unknown API route returns clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, message: 'المسار غير موجود.' });
  });

  // Global error handler — prevents stack trace or malformed-JSON details from leaking
  app.use(
    (
      err: { type?: string; status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err?.type === 'entity.parse.failed') {
        res.status(400).json({ ok: false, message: 'صيغة البيانات المرسلة غير صالحة.' });
        return;
      }
      if (err?.type === 'entity.too.large') {
        res.status(413).json({ ok: false, message: 'حجم الطلب أكبر من الحد المسموح.' });
        return;
      }
      res.status(err?.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
        ok: false,
        message: 'حدث خطأ غير متوقع في الخادم.',
      });
    }
  );

  // --- Vite / Static Frontend ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'deny' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      if (!isAllowedOrigin(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      const { ipHash, ipMasked } = getIpIdentity(req);
      if (isIpHashBlocked(ipHash)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      if (!wsUpgradeLimiter.check(ipHash).allowed || countWsByIpHash(ipHash) >= MAX_WS_CONNECTIONS_PER_IP) {
        logSecurityEvent({
          type: 'FLOOD_BLOCK',
          severity: 'warn',
          summary: 'رفض اتصال WebSocket لتجاوز حد الاتصالات المتزامنة',
          ipMasked,
        });
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
        socket.destroy();
        return;
      }

      const secCfg = getSecurityConfig();
      const expatPass = url.searchParams.get('expatPass') || extractExpatHeader(req);
      const hasExpat = verifyExpatToken(expatPass);
      const geo = await checkRequestGeo(req, hasExpat, {
        iraqOnlyEnabled: secCfg.iraqOnlyEnabled,
        blockVpn: secCfg.blockVpn,
      });

      if (!geo.allowed) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage, url: URL) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const resumeId = url.searchParams.get('resumeId');
    const reconnectToken = url.searchParams.get('token');
    const userTokenParam = url.searchParams.get('userToken');
    const userUuidParam = url.searchParams.get('userUuid');

    let userId = verifyUserToken(userTokenParam);
    if (!userId && isValidUserId(userUuidParam)) {
      const candidate = userUuidParam.trim();
      // Allow unsigned UUID only if account is brand new (never allow impersonating existing user!)
      if (!getUser(candidate)) {
        userId = candidate;
      }
    }
    if (!userId) {
      userId = `u_${crypto.randomUUID()}`;
    }

    const storedUser = getOrCreateUser(userId);
    const issuedUserToken = signUserToken(userId);

    let session: ClientSession | null = null;
    let resumed = false;

    if (resumeId && reconnectToken) {
      const existing = sessions.get(resumeId);
      if (existing && existing.reconnectToken === reconnectToken && existing.userId === userId) {
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        if (existing.ws && existing.ws !== ws) {
          try {
            existing.ws.close();
          } catch {
            // ignore
          }
        }
        existing.ws = ws;
        existing.ipHash = ipHash;
        existing.ipMasked = ipMasked;
        session = existing;
        resumed = true;
      }
    }

    if (!session) {
      const clientId = `c_${crypto.randomBytes(8).toString('hex')}`;
      const newReconnectToken = crypto.randomBytes(16).toString('hex');
      session = {
        clientId,
        reconnectToken: newReconnectToken,
        userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        gender: storedUser.gender,
        role: storedUser.role || 'chat',
        interests: [],
        ipHash,
        ipMasked,
        ws,
        phase: 'idle',
        roomId: null,
        lastPartnerUserId: null,
        skipTimestamps: [],
        cooldownUntil: 0,
        queuedAt: 0,
        disconnectTimer: null,
      };
      sessions.set(clientId, session);
    }

    const activeSess = session;

    let set = userToClients.get(userId);
    const wasOnline = isUserOnline(userId);
    if (!set) {
      set = new Set();
      userToClients.set(userId, set);
    }
    set.add(activeSess.clientId);

    if (!wasOnline) {
      broadcastPresenceToFriends(userId, true);
    }
    broadcastOnlineCount();

    if (storedUser.banned) {
      sendJson(ws, {
        type: 'session:banned',
        message: 'تم حظر وصولك مؤقتاً بسبب مخالفة قواعد المجتمع.',
        banReason: storedUser.banReason || 'مخالفة قواعد المجتمع',
        shortCode: storedUser.shortCode,
      });
    } else if (resumed) {
      const room = activeSess.roomId ? rooms.get(activeSess.roomId) : null;
      let partnerShortCode: string | null = null;
      let partnerGender: Gender | null = null;
      let partnerRole: ChatRole = 'chat';
      let partnerBadge = null;
      let partnerStaffRole = null;
      let partnerBio = '';
      let partnerTrustScore = 100;
      let partnerGratitudeCount = 0;
      const secCfg = getSecurityConfig();
      let skipUnlockAt = 0;
      let partnerDisplayName = '';
      let partnerSecretMode = false;
      let partnerOwnerTagline = '';
      if (room) {
        const partnerId = getPartnerClientId(room, activeSess.clientId);
        const partnerSess = sessions.get(partnerId);
        const partnerUser = partnerSess ? getUser(partnerSess.userId) : undefined;
        partnerShortCode = partnerSess?.shortCode ?? null;
        partnerGender = partnerSess?.gender ?? null;
        partnerRole = partnerSess?.role ?? 'chat';
        partnerBadge = partnerUser?.badge || null;
        partnerStaffRole = partnerUser?.staffRole || null;
        partnerBio = partnerUser?.bio || '';
        partnerSecretMode = Boolean(partnerUser?.secretMode);
        partnerDisplayName = partnerSecretMode ? '' : partnerUser?.displayName || '';
        partnerOwnerTagline = partnerUser?.staffRole === 'owner' ? getOwnerTagline() : '';
        partnerTrustScore = partnerUser?.reputation ?? 100;
        partnerGratitudeCount = partnerUser?.gratitudeCount || 0;
        skipUnlockAt = room.matchedAt + Math.max(0, secCfg.minChatSecondsBeforeSkip || 0) * 1000;
        sendToClient(partnerId, { type: 'chat:partner_reconnected' });
      }
      sendJson(ws, {
        type: 'session:resumed',
        clientId: activeSess.clientId,
        reconnectToken: activeSess.reconnectToken,
        userId: activeSess.userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        selfBadge: storedUser.badge || null,
        selfStaffRole: storedUser.staffRole || null,
        selfBio: storedUser.bio || '',
        selfDisplayName: storedUser.displayName || '',
        selfSecretMode: Boolean(storedUser.secretMode),
        announcement: getAnnouncement(),
        ads: getPublicAds(),
        launch: getPublicLaunchConfig(),
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        phase: activeSess.phase,
        partnerGender,
        partnerRole,
        partnerShortCode,
        partnerBadge,
        partnerStaffRole,
        partnerBio,
        partnerDisplayName,
        partnerSecretMode,
        partnerOwnerTagline,
        partnerTrustScore,
        partnerGratitudeCount,
        skipUnlockAt,
        minChatSecondsBeforeSkip: secCfg.minChatSecondsBeforeSkip,
        liveHarmony: room
          ? computeLiveHarmony(
              room,
              activeSess,
              sessions.get(getPartnerClientId(room, activeSess.clientId))
            )
          : null,
        game: room ? personalizeGameState(room, activeSess.clientId) : null,
        pendingInvite: room?.pendingInvite
          ? {
              game: room.pendingInvite.game,
              from: room.pendingInvite.fromClientId === activeSess.clientId ? 'self' : 'stranger',
            }
          : null,
      });
    } else {
      sendJson(ws, {
        type: 'session:ready',
        clientId: activeSess.clientId,
        reconnectToken: activeSess.reconnectToken,
        userId: activeSess.userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        selfBadge: storedUser.badge || null,
        selfStaffRole: storedUser.staffRole || null,
        selfBio: storedUser.bio || '',
        selfDisplayName: storedUser.displayName || '',
        selfSecretMode: Boolean(storedUser.secretMode),
        announcement: getAnnouncement(),
        ads: getPublicAds(),
        launch: getPublicLaunchConfig(),
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        minChatSecondsBeforeSkip: getSecurityConfig().minChatSecondsBeforeSkip,
      });
    }

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (isIpHashBlocked(activeSess.ipHash)) {
        sendJson(ws, {
          type: 'session:banned',
          message: 'تم حظر هذه الشبكة بواسطة درع الحماية.',
          banReason: 'عنوان الشبكة محظور إدارياً',
          shortCode: activeSess.shortCode,
        });
        return;
      }

      const latestUser = getUser(activeSess.userId);
      if (latestUser?.banned) {
        sendJson(ws, {
          type: 'session:banned',
          message: 'تم حظر حسابك بسبب مخالفة قواعد المجتمع.',
          banReason: latestUser.banReason || 'مخالفة قواعد المجتمع',
          shortCode: latestUser.shortCode,
        });
        return;
      }

      const activeTempBan = getActiveTempBan(activeSess.userId);
      if (activeTempBan.active && type !== 'session:bye') {
        sendJson(ws, {
          type: 'session:temp_banned',
          until: activeTempBan.until,
          remainingSec: activeTempBan.remainingSec,
          reason: activeTempBan.reason,
        });
        return;
      }

      switch (type) {
        case 'gender:set': {
          const g = msg.gender === 'boy' || msg.gender === 'girl' ? msg.gender : null;
          if (g) {
            activeSess.gender = g;
            getOrCreateUser(activeSess.userId, g);
          }
          break;
        }

        case 'role:set': {
          const r = typeof msg.role === 'string' && ALLOWED_ROLES.has(msg.role as ChatRole)
            ? (msg.role as ChatRole)
            : null;
          if (r) {
            activeSess.role = r;
            setUserRole(activeSess.userId, r);
          }
          break;
        }

        case 'queue:join': {
          const secCfg = getSecurityConfig();
          const currentUserRecord = getUser(activeSess.userId);
          const isStaffUser =
            currentUserRecord?.staffRole === 'owner' || currentUserRecord?.staffRole === 'admin';
          if (secCfg.maintenanceMode && !isStaffUser) {
            sendJson(ws, {
              type: 'site:maintenance',
              maintenanceMode: true,
              maintenanceMessage: secCfg.maintenanceMessage,
              maintenanceEta: secCfg.maintenanceEta,
            });
            return;
          }
          if (activeSess.cooldownUntil > Date.now()) {
            sendJson(ws, {
              type: 'queue:cooldown',
              cooldownUntil: activeSess.cooldownUntil,
              message: 'تتخطى المحادثات بسرعة شديدة. يرجى الانتظار قليلاً قبل البحث مجدداً.',
            });
            return;
          }
          if (activeSess.roomId) {
            const activeRoom = rooms.get(activeSess.roomId);
            const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);
            if (activeRoom && minSkipSec > 0) {
              const unlockAt = activeRoom.matchedAt + minSkipSec * 1000;
              if (Date.now() < unlockAt) {
                const remaining = Math.ceil((unlockAt - Date.now()) / 1000);
                sendJson(ws, {
                  type: 'chat:skip_locked',
                  unlockAt,
                  remainingSec: remaining,
                  message: `امنح الجلسة فرصة قصيرة! البحث عن شخص جديد متاح بعد ${remaining} ثانية.`,
                });
                return;
              }
            }
            endChatForClient(activeSess.clientId, 'skip');
          }
          if (typeof msg.role === 'string' && ALLOWED_ROLES.has(msg.role as ChatRole)) {
            activeSess.role = msg.role as ChatRole;
            setUserRole(activeSess.userId, activeSess.role);
          }
          const ints = Array.isArray(msg.interests)
            ? msg.interests.filter((i): i is string => typeof i === 'string' && INTEREST_MAP.has(i))
            : [];
          activeSess.interests = [...new Set(ints)];
          activeSess.phase = 'searching';
          activeSess.queuedAt = Date.now();
          if (!waitingQueue.includes(activeSess.clientId)) {
            waitingQueue.push(activeSess.clientId);
          }
          sendJson(ws, {
            type: 'queue:searching',
            role: activeSess.role,
            roleLabel: ROLE_LABELS[activeSess.role],
          });
          tryMatchmaking();
          break;
        }

        case 'queue:leave': {
          removeFromQueue(activeSess.clientId);
          if (activeSess.phase === 'searching') {
            activeSess.phase = 'idle';
          }
          break;
        }

        case 'chat:typing': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendToClient(partnerId, {
            type: 'chat:typing',
            isTyping: Boolean(msg.isTyping),
          });
          break;
        }

        case 'chat:react': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const messageId = sanitizePlainText(msg.messageId, 64);
          const emoji = typeof msg.emoji === 'string' ? msg.emoji : '';
          if (!messageId || !ALLOWED_REACTIONS.has(emoji)) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          room.reactionsCount = (room.reactionsCount || 0) + 1;
          sendJson(ws, { type: 'chat:reaction', messageId, emoji, from: 'self' });
          sendToClient(partnerId, { type: 'chat:reaction', messageId, emoji, from: 'stranger' });
          const live = computeLiveHarmony(room, activeSess, sessions.get(partnerId));
          sendJson(ws, { type: 'chat:harmony_live', liveHarmony: live });
          sendToClient(partnerId, { type: 'chat:harmony_live', liveHarmony: live });
          break;
        }

        case 'chat:message': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const text = sanitizePlainText(msg.text, 1000);
          const clientMsgId = typeof msg.clientMsgId === 'string' ? msg.clientMsgId.slice(0, 64) : undefined;
          const replyTo =
            msg.replyTo && typeof msg.replyTo === 'object'
              ? {
                  id: sanitizePlainText((msg.replyTo as Record<string, unknown>).id, 64),
                  text: sanitizePlainText((msg.replyTo as Record<string, unknown>).text, 120),
                  sender:
                    (msg.replyTo as Record<string, unknown>).sender === 'self'
                      ? 'self'
                      : 'stranger',
                }
              : null;
          if (!text) return;

          const secCfg = getSecurityConfig();
          if (secCfg.antiFlood) {
            const floodRes = floodGuard.inspect(activeSess.clientId, text);
            if (!floodRes.allowed) {
              logSecurityEvent({
                type: 'FLOOD_BLOCK',
                severity: 'warn',
                summary: `منع سبام/تكرار (${floodRes.reason}) من #${activeSess.shortCode}`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked,
              });
              sendJson(ws, {
                type: 'chat:message_blocked',
                clientMsgId,
                category: floodRes.reason,
                message: floodRes.message || 'يرجى التمهّل في إرسال الرسائل.',
              });
              return;
            }
          }

          const mod = checkMessageModeration(text, getModerationPolicy());
          if (!mod.allowed) {
            sendJson(ws, {
              type: 'chat:message_blocked',
              clientMsgId,
              category: mod.category,
              supportNotice: Boolean(mod.supportNotice),
              message: mod.reason || 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.',
            });
            // Never punish users expressing self-harm distress — show compassionate support only
            if (!mod.supportNotice) {
              logSecurityEvent({
                type: 'MODERATION_BLOCK',
                severity: mod.severity === 'high' ? 'high' : 'warn',
                summary: `حجب رسالة (${mod.category}) من #${activeSess.shortCode}`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked,
              });
              const banRes = recordModerationStrike(activeSess.userId);
              if (banRes.banned) {
                endChatForClient(activeSess.clientId, 'bye');
                sendJson(ws, {
                  type: 'session:banned',
                  message: 'تم حظر حسابك بسبب تكرار إرسال محتوى مخالف.',
                  banReason: banRes.banReason,
                  shortCode: activeSess.shortCode,
                });
              }
            }
            return;
          }

          const msgId = `m_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const timestamp = Date.now();
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSessCheck = sessions.get(partnerId);
          const partnerUserCheck = partnerSessCheck ? getUser(partnerSessCheck.userId) : undefined;
          const senderUser = getUser(activeSess.userId);

          // Strict Secret Mode Guard: instant temp-ban if asking about a protected partner's name
          if (
            partnerUserCheck?.secretMode &&
            senderUser?.staffRole !== 'owner' &&
            checkNameQuestionViolation(text)
          ) {
            const banMin = Math.max(1, secCfg.secretNameBanMinutes || 15);
            const tb = setUserTempBan(
              activeSess.userId,
              banMin,
              'السؤال عن اسم مستخدم مفعّل للوضع السري',
              'SECRET_NAME_VIOLATION'
            );
            cleanupRoom(room.id);
            activeSess.roomId = null;
            activeSess.phase = 'ended';
            if (partnerSessCheck) {
              partnerSessCheck.roomId = null;
              partnerSessCheck.phase = 'ended';
              sendToClient(partnerId, {
                type: 'chat:partner_left',
                reason: 'secret_mode_violation',
                message:
                  'درع الوضع السري حماك: أنهينا الجلسة وحظرنا الطرف المقابل مؤقتاً تلقائياً لأنه سأل عن اسمك.',
              });
            }
            sendJson(ws, {
              type: 'session:temp_banned',
              until: tb?.until || Date.now() + banMin * 60_000,
              remainingSec: tb?.remainingSec || banMin * 60,
              reason: `الوضع السري مفعّل عند الطرف المقابل! يُمنع السؤال عن الاسم — تم حظرك مؤقتاً لمدة ${banMin} دقيقة.`,
            });
            broadcastOnlineCount();
            return;
          }

          room.transcript.push({
            senderUserId: activeSess.userId,
            senderShortCode: activeSess.shortCode,
            text,
            timestamp,
          });
          if (room.transcript.length > 30) {
            room.transcript = room.transcript.slice(-30);
          }

          sendJson(ws, {
            type: 'chat:message',
            id: msgId,
            clientMsgId,
            text,
            sender: 'self',
            senderBadge: senderUser?.badge || null,
            senderStaffRole: senderUser?.staffRole || null,
            timestamp,
            replyTo: replyTo?.id && replyTo.text ? replyTo : undefined,
          });
          sendToClient(partnerId, {
            type: 'chat:message',
            id: msgId,
            text,
            sender: 'stranger',
            senderBadge: senderUser?.badge || null,
            senderStaffRole: senderUser?.staffRole || null,
            timestamp,
            replyTo:
              replyTo?.id && replyTo.text
                ? {
                    ...replyTo,
                    sender: replyTo.sender === 'self' ? 'stranger' : 'self',
                  }
                : undefined,
          });
          const liveHarmony = computeLiveHarmony(room, activeSess, partnerSessCheck);
          sendJson(ws, { type: 'chat:harmony_live', liveHarmony });
          sendToClient(partnerId, { type: 'chat:harmony_live', liveHarmony });
          break;
        }

        case 'chat:moderation_hit': {
          const banRes = recordModerationStrike(activeSess.userId);
          if (banRes.banned) {
            endChatForClient(activeSess.clientId, 'bye');
            sendJson(ws, {
              type: 'session:banned',
              message: 'تم حظر حسابك بسبب تكرار المخالفات.',
              banReason: banRes.banReason,
              shortCode: activeSess.shortCode,
            });
          }
          break;
        }

        case 'chat:open_topic': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const now = Date.now();
          if (room.topicCooldownUntil > now) {
            sendJson(ws, {
              type: 'chat:topic_cooldown',
              cooldownUntil: room.topicCooldownUntil,
            });
            return;
          }
          const topic = pickRandomIcebreaker(room.lastIcebreakerText);
          room.lastIcebreakerText = topic;
          room.topicCooldownUntil = now + 10_000;
          const payload = {
            type: 'chat:icebreaker',
            id: `ice_${now}_${crypto.randomBytes(2).toString('hex')}`,
            text: topic,
            timestamp: now,
            cooldownUntil: room.topicCooldownUntil,
          };
          sendToClient(room.clients[0], payload);
          sendToClient(room.clients[1], payload);
          break;
        }

        case 'chat:skip': {
          const now = Date.now();
          const secCfg = getSecurityConfig();
          const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);

          if (activeSess.roomId && minSkipSec > 0) {
            const room = rooms.get(activeSess.roomId);
            if (room) {
              const unlockAt = room.matchedAt + minSkipSec * 1000;
              if (now < unlockAt) {
                const remaining = Math.ceil((unlockAt - now) / 1000);
                logSecurityEvent({
                  type: 'FAST_SKIP_BLOCK',
                  severity: 'info',
                  summary: `منع تخطي سريع من #${activeSess.shortCode} (متبقي ${remaining}ث)`,
                  actorShortCode: activeSess.shortCode,
                  ipMasked: activeSess.ipMasked,
                });
                sendJson(ws, {
                  type: 'chat:skip_locked',
                  unlockAt,
                  remainingSec: remaining,
                  message: `امنح الجلسة فرصة! التخطي متاح بعد ${remaining} ثانية حتى لا تُحرم من حوار حقيقي.`,
                });
                return;
              }
            }
          }

          // Track quick consecutive skips even right after unlock (prevents gender-hunting churn)
          const roomRef = activeSess.roomId ? rooms.get(activeSess.roomId) : null;
          const chatDurationMs = roomRef ? now - roomRef.matchedAt : 0;
          const wasQuickSkip = chatDurationMs < (minSkipSec + 15) * 1000;

          endChatForClient(activeSess.clientId, 'skip');

          if (wasQuickSkip) {
            activeSess.skipTimestamps = activeSess.skipTimestamps.filter((ts) => now - ts < 180_000);
            activeSess.skipTimestamps.push(now);
            const limit = Math.max(1, secCfg.fastSkipLimit || 3);
            if (activeSess.skipTimestamps.length >= limit) {
              const cooldownSec = Math.max(10, secCfg.fastSkipCooldownSec || 45);
              activeSess.cooldownUntil = now + cooldownSec * 1000;
              activeSess.skipTimestamps = [];
              logSecurityEvent({
                type: 'FAST_SKIP_BLOCK',
                severity: 'warn',
                summary: `تجميد بحث مؤقت (${cooldownSec}ث) للمستخدم #${activeSess.shortCode} بسبب التخطي المتكرر`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked,
              });
              sendJson(ws, {
                type: 'queue:cooldown',
                cooldownUntil: activeSess.cooldownUntil,
                message: `لاحظنا تخطياً متكرراً وسريعاً. يرجى الانتظار ${cooldownSec} ثانية قبل البحث مجدداً.`,
              });
            }
          }
          break;
        }

        case 'chat:gratitude': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.gratitudeGivenBy.includes(activeSess.userId)) return;
          const tagRaw = String(msg.tag || '');
          const tag =
            tagRaw === 'heard' || tagRaw === 'kind' || tagRaw === 'funny' || tagRaw === 'wise'
              ? tagRaw
              : 'heard';
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (!partnerSess) return;
          room.gratitudeGivenBy.push(activeSess.userId);
          const updated = recordGratitudeStamp(partnerSess.userId, tag);
          const labels: Record<string, string> = {
            heard: 'سمعني بصدق',
            kind: 'كلامه مريح ولطيف',
            funny: 'دمه خفيف وونّسني',
            wise: 'كلامه حكيم وواقعي',
          };
          sendJson(ws, { type: 'chat:gratitude_sent', tag, label: labels[tag] });
          sendToClient(partnerId, {
            type: 'chat:gratitude_received',
            tag,
            label: labels[tag],
            trustScore: updated?.trustScore ?? 100,
            gratitudeCount: updated?.gratitudeCount ?? 1,
          });
          const live = computeLiveHarmony(room, activeSess, partnerSess);
          sendJson(ws, { type: 'chat:harmony_live', liveHarmony: live });
          sendToClient(partnerId, { type: 'chat:harmony_live', liveHarmony: live });
          break;
        }

        case 'chat:report': {
          const reason = sanitizePlainText(msg.reason, 120) || 'سلوك غير لائق';
          const details = sanitizePlainText(msg.details, 400);
          endChatForClient(activeSess.clientId, 'report', { reason, details });
          break;
        }

        case 'session:bye': {
          endChatForClient(activeSess.clientId, 'bye');
          break;
        }

        // --- Mini-Games ---
        case 'game:invite': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game) return;
          const game = msg.game === 'xo' || msg.game === 'rps' ? msg.game : null;
          if (!game) return;
          room.pendingInvite = { game, fromClientId: activeSess.clientId };
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendJson(ws, { type: 'game:invite', game, from: 'self' });
          sendToClient(partnerId, { type: 'game:invite', game, from: 'stranger' });
          break;
        }

        case 'game:accept': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.pendingInvite) return;
          if (room.pendingInvite.fromClientId === activeSess.clientId) return;
          const gameType = room.pendingInvite.game;
          room.pendingInvite = null;
          const [c1, c2] = room.clients;

          if (gameType === 'xo') {
            const firstIsX = Math.random() < 0.5;
            room.game = {
              type: 'xo',
              symbols: {
                [c1]: firstIsX ? 'X' : 'O',
                [c2]: firstIsX ? 'O' : 'X',
              },
              turn: 'X',
              board: Array(9).fill(null),
              winner: null,
              winningLine: null,
              scores: { [c1]: 0, [c2]: 0 },
            };
          } else {
            room.game = {
              type: 'rps',
              round: 1,
              picks: { [c1]: null, [c2]: null },
              winnerClientId: null,
              scores: { [c1]: 0, [c2]: 0 },
            };
          }

          sendToClient(c1, { type: 'game:invite_cleared' });
          sendToClient(c2, { type: 'game:invite_cleared' });
          broadcastGameState(room);
          break;
        }

        case 'game:decline': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.pendingInvite) return;
          room.pendingInvite = null;
          sendToClient(room.clients[0], { type: 'game:invite_cleared', declined: true });
          sendToClient(room.clients[1], { type: 'game:invite_cleared', declined: true });
          break;
        }

        case 'game:close': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          room.game = null;
          room.pendingInvite = null;
          sendToClient(room.clients[0], { type: 'game:state', game: null });
          sendToClient(room.clients[1], { type: 'game:state', game: null });
          break;
        }

        case 'game:xo_move': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== 'xo') return;
          const g = room.game;
          const idx = typeof msg.index === 'number' ? msg.index : -1;
          if (idx < 0 || idx > 8 || g.winner !== null) return;
          const mySymbol = g.symbols[activeSess.clientId];
          if (g.turn !== mySymbol || g.board[idx] !== null) return;

          g.board[idx] = mySymbol;
          const evalRes = evaluateXoBoard(g.board);
          if (evalRes.winner) {
            g.winner = evalRes.winner;
            g.winningLine = evalRes.line;
            if (evalRes.winner === mySymbol) {
              g.scores[activeSess.clientId] = (g.scores[activeSess.clientId] || 0) + 1;
            }
          } else {
            g.turn = g.turn === 'X' ? 'O' : 'X';
          }
          broadcastGameState(room);
          break;
        }

        case 'game:xo_rematch': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== 'xo') return;
          const g = room.game;
          const [c1, c2] = room.clients;
          const oldC1 = g.symbols[c1];
          g.symbols[c1] = oldC1 === 'X' ? 'O' : 'X';
          g.symbols[c2] = oldC1 === 'X' ? 'X' : 'O';
          g.turn = 'X';
          g.board = Array(9).fill(null);
          g.winner = null;
          g.winningLine = null;
          broadcastGameState(room);
          break;
        }

        case 'game:rps_pick': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== 'rps') return;
          const g = room.game;
          const choice =
            msg.choice === 'rock' || msg.choice === 'paper' || msg.choice === 'scissors'
              ? msg.choice
              : null;
          if (!choice || g.picks[activeSess.clientId] !== null) return;

          g.picks[activeSess.clientId] = choice;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerPick = g.picks[partnerId];

          if (partnerPick) {
            const outcome = evaluateRps(choice, partnerPick);
            if (outcome === 'a') {
              g.winnerClientId = activeSess.clientId;
              g.scores[activeSess.clientId] = (g.scores[activeSess.clientId] || 0) + 1;
            } else if (outcome === 'b') {
              g.winnerClientId = partnerId;
              g.scores[partnerId] = (g.scores[partnerId] || 0) + 1;
            } else {
              g.winnerClientId = 'draw';
            }
          }
          broadcastGameState(room);
          break;
        }

        case 'game:rps_rematch': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== 'rps') return;
          const g = room.game;
          const [c1, c2] = room.clients;
          g.round += 1;
          g.picks = { [c1]: null, [c2]: null };
          g.winnerClientId = null;
          broadcastGameState(room);
          break;
        }

        // --- Friends ---
        case 'friend:sync':
        case 'friend:list': {
          const snap = getFriendsSnapshot(activeSess.userId, isUserOnline);
          sendJson(ws, { type: 'friend:list', ...snap });
          break;
        }

        case 'friend:request': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.friendEligible) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partner = sessions.get(partnerId);
          if (!partner) return;

          if (areFriends(activeSess.userId, partner.userId)) {
            sendJson(ws, {
              type: 'friend:connected',
              friendUserId: partner.userId,
              friendShortCode: partner.shortCode,
              friendGender: partner.gender,
              addedAt: Date.now(),
            });
            return;
          }

          room.friendRequestFrom = activeSess.clientId;
          addPendingFriendRequest(partner.userId, activeSess.userId, activeSess.gender);
          sendJson(ws, { type: 'friend:request_sent' });
          sendToClient(partnerId, {
            type: 'friend:request_received',
            fromUserId: activeSess.userId,
            fromShortCode: activeSess.shortCode,
            fromGender: activeSess.gender,
          });
          break;
        }

        case 'friend:respond': {
          const fromUserId = typeof msg.fromUserId === 'string' ? msg.fromUserId.trim() : '';
          const accept = Boolean(msg.accept);
          if (!isValidUserId(fromUserId)) return;

          const res = respondFriendRequest(activeSess.userId, fromUserId, accept);
          if (res.accepted) {
            const fromUser = getUser(fromUserId);
            sendJson(ws, {
              type: 'friend:connected',
              friendUserId: fromUserId,
              friendShortCode: fromUser?.shortCode || '',
              friendGender: res.friendGender,
              addedAt: res.addedAt,
            });
            sendToUser(fromUserId, {
              type: 'friend:connected',
              friendUserId: activeSess.userId,
              friendShortCode: activeSess.shortCode,
              friendGender: res.userGender,
              addedAt: res.addedAt,
            });
            sendJson(ws, { type: 'friend:list', ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
            sendToUser(fromUserId, { type: 'friend:list', ...getFriendsSnapshot(fromUserId, isUserOnline) });
          } else {
            sendJson(ws, { type: 'friend:request_declined' });
            sendJson(ws, { type: 'friend:list', ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
          }
          break;
        }

        case 'friend:dm_history': {
          const friendUserId = typeof msg.friendUserId === 'string' ? msg.friendUserId.trim() : '';
          if (!isValidUserId(friendUserId)) return;
          sendJson(ws, {
            type: 'friend:dm_history',
            friendUserId,
            messages: getDmHistory(activeSess.userId, friendUserId),
          });
          break;
        }

        case 'friend:dm_send': {
          const friendUserId = typeof msg.friendUserId === 'string' ? msg.friendUserId.trim() : '';
          const text = sanitizePlainText(msg.text, 1000);
          if (!isValidUserId(friendUserId) || !text) return;
          if (!areFriends(activeSess.userId, friendUserId)) {
            sendJson(ws, { type: 'error', message: 'لستم أصدقاء بعد.' });
            return;
          }
          const mod = checkMessageModeration(text, getModerationPolicy());
          if (!mod.allowed) {
            sendJson(ws, {
              type: 'chat:message_blocked',
              supportNotice: Boolean(mod.supportNotice),
              message: mod.reason || 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.',
            });
            return;
          }
          const recipient = getUser(friendUserId);
          const sender = getUser(activeSess.userId);
          if (
            recipient?.secretMode &&
            sender?.staffRole !== 'owner' &&
            checkNameQuestionViolation(text)
          ) {
            const banMin = Math.max(1, getSecurityConfig().secretNameBanMinutes || 15);
            const tb = setUserTempBan(
              activeSess.userId,
              banMin,
              'السؤال عن اسم صديق مفعّل للوضع السري',
              'SECRET_NAME_VIOLATION'
            );
            sendJson(ws, {
              type: 'session:temp_banned',
              until: tb?.until || Date.now() + banMin * 60_000,
              remainingSec: tb?.remainingSec || banMin * 60,
              reason: `الوضع السري مفعّل عند الطرف المقابل! تم حظرك مؤقتاً لمدة ${banMin} دقيقة.`,
            });
            return;
          }
          const saved = appendDmMessage(activeSess.userId, friendUserId, text);
          if (!saved) return;
          sendJson(ws, {
            type: 'friend:dm_sent',
            friendUserId,
            message: saved,
          });
          sendToUser(friendUserId, {
            type: 'friend:dm_received',
            friendUserId: activeSess.userId,
            message: saved,
          });
          break;
        }

        case 'chat:block_partner': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (partnerSess) {
            blockUserForUser(activeSess.userId, partnerSess.userId);
          }
          endChatForClient(activeSess.clientId, 'skip');
          sendJson(ws, { type: 'friend:list', ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
          break;
        }

        case 'owner:quick_action': {
          const me = getUser(activeSess.userId);
          if (me?.staffRole !== 'owner' || !activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (!partnerSess) return;
          const action = typeof msg.action === 'string' ? msg.action : '';
          if (action === 'warn') {
            sendToClient(partnerId, {
              type: 'chat:message_blocked',
              message: 'تنبيه رسمي من راعي الموقع: يرجى الالتزام بآداب الحوار في فضفض.',
            });
            sendJson(ws, { type: 'owner:action_done', message: 'تم إرسال تنبيه فوري للمقابل.' });
          } else if (action === 'temp_ban_15') {
            const tb = setUserTempBan(partnerSess.userId, 15, 'حظر سريع من راعي الموقع داخل الجلسة');
            endChatForClient(activeSess.clientId, 'bye');
            sendToClient(partnerId, {
              type: 'session:temp_banned',
              until: tb?.until,
              remainingSec: tb?.remainingSec,
              reason: tb?.reason,
            });
            sendJson(ws, { type: 'owner:action_done', message: 'تم حظر المستخدم مؤقتاً لمدة 15 دقيقة.' });
          } else if (action === 'gift_vip') {
            const vipBadge = { key: 'vip' as const, label: 'عضو مميز', color: 'emerald' as const, glow: true };
            setUserBadge(partnerSess.userId, vipBadge);
            sendToClient(partnerId, {
              type: 'profile:updated',
              badge: vipBadge,
              staffRole: getUser(partnerSess.userId)?.staffRole || null,
            });
            sendJson(ws, { type: 'owner:action_done', message: 'تم إهداء ودجت عضو مميز للطرف المقابل!' });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      if (activeSess.ws !== ws) return;
      activeSess.ws = null;
      broadcastOnlineCount();

      if (activeSess.roomId && activeSess.phase === 'chatting') {
        const room = rooms.get(activeSess.roomId);
        if (room) {
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendToClient(partnerId, { type: 'chat:partner_reconnecting' });
        }
      } else if (activeSess.phase === 'searching') {
        removeFromQueue(activeSess.clientId);
      }

      activeSess.disconnectTimer = setTimeout(() => {
        if (activeSess.ws) return;
        endChatForClient(activeSess.clientId, 'disconnect');
        floodGuard.clearClient(activeSess.clientId);
        sessions.delete(activeSess.clientId);

        const cset = userToClients.get(activeSess.userId);
        if (cset) {
          cset.delete(activeSess.clientId);
          if (cset.size === 0) userToClients.delete(activeSess.userId);
        }
        if (!isUserOnline(activeSess.userId)) {
          broadcastPresenceToFriends(activeSess.userId, false);
        }
        broadcastOnlineCount();
      }, RECONNECT_GRACE_MS);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Fadfad server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
