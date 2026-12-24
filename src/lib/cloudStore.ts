import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  AdBannerStyle,
  AdItem,
  AdPlacement,
  AdTheme,
  AdsConfig,
  BlockedIpEntry,
  LaunchAccentTheme,
  LaunchAccessCode,
  LaunchConfig,
  LaunchReadinessItem,
  LaunchReadinessMode,
  LaunchReadinessStatus,
  LaunchSocialLinks,
  LaunchWaitlistEntry,
  PublicVentPost,
  ReportRecord,
  ReportStatus,
  SecurityConfig,
  SiteAnnouncement,
  UpdateCategory,
  UpdateItem,
} from '../types';
import {
  OperationType,
  db,
  handleFirestoreError,
  isFirebaseEnabled,
} from './firebase';

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (cleaned) return cleaned;
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampStr(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function clampMultiline(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, max);
}

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeUrl(raw: unknown): string {
  const str = clampStr(raw, 300);
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 300);
    }
    return '';
  } catch {
    return '';
  }
}

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

const VALID_AD_THEMES: AdTheme[] = ['gold', 'indigo', 'teal', 'rose', 'slate', 'violet'];
const VALID_AD_STYLES: AdBannerStyle[] = ['dashed', 'solid', 'gradient'];
const VALID_AD_PLACEMENTS: AdPlacement[] = ['home', 'chatEnded', 'chatTop', 'footer'];
const VALID_REPORT_STATUSES: ReportStatus[] = [
  'pending',
  'reviewed_banned',
  'reviewed_warned',
  'dismissed',
];

function normalizeAdTheme(val: unknown): AdTheme {
  return VALID_AD_THEMES.includes(val as AdTheme) ? (val as AdTheme) : 'gold';
}

function normalizeAdStyle(val: unknown): AdBannerStyle {
  return VALID_AD_STYLES.includes(val as AdBannerStyle) ? (val as AdBannerStyle) : 'dashed';
}

function normalizePlacements(val: unknown): AdPlacement[] {
  const list = Array.isArray(val)
    ? val.filter((p): p is AdPlacement => VALID_AD_PLACEMENTS.includes(p as AdPlacement))
    : [];
  const unique = Array.from(new Set(list)).slice(0, 4);
  return unique.length > 0 ? unique : ['home'];
}

function normalizeReportStatus(val: unknown): ReportStatus {
  return VALID_REPORT_STATUSES.includes(val as ReportStatus) ? (val as ReportStatus) : 'pending';
}

// ============================================================
// Launch Config
// ============================================================

const VALID_READINESS_MODES: LaunchReadinessMode[] = ['time', 'manual', 'milestones'];
const VALID_READINESS_STATUSES: LaunchReadinessStatus[] = ['done', 'active', 'todo'];
const VALID_LAUNCH_THEMES: LaunchAccentTheme[] = ['indigo', 'emerald', 'amber', 'sky', 'rose'];

function normalizeLaunchReadinessItems(raw: unknown): LaunchReadinessItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 10)
    .map((item, idx) => {
      const statusRaw = String(item.status || 'todo');
      const status: LaunchReadinessStatus = VALID_READINESS_STATUSES.includes(
        statusRaw as LaunchReadinessStatus
      )
        ? (statusRaw as LaunchReadinessStatus)
        : 'todo';
      const defaultPct = status === 'done' ? 100 : status === 'active' ? 50 : 0;
      return {
        id: sanitizeId(typeof item.id === 'string' ? item.id : `ms-${idx + 1}`, `ms-${idx + 1}`),
        label: clampStr(item.label, 80) || 'مرحلة تجهيز',
        status,
        percent: Math.round(clampNum(item.percent, 0, 100, defaultPct)),
      };
    });
}

function normalizeLaunchSocials(raw: unknown): LaunchSocialLinks {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    telegram: safeUrl(s.telegram),
    instagram: safeUrl(s.instagram),
    x: safeUrl(s.x),
    tiktok: safeUrl(s.tiktok),
    whatsapp: safeUrl(s.whatsapp),
  };
}

