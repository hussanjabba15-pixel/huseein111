import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type Gender = 'boy' | 'girl';

export interface ActiveInvite {
  code: string;
  note: string;
  createdAt: number;
}

export interface UsedInvite {
  code: string;
  note: string;
  createdAt: number;
  usedAt: number;
  usedIpMasked: string;
}

export interface PendingFriendRequest {
  fromUserId: string;
  gender: Gender | null;
  createdAt: number;
}

export interface StoredUser {
  userId: string;
  shortCode: string;
  gender: Gender | null;
  reputation: number;
  reportsCount: number;
  profanityStrikes: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: number | null;
  friendIds: string[];
  friendAddedAt: Record<string, number>;
  pendingRequests: PendingFriendRequest[];
  createdAt: number;
  lastSeen: number;
}

export interface DmMessage {
  id: string;
  senderId: string;
  text: string;
  timestamp: number;
}

export interface BanRecord {
  userId: string;
  shortCode: string;
  banReason: string;
  bannedAt: number;
  reportsCount: number;
  profanityStrikes: number;
}

export interface AdminUserRecord {
  userId: string;
  shortCode: string;
  gender: Gender | null;
  reputation: number;
  reportsCount: number;
  profanityStrikes: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: number | null;
  friendsCount: number;
  createdAt: number;
  lastSeen: number;
  online: boolean;
}

export type ReportStatus = 'pending' | 'reviewed_banned' | 'reviewed_warned' | 'dismissed';

export interface ReportTranscriptEntry {
  senderUserId: string;
  senderShortCode: string;
  text: string;
  timestamp: number;
}

export interface ReportRecord {
  id: string;
  reporterUserId: string;
  reporterShortCode: string;
  reportedUserId: string;
  reportedShortCode: string;
  reportedGender: Gender | null;
  reason: string;
  details: string;
  transcript: ReportTranscriptEntry[];
  status: ReportStatus;
  createdAt: number;
  reviewedAt: number | null;
  adminNote: string | null;
}

interface StoreData {
  secret: string;
  adminPasswordHash: string | null;
  invites: {
    active: ActiveInvite[];
    used: UsedInvite[];
  };
  users: Record<string, StoredUser>;
  dms: Record<string, DmMessage[]>;
  reports: ReportRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const USER_ID_RE = /^u_[a-zA-Z0-9-]{8,64}$/;
const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let state: StoreData = loadStore();

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        secret:
          typeof parsed.secret === 'string' && parsed.secret.length >= 32
            ? parsed.secret
            : crypto.randomBytes(32).toString('hex'),
        adminPasswordHash:
          typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
        invites: {
          active: Array.isArray(parsed.invites?.active) ? parsed.invites.active : [],
          used: Array.isArray(parsed.invites?.used) ? parsed.invites.used : [],
        },
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        dms: parsed.dms && typeof parsed.dms === 'object' ? parsed.dms : {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      };
    }
  } catch (err) {
    console.error('Failed to read store.json, initializing fresh store:', err);
  }

  const fresh: StoreData = {
    secret: crypto.randomBytes(32).toString('hex'),
    adminPasswordHash: null,
    invites: { active: [], used: [] },
    users: {},
    dms: {},
    reports: [],
  };
  persistStore(fresh);
  return fresh;
}

function persistStore(target: StoreData = state): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function getSecret(): string {
  return process.env.TOKEN_SECRET?.trim() || state.secret;
}

