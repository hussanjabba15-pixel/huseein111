import type { FriendItem, Gender, ThemeMode } from '../types';

export interface InterestItem {
  id: string;
  emoji: string;
  label: string;
  fullLabel: string;
  matchBanner: string;
}

export const INTERESTS: InterestItem[] = [
  {
    id: 'talk',
    emoji: '☕',
    label: 'سوالف وفضفضة',
    fullLabel: '☕ سوالف وفضفضة',
    matchBanner: 'جمعتكم السوالف والفضفضة ☕',
  },
  {
    id: 'football',
    emoji: '⚽',
    label: 'طوبة ورياضة',
    fullLabel: '⚽ طوبة ورياضة',
    matchBanner: 'جمعكم حب الطوبة والرياضة ⚽',
  },
  {
    id: 'gaming',
    emoji: '🎮',
    label: 'ألعاب وقيمنق',
    fullLabel: '🎮 ألعاب وقيمنق',
    matchBanner: 'جمعكم شغف الألعاب والقيمنق 🎮',
  },
  {
    id: 'movies',
    emoji: '🎬',
    label: 'أفلام ومسلسلات',
    fullLabel: '🎬 أفلام ومسلسلات',
    matchBanner: 'جمعكم حب الأفلام والمسلسلات 🎬',
  },
  {
    id: 'study',
    emoji: '🎓',
    label: 'دراسة وجامعة',
    fullLabel: '🎓 دراسة وجامعة',
    matchBanner: 'جمعتكم أجواء الدراسة والجامعة 🎓',
  },
  {
    id: 'music',
    emoji: '🎵',
    label: 'أغاني وموسيقى',
    fullLabel: '🎵 أغاني وموسيقى',
    matchBanner: 'جمعكم حب الأغاني والموسيقى 🎵',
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

const UUID_KEY = 'ghareebeen_user_uuid';
const LEGACY_UUID_KEY = 'user_uuid';
const USER_TOKEN_KEY = 'ghareebeen_user_token';
const SHORT_CODE_KEY = 'ghareebeen_user_short_code';
const FRIENDS_KEY = 'ghareebeen_friends_list';
const THEME_KEY = 'ghareebeen_theme';
const EXPAT_PASS_KEY = 'ghareebeen_expat_pass';
const INTERESTS_KEY = 'ghareebeen_interests';
const GENDER_KEY = 'ghareebeen_gender';

const VALID_UUID_RE = /^u_[a-zA-Z0-9-]{8,64}$/;
const VALID_SHORT_CODE_RE = /^\d{4,6}$/;

export function isValidUserUuid(id: unknown): id is string {
  return typeof id === 'string' && VALID_UUID_RE.test(id.trim());
}

export function getStoredShortCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val =
      window.localStorage.getItem(SHORT_CODE_KEY) ||
      window.sessionStorage.getItem(SHORT_CODE_KEY);
    if (!val) return null;
    const clean = val.replace(/^#/, '').trim();
    return VALID_SHORT_CODE_RE.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function saveShortCode(code: string): void {
  if (!code || typeof code !== 'string') return;
  const clean = code.replace(/^#/, '').trim();
  if (!VALID_SHORT_CODE_RE.test(clean)) return;
  try {
    window.localStorage.setItem(SHORT_CODE_KEY, clean);
  } catch {}
  try {
    window.sessionStorage.setItem(SHORT_CODE_KEY, clean);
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
    window.localStorage.setItem(LEGACY_UUID_KEY, clean);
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
  return 'صديق سمَر';
}

export function getStoredFriends(): FriendItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(FRIENDS_KEY) ||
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
  for (const f of local) {
    if (isValidUserUuid(f.userId)) map.set(f.userId, { ...f, online: false });
  }
  for (const f of server) {
    if (!isValidUserUuid(f.userId)) continue;
    const prev = map.get(f.userId);
    map.set(f.userId, {
      userId: f.userId,
      shortCode: f.shortCode ?? prev?.shortCode,
      gender: f.gender ?? prev?.gender ?? null,
      nickname: prev?.nickname ?? f.nickname ?? null,
      online: Boolean(f.online),
      addedAt: f.addedAt ?? prev?.addedAt ?? Date.now(),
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
    const val = window.localStorage.getItem('samar_theme') || window.localStorage.getItem(THEME_KEY);
    if (val === 'dark' || val === 'light') return val;
  } catch {}
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('samar_theme', theme);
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
      window.sessionStorage.getItem(GENDER_KEY);
    return val === 'boy' || val === 'girl' ? val : null;
  } catch {
    return null;
  }
}

export function saveStoredGender(gender: Gender): void {
  try {
    window.localStorage.setItem(GENDER_KEY, gender);
  } catch {}
  try {
    window.sessionStorage.setItem(GENDER_KEY, gender);
  } catch {}
}

export function getExpatPass(): string | null {
  try {
    return (
      window.localStorage.getItem(EXPAT_PASS_KEY) ||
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
  return headers;
}

// Client-side moderation guard matching server patterns
const LINK_RE =
  /(?:https?:\/\/\S+|\bwww\.[a-z0-9-]+|\b(?:t\.me|telegram\.me|wa\.me|bit\.ly|tinyurl\.com|youtu\.be|discord\.gg)(?:\/|\b)|\b[a-z0-9-]{2,}\.(?:com|net|org|io|xyz|gg)\b)/i;

const PROFANITY_RE = [
  /(?:^|[^\u0600-\u06FF])(?:ال)?(?:كحب[هة]|قحب[هة]|كسمك|كس\s*امك|كس\s*اختك|كسختك|شرموط[هة]?|منيو[كج]|كواد|قواد|گواد)(?=$|[^\u0600-\u06FF])/i,
  /(?:^|[^\u0600-\u06FF])(?:انيك|ينيك|تنيك|نيج|اتنيج|ينيج|زبي|زبك|عيري|عيرك|طيزي|طيزك|طيز)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:fuck(?:ing|er|ed)?|bitch(?:es)?|cunt|whore|slut|dickhead|motherfucker)\b/i,
];

const SEXUAL_RE = [
  /(?:^|[^\u0600-\u06FF])(?:سكس|نودز|بورن|هورني|اباحي[هة]|افلام\s*اباحي[هة]|مشتهي[هة]?\s*(?:سكس|نيج|جنس))(?=$|[^\u0600-\u06FF])/i,
  /\b(?:horny|nudes|send\s+nudes|porn|sex\s+chat)\b/i,
];

const SUICIDE_RE = [
  /(?:^|[^\u0600-\u06FF])(?:انتحر|انتحار|اقتل\s+نفسي|اقتل\s+روحي|انهي\s+حياتي|اشنق\s+نفسي)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:kill\s+myself|commit\s+suicide|suicide)\b/i,
];

export function checkClientModeration(text: string): {
  allowed: boolean;
  category?: string;
  reason?: string;
} {
  try {
    if (!text || typeof text !== 'string') return { allowed: true };
    const trimmed = text.trim();
    if (!trimmed) return { allowed: true };
    if (LINK_RE.test(trimmed)) {
      return {
        allowed: false,
        category: 'LINK',
        reason: 'يُمنع إرسال الروابط الخارجية حفاظاً على أمان المستخدمين.',
      };
    }
    for (const r of PROFANITY_RE) {
      if (r.test(trimmed)) {
        return {
          allowed: false,
          category: 'PROFANITY',
          reason: 'تم منع إرسال الرسالة لاحتوائها على ألفاظ مسيئة تخالف شروط الاستخدام.',
        };
      }
    }
    for (const r of SEXUAL_RE) {
      if (r.test(trimmed)) {
        return {
          allowed: false,
          category: 'SEXUAL',
          reason: 'تم منع إرسال الرسالة لاحتوائها على محتوى جنسي مخالف لشروط الاستخدام.',
        };
      }
    }
    for (const r of SUICIDE_RE) {
      if (r.test(trimmed)) {
        return {
          allowed: false,
          category: 'SUICIDE',
          reason: 'تم منع إرسال الرسالة لاحتوائها على عبارات تشير لإيذاء النفس.',
        };
      }
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
