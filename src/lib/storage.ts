import type { ChatRole, FriendItem, Gender, ThemeMode } from '../types';

export interface InterestItem {
  id: string;
  emoji: string;
  label: string;
  fullLabel: string;
  matchBanner: string;
}

export const ROLE_OPTIONS: Array<{
  id: ChatRole;
  label: string;
  desc: string;
}> = [
  {
    id: 'venter',
    label: 'أريد أفضفض',
    desc: 'فرّغ اللي بداخلك بهدوء',
  },
  {
    id: 'listener',
    label: 'مستعد أسمع',
    desc: 'استمع وساند غيرك باحترام',
  },
  {
    id: 'chat',
    label: 'سوالف عامة',
    desc: 'دردشة متبادلة وألعاب خفيفة',
  },
];

export const ROLE_BADGE_LABELS: Record<ChatRole, string> = {
  venter: 'متحدث',
  listener: 'مستمع',
  chat: 'سوالف عامة',
};

export const INTERESTS: InterestItem[] = [
  {
    id: 'stressed',
    emoji: '🌧️',
    label: 'ضغط وتفكير',
    fullLabel: 'ضغط وتفكير',
    matchBanner: 'جلسة هادئة لتخفيف الضغط والتفكير',
  },
  {
    id: 'talk',
    emoji: '☕',
    label: 'فضفضة مفتوحة',
    fullLabel: 'فضفضة مفتوحة',
    matchBanner: 'مساحة فضفضة مفتوحة وبدون أحكام',
  },
  {
    id: 'study',
    emoji: '📚',
    label: 'دراسة وشغل',
    fullLabel: 'دراسة وشغل',
    matchBanner: 'جمعتكم هموم وسوالف الدراسة والشغل',
  },
  {
    id: 'relations',
    emoji: '🤝',
    label: 'علاقات وصداقات',
    fullLabel: 'علاقات وصداقات',
    matchBanner: 'جلسة حول العلاقات والصداقات',
  },
  {
    id: 'night',
    emoji: '🌙',
    label: 'سهر آخر الليل',
    fullLabel: 'سهر آخر الليل',
    matchBanner: 'سهرة هادئة وسوالف تالي الليل',
  },
  {
    id: 'laugh',
    emoji: '😄',
    label: 'ونسة وضحك',
    fullLabel: 'ونسة وضحك',
    matchBanner: 'جمعتكم أجواء الونسة وتغيير المزاج',
  },
  {
    id: 'gaming',
    emoji: '🎮',
    label: 'ألعاب وطوبة',
    fullLabel: 'ألعاب وطوبة',
    matchBanner: 'جمعتكم الألعاب والرياضة',
  },
];

export const INTEREST_IDS = new Set(INTERESTS.map((i) => i.id));
export const INTEREST_LABELS = new Map(INTERESTS.map((i) => [i.id, i.fullLabel]));

export function sanitizeInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && INTEREST_IDS.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
    if (out.length >= INTERESTS.length) break;
  }
  return out;
}

const UUID_KEY = 'fadfad_user_uuid';
const LEGACY_UUID_KEY = 'ghareebeen_user_uuid';
const USER_TOKEN_KEY = 'fadfad_user_token';
const LEGACY_TOKEN_KEY = 'ghareebeen_user_token';
const SHORT_CODE_KEY = 'fadfad_user_short_code';
const FRIENDS_KEY = 'fadfad_friends_list';
const LEGACY_FRIENDS_KEY = 'ghareebeen_friends_list';
const THEME_KEY = 'fadfad_theme';
const EXPAT_PASS_KEY = 'fadfad_expat_pass';
const LEGACY_EXPAT_KEY = 'ghareebeen_expat_pass';
const INTERESTS_KEY = 'fadfad_interests';
const GENDER_KEY = 'fadfad_gender';
const LEGACY_GENDER_KEY = 'ghareebeen_gender';
const ROLE_KEY = 'fadfad_role';

const DM_CACHE_KEY = 'fadfad_dm_cache_v1';
const VALID_UUID_RE = /^u_[a-zA-Z0-9-]{8,64}$/;
const VALID_SHORT_CODE_RE = /^[A-Za-z0-9_-]{2,10}$/;

export function isValidUserUuid(id: unknown): id is string {
  return typeof id === 'string' && VALID_UUID_RE.test(id.trim());
}