function hmacSign(payload: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidUserId(id: unknown): id is string {
  return typeof id === 'string' && USER_ID_RE.test(id.trim());
}

function deriveShortCode(userId: string): string {
  const digest = crypto.createHash('sha256').update(userId).digest();
  const num = (digest.readUInt32BE(0) % 9000) + 1000;
  return String(num);
}

export function getOrCreateUser(userId: string, gender?: Gender | null): StoredUser {
  const id = userId.trim();
  let user = state.users[id];
  let changed = false;

  if (!user) {
    let shortCode = deriveShortCode(id);
    const existingCodes = new Set(Object.values(state.users).map((u) => u.shortCode));
    let attempts = 0;
    while (existingCodes.has(shortCode) && attempts < 20) {
      shortCode = String(1000 + Math.floor(Math.random() * 9000));
      attempts++;
    }
    const now = Date.now();
    user = {
      userId: id,
      shortCode,
      gender: gender === 'boy' || gender === 'girl' ? gender : null,
      reputation: 100,
      reportsCount: 0,
      profanityStrikes: 0,
      banned: false,
      banReason: null,
      bannedAt: null,
      friendIds: [],
      friendAddedAt: {},
      pendingRequests: [],
      createdAt: now,
      lastSeen: now,
    };
    state.users[id] = user;
    changed = true;
  } else {
    if ((gender === 'boy' || gender === 'girl') && user.gender !== gender) {
      user.gender = gender;
      changed = true;
    }
    if (!user.shortCode) {
      user.shortCode = deriveShortCode(id);
      changed = true;
    }
    if (!user.createdAt) {
      user.createdAt = user.lastSeen || Date.now();
      changed = true;
    }
  }

  if (changed) persistStore();
  return user;
}

export function getUser(userId: string): StoredUser | undefined {
  return state.users[userId.trim()];
}

export function touchUser(userId: string): void {
  const user = state.users[userId.trim()];
  if (user) {
    user.lastSeen = Date.now();
    persistStore();
  }
}

export function signUserToken(userId: string): string {
  const sig = hmacSign(`user:${userId}`);
  return `${userId}.${sig}`;
}

export function verifyUserToken(token: unknown): string | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const dotIdx = token.lastIndexOf('.');
  const userId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!isValidUserId(userId)) return null;
  const expected = hmacSign(`user:${userId}`);
  return safeEqual(sig, expected) ? userId : null;
}

export function signExpatToken(code: string): string {
  const payload = Buffer.from(JSON.stringify({ code, issuedAt: Date.now() })).toString('base64url');
  const sig = hmacSign(`expat:${payload}`);
  return `${payload}.${sig}`;
}

export function verifyExpatToken(token: unknown): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const dotIdx = token.lastIndexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = hmacSign(`expat:${payload}`);
  return safeEqual(sig, expected);
}

// --- Admin Auth ---
export function getAdminStatus(): { configured: boolean; usesEnvOverride: boolean } {
  const usesEnvOverride = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const configured = usesEnvOverride || Boolean(state.adminPasswordHash);
  return { configured, usesEnvOverride };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqual(derived, hash);
}

export function setupAdminPassword(password: string): boolean {
  if (getAdminStatus().configured) return false;
  state.adminPasswordHash = hashPassword(password);
  persistStore();
  return true;
}

export function verifyAdminPassword(password: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeEqual(password, envPass);
  }
  if (!state.adminPasswordHash) return false;
  return verifyPasswordHash(password, state.adminPasswordHash);
}

export function signAdminToken(): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = hmacSign(`admin:${payload}`);
  return `${payload}.${sig}`;
}

