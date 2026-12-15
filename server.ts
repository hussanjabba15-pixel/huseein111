import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { checkRequestGeo, extractClientIp, maskIp } from './server/geo.js';
import { INTEREST_MAP, pickRandomIcebreaker } from './server/icebreakers.js';
import { checkMessageModeration } from './server/moderation.js';
import {
  addPendingFriendRequest,
  appendDmMessage,
  areFriends,
  banUserByAdmin,
  createReportRecord,
  deleteInvite,
  generateInvite,
  getAdminStatus,
  getDmHistory,
  getFriendsSnapshot,
  getOrCreateUser,
  getUser,
  isValidUserId,
  listAllUsers,
  listBannedUsers,
  listInvites,
  listReports,
  reconcileClientFriends,
  recordModerationStrike,
  recordUserReport,
  redeemInvite,
  respondFriendRequest,
  reviewReport,
  setupAdminPassword,
  signAdminToken,
  signUserToken,
  touchUser,
  unbanAllUsers,
  unbanUser,
  verifyAdminPassword,
  verifyAdminToken,
  verifyExpatToken,
  verifyUserToken,
  type Gender,
  type ReportTranscriptEntry,
} from './server/store.js';

dotenv.config();

type GameType = 'xo' | 'rps';
type RpsChoice = 'rock' | 'paper' | 'scissors';
type XoCell = 'X' | 'O' | null;

interface XoGameInternal {
  type: 'xo';
  symbols: Record<string, 'X' | 'O'>; // clientId -> symbol
  turn: 'X' | 'O';
  board: XoCell[];
  winner: 'X' | 'O' | 'draw' | null;
  winningLine: number[] | null;
  scores: Record<string, number>; // clientId -> score
}

interface RpsGameInternal {
  type: 'rps';
  round: number;
  picks: Record<string, RpsChoice | null>; // clientId -> pick
  winnerClientId: string | 'draw' | null;
  scores: Record<string, number>; // clientId -> score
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
}

interface ClientSession {
  clientId: string;
  reconnectToken: string;
  userId: string;
  userToken: string;
  shortCode: string;
  gender: Gender | null;
  interests: string[];
  ws: WebSocket | null;
  phase: 'idle' | 'searching' | 'chatting' | 'ended';
  roomId: string | null;
  lastPartnerUserId: string | null;
  skipTimestamps: number[];
  cooldownUntil: number;
  queuedAt: number;
  disconnectTimer: NodeJS.Timeout | null;
  reconnectingPartnerTimer: NodeJS.Timeout | null;
}

const PORT = Number(process.env.PORT || 3000);
const FRIEND_ELIGIBILITY_MS = 5 * 60 * 1000; // 5 minutes
const RECONNECT_GRACE_MS = 20 * 1000;
const PRESENCE_TTL_MS = 35 * 1000;

const sessions = new Map<string, ClientSession>(); // clientId -> session
const userToClients = new Map<string, Set<string>>(); // userId -> Set<clientId>
const rooms = new Map<string, RoomState>(); // roomId -> RoomState
const waitingQueue: string[] = []; // clientIds
const httpOnlinePresence = new Map<string, number>(); // userId -> expiresAt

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
  const payload = { type: 'stats:online', count };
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
        reason: reportPayload?.reason || 'سلوك غير لائق',
        details: reportPayload?.details || '',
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

function pairClients(a: ClientSession, b: ClientSession, sharedInterestId: string | null): void {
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

  const matchReason = sharedInterestId ? INTEREST_MAP.get(sharedInterestId)?.matchBanner || null : null;

  sendToClient(a.clientId, {
    type: 'match:found',
    partnerGender: b.gender,
    partnerShortCode: b.shortCode,
    matchReason,
  });
  sendToClient(b.clientId, {
    type: 'match:found',
    partnerGender: a.gender,
    partnerShortCode: a.shortCode,
    matchReason,
  });
}

function tryMatchmaking(): void {
  if (waitingQueue.length < 2) return;

  // Clean dead entries first
  for (let i = waitingQueue.length - 1; i >= 0; i--) {
    const sess = sessions.get(waitingQueue[i]);
    if (!sess || sess.phase !== 'searching' || !sess.ws || sess.ws.readyState !== WebSocket.OPEN) {
      waitingQueue.splice(i, 1);
    }
  }

  if (waitingQueue.length < 2) return;

  // Pass 1: Look for pairs sharing an interest
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || a.userId === b.userId) continue;

      const shared = a.interests.find((int) => b.interests.includes(int));
      if (shared) {
        pairClients(a, b, shared);
        tryMatchmaking();
        return;
      }
    }
  }

  // Pass 2: Pair compatible users who have no conflicting wait or waited > 2.5s
  const now = Date.now();
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || a.userId === b.userId) continue;

      const eitherEmpty = a.interests.length === 0 || b.interests.length === 0;
      const waitedLongEnough = now - Math.min(a.queuedAt, b.queuedAt) >= 2500;
      if (eitherEmpty || waitedLongEnough) {
        pairClients(a, b, null);
        tryMatchmaking();
        return;
      }
    }
  }
}