export function getStoredRole(): ChatRole {
  if (typeof window === 'undefined') return 'venter';
  try {
    const val = window.localStorage.getItem(ROLE_KEY) || window.sessionStorage.getItem(ROLE_KEY);
    if (val === 'venter' || val === 'listener' || val === 'chat') return val;
  } catch {}
  return 'venter';
}

export function saveStoredRole(role: ChatRole): void {
  try {
    window.localStorage.setItem(ROLE_KEY, role);
  } catch {}
  try {
    window.sessionStorage.setItem(ROLE_KEY, role);
  } catch {}
}

export function getStoredShortCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val =
      window.localStorage.getItem(SHORT_CODE_KEY) ||
      window.localStorage.getItem('ghareebeen_user_short_code') ||
      window.sessionStorage.getItem(SHORT_CODE_KEY);
    if (!val) return null;
    const clean = val.replace(/^#/, '').trim().toUpperCase();
    return VALID_SHORT_CODE_RE.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function saveShortCode(code: string): void {
  if (!code || typeof code !== 'string') return;
  const clean = code.replace(/^#/, '').trim().toUpperCase();
  if (!VALID_SHORT_CODE_RE.test(clean)) return;
  try {
    window.localStorage.setItem(SHORT_CODE_KEY, clean);
  } catch {}
  try {
    window.sessionStorage.setItem(SHORT_CODE_KEY, clean);
  } catch {}
}

export function getCachedDmHistory(friendUserId: string): Array<{
  id: string;
  senderId: string;
  text: string;
  timestamp: number;
}> {
  if (typeof window === 'undefined' || !friendUserId) return [];
  try {
    const raw = window.localStorage.getItem(DM_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<
      string,
      Array<{ id: string; senderId: string; text: string; timestamp: number }>
    >;
    const list = parsed?.[friendUserId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveCachedDmHistory(
  friendUserId: string,
  messages: Array<{ id: string; senderId: string; text: string; timestamp: number }>
): void {
  if (typeof window === 'undefined' || !friendUserId) return;
  try {
    const raw = window.localStorage.getItem(DM_CACHE_KEY);
    const parsed: Record<
      string,
      Array<{ id: string; senderId: string; text: string; timestamp: number }>
    > = raw ? JSON.parse(raw) : {};
    parsed[friendUserId] = messages.slice(-100);
    window.localStorage.setItem(DM_CACHE_KEY, JSON.stringify(parsed));
  } catch {}
}

function generateUuid(): string {
  try {
    if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
  } catch {}
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getStoredUserToken(): string | null {
  try {
    return (
      window.localStorage.getItem(USER_TOKEN_KEY) ||
      window.localStorage.getItem(LEGACY_TOKEN_KEY) ||
      window.sessionStorage.getItem(USER_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function saveUserToken(token: string): void {
  if (!token || typeof token !== 'string') return;
  try {
    window.localStorage.setItem(USER_TOKEN_KEY, token);
  } catch {}
  try {
    window.sessionStorage.setItem(USER_TOKEN_KEY, token);
  } catch {}
  const prefix = token.split('.')[0]?.trim();
  if (isValidUserUuid(prefix)) saveUserUuid(prefix);
}

export function saveUserUuid(uuid: string): void {
  if (!isValidUserUuid(uuid)) return;
  const clean = uuid.trim();
  try {
    window.localStorage.setItem(UUID_KEY, clean);
  } catch {}
  try {
    window.sessionStorage.setItem(UUID_KEY, clean);
  } catch {}
}

export function getOrCreateUserUuid(): string {
  if (typeof window === 'undefined') return `u_${generateUuid()}`;
  try {
    const existing =
      window.localStorage.getItem(UUID_KEY) ||
      window.localStorage.getItem(LEGACY_UUID_KEY) ||
      window.sessionStorage.getItem(UUID_KEY);
    if (isValidUserUuid(existing)) {
      saveUserUuid(existing.trim());
      return existing.trim();
    }
  } catch {}

  const token = getStoredUserToken();
  if (token) {
    const prefix = token.split('.')[0]?.trim();
    if (isValidUserUuid(prefix)) {
      saveUserUuid(prefix);
      return prefix;
    }
  }

  const fresh = `u_${generateUuid()}`;
  saveUserUuid(fresh);
  return fresh;
}

export function defaultFriendLabel(gender: Gender | null): string {
  if (gender === 'boy') return 'ولد';
  if (gender === 'girl') return 'بنية';
  return 'صديق فضفض';
}

export function getStoredFriends(): FriendItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(FRIENDS_KEY) ||
      window.localStorage.getItem(LEGACY_FRIENDS_KEY) ||
      window.sessionStorage.getItem(FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: FriendItem[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const uid = typeof item.userId === 'string' ? item.userId.trim() : '';
      if (!isValidUserUuid(uid) || seen.has(uid)) continue;
      seen.add(uid);
      const gender: Gender | null =
        item.gender === 'boy' || item.gender === 'girl' ? item.gender : null;
      const shortCode =
        typeof item.shortCode === 'string' && VALID_SHORT_CODE_RE.test(item.shortCode.trim())
          ? item.shortCode.trim()
          : undefined;
      const nickname =
        typeof item.nickname === 'string' && item.nickname.trim()
          ? item.nickname.trim().slice(0, 40)
          : null;
      const addedAt =
        typeof item.addedAt === 'number' && item.addedAt > 0 ? item.addedAt : undefined;
      out.push({ userId: uid, shortCode, gender, nickname, online: false, addedAt });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveStoredFriends(friends: FriendItem[]): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(
    friends.map((f) => ({
      userId: f.userId,
      shortCode: f.shortCode,
      gender: f.gender ?? null,
      nickname: f.nickname ?? null,
      addedAt: f.addedAt ?? Date.now(),
    }))
  );
  try {
    window.localStorage.setItem(FRIENDS_KEY, serialized);
  } catch {}
  try {
    window.sessionStorage.setItem(FRIENDS_KEY, serialized);
  } catch {}
}

export function mergeFriendsLists(local: FriendItem[], server: FriendItem[]): FriendItem[] {
  const map = new Map<string, FriendItem>();
  for (const f of server) {
    if (!isValidUserUuid(f.userId)) continue;
    const localPrev = local.find((l) => l.userId === f.userId);
    map.set(f.userId, {
      userId: f.userId,
      shortCode: f.shortCode ?? localPrev?.shortCode,
      gender: f.gender ?? localPrev?.gender ?? null,
      nickname: localPrev?.nickname ?? f.nickname ?? null,
      online: Boolean(f.online),
      addedAt: f.addedAt ?? localPrev?.addedAt ?? Date.now(),
    });
  }
  return Array.from(map.values()).sort((a, b) =>
    a.online === b.online ? (b.addedAt || 0) - (a.addedAt || 0) : a.online ? -1 : 1
  );
}

export function upsertFriend(list: FriendItem[], friend: FriendItem): FriendItem[] {
  if (!isValidUserUuid(friend.userId)) return list;
  const existing = list.find((f) => f.userId === friend.userId);
  const nextItem: FriendItem = {
    userId: friend.userId,
    shortCode: friend.shortCode ?? existing?.shortCode,
    gender: friend.gender ?? existing?.gender ?? null,
    nickname: existing?.nickname ?? friend.nickname ?? null,
    online: Boolean(friend.online),
    addedAt: existing?.addedAt ?? friend.addedAt ?? Date.now(),
  };
  const next = existing
    ? list.map((f) => (f.userId === friend.userId ? nextItem : f))
    : [nextItem, ...list];
  saveStoredFriends(next);
  return next;
}

export function renameFriendInList(list: FriendItem[], userId: string, nickname: string): FriendItem[] {
  const clean = nickname.trim().slice(0, 40) || null;
  const next = list.map((f) => (f.userId === userId ? { ...f, nickname: clean } : f));
  saveStoredFriends(next);
  return next;
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const val = window.localStorage.getItem(THEME_KEY) || window.localStorage.getItem('samar_theme');
    if (val === 'dark' || val === 'light') return val;
  } catch {}
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {}
}

export function getStoredInterests(): string[] {
  try {
    const raw = window.sessionStorage.getItem(INTERESTS_KEY);
    return raw ? sanitizeInterests(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveStoredInterests(interests: string[]): void {
  try {
    window.sessionStorage.setItem(INTERESTS_KEY, JSON.stringify(interests));
  } catch {}
}

export function getStoredGender(): Gender | null {
  try {
    const val =
      window.localStorage.getItem(GENDER_KEY) ||
      window.localStorage.getItem(LEGACY_GENDER_KEY) ||
      window.sessionStorage.getItem(GENDER_KEY);
    return val === 'boy' || val === 'girl' ? val : null;
  } catch {
    return null;
  }
}

export function saveStoredGender(gender: Gender | null): void {
  try {
    if (gender) {
      window.localStorage.setItem(GENDER_KEY, gender);
    } else {
      window.localStorage.removeItem(GENDER_KEY);
      window.localStorage.removeItem(LEGACY_GENDER_KEY);
    }
  } catch {}
  try {
    if (gender) {
      window.sessionStorage.setItem(GENDER_KEY, gender);
    } else {
      window.sessionStorage.removeItem(GENDER_KEY);
    }
  } catch {}
}

export function getExpatPass(): string | null {
  try {
    return (
      window.localStorage.getItem(EXPAT_PASS_KEY) ||
      window.localStorage.getItem(LEGACY_EXPAT_KEY) ||
      window.sessionStorage.getItem(EXPAT_PASS_KEY)
    );
  } catch {
    return null;
  }
}

export function saveExpatPass(token: string): void {
  try {
    window.localStorage.setItem(EXPAT_PASS_KEY, token);
  } catch {}
  try {
    window.sessionStorage.setItem(EXPAT_PASS_KEY, token);
  } catch {}
}

export function clearExpatPass(): void {
  try {
    window.localStorage.removeItem(EXPAT_PASS_KEY);
    window.localStorage.removeItem(LEGACY_EXPAT_KEY);
  } catch {}
  try {
    window.sessionStorage.removeItem(EXPAT_PASS_KEY);
  } catch {}
}

export function buildApiHeaders(overridePass?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const pass = overridePass ?? getExpatPass();
  if (pass) {
    headers['x-expat-pass'] = pass;
    headers.Authorization = `Bearer ${pass}`;
  }
  const launchPass = getLaunchPass();
  if (launchPass) {
    headers['x-launch-pass'] = launchPass;
  }
  const userTok = getStoredUserToken();
  if (userTok) {
    headers['x-user-token'] = userTok;
  }
  return headers;
}

const LAUNCH_PASS_KEY = 'fadfad_launch_pass';
const LAUNCH_TICKET_KEY = 'fadfad_launch_ticket';

export function getLaunchPass(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAUNCH_PASS_KEY) || window.sessionStorage.getItem(LAUNCH_PASS_KEY);
  } catch {
    return null;
  }
}

export function saveLaunchPass(token: string): void {
  if (!token || typeof token !== 'string') return;
  try {
    window.localStorage.setItem(LAUNCH_PASS_KEY, token);
  } catch {}
  try {
    window.sessionStorage.setItem(LAUNCH_PASS_KEY, token);
  } catch {}
}

export function clearLaunchPass(): void {
  try {
    window.localStorage.removeItem(LAUNCH_PASS_KEY);
  } catch {}
  try {
    window.sessionStorage.removeItem(LAUNCH_PASS_KEY);
  } catch {}
}

export interface StoredLaunchTicket {
  code: string;
  contact: string;
  position: number;
  note?: string;
  friendCode?: string;
  referredByCode?: string;
  referralsCount?: number;
}

export function getStoredLaunchTicket(): StoredLaunchTicket | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAUNCH_TICKET_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<StoredLaunchTicket>;
    if (typeof p.code !== 'string' || !p.code.trim()) return null;
    return {
      code: p.code.trim().toUpperCase(),
      contact: typeof p.contact === 'string' ? p.contact : '',
      position: typeof p.position === 'number' && p.position > 0 ? p.position : 1,
      note: typeof p.note === 'string' ? p.note : '',
      ...(typeof p.friendCode === 'string' && p.friendCode.trim()
        ? { friendCode: p.friendCode.replace(/^#/, '').trim().toUpperCase() }
        : {}),
      ...(typeof p.referredByCode === 'string' && p.referredByCode.trim()
        ? { referredByCode: p.referredByCode.replace(/^#/, '').trim().toUpperCase() }
        : {}),
      ...(typeof p.referralsCount === 'number' && p.referralsCount >= 0
        ? { referralsCount: p.referralsCount }
        : {}),
    };
  } catch {
    return null;
  }
}

export function saveStoredLaunchTicket(ticket: StoredLaunchTicket): void {
  if (typeof window === 'undefined' || !ticket.code) return;
  try {
    window.localStorage.setItem(LAUNCH_TICKET_KEY, JSON.stringify(ticket));
  } catch {}
}

export function clearStoredLaunchTicket(): void {
  try {
    window.localStorage.removeItem(LAUNCH_TICKET_KEY);
  } catch {}
}

// Client-side pre-check mirroring the advanced server normalization engine
function normalizeClientText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1632 + 48))
    .replace(/[۰-۹]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1776 + 48))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[گک]/g, 'ك')
    .replace(/چ/g, 'ج')
    .replace(/پ/g, 'ب')
    .replace(/ڤ/g, 'ف')
    .replace(/(.)\1{2,}/g, '$1')
    .toLowerCase();
}

const LINK_RE =
  /(?:https?:\/\/\S+|\bwww\.[a-z0-9-]+|\b(?:t\.me|telegram\.me|wa\.me|bit\.ly|tinyurl\.com|youtu\.be|discord\.gg|snapchat\.com|instagram\.com|tiktok\.com|facebook\.com|x\.com)(?:\/|\b)|\b[a-z0-9-]{2,}\.(?:com|net|org|io|xyz|gg|me|app|site|link)\b)/i;

const PHONE_RE =
  /(?:\+?964[\s.-]*7[3-9][\s.-]*\d[\s.-]*\d{3}[\s.-]*\d{4}|\b07[3-9][\s.-]*\d{2}[\s.-]*\d{3}[\s.-]*\d{3}\b|\b07[3-9]\d{8}\b)/;

const PROFANITY_RE = [
  /(?:^|[^\u0600-\u06FF])(?:ال)?(?:كحبه|قحبه|كسمك|كس\s*امك|كس\s*اختك|كسختك|شرموط[ه]?|منيوك|منيوج|كواد|قواد)(?=$|[^\u0600-\u06FF])/i,
  /(?:^|[^\u0600-\u06FF])(?:انيك|ينيك|تنيك|نيج|اتنيج|ينيج|زبي|زبك|عيري|عيرك|طيزي|طيزك|طيز|كسك|كسي)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:fuck(?:ing|er|ed)?|bitch(?:es)?|cunt|whore|slut|dickhead|motherfucker)\b/i,
];

const SEXUAL_RE = [
  /(?:^|[^\u0600-\u06FF])(?:سكس|نودز|بورن|هورني|اباحي[ه]?|افلام\s*اباحيه)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:horny|nudes|send\s+nudes|porn|sex\s*chat)\b/i,
];

const SUICIDE_RE = [
  /(?:^|[^\u0600-\u06FF])(?:انتحر|انتحار|اقتل\s*نفسي|اقتل\s*روحي|انهي\s*حياتي|اشنق\s*نفسي|اريد\s*اموت|ما\s*اريد\s*اعيش)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:kill\s+myself|commit\s+suicide|suicide|want\s+to\s+die|end\s+my\s+life)\b/i,
];

export function checkClientModeration(text: string): {
  allowed: boolean;
  category?: string;
  supportNotice?: boolean;
  reason?: string;
} {
  try {
    if (!text || typeof text !== 'string') return { allowed: true };
    const trimmed = text.trim();
    if (!trimmed) return { allowed: true };
    const norm = normalizeClientText(trimmed);

    for (const r of SUICIDE_RE) {
      if (r.test(norm)) {
        return {
          allowed: false,
          category: 'SUICIDE',
          supportNotice: true,
          reason:
            'نحس بيك وبثقل اللحظة، لكنك مو وحدك. تواصل مع شخص تثق بيه أو جهة دعم نفسي مختصة داخل بلدك — حياتك غالية.',
        };
      }
    }
    if (LINK_RE.test(norm)) {
      return {
        allowed: false,
        category: 'LINK',
        reason: 'يُمنع إرسال الروابط الخارجية حفاظاً على أمان الجميع.',
      };
    }
    if (PHONE_RE.test(norm)) {
      return {
        allowed: false,
        category: 'PHONE',
        reason: 'يُمنع مشاركة أرقام الهواتف لحماية خصوصيتك.',
      };
    }
    for (const r of PROFANITY_RE) {
      if (r.test(norm)) {
        return {
          allowed: false,
          category: 'PROFANITY',
          reason: 'تم حجب الرسالة لاحتوائها على ألفاظ مسيئة تخالف ميثاق فضفض.',
        };
      }
    }
    for (const r of SEXUAL_RE) {
      if (r.test(norm)) {
        return {
          allowed: false,
          category: 'SEXUAL',
          reason: 'تم حجب الرسالة لاحتوائها على محتوى غير لائق.',
        };
      }
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