export function verifyAdminToken(authHeader: unknown): boolean {
  if (typeof authHeader !== 'string') return false;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  if (!token.includes('.')) return false;
  const dotIdx = token.lastIndexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = hmacSign(`admin:${payload}`);
  if (!safeEqual(sig, expected)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

// --- Invites ---
function randomSegment(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += INVITE_CHARS[crypto.randomInt(0, INVITE_CHARS.length)];
  }
  return out;
}

export function generateInvite(note: string): ActiveInvite {
  let code = '';
  const allCodes = new Set([
    ...state.invites.active.map((c) => c.code),
    ...state.invites.used.map((c) => c.code),
  ]);
  do {
    code = `SM-${randomSegment(4)}-${randomSegment(4)}`;
  } while (allCodes.has(code));

  const invite: ActiveInvite = {
    code,
    note: note.trim().slice(0, 60),
    createdAt: Date.now(),
  };
  state.invites.active.unshift(invite);
  persistStore();
  return invite;
}

export function listInvites(): { active: ActiveInvite[]; used: UsedInvite[] } {
  return {
    active: state.invites.active,
    used: state.invites.used,
  };
}

export function deleteInvite(code: string): boolean {
  const before = state.invites.active.length;
  state.invites.active = state.invites.active.filter((i) => i.code !== code);
  if (state.invites.active.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function redeemInvite(rawCode: string, ipMasked: string): string | null {
  const normalized = rawCode
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();

  const idx = state.invites.active.findIndex((i) => i.code === normalized);
  if (idx === -1) return null;

  const [invite] = state.invites.active.splice(idx, 1);
  state.invites.used.unshift({
    code: invite.code,
    note: invite.note,
    createdAt: invite.createdAt,
    usedAt: Date.now(),
    usedIpMasked: ipMasked,
  });
  persistStore();
  return signExpatToken(invite.code);
}

// --- Bans & Moderation Strikes ---
export function recordModerationStrike(userId: string): { banned: boolean; banReason: string | null } {
  const user = getOrCreateUser(userId);
  user.profanityStrikes += 1;
  user.reputation = Math.max(0, user.reputation - 20);

  if (!user.banned && (user.profanityStrikes >= 5 || user.reputation <= 0)) {
    user.banned = true;
    user.banReason = 'تجاوز الحد المسموح من المخالفات وإرسال محتوى غير لائق';
    user.bannedAt = Date.now();
  }
  persistStore();
  return { banned: user.banned, banReason: user.banReason };
}

export function recordUserReport(targetUserId: string): { banned: boolean; banReason: string | null } {
  const user = getOrCreateUser(targetUserId);
  user.reportsCount += 1;
  user.reputation = Math.max(0, user.reputation - 35);

  if (!user.banned && (user.reportsCount >= 3 || user.reputation <= 0)) {
    user.banned = true;
    user.banReason = 'تعدد البلاغات من المستخدمين الآخرين';
    user.bannedAt = Date.now();
  }
  persistStore();
  return { banned: user.banned, banReason: user.banReason };
}

export function listBannedUsers(): BanRecord[] {
  return Object.values(state.users)
    .filter((u) => u.banned)
    .sort((a, b) => (b.bannedAt || 0) - (a.bannedAt || 0))
    .map((u) => ({
      userId: u.userId,
      shortCode: u.shortCode,
      banReason: u.banReason || 'مخالفة قواعد المجتمع',
      bannedAt: u.bannedAt || Date.now(),
      reportsCount: u.reportsCount,
      profanityStrikes: u.profanityStrikes,
    }));
}

export function unbanUser(userId: string): boolean {
  const user = state.users[userId];
  if (!user || !user.banned) return false;
  user.banned = false;
  user.banReason = null;
  user.bannedAt = null;
  user.reportsCount = 0;
  user.profanityStrikes = 0;
  user.reputation = 100;
  persistStore();
  return true;
}

export function unbanAllUsers(): number {
  let count = 0;
  for (const user of Object.values(state.users)) {
    if (user.banned) count++;
    user.banned = false;
    user.banReason = null;
    user.bannedAt = null;
    user.reportsCount = 0;
    user.profanityStrikes = 0;
    user.reputation = 100;
  }
  persistStore();
  return count;
}

export function banUserByAdmin(userId: string, reason?: string): StoredUser | null {
  const user = state.users[userId];
  if (!user) return null;
  user.banned = true;
  user.banReason = reason?.trim() || 'حظر إداري بعد مراجعة السلوك';
  user.bannedAt = Date.now();
  persistStore();
  return user;
}

export function listAllUsers(isOnlineFn: (uid: string) => boolean): AdminUserRecord[] {
  return Object.values(state.users)
    .map((u) => ({
      userId: u.userId,
      shortCode: u.shortCode || deriveShortCode(u.userId),
      gender: u.gender,
      reputation: u.reputation,
      reportsCount: u.reportsCount,
      profanityStrikes: u.profanityStrikes,
      banned: u.banned,
      banReason: u.banReason,
      bannedAt: u.bannedAt,
      friendsCount: u.friendIds.length,
      createdAt: u.createdAt || u.lastSeen,
      lastSeen: u.lastSeen,
      online: isOnlineFn(u.userId),
    }))
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.lastSeen - a.lastSeen;
    });
}

// --- Reports & Review ---
export function createReportRecord(params: {
  reporterUserId: string;
  reporterShortCode: string;
  reportedUserId: string;
  reportedShortCode: string;
  reportedGender: Gender | null;
  reason: string;
  details: string;
  transcript: ReportTranscriptEntry[];
}): ReportRecord {
  const rec: ReportRecord = {
    id: `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    reporterUserId: params.reporterUserId,
    reporterShortCode: params.reporterShortCode,
    reportedUserId: params.reportedUserId,
    reportedShortCode: params.reportedShortCode,
    reportedGender: params.reportedGender,
    reason: params.reason.trim().slice(0, 120) || 'مخالفة قواعد المجتمع',
    details: params.details.trim().slice(0, 400),
    transcript: params.transcript.slice(-30),
    status: 'pending',
    createdAt: Date.now(),
    reviewedAt: null,
    adminNote: null,
  };
  state.reports.unshift(rec);
  if (state.reports.length > 500) {
    state.reports = state.reports.slice(0, 500);
  }
  persistStore();
  return rec;
}

export function listReports(): { reports: ReportRecord[]; pendingCount: number } {
  const pendingCount = state.reports.filter((r) => r.status === 'pending').length;
  return {
    reports: state.reports,
    pendingCount,
  };
}

export function reviewReport(
  reportId: string,
  action: 'ban' | 'warn' | 'dismiss',
  adminNote?: string
): { report: ReportRecord; userBanned: boolean; targetUserId: string; banReason: string | null } | null {
  const report = state.reports.find((r) => r.id === reportId);
  if (!report) return null;

  const target = getOrCreateUser(report.reportedUserId);
  const cleanNote = adminNote?.trim().slice(0, 300) || null;
  report.reviewedAt = Date.now();
  report.adminNote = cleanNote;

  let userBanned = target.banned;
  let banReason = target.banReason;

  if (action === 'ban') {
    report.status = 'reviewed_banned';
    target.banned = true;
    target.banReason = cleanNote || `مراجعة بلاغ: ${report.reason}`;
    target.bannedAt = Date.now();
    userBanned = true;
    banReason = target.banReason;
  } else if (action === 'warn') {
    report.status = 'reviewed_warned';
    target.profanityStrikes += 1;
    target.reputation = Math.max(0, target.reputation - 25);
    if (!target.banned && (target.profanityStrikes >= 5 || target.reputation <= 0)) {
      target.banned = true;
      target.banReason = cleanNote || `تراكم الإنذارات والبلاغات: ${report.reason}`;
      target.bannedAt = Date.now();
      userBanned = true;
      banReason = target.banReason;
    }
  } else {
    report.status = 'dismissed';
    if (target.reportsCount > 0) {
      target.reportsCount = Math.max(0, target.reportsCount - 1);
      target.reputation = Math.min(100, target.reputation + 35);
    }
  }

  persistStore();
  return {
    report,
    userBanned,
    targetUserId: target.userId,
    banReason,
  };
}

// --- Friends & DMs ---
export function addPendingFriendRequest(
  targetUserId: string,
  fromUserId: string,
  fromGender: Gender | null
): void {
  const target = getOrCreateUser(targetUserId);
  if (target.friendIds.includes(fromUserId)) return;
  if (!target.pendingRequests.some((r) => r.fromUserId === fromUserId)) {
    target.pendingRequests.unshift({
      fromUserId,
      gender: fromGender,
      createdAt: Date.now(),
    });
    persistStore();
  }
}

export function respondFriendRequest(
  userId: string,
  fromUserId: string,
  accept: boolean
): { accepted: boolean; addedAt: number; userGender: Gender | null; friendGender: Gender | null } {
  const user = getOrCreateUser(userId);
  const fromUser = getOrCreateUser(fromUserId);
  user.pendingRequests = user.pendingRequests.filter((r) => r.fromUserId !== fromUserId);
  fromUser.pendingRequests = fromUser.pendingRequests.filter((r) => r.fromUserId !== userId);

  const now = Date.now();
  if (accept) {
    if (!user.friendIds.includes(fromUserId)) {
      user.friendIds.unshift(fromUserId);
      user.friendAddedAt[fromUserId] = now;
    }
    if (!fromUser.friendIds.includes(userId)) {
      fromUser.friendIds.unshift(userId);
      fromUser.friendAddedAt[userId] = now;
    }
  }
  persistStore();

  return {
    accepted: accept,
    addedAt: user.friendAddedAt[fromUserId] || now,
    userGender: user.gender,
    friendGender: fromUser.gender,
  };
}

export function reconcileClientFriends(
  userId: string,
  clientFriends: Array<{ userId: string; gender?: Gender | null; addedAt?: number }>
): void {
  const user = getOrCreateUser(userId);
  let changed = false;
  for (const cf of clientFriends) {
    if (!isValidUserId(cf.userId) || cf.userId === userId) continue;
    const friend = getOrCreateUser(cf.userId, cf.gender ?? null);
    if (!user.friendIds.includes(cf.userId)) {
      user.friendIds.push(cf.userId);
      user.friendAddedAt[cf.userId] = cf.addedAt || Date.now();
      changed = true;
    }
    if (!friend.friendIds.includes(userId)) {
      friend.friendIds.push(userId);
      friend.friendAddedAt[userId] = cf.addedAt || Date.now();
      changed = true;
    }
  }
  if (changed) persistStore();
}

export function getFriendsSnapshot(
  userId: string,
  isOnlineFn: (uid: string) => boolean
): {
  friends: Array<{ userId: string; shortCode: string; gender: Gender | null; online: boolean; addedAt: number }>;
  pending: Array<{ fromUserId: string; shortCode: string; gender: Gender | null }>;
} {
  const user = getOrCreateUser(userId);
  const friends = user.friendIds
    .map((fid) => {
      const f = state.users[fid];
      return {
        userId: fid,
        shortCode: f?.shortCode || deriveShortCode(fid),
        gender: f?.gender ?? null,
        online: isOnlineFn(fid),
        addedAt: user.friendAddedAt[fid] || Date.now(),
      };
    })
    .sort((a, b) =>
      a.online === b.online ? b.addedAt - a.addedAt : a.online ? -1 : 1
    );

  const pending = user.pendingRequests.map((r) => ({
    fromUserId: r.fromUserId,
    shortCode: state.users[r.fromUserId]?.shortCode || deriveShortCode(r.fromUserId),
    gender: state.users[r.fromUserId]?.gender ?? r.gender ?? null,
  }));

  return { friends, pending };
}

function dmKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function areFriends(a: string, b: string): boolean {
  const user = state.users[a];
  return Boolean(user && user.friendIds.includes(b));
}

export function getDmHistory(a: string, b: string): DmMessage[] {
  if (!areFriends(a, b)) return [];
  const key = dmKey(a, b);
  return (state.dms[key] || []).slice(-100);
}

export function appendDmMessage(senderId: string, friendId: string, text: string): DmMessage | null {
  if (!areFriends(senderId, friendId)) return null;
  const key = dmKey(senderId, friendId);
  const msg: DmMessage = {
    id: `dm-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    senderId,
    text: text.trim().slice(0, 1000),
    timestamp: Date.now(),
  };
  if (!state.dms[key]) state.dms[key] = [];
  state.dms[key].push(msg);
  if (state.dms[key].length > 150) {
    state.dms[key] = state.dms[key].slice(-150);
  }
  persistStore();
  return msg;
}