export async function fetchCloudLaunchConfig(): Promise<LaunchConfig | null> {
  if (!isFirebaseEnabled || !db) return null;
  const path = 'siteConfig/launch';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'launch'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const readinessMode: LaunchReadinessMode = VALID_READINESS_MODES.includes(
      d.readinessMode as LaunchReadinessMode
    )
      ? (d.readinessMode as LaunchReadinessMode)
      : 'time';
    const accentTheme: LaunchAccentTheme = VALID_LAUNCH_THEMES.includes(
      d.accentTheme as LaunchAccentTheme
    )
      ? (d.accentTheme as LaunchAccentTheme)
      : 'indigo';
    return {
      enabled: Boolean(d.enabled),
      badgeText: typeof d.badgeText === 'string' ? d.badgeText : '',
      title: typeof d.title === 'string' ? d.title : '',
      subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
      targetAt: typeof d.targetAt === 'number' && d.targetAt > 0 ? d.targetAt : Date.now() + 86_400_000,
      startedAt: typeof d.startedAt === 'number' && d.startedAt > 0 ? d.startedAt : Date.now(),
      autoOpenOnZero: d.autoOpenOnZero !== false,
      waitlistEnabled: d.waitlistEnabled !== false,
      highlights: Array.isArray(d.highlights)
        ? d.highlights.filter((x): x is string => typeof x === 'string').slice(0, 6)
        : [],
      ctaText: typeof d.ctaText === 'string' ? d.ctaText : '',
      ctaUrl: typeof d.ctaUrl === 'string' ? d.ctaUrl : '',
      readinessMode,
      readinessPercent: Math.round(clampNum(d.readinessPercent, 0, 100, 75)),
      readinessLabel: typeof d.readinessLabel === 'string' && d.readinessLabel.trim()
        ? d.readinessLabel
        : 'نسبة الجاهزية',
      showReadinessBar: d.showReadinessBar !== false,
      showMilestones: Boolean(d.showMilestones),
      readinessItems: normalizeLaunchReadinessItems(d.readinessItems),
      accentTheme,
      tickerText: typeof d.tickerText === 'string' ? d.tickerText : '',
      showWaitlistCount: d.showWaitlistCount !== false,
      codesSystemEnabled: d.codesSystemEnabled !== false,
      earlyAccessEnabled: d.earlyAccessEnabled !== false,
      allowPersonalCodeUnlock: d.allowPersonalCodeUnlock !== false,
      earlyAccessTitle:
        typeof d.earlyAccessTitle === 'string' && d.earlyAccessTitle.trim()
          ? d.earlyAccessTitle
          : 'عندك كود دخول خاص؟',
      earlyAccessHint:
        typeof d.earlyAccessHint === 'string'
          ? d.earlyAccessHint
          : 'إذا وصلك كود دخول مبكر من الإدارة أو تملك كودك الشخصي المفعّل، أدخله هنا لفتح الموقع فوراً.',
      vipWelcomeMessage:
        typeof d.vipWelcomeMessage === 'string'
          ? d.vipWelcomeMessage
          : 'تم تفعيل دخولك المبكر بنجاح — أهلاً بك قبل الافتتاح الرسمي!',
      accessDeniedMessage:
        typeof d.accessDeniedMessage === 'string'
          ? d.accessDeniedMessage
          : 'هذا الكود غير صحيح أو موقوف أو استُخدم الحد الأقصى المسموح.',
      welcomeEmailEnabled: d.welcomeEmailEnabled !== false,
      welcomeEmailSubject:
        typeof d.welcomeEmailSubject === 'string' && d.welcomeEmailSubject.trim()
          ? d.welcomeEmailSubject
          : 'تم تسجيلك في فضفض!',
      welcomeEmailBody:
        typeof d.welcomeEmailBody === 'string' && d.welcomeEmailBody.trim()
          ? d.welcomeEmailBody
          : 'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.',
      socials: normalizeLaunchSocials(d.socials),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudLaunchConfig(cfg: LaunchConfig): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const path = 'siteConfig/launch';
  const payload = {
    enabled: Boolean(cfg.enabled),
    badgeText: clampStr(cfg.badgeText, 50),
    title: clampStr(cfg.title, 120) || 'فضفض يستعد للانطلاق قريباً',
    subtitle: clampStr(cfg.subtitle, 320),
    targetAt: Math.max(1, Math.floor(Number(cfg.targetAt) || Date.now() + 86_400_000)),
    startedAt: Math.max(1, Math.floor(Number(cfg.startedAt) || Date.now())),
    autoOpenOnZero: Boolean(cfg.autoOpenOnZero),
    waitlistEnabled: Boolean(cfg.waitlistEnabled),
    highlights: (Array.isArray(cfg.highlights) ? cfg.highlights : [])
      .map((h) => clampStr(h, 120))
      .filter(Boolean)
      .slice(0, 6),
    ctaText: clampStr(cfg.ctaText, 50),
    ctaUrl: safeUrl(cfg.ctaUrl),
    readinessMode: VALID_READINESS_MODES.includes(cfg.readinessMode) ? cfg.readinessMode : 'time',
    readinessPercent: Math.round(clampNum(cfg.readinessPercent, 0, 100, 75)),
    readinessLabel: clampStr(cfg.readinessLabel, 40) || 'نسبة الجاهزية',
    showReadinessBar: cfg.showReadinessBar !== false,
    showMilestones: Boolean(cfg.showMilestones),
    readinessItems: normalizeLaunchReadinessItems(cfg.readinessItems),
    accentTheme: VALID_LAUNCH_THEMES.includes(cfg.accentTheme) ? cfg.accentTheme : 'indigo',
    tickerText: clampStr(cfg.tickerText, 140),
    showWaitlistCount: cfg.showWaitlistCount !== false,
    codesSystemEnabled: cfg.codesSystemEnabled !== false,
    earlyAccessEnabled: cfg.earlyAccessEnabled !== false,
    allowPersonalCodeUnlock: cfg.allowPersonalCodeUnlock !== false,
    earlyAccessTitle: clampStr(cfg.earlyAccessTitle, 80) || 'عندك كود دخول خاص؟',
    earlyAccessHint: clampStr(cfg.earlyAccessHint, 140),
    vipWelcomeMessage: clampStr(cfg.vipWelcomeMessage, 180),
    accessDeniedMessage: clampStr(cfg.accessDeniedMessage, 180),
    welcomeEmailEnabled: cfg.welcomeEmailEnabled !== false,
    welcomeEmailSubject: clampStr(cfg.welcomeEmailSubject, 120) || 'تم تسجيلك في فضفض!',
    welcomeEmailBody:
      clampStr(cfg.welcomeEmailBody, 500) ||
      'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.',
    socials: normalizeLaunchSocials(cfg.socials),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'siteConfig', 'launch'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================
// Global Site Settings (Announcement & Maintenance)
// ============================================================

export interface CloudSiteSettings {
  announcementText: string;
  announcementUpdatedAt: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maintenanceEta: string;
}

export async function fetchCloudSiteSettings(): Promise<CloudSiteSettings | null> {
  if (!isFirebaseEnabled || !db) return null;
  const path = 'siteConfig/settings';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'settings'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      announcementText: typeof d.announcementText === 'string' ? d.announcementText : '',
      announcementUpdatedAt:
        typeof d.announcementUpdatedAt === 'number' && d.announcementUpdatedAt >= 0
          ? d.announcementUpdatedAt
          : 0,
      maintenanceMode: Boolean(d.maintenanceMode),
      maintenanceMessage: typeof d.maintenanceMessage === 'string' ? d.maintenanceMessage : '',
      maintenanceEta: typeof d.maintenanceEta === 'string' ? d.maintenanceEta : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSiteSettings(
  patch: Partial<CloudSiteSettings>
): Promise<CloudSiteSettings | null> {
  if (!isFirebaseEnabled || !db) return null;
  const path = 'siteConfig/settings';
  try {
    const current = await fetchCloudSiteSettings().catch(() => null);
    const next: CloudSiteSettings = {
      announcementText: clampStr(
        patch.announcementText !== undefined ? patch.announcementText : current?.announcementText ?? '',
        160
      ),
      announcementUpdatedAt:
        patch.announcementUpdatedAt !== undefined
          ? Math.max(0, Math.floor(Number(patch.announcementUpdatedAt) || 0))
          : current?.announcementUpdatedAt ?? 0,
      maintenanceMode:
        patch.maintenanceMode !== undefined
          ? Boolean(patch.maintenanceMode)
          : Boolean(current?.maintenanceMode),
      maintenanceMessage: clampStr(
        patch.maintenanceMessage !== undefined
          ? patch.maintenanceMessage
          : current?.maintenanceMessage ?? '',
        220
      ),
      maintenanceEta: clampStr(
        patch.maintenanceEta !== undefined ? patch.maintenanceEta : current?.maintenanceEta ?? '',
        60
      ),
    };
    await setDoc(
      doc(db, 'siteConfig', 'settings'),
      { ...next, updatedAt: serverTimestamp() },
      { merge: false }
    );
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function toPublicAnnouncement(settings: CloudSiteSettings | null): SiteAnnouncement | null {
  if (!settings || !settings.announcementText.trim()) return null;
  return {
    text: settings.announcementText.trim(),
    updatedAt: settings.announcementUpdatedAt || Date.now(),
  };
}

// ============================================================
// Launch Waitlist
// ============================================================

export async function submitCloudWaitlist(
  contact: string,
  note = '',
  code?: string,
  position?: number,
  extra?: {
    friendCode?: string;
    referredByCode?: string;
    welcomeEmailSent?: boolean;
    welcomeEmailError?: string;
  }
): Promise<string | null> {
  if (!isFirebaseEnabled || !db) return null;
  const id = sanitizeId(`wl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 'wl');
  const path = `launchWaitlist/${id}`;
  const cleanContact = clampStr(contact, 120);
  if (cleanContact.length < 3) return null;
  const payload: Record<string, unknown> = {
    contact: cleanContact,
    note: clampStr(note, 160),
    createdAt: serverTimestamp(),
  };
  if (code && code.trim()) payload.code = clampStr(code.toUpperCase(), 24);
  if (extra?.friendCode && extra.friendCode.trim()) {
    payload.friendCode = clampStr(extra.friendCode.replace(/^#/, '').toUpperCase(), 24);
  }
  if (extra?.referredByCode && extra.referredByCode.trim()) {
    payload.referredByCode = clampStr(extra.referredByCode.replace(/^#/, '').toUpperCase(), 24);
  }
  if (typeof position === 'number' && Number.isFinite(position) && position > 0) {
    payload.position = Math.floor(position);
  }
  if (typeof extra?.welcomeEmailSent === 'boolean') {
    payload.welcomeEmailSent = extra.welcomeEmailSent;
  }
  if (extra?.welcomeEmailError) {
    payload.welcomeEmailError = clampStr(extra.welcomeEmailError, 220);
  }
  try {
    await setDoc(doc(db, 'launchWaitlist', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudWaitlist(): Promise<LaunchWaitlistEntry[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'launchWaitlist';
  try {
    const q = query(collection(db, 'launchWaitlist'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        contact: typeof d.contact === 'string' ? d.contact : '',
        note: typeof d.note === 'string' ? d.note : '',
        code: typeof d.code === 'string' && d.code ? d.code : undefined,
        friendCode: typeof d.friendCode === 'string' && d.friendCode ? d.friendCode : undefined,
        referredByCode:
          typeof d.referredByCode === 'string' && d.referredByCode ? d.referredByCode : undefined,
        position: typeof d.position === 'number' && d.position > 0 ? d.position : undefined,
        welcomeEmailSent: typeof d.welcomeEmailSent === 'boolean' ? d.welcomeEmailSent : undefined,
        welcomeEmailError:
          typeof d.welcomeEmailError === 'string' && d.welcomeEmailError
            ? d.welcomeEmailError
            : undefined,
        createdAt: tsToMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudWaitlistEntry(id: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(id, 'wl');
  const path = `launchWaitlist/${safeId}`;
  try {
    await deleteDoc(doc(db, 'launchWaitlist', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Launch Early-Access Codes (Admin-only)
// ============================================================

export async function fetchCloudLaunchCodes(): Promise<LaunchAccessCode[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'launchCodes';
  try {
    const q = query(collection(db, 'launchCodes'), orderBy('createdAt', 'desc'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        code: docSnap.id,
        label: typeof d.label === 'string' ? d.label : '',
        email: typeof d.email === 'string' ? d.email : '',
        note: typeof d.note === 'string' ? d.note : '',
        enabled: Boolean(d.enabled),
        maxUses: Math.round(clampNum(d.maxUses, 1, 500, 1)),
        usesCount: Math.round(clampNum(d.usesCount, 0, 10000, 0)),
        expiresAt: typeof d.expiresAt === 'number' && d.expiresAt > 0 ? d.expiresAt : null,
        lastUsedAt: typeof d.lastUsedAt === 'number' && d.lastUsedAt > 0 ? d.lastUsedAt : null,
        waitlistId: typeof d.waitlistId === 'string' && d.waitlistId ? d.waitlistId : undefined,
        friendCode: typeof d.friendCode === 'string' && d.friendCode ? d.friendCode : undefined,
        userId: typeof d.userId === 'string' && d.userId ? d.userId : undefined,
        tokenVersion: Math.max(1, Math.round(clampNum(d.tokenVersion, 1, 1000000, 1))),
        createdAt: tsToMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudLaunchCode(item: LaunchAccessCode): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeCode = sanitizeId(item.code.toUpperCase(), 'FDFD');
  const path = `launchCodes/${safeCode}`;
  const ref = doc(db, 'launchCodes', safeCode);
  const fields: Record<string, unknown> = {
    label: clampStr(item.label, 80),
    email: clampStr(item.email, 120).toLowerCase(),
    note: clampStr(item.note, 160),
    enabled: Boolean(item.enabled),
    maxUses: Math.round(clampNum(item.maxUses, 1, 500, 1)),
    usesCount: Math.round(clampNum(item.usesCount, 0, 10000, 0)),
    expiresAt: item.expiresAt && item.expiresAt > 0 ? Math.floor(item.expiresAt) : 0,
    lastUsedAt: item.lastUsedAt && item.lastUsedAt > 0 ? Math.floor(item.lastUsedAt) : 0,
    tokenVersion: Math.max(1, Math.round(clampNum(item.tokenVersion, 1, 1000000, 1))),
  };
  if (item.waitlistId) fields.waitlistId = clampStr(item.waitlistId, 100);
  if (item.friendCode) fields.friendCode = clampStr(item.friendCode.replace(/^#/, '').toUpperCase(), 24);
  if (item.userId) fields.userId = clampStr(item.userId, 80);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, fields);
      return;
    }
    await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudLaunchCode(code: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeCode = sanitizeId(code.toUpperCase(), 'FDFD');
  const path = `launchCodes/${safeCode}`;
  try {
    await deleteDoc(doc(db, 'launchCodes', safeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Updates Changelog
// ============================================================

export async function fetchCloudUpdates(includeDrafts = false): Promise<UpdateItem[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'updates';
  try {
    const q = includeDrafts
      ? query(collection(db, 'updates'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'updates'), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const cat: UpdateCategory =
        d.category === 'improvement' || d.category === 'security' || d.category === 'fix'
          ? d.category
          : 'feature';
      return {
        id: docSnap.id,
        version: typeof d.version === 'string' ? d.version : 'v1.0',
        title: typeof d.title === 'string' ? d.title : '',
        summary: typeof d.summary === 'string' ? d.summary : '',
        details: Array.isArray(d.details)
          ? d.details.filter((x): x is string => typeof x === 'string').slice(0, 20)
          : [],
        category: cat,
        pinned: Boolean(d.pinned),
        published: Boolean(d.published),
        dateLabel: typeof d.dateLabel === 'string' ? d.dateLabel : '',
        createdAt: tsToMillis(d.createdAt),
        updatedAt: tsToMillis(d.updatedAt),
      };
    });
    return items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudUpdate(item: UpdateItem, isNew = false): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(item.id, 'upd');
  const path = `updates/${safeId}`;
  const cat: UpdateCategory =
    item.category === 'improvement' || item.category === 'security' || item.category === 'fix'
      ? item.category
      : 'feature';
  const ref = doc(db, 'updates', safeId);
  const fields = {
    version: clampStr(item.version, 24) || 'v1.0',
    title: clampStr(item.title, 120) || 'تحديث جديد',
    summary: clampStr(item.summary, 320),
    details: (Array.isArray(item.details) ? item.details : [])
      .map((x) => clampStr(x, 220))
      .filter(Boolean)
      .slice(0, 20),
    category: cat,
    pinned: Boolean(item.pinned),
    published: Boolean(item.published),
    dateLabel: clampStr(item.dateLabel, 48),
    updatedAt: serverTimestamp(),
  };
  try {
    if (!isNew) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, fields);
        return;
      }
    }
    await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudUpdate(id: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(id, 'upd');
  const path = `updates/${safeId}`;
  try {
    await deleteDoc(doc(db, 'updates', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Ads Manager
// ============================================================

export async function fetchCloudAdsConfig(includeDisabled = false): Promise<AdsConfig | null> {
  if (!isFirebaseEnabled || !db) return null;
  try {
    const metaSnap = await getDoc(doc(db, 'siteConfig', 'adsMeta'));
    const adsQuery = includeDisabled
      ? query(collection(db, 'ads'), limit(100))
      : query(collection(db, 'ads'), where('enabled', '==', true), limit(100));
    const adsSnap = await getDocs(adsQuery);

    if (!metaSnap.exists() && adsSnap.empty) return null;

    const meta = metaSnap.exists() ? metaSnap.data() : {};
    const ads: AdItem[] = adsSnap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const startsRaw = typeof d.startsAt === 'number' && d.startsAt > 0 ? d.startsAt : null;
        const endsRaw = typeof d.endsAt === 'number' && d.endsAt > 0 ? d.endsAt : null;
        return {
          id: docSnap.id,
          enabled: Boolean(d.enabled),
          badgeText: typeof d.badgeText === 'string' ? d.badgeText : '',
          title: typeof d.title === 'string' ? d.title : '',
          description: typeof d.description === 'string' ? d.description : '',
          ctaText: typeof d.ctaText === 'string' ? d.ctaText : '',
          ctaUrl: typeof d.ctaUrl === 'string' ? d.ctaUrl : '',
          openInNewTab: Boolean(d.openInNewTab),
          imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
          theme: normalizeAdTheme(d.theme),
          style: normalizeAdStyle(d.style),
          placements: normalizePlacements(d.placements),
          dismissible: Boolean(d.dismissible),
          priority: clampNum(d.priority, 0, 999, 10),
          startsAt: startsRaw,
          endsAt: endsRaw,
          clicks: clampNum(d.clicks, 0, 100000000, 0),
          impressions: clampNum(d.impressions, 0, 100000000, 0),
          createdAt: tsToMillis(d.createdAt),
          updatedAt: tsToMillis(d.updatedAt),
        };
      })
      .sort((a, b) => b.priority - a.priority || b.createdAt - a.createdAt);

    return {
      masterEnabled: Boolean(meta.masterEnabled),
      rotateSeconds: clampNum(meta.rotateSeconds, 0, 120, 8),
      ads,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ads');
  }
}

export async function saveCloudAdsMeta(masterEnabled: boolean, rotateSeconds: number): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const path = 'siteConfig/adsMeta';
  try {
    await setDoc(doc(db, 'siteConfig', 'adsMeta'), {
      masterEnabled: Boolean(masterEnabled),
      rotateSeconds: Math.round(clampNum(rotateSeconds, 0, 120, 8)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudAd(ad: AdItem, isNew = false): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(ad.id, 'ad');
  const path = `ads/${safeId}`;
  const ref = doc(db, 'ads', safeId);
  const fields = {
    enabled: Boolean(ad.enabled),
    badgeText: clampStr(ad.badgeText, 32),
    title: clampStr(ad.title, 120),
    description: clampStr(ad.description, 260),
    ctaText: clampStr(ad.ctaText, 50),
    ctaUrl: safeUrl(ad.ctaUrl),
    openInNewTab: Boolean(ad.openInNewTab),
    imageUrl: safeUrl(ad.imageUrl),
    theme: normalizeAdTheme(ad.theme),
    style: normalizeAdStyle(ad.style),
    placements: normalizePlacements(ad.placements),
    dismissible: Boolean(ad.dismissible),
    priority: Math.round(clampNum(ad.priority, 0, 999, 10)),
    startsAt: ad.startsAt && ad.startsAt > 0 ? Math.floor(ad.startsAt) : 0,
    endsAt: ad.endsAt && ad.endsAt > 0 ? Math.floor(ad.endsAt) : 0,
    clicks: Math.round(clampNum(ad.clicks, 0, 100000000, 0)),
    impressions: Math.round(clampNum(ad.impressions, 0, 100000000, 0)),
    updatedAt: serverTimestamp(),
  };
  try {
    if (!isNew) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, fields);
        return;
      }
    }
    await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudAd(id: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(id, 'ad');
  const path = `ads/${safeId}`;
  try {
    await deleteDoc(doc(db, 'ads', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Security Shield Config & Custom Banned Words (Admin-only)
// ============================================================

export interface CloudSecurityPayload {
  iraqOnlyEnabled: boolean;
  blockVpn: boolean;
  blockLinks: boolean;
  blockPhones: boolean;
  strictProfanity: boolean;
  antiBlackmail: boolean;
  antiFlood: boolean;
  maxStrikesBeforeBan: number;
  minChatSecondsBeforeSkip: number;
  fastSkipLimit: number;
  fastSkipCooldownSec: number;
  secretNameBanMinutes: number;
  ventWallEnabled: boolean;
  customBannedWords: string[];
}

export async function fetchCloudSecurityConfig(): Promise<CloudSecurityPayload | null> {
  if (!isFirebaseEnabled || !db) return null;
  const path = 'siteConfig/security';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'security'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      iraqOnlyEnabled: Boolean(d.iraqOnlyEnabled),
      blockVpn: Boolean(d.blockVpn),
      blockLinks: Boolean(d.blockLinks),
      blockPhones: Boolean(d.blockPhones),
      strictProfanity: Boolean(d.strictProfanity),
      antiBlackmail: Boolean(d.antiBlackmail),
      antiFlood: Boolean(d.antiFlood),
      maxStrikesBeforeBan: clampNum(d.maxStrikesBeforeBan, 1, 50, 3),
      minChatSecondsBeforeSkip: clampNum(d.minChatSecondsBeforeSkip, 0, 600, 15),
      fastSkipLimit: clampNum(d.fastSkipLimit, 1, 50, 4),
      fastSkipCooldownSec: clampNum(d.fastSkipCooldownSec, 0, 3600, 45),
      secretNameBanMinutes: clampNum(d.secretNameBanMinutes, 1, 10080, 15),
      ventWallEnabled: d.ventWallEnabled !== false,
      customBannedWords: Array.isArray(d.customBannedWords)
        ? d.customBannedWords.filter((w): w is string => typeof w === 'string').slice(0, 100)
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSecurityConfig(
  cfg: Partial<SecurityConfig>,
  customBannedWords: string[]
): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const path = 'siteConfig/security';
  const words = (Array.isArray(customBannedWords) ? customBannedWords : [])
    .map((w) => clampStr(w, 80))
    .filter(Boolean)
    .slice(0, 100);
  const payload = {
    iraqOnlyEnabled: Boolean(cfg.iraqOnlyEnabled),
    blockVpn: Boolean(cfg.blockVpn),
    blockLinks: Boolean(cfg.blockLinks),
    blockPhones: Boolean(cfg.blockPhones),
    strictProfanity: Boolean(cfg.strictProfanity),
    antiBlackmail: Boolean(cfg.antiBlackmail),
    antiFlood: Boolean(cfg.antiFlood),
    maxStrikesBeforeBan: Math.round(clampNum(cfg.maxStrikesBeforeBan, 1, 50, 3)),
    minChatSecondsBeforeSkip: Math.round(clampNum(cfg.minChatSecondsBeforeSkip, 0, 600, 15)),
    fastSkipLimit: Math.round(clampNum(cfg.fastSkipLimit, 1, 50, 4)),
    fastSkipCooldownSec: Math.round(clampNum(cfg.fastSkipCooldownSec, 0, 3600, 45)),
    secretNameBanMinutes: Math.round(clampNum(cfg.secretNameBanMinutes, 1, 10080, 15)),
    ventWallEnabled: cfg.ventWallEnabled !== false,
    customBannedWords: words,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'siteConfig', 'security'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================
// Anonymous Vent Wall
// ============================================================

export async function fetchCloudVents(): Promise<PublicVentPost[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'vents';
  try {
    const q = query(collection(db, 'vents'), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        authorShortCode: typeof d.authorShortCode === 'string' ? d.authorShortCode : '',
        mood: typeof d.mood === 'string' ? d.mood : '',
        text: typeof d.text === 'string' ? d.text : '',
        hearts: clampNum(d.hearts, 0, 1000000, 0),
        heartedByMe: false,
        createdAt: tsToMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudVent(vent: {
  id?: string;
  authorShortCode: string;
  mood: string;
  text: string;
  hearts?: number;
}): Promise<string | null> {
  if (!isFirebaseEnabled || !db) return null;
  const safeId = sanitizeId(vent.id || `vent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 'vent');
  const path = `vents/${safeId}`;
  const cleanText = clampMultiline(vent.text, 500);
  if (!cleanText) return null;
  try {
    const ref = doc(db, 'vents', safeId);
    const exists = await getDoc(ref);
    if (exists.exists()) return safeId;
    await setDoc(ref, {
      authorShortCode: clampStr(vent.authorShortCode, 24),
      mood: clampStr(vent.mood, 40),
      text: cleanText,
      hearts: Math.round(clampNum(vent.hearts ?? 0, 0, 1000000, 0)),
      createdAt: serverTimestamp(),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudVent(id: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(id, 'vent');
  const path = `vents/${safeId}`;
  try {
    await deleteDoc(doc(db, 'vents', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Moderation Reports
// ============================================================

export async function fetchCloudReports(): Promise<ReportRecord[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'reports';
  try {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAt = tsToMillis(d.createdAt);
      const updatedAt = tsToMillis(d.updatedAt);
      const status = normalizeReportStatus(d.status);
      return {
        id: docSnap.id,
        reporterUserId: '',
        reporterShortCode: typeof d.reporterShortCode === 'string' ? d.reporterShortCode : '',
        reportedUserId: '',
        reportedShortCode: typeof d.reportedShortCode === 'string' ? d.reportedShortCode : '',
        reportedGender: null,
        reason: typeof d.reason === 'string' ? d.reason : '',
        details: typeof d.details === 'string' ? d.details : '',
        transcript: [],
        status,
        createdAt,
        reviewedAt: status === 'pending' ? null : updatedAt,
        adminNote: typeof d.adminNote === 'string' && d.adminNote ? d.adminNote : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudReport(rep: {
  id: string;
  reporterShortCode: string;
  reportedShortCode: string;
  reason: string;
  details: string;
  status: ReportStatus;
  adminNote?: string | null;
}): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(rep.id, 'rep');
  const path = `reports/${safeId}`;
  const ref = doc(db, 'reports', safeId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        status: normalizeReportStatus(rep.status),
        adminNote: clampMultiline(rep.adminNote || '', 400),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await setDoc(ref, {
      reporterShortCode: clampStr(rep.reporterShortCode, 24),
      reportedShortCode: clampStr(rep.reportedShortCode, 24),
      reason: clampStr(rep.reason, 120) || 'بلاغ',
      details: clampMultiline(rep.details, 600),
      status: normalizeReportStatus(rep.status),
      adminNote: clampMultiline(rep.adminNote || '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudReport(id: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(id, 'rep');
  const path = `reports/${safeId}`;
  try {
    await deleteDoc(doc(db, 'reports', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Blocked IP Hashes (Admin-only)
// ============================================================

export async function fetchCloudBlockedIps(): Promise<BlockedIpEntry[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'blockedIps';
  try {
    const q = query(collection(db, 'blockedIps'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ipHash: docSnap.id,
        ipMasked: typeof d.ipMasked === 'string' ? d.ipMasked : docSnap.id,
        reason: typeof d.reason === 'string' ? d.reason : '',
        blockedAt: tsToMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudBlockedIp(entry: {
  ipHash: string;
  ipMasked: string;
  reason: string;
}): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(entry.ipHash, 'ip');
  const path = `blockedIps/${safeId}`;
  const ref = doc(db, 'blockedIps', safeId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      ipMasked: clampStr(entry.ipMasked, 64) || safeId,
      reason: clampStr(entry.reason, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudBlockedIp(ipHash: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeId = sanitizeId(ipHash, 'ip');
  const path = `blockedIps/${safeId}`;
  try {
    await deleteDoc(doc(db, 'blockedIps', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Expat Invite Codes (Admin-only)
// ============================================================

export interface CloudInviteRecord {
  code: string;
  note: string;
  used: boolean;
  createdAt: number;
  usedAt: number;
  usedIpMasked: string;
}

export async function fetchCloudInvites(): Promise<CloudInviteRecord[]> {
  if (!isFirebaseEnabled || !db) return [];
  const path = 'invites';
  try {
    const q = query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        code: docSnap.id,
        note: typeof d.note === 'string' ? d.note : '',
        used: Boolean(d.used),
        createdAt: tsToMillis(d.createdAt),
        usedAt: typeof d.usedAt === 'number' && d.usedAt >= 0 ? d.usedAt : 0,
        usedIpMasked: typeof d.usedIpMasked === 'string' ? d.usedIpMasked : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudInvite(inv: {
  code: string;
  note: string;
  used?: boolean;
  usedAt?: number;
  usedIpMasked?: string;
}): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeCode = sanitizeId(inv.code.toUpperCase(), 'INV');
  const path = `invites/${safeCode}`;
  const ref = doc(db, 'invites', safeCode);
  const fields = {
    note: clampStr(inv.note, 160),
    used: Boolean(inv.used),
    usedAt: inv.usedAt && inv.usedAt > 0 ? Math.floor(inv.usedAt) : 0,
    usedIpMasked: clampStr(inv.usedIpMasked || '', 64),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, fields);
      return;
    }
    await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudInvite(code: string): Promise<void> {
  if (!isFirebaseEnabled || !db) return;
  const safeCode = sanitizeId(code.toUpperCase(), 'INV');
  const path = `invites/${safeCode}`;
  try {
    await deleteDoc(doc(db, 'invites', safeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// One-Click Full Backup / Sync to Cloud Firestore
// ============================================================

export interface CloudSyncSummary {
  launch: boolean;
  launchCodes: number;
  settings: boolean;
  security: boolean;
  updates: number;
  waitlist: number;
  ads: number;
  blockedIps: number;
  invites: number;
  reports: number;
  vents: number;
}

export async function syncAllToCloud(adminToken: string): Promise<CloudSyncSummary> {
  const summary: CloudSyncSummary = {
    launch: false,
    launchCodes: 0,
    settings: false,
    security: false,
    updates: 0,
    waitlist: 0,
    ads: 0,
    blockedIps: 0,
    invites: 0,
    reports: 0,
    vents: 0,
  };
  if (!isFirebaseEnabled || !db || !adminToken) return summary;

  const headers = { Authorization: `Bearer ${adminToken}` };

  const [accessRes, launchRes, updatesRes, adsRes, secRes, invitesRes, reportsRes, ventsRes] =
    await Promise.all([
      fetch('/api/access-check', { cache: 'no-store' }).catch(() => null),
      fetch('/api/admin/launch', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/admin/updates', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/admin/ads', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/admin/security', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/admin/invites', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/admin/reports', { cache: 'no-store', headers }).catch(() => null),
      fetch('/api/vents', { cache: 'no-store' }).catch(() => null),
    ]);

  const accessData = accessRes?.ok ? await accessRes.json().catch(() => null) : null;
  const secData = secRes?.ok ? await secRes.json().catch(() => null) : null;

  // 1) Launch config + waitlist + personal access codes
  if (launchRes?.ok) {
    const lData = await launchRes.json().catch(() => null);
    if (lData?.ok && lData.config) {
      await saveCloudLaunchConfig(lData.config);
      summary.launch = true;
    }
    if (lData?.ok && Array.isArray(lData.waitlist)) {
      for (const entry of lData.waitlist as LaunchWaitlistEntry[]) {
        const cleanContact = clampStr(entry.contact, 120);
        if (cleanContact.length < 3) continue;
        const safeId = sanitizeId(entry.id, 'wl');
        const ref = doc(db, 'launchWaitlist', safeId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const payload: Record<string, unknown> = {
            contact: cleanContact,
            note: clampStr(entry.note || '', 160),
            createdAt: serverTimestamp(),
          };
          if (entry.code) payload.code = clampStr(entry.code.toUpperCase(), 24);
          if (typeof entry.position === 'number' && entry.position > 0) {
            payload.position = Math.floor(entry.position);
          }
          await setDoc(ref, payload);
          summary.waitlist += 1;
        }
      }
    }
    if (lData?.ok && Array.isArray(lData.codes)) {
      for (const c of lData.codes as LaunchAccessCode[]) {
        await saveCloudLaunchCode(c);
        summary.launchCodes += 1;
      }
    }
  }

  // 2) Global site settings (announcement + maintenance)
  if (accessData || secData?.config) {
    await saveCloudSiteSettings({
      announcementText: accessData?.announcement?.text || '',
      announcementUpdatedAt: accessData?.announcement?.updatedAt || 0,
      maintenanceMode: Boolean(secData?.config?.maintenanceMode ?? accessData?.maintenanceMode),
      maintenanceMessage: secData?.config?.maintenanceMessage ?? accessData?.maintenanceMessage ?? '',
      maintenanceEta: secData?.config?.maintenanceEta ?? accessData?.maintenanceEta ?? '',
    });
    summary.settings = true;
  }

  // 3) Security shield settings + banned words + blocked IPs
  if (secData?.ok && secData.config) {
    await saveCloudSecurityConfig(secData.config, secData.customBannedWords || []);
    summary.security = true;
    if (Array.isArray(secData.blockedIps)) {
      for (const ip of secData.blockedIps as BlockedIpEntry[]) {
        await saveCloudBlockedIp(ip);
        summary.blockedIps += 1;
      }
    }
  }

  // 4) Updates changelog
  if (updatesRes?.ok) {
    const uData = await updatesRes.json().catch(() => null);
    if (uData?.ok && Array.isArray(uData.updates)) {
      for (const u of uData.updates as UpdateItem[]) {
        await saveCloudUpdate(u, false);
        summary.updates += 1;
      }
    }
  }

  // 5) Ads meta + items
  if (adsRes?.ok) {
    const aData = await adsRes.json().catch(() => null);
    if (aData?.ok) {
      await saveCloudAdsMeta(Boolean(aData.masterEnabled), Number(aData.rotateSeconds ?? 8));
      if (Array.isArray(aData.ads)) {
        for (const ad of aData.ads as AdItem[]) {
          await saveCloudAd(ad, false);
          summary.ads += 1;
        }
      }
    }
  }

  // 6) Invites (active + used)
  if (invitesRes?.ok) {
    const iData = await invitesRes.json().catch(() => null);
    if (iData?.ok) {
      const activeList = Array.isArray(iData.active) ? iData.active : [];
      const usedList = Array.isArray(iData.used) ? iData.used : [];
      for (const inv of activeList) {
        await saveCloudInvite({
          code: String(inv.code || ''),
          note: String(inv.note || ''),
          used: false,
          usedAt: 0,
          usedIpMasked: '',
        });
        summary.invites += 1;
      }
      for (const inv of usedList) {
        await saveCloudInvite({
          code: String(inv.code || ''),
          note: String(inv.note || ''),
          used: true,
          usedAt: Number(inv.usedAt || 0),
          usedIpMasked: String(inv.usedIpMasked || ''),
        });
        summary.invites += 1;
      }
    }
  }

  // 7) Reports
  if (reportsRes?.ok) {
    const rData = await reportsRes.json().catch(() => null);
    if (rData?.ok && Array.isArray(rData.reports)) {
      for (const rep of rData.reports as ReportRecord[]) {
        await saveCloudReport({
          id: rep.id,
          reporterShortCode: rep.reporterShortCode || '',
          reportedShortCode: rep.reportedShortCode || '',
          reason: rep.reason || 'بلاغ',
          details: rep.details || '',
          status: rep.status,
          adminNote: rep.adminNote || '',
        });
        summary.reports += 1;
      }
    }
  }

  // 8) Public Vents
  if (ventsRes?.ok) {
    const vData = await ventsRes.json().catch(() => null);
    if (vData?.ok && Array.isArray(vData.vents)) {
      for (const v of vData.vents as PublicVentPost[]) {
        await createCloudVent({
          id: v.id,
          authorShortCode: v.authorShortCode || '',
          mood: v.mood || '',
          text: v.text || '',
          hearts: v.hearts || 0,
        });
        summary.vents += 1;
      }
    }
  }

  return summary;
}