// Periodically run fallback matchmaking so users with disjoint interests match after 2.5s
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

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // --- Geo & Expat Gate ---
  app.get('/api/access-check', async (req, res) => {
    const expatHeader = extractExpatHeader(req);
    const hasExpat = verifyExpatToken(expatHeader);
    const geo = await checkRequestGeo(req, hasExpat);
    res.json({
      ...geo,
      onlineCount: getOnlineCount(),
    });
  });

  app.post('/api/expat/redeem', async (req, res) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!rawCode.trim()) {
      res.status(400).json({ ok: false, message: 'يرجى إدخال كود الدعوة.' });
      return;
    }
    const ipMasked = maskIp(extractClientIp(req));
    const token = redeemInvite(rawCode, ipMasked);
    if (!token) {
      res.status(400).json({ ok: false, message: 'كود الدعوة غير صحيح أو تم استخدامه مسبقاً.' });
      return;
    }
    res.json({
      ok: true,
      expatPassToken: token,
      access: {
        allowed: true,
        countryCode: 'IQ',
        countryName: 'تصريح مغترب',
        city: '',
        ipMasked,
        reason: 'EXPAT_PASS',
        onlineCount: getOnlineCount(),
      },
    });
  });

  // --- Admin Panel API ---
  app.get('/api/admin/status', (_req, res) => {
    res.json(getAdminStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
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
    res.json({ ok: true, token: signAdminToken() });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password || !verifyAdminPassword(password)) {
      res.status(401).json({ ok: false, message: 'كلمة المرور غير صحيحة.' });
      return;
    }
    res.json({ ok: true, token: signAdminToken() });
  });

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      res.status(401).json({ ok: false, message: 'انتهت جلسة الدخول. يرجى إدخال كلمة المرور مجدداً.' });
      return;
    }
    next();
  };

  app.get('/api/admin/invites', requireAdmin, (_req, res) => {
    const data = listInvites();
    res.json({ ok: true, ...data });
  });

  app.post('/api/admin/invites', requireAdmin, (req, res) => {
    const note = typeof req.body?.note === 'string' ? req.body.note : '';
    const invite = generateInvite(note);
    res.json({ ok: true, invite });
  });

  app.delete('/api/admin/invites/:code', requireAdmin, (req, res) => {
    const deleted = deleteInvite(String(req.params.code));
    if (!deleted) {
      res.status(404).json({ ok: false, message: 'الكود غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/bans', requireAdmin, (_req, res) => {
    res.json({ ok: true, bans: listBannedUsers() });
  });

  app.post('/api/admin/bans/:userId/ban', requireAdmin, (req, res) => {
    const targetId = decodeURIComponent(String(req.params.userId));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const bannedUser = banUserByAdmin(targetId, reason);
    if (!bannedUser) {
      res.status(404).json({ ok: false, message: 'المستخدم غير موجود.' });
      return;
    }
    enforceActiveBanOnUser(targetId, bannedUser.banReason);
    res.json({ ok: true });
  });

  app.post('/api/admin/bans/:userId/unban', requireAdmin, (req, res) => {
    const targetId = decodeURIComponent(String(req.params.userId));
    const ok = unbanUser(targetId);
    if (!ok) {
      res.status(404).json({ ok: false, message: 'المستخدم غير محظور أو غير موجود.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/bans/unban-all', requireAdmin, (_req, res) => {
    const count = unbanAllUsers();
    res.json({ ok: true, count });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ ok: true, users: listAllUsers(isUserOnline) });
  });

  app.get('/api/admin/reports', requireAdmin, (_req, res) => {
    const data = listReports();
    res.json({ ok: true, ...data });
  });

  app.post('/api/admin/reports/:reportId/review', requireAdmin, (req, res) => {
    const reportId = decodeURIComponent(String(req.params.reportId));
    const action = req.body?.action;
    if (action !== 'ban' && action !== 'warn' && action !== 'dismiss') {
      res.status(400).json({ ok: false, message: 'إجراء غير صالح.' });
      return;
    }
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote : '';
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

  // --- Friends & DMs HTTP Fallback API ---
  function resolveAuthUser(body: Record<string, unknown>): {
    userId: string;
    userToken: string;
  } | null {
    const tokenUid = verifyUserToken(body?.userToken);
    if (tokenUid) {
      return { userId: tokenUid, userToken: String(body.userToken) };
    }
    const rawUuid = typeof body?.userUuid === 'string' ? body.userUuid.trim() : '';
    if (isValidUserId(rawUuid)) {
      return { userId: rawUuid, userToken: signUserToken(rawUuid) };
    }
    return null;
  }

  app.post('/api/friends/sync', (req, res) => {
    const auth = resolveAuthUser(req.body || {});
    if (!auth) {
      res.status(400).json({ ok: false, message: 'معرّف مستخدم غير صالح.' });
      return;
    }
    const gender = req.body?.gender === 'boy' || req.body?.gender === 'girl' ? req.body.gender : null;
    const user = getOrCreateUser(auth.userId, gender);

    if (Array.isArray(req.body?.friends)) {
      reconcileClientFriends(auth.userId, req.body.friends);
    }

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
    const auth = resolveAuthUser(req.body || {});
    if (auth) {
      httpOnlinePresence.delete(auth.userId);
      if (!isUserOnline(auth.userId)) {
        broadcastPresenceToFriends(auth.userId, false);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/friends/respond', (req, res) => {
    const auth = resolveAuthUser(req.body || {});
    const fromUserId = typeof req.body?.fromUserId === 'string' ? req.body.fromUserId.trim() : '';
    const accept = Boolean(req.body?.accept);
    if (!auth || !isValidUserId(fromUserId)) {
      res.status(400).json({ ok: false });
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
    const auth = resolveAuthUser(req.body || {});
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(400).json({ ok: false, messages: [] });
      return;
    }
    res.json({ ok: true, messages: getDmHistory(auth.userId, friendUserId) });
  });

  app.post('/api/friends/dm/send', (req, res) => {
    const auth = resolveAuthUser(req.body || {});
    const friendUserId = typeof req.body?.friendUserId === 'string' ? req.body.friendUserId.trim() : '';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!auth || !isValidUserId(friendUserId) || !text) {
      res.status(400).json({ ok: false, message: 'بيانات غير مكتملة.' });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, message: 'لستم أصدقاء بعد.' });
      return;
    }
    const mod = checkMessageModeration(text);
    if (!mod.allowed) {
      res.status(400).json({ ok: false, message: mod.reason });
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const expatPass = url.searchParams.get('expatPass') || extractExpatHeader(req);
      const hasExpat = verifyExpatToken(expatPass);
      const geo = await checkRequestGeo(req, hasExpat);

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

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, url: URL) => {
    const resumeId = url.searchParams.get('resumeId');
    const reconnectToken = url.searchParams.get('token');
    const userTokenParam = url.searchParams.get('userToken');
    const userUuidParam = url.searchParams.get('userUuid');

    let userId = verifyUserToken(userTokenParam);
    if (!userId && isValidUserId(userUuidParam)) {
      userId = userUuidParam.trim();
    }
    if (!userId) {
      userId = `u_${crypto.randomUUID()}`;
    }

    const storedUser = getOrCreateUser(userId);
    const issuedUserToken = signUserToken(userId);

    // Check if resuming an existing session
    let session: ClientSession | null = null;
    let resumed = false;

    if (resumeId && reconnectToken) {
      const existing = sessions.get(resumeId);
      if (existing && existing.reconnectToken === reconnectToken && existing.userId === userId) {
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        if (existing.reconnectingPartnerTimer) {
          clearTimeout(existing.reconnectingPartnerTimer);
          existing.reconnectingPartnerTimer = null;
        }
        if (existing.ws && existing.ws !== ws) {
          try {
            existing.ws.close();
          } catch {
            // ignore
          }
        }
        existing.ws = ws;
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
        interests: [],
        ws,
        phase: 'idle',
        roomId: null,
        lastPartnerUserId: null,
        skipTimestamps: [],
        cooldownUntil: 0,
        queuedAt: 0,
        disconnectTimer: null,
        reconnectingPartnerTimer: null,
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

    // If banned, immediately notify and stop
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
      if (room) {
        const partnerId = getPartnerClientId(room, activeSess.clientId);
        const partnerSess = sessions.get(partnerId);
        partnerShortCode = partnerSess?.shortCode ?? null;
        partnerGender = partnerSess?.gender ?? null;
        sendToClient(partnerId, { type: 'chat:partner_reconnected' });
      }
      sendJson(ws, {
        type: 'session:resumed',
        clientId: activeSess.clientId,
        reconnectToken: activeSess.reconnectToken,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        onlineCount: getOnlineCount(),
        phase: activeSess.phase,
        partnerGender,
        partnerShortCode,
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
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        onlineCount: getOnlineCount(),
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

      // Check fresh ban status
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

      switch (type) {
        case 'gender:set': {
          const g = msg.gender === 'boy' || msg.gender === 'girl' ? msg.gender : null;
          if (g) {
            activeSess.gender = g;
            getOrCreateUser(activeSess.userId, g);
          }
          break;
        }

        case 'queue:join': {
          if (activeSess.cooldownUntil > Date.now()) {
            sendJson(ws, {
              type: 'queue:cooldown',
              cooldownUntil: activeSess.cooldownUntil,
              message: 'تتخطى المحادثات بسرعة شديدة. يرجى الانتظار قليلاً قبل البحث مجدداً.',
            });
            return;
          }
          if (activeSess.roomId) {
            endChatForClient(activeSess.clientId, 'skip');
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
          sendJson(ws, { type: 'queue:searching' });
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

        case 'chat:message': {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1000) : '';
          const clientMsgId = typeof msg.clientMsgId === 'string' ? msg.clientMsgId : undefined;
          if (!text) return;

          const mod = checkMessageModeration(text);
          if (!mod.allowed) {
            sendJson(ws, {
              type: 'chat:message_blocked',
              clientMsgId,
              message: mod.reason || 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.',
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
            return;
          }

          const msgId = `m_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const timestamp = Date.now();
          const partnerId = getPartnerClientId(room, activeSess.clientId);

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
            timestamp,
          });
          sendToClient(partnerId, {
            type: 'chat:message',
            id: msgId,
            text,
            sender: 'stranger',
            timestamp,
          });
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
          activeSess.skipTimestamps = activeSess.skipTimestamps.filter((ts) => now - ts < 30_000);
          activeSess.skipTimestamps.push(now);

          endChatForClient(activeSess.clientId, 'skip');

          if (activeSess.skipTimestamps.length >= 5) {
            activeSess.cooldownUntil = now + 15_000;
            activeSess.skipTimestamps = [];
            sendJson(ws, {
              type: 'queue:cooldown',
              cooldownUntil: activeSess.cooldownUntil,
              message: 'تتخطى المحادثات بسرعة شديدة. يرجى الانتظار 15 ثانية قبل البحث مجدداً.',
            });
          }
          break;
        }

        case 'chat:report': {
          const reason = typeof msg.reason === 'string' ? msg.reason : 'سلوك غير لائق';
          const details = typeof msg.details === 'string' ? msg.details : '';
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
        case 'friend:sync': {
          if (Array.isArray(msg.friends)) {
            reconcileClientFriends(activeSess.userId, msg.friends);
          }
          const snap = getFriendsSnapshot(activeSess.userId, isUserOnline);
          sendJson(ws, { type: 'friend:list', ...snap });
          break;
        }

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
            const mySnap = getFriendsSnapshot(activeSess.userId, isUserOnline);
            sendJson(ws, { type: 'friend:list', ...mySnap });
            const friendSnap = getFriendsSnapshot(fromUserId, isUserOnline);
            sendToUser(fromUserId, { type: 'friend:list', ...friendSnap });
          } else {
            sendJson(ws, { type: 'friend:request_declined' });
            const mySnap = getFriendsSnapshot(activeSess.userId, isUserOnline);
            sendJson(ws, { type: 'friend:list', ...mySnap });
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
          const text = typeof msg.text === 'string' ? msg.text.trim() : '';
          if (!isValidUserId(friendUserId) || !text) return;
          if (!areFriends(activeSess.userId, friendUserId)) {
            sendJson(ws, { type: 'error', message: 'لستم أصدقاء بعد.' });
            return;
          }
          const mod = checkMessageModeration(text);
          if (!mod.allowed) {
            sendJson(ws, {
              type: 'chat:message_blocked',
              message: mod.reason || 'تم منع إرسال الرسالة لأنها تخالف شروط الاستخدام.',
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
      }
    });

    ws.on('close', () => {
      if (activeSess.ws !== ws) return;
      activeSess.ws = null;

      broadcastOnlineCount();

      // If in an active chat, give a 20s grace period for reconnection before ending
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
    console.log(`Samar server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
