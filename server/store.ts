import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { ChatRole } from './icebreakers.js';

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

export type StaffRole = 'owner' | 'admin';
export type BadgeKey =
  | 'owner'
  | 'admin'
  | 'vip'
  | 'listener_pro'
  | 'founder'
  | 'peacemaker'
  | 'spark';
export type BadgeColor = 'gold' | 'indigo' | 'emerald' | 'rose' | 'violet' | 'teal';

export interface UserBadge {
  key: BadgeKey;
  label: string;
  color: BadgeColor;
  glow?: boolean;
}

export interface AdminPermissions {
  reports: boolean;
  users: boolean;
  bans: boolean;
  badges: boolean;
  invites: boolean;
  security: boolean;
  editProfiles: boolean;
  maintenance: boolean;
  announcements: boolean;
  vents: boolean;
  ipBlocks: boolean;
  ads: boolean;
  launch: boolean;
  updates: boolean;
}

export const OWNER_PERMISSIONS: AdminPermissions = {
  reports: true,
  users: true,
  bans: true,
  badges: true,
  invites: true,
  security: true,
  editProfiles: true,
  maintenance: true,
  announcements: true,
  vents: true,
  ipBlocks: true,
  ads: true,
  launch: true,
  updates: true,
};

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  reports: true,
  users: true,
  bans: true,
  badges: true,
  invites: false,
  security: false,
  editProfiles: false,
  maintenance: false,
  announcements: false,
  vents: false,
  ipBlocks: false,
  ads: false,
  launch: false,
  updates: false,
};

export function normalizeAdminPermissions(raw?: Partial<AdminPermissions> | null): AdminPermissions {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ADMIN_PERMISSIONS };
  return {
    reports: Boolean(raw.reports),
    users: Boolean(raw.users),
    bans: Boolean(raw.bans),
    badges: Boolean(raw.badges),
    invites: Boolean(raw.invites),
    security: Boolean(raw.security),
    editProfiles: Boolean(raw.editProfiles),
    maintenance: Boolean(raw.maintenance),
    announcements: Boolean(raw.announcements),
    vents: Boolean(raw.vents),
    ipBlocks: Boolean(raw.ipBlocks),
    ads: Boolean(raw.ads),
    launch: Boolean(raw.launch),
    updates: Boolean(raw.updates),
  };
}

export interface DelegatedAdminAccount {
  userId: string;
  shortCode: string;
  label: string;
  passwordHash: string;
  tokenVersion?: number;
  permissions?: AdminPermissions;
  createdAt: number;
}

export interface AdminTokenPayload {
  role: 'admin';
  staffRole: StaffRole;
  userId: string | null;
  shortCode: string | null;
  label: string;
  permissions: AdminPermissions;
  tv?: number;
  exp: number;
}

export interface StoredUser {
  userId: string;
  shortCode: string;
  gender: Gender | null;
  role?: ChatRole;
  staffRole?: StaffRole | null;
  badge?: UserBadge | null;
  bio?: string;
  displayName?: string;
  secretMode?: boolean;
  gratitudeCount?: number;
  gratitudeTags?: Record<string, number>;
  reputation: number;
  reportsCount: number;
  profanityStrikes: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: number | null;
  tempBanUntil?: number | null;
  tempBanReason?: string | null;
  friendIds: string[];
  friendAddedAt: Record<string, number>;
  pinnedFriendIds?: string[];
  blockedUserIds?: string[];
  pendingRequests: PendingFriendRequest[];
  referredBy?: string | null;
  invitesCount?: number;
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
  role: ChatRole;
  staffRole: StaffRole | null;
  badge: UserBadge | null;
  bio: string;
  displayName: string;
  secretMode: boolean;
  gratitudeCount: number;
  reputation: number;
  reportsCount: number;
  profanityStrikes: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: number | null;
  tempBanUntil: number | null;
  tempBanReason: string | null;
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

export interface SecurityConfig {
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
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maintenanceEta: string;
}

export type SecurityEventType =
  | 'ADMIN_LOGIN_FAILED'
  | 'ADMIN_LOCKOUT'
  | 'MODERATION_BLOCK'
  | 'SECRET_NAME_VIOLATION'
  | 'TEMP_BAN'
  | 'FLOOD_BLOCK'
  | 'FAST_SKIP_BLOCK'
  | 'AUTO_BAN'
  | 'IP_BLOCKED'
  | 'VPN_BLOCKED'
  | 'INVITE_REDEEMED'
  | 'REPORT_CREATED'
  | 'REPORT_REVIEWED'
  | 'CONFIG_UPDATED'
  | 'BADGE_UPDATED'
  | 'STAFF_UPDATED'
  | 'ANNOUNCEMENT_UPDATED'
  | 'ADS_UPDATED'
  | 'LAUNCH_UPDATED'
  | 'LAUNCH_CODE_USED'
  | 'UPDATES_CHANGED'
  | 'VENT_DELETED';

export interface SecurityEvent {
  id: string;
  type: SecurityEventType;
  severity: 'info' | 'warn' | 'high';
  summary: string;
  actorShortCode?: string;
  ipMasked?: string;
  timestamp: number;
}

export interface BlockedIpEntry {
  ipHash: string;
  ipMasked: string;
  reason: string;
  blockedAt: number;
}

export interface VentPost {
  id: string;
  authorUserId: string;
  authorShortCode: string;
  mood: string;
  text: string;
  hearts: number;
  heartedBy: string[];
  createdAt: number;
}

export interface PublicVentPost {
  id: string;
  authorShortCode: string;
  authorBadge?: UserBadge | null;
  authorStaffRole?: StaffRole | null;
  mood: string;
  text: string;
  hearts: number;
  heartedByMe: boolean;
  createdAt: number;
}

export interface SiteAnnouncement {
  text: string;
  updatedAt: number;
  authorShortCode?: string | null;
}

export type AdTheme = 'gold' | 'indigo' | 'teal' | 'rose' | 'slate' | 'violet';
export type AdPlacement = 'home' | 'chatEnded' | 'chatTop' | 'footer';
export type AdBannerStyle = 'dashed' | 'solid' | 'gradient';

export interface AdItem {
  id: string;
  enabled: boolean;
  badgeText: string;
  title: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  openInNewTab: boolean;
  imageUrl: string;
  theme: AdTheme;
  style: AdBannerStyle;
  placements: AdPlacement[];
  dismissible: boolean;
  priority: number;
  startsAt: number | null;
  endsAt: number | null;
  clicks: number;
  impressions: number;
  createdAt: number;
  updatedAt: number;
}

export interface AdsConfig {
  masterEnabled: boolean;
  rotateSeconds: number;
  ads: AdItem[];
}

export interface PublicAdsPayload {
  masterEnabled: boolean;
  rotateSeconds: number;
  ads: Omit<AdItem, 'clicks' | 'impressions'>[];
}

const VALID_AD_THEMES: AdTheme[] = ['gold', 'indigo', 'teal', 'rose', 'slate', 'violet'];
const VALID_AD_STYLES: AdBannerStyle[] = ['dashed', 'solid', 'gradient'];
const VALID_AD_PLACEMENTS: AdPlacement[] = ['home', 'chatEnded', 'chatTop', 'footer'];

function createDefaultAdsConfig(): AdsConfig {
  const now = Date.now();
  return {
    masterEnabled: true,
    rotateSeconds: 8,
    ads: [
      {
        id: 'ad-default-sponsor',
        enabled: true,
        badgeText: 'إعلان • Ad',
        title: 'مساحة إعلانية متاحة لمتجرك أو مشروعك',
        description:
          'اوصل بعلامتك التجارية إلى مجتمع فضفض النشط يومياً بواجهة أنيقة ومباشرة.',
        ctaText: 'تواصل للإعلان',
        ctaUrl: '',
        openInNewTab: true,
        imageUrl: '',
        theme: 'gold',
        style: 'dashed',
        placements: ['home', 'chatEnded'],
        dismissible: false,
        priority: 10,
        startsAt: null,
        endsAt: null,
        clicks: 0,
        impressions: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

export function sanitizeAdUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function normalizeAdItem(raw: Partial<AdItem>, fallback?: AdItem): AdItem {
  const now = Date.now();
  const base: AdItem = fallback || {
    id: `ad-${now}-${crypto.randomBytes(3).toString('hex')}`,
    enabled: true,
    badgeText: 'إعلان • Ad',
    title: '',
    description: '',
    ctaText: '',
    ctaUrl: '',
    openInNewTab: true,
    imageUrl: '',
    theme: 'gold',
    style: 'dashed',
    placements: ['home', 'chatEnded'],
    dismissible: false,
    priority: 10,
    startsAt: null,
    endsAt: null,
    clicks: 0,
    impressions: 0,
    createdAt: now,
    updatedAt: now,
  };
  const cleanPlacements = Array.isArray(raw.placements)
    ? Array.from(
        new Set(
          raw.placements.filter((p): p is AdPlacement =>
            VALID_AD_PLACEMENTS.includes(p as AdPlacement)
          )
        )
      )
    : base.placements;
  const startsAt =
    raw.startsAt === null
      ? null
      : typeof raw.startsAt === 'number' && Number.isFinite(raw.startsAt) && raw.startsAt > 0
      ? Math.floor(raw.startsAt)
      : base.startsAt;
  const endsAt =
    raw.endsAt === null
      ? null
      : typeof raw.endsAt === 'number' && Number.isFinite(raw.endsAt) && raw.endsAt > 0
      ? Math.floor(raw.endsAt)
      : base.endsAt;

  return {
    id: base.id,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    badgeText:
      typeof raw.badgeText === 'string'
        ? raw.badgeText.replace(/[\r\n]+/g, ' ').trim().slice(0, 32)
        : base.badgeText,
    title:
      typeof raw.title === 'string'
        ? raw.title.replace(/[\r\n]+/g, ' ').trim().slice(0, 120)
        : base.title,
    description:
      typeof raw.description === 'string'
        ? raw.description.replace(/[\r\n]+/g, ' ').trim().slice(0, 260)
        : base.description,
    ctaText:
      typeof raw.ctaText === 'string'
        ? raw.ctaText.replace(/[\r\n]+/g, ' ').trim().slice(0, 50)
        : base.ctaText,
    ctaUrl: raw.ctaUrl !== undefined ? sanitizeAdUrl(raw.ctaUrl) : base.ctaUrl,
    openInNewTab: typeof raw.openInNewTab === 'boolean' ? raw.openInNewTab : base.openInNewTab,
    imageUrl: raw.imageUrl !== undefined ? sanitizeAdUrl(raw.imageUrl) : base.imageUrl,
    theme: VALID_AD_THEMES.includes(raw.theme as AdTheme) ? (raw.theme as AdTheme) : base.theme,
    style: VALID_AD_STYLES.includes(raw.style as AdBannerStyle)
      ? (raw.style as AdBannerStyle)
      : base.style,
    placements: cleanPlacements.length > 0 ? cleanPlacements : ['home'],
    dismissible: typeof raw.dismissible === 'boolean' ? raw.dismissible : base.dismissible,
    priority:
      typeof raw.priority === 'number' && Number.isFinite(raw.priority)
        ? Math.max(0, Math.min(999, Math.round(raw.priority)))
        : base.priority,
    startsAt,
    endsAt,
    clicks: typeof raw.clicks === 'number' && raw.clicks >= 0 ? Math.floor(raw.clicks) : base.clicks,
    impressions:
      typeof raw.impressions === 'number' && raw.impressions >= 0
        ? Math.floor(raw.impressions)
        : base.impressions,
    createdAt: base.createdAt,
    updatedAt: now,
  };
}

function normalizeAdsConfig(raw: unknown): AdsConfig {
  if (!raw || typeof raw !== 'object') return createDefaultAdsConfig();
  const obj = raw as Partial<AdsConfig>;
  const adsList = Array.isArray(obj.ads)
    ? obj.ads
        .filter((a): a is AdItem => Boolean(a && typeof a === 'object' && typeof a.id === 'string'))
        .slice(0, 30)
        .map((a) => normalizeAdItem(a, {
          ...a,
          clicks: typeof a.clicks === 'number' ? a.clicks : 0,
          impressions: typeof a.impressions === 'number' ? a.impressions : 0,
          createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now(),
          updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : Date.now(),
        }))
    : [];
  const rotateRaw =
    typeof obj.rotateSeconds === 'number' && Number.isFinite(obj.rotateSeconds)
      ? Math.max(0, Math.min(120, Math.round(obj.rotateSeconds)))
      : 8;
  return {
    masterEnabled: typeof obj.masterEnabled === 'boolean' ? obj.masterEnabled : true,
    rotateSeconds: rotateRaw,
    ads: adsList,
  };
}

export type LaunchReadinessMode = 'time' | 'manual' | 'milestones';
export type LaunchReadinessStatus = 'done' | 'active' | 'todo';
export type LaunchAccentTheme = 'indigo' | 'emerald' | 'amber' | 'sky' | 'rose';

export interface LaunchReadinessItem {
  id: string;
  label: string;
  status: LaunchReadinessStatus;
  percent: number;
}

export interface LaunchSocialLinks {
  telegram: string;
  instagram: string;
  x: string;
  tiktok: string;
  whatsapp: string;
}

export interface LaunchAccessCode {
  code: string;
  label: string;
  email: string;
  note: string;
  enabled: boolean;
  maxUses: number;
  usesCount: number;
  expiresAt: number | null;
  createdAt: number;
  lastUsedAt: number | null;
  waitlistId?: string;
  friendCode?: string;
  userId?: string;
  tokenVersion: number;
}

export interface LaunchWaitlistEntry {
  id: string;
  contact: string;
  note: string;
  createdAt: number;
  code?: string;
  friendCode?: string;
  referredByCode?: string;
  position?: number;
  welcomeEmailSent?: boolean;
  welcomeEmailError?: string;
}

export interface LaunchConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  targetAt: number;
  startedAt: number;
  autoOpenOnZero: boolean;
  waitlistEnabled: boolean;
  highlights: string[];
  ctaText: string;
  ctaUrl: string;
  readinessMode: LaunchReadinessMode;
  readinessPercent: number;
  readinessLabel: string;
  showReadinessBar: boolean;
  showMilestones: boolean;
  readinessItems: LaunchReadinessItem[];
  accentTheme: LaunchAccentTheme;
  tickerText: string;
  showWaitlistCount: boolean;
  codesSystemEnabled: boolean;
  earlyAccessEnabled: boolean;
  allowPersonalCodeUnlock: boolean;
  earlyAccessTitle: string;
  earlyAccessHint: string;
  vipWelcomeMessage: string;
  accessDeniedMessage: string;
  welcomeEmailEnabled: boolean;
  welcomeEmailSubject: string;
  welcomeEmailBody: string;
  socials: LaunchSocialLinks;
}

export type UpdateCategory = 'feature' | 'improvement' | 'security' | 'fix';

export interface UpdateItem {
  id: string;
  version: string;
  title: string;
  summary: string;
  details: string[];
  category: UpdateCategory;
  pinned: boolean;
  published: boolean;
  dateLabel: string;
  createdAt: number;
  updatedAt: number;
}

const VALID_UPDATE_CATEGORIES: UpdateCategory[] = ['feature', 'improvement', 'security', 'fix'];

const VALID_LAUNCH_READINESS_MODES: LaunchReadinessMode[] = ['time', 'manual', 'milestones'];
const VALID_LAUNCH_READINESS_STATUSES: LaunchReadinessStatus[] = ['done', 'active', 'todo'];
const VALID_LAUNCH_THEMES: LaunchAccentTheme[] = ['indigo', 'emerald', 'amber', 'sky', 'rose'];

function createDefaultReadinessItems(): LaunchReadinessItem[] {
  return [
    { id: 'ms-design', label: 'تصميم الواجهة وتجربة الجوال', status: 'done', percent: 100 },
    { id: 'ms-shield', label: 'درع الحماية وفلتر المحتوى العربي', status: 'done', percent: 100 },
    { id: 'ms-cloud', label: 'الربط السحابي الدائم (Firestore)', status: 'active', percent: 80 },
    { id: 'ms-email', label: 'إطلاق الإشعارات البريدية والفتح الكامل', status: 'todo', percent: 25 },
  ];
}

function createDefaultLaunchConfig(): LaunchConfig {
  const now = Date.now();
  return {
    enabled: false,
    badgeText: 'قريباً — الإطلاق الرسمي',
    title: 'نحضّر لكم تجربة فضفضة أهدأ وأقرب لقلوبكم',
    subtitle:
      'مساحة عراقية آمنة للفضفضة والاستماع بدون تسجيل حساب، بدرع حماية متطور، تناغم ذكي، وغرف أصدقاء خاصة.',
    targetAt: now + 3 * 24 * 60 * 60 * 1000,
    startedAt: now,
    autoOpenOnZero: false,
    waitlistEnabled: true,
    highlights: [
      'درع حماية عربي ذكي يمنع الإزعاج والروابط والأرقام',
      'قياس تناغم حقيقي داخل المحادثة بالذكاء الاصطناعي',
      'وضع سري يحمي اسمك مع حظر فوري لأي سؤال عنه',
    ],
    ctaText: '',
    ctaUrl: '',
    readinessMode: 'milestones',
    readinessPercent: 78,
    readinessLabel: 'نسبة الجاهزية',
    showReadinessBar: true,
    showMilestones: true,
    readinessItems: createDefaultReadinessItems(),
    accentTheme: 'indigo',
    tickerText: '',
    showWaitlistCount: true,
    codesSystemEnabled: true,
    earlyAccessEnabled: true,
    allowPersonalCodeUnlock: true,
    earlyAccessTitle: 'عندك كود دخول خاص؟',
    earlyAccessHint: 'إذا وصلك كود دخول مبكر من الإدارة أو تملك كودك الشخصي المفعّل، أدخله هنا لفتح الموقع فوراً.',
    vipWelcomeMessage: 'تم تفعيل دخولك المبكر بنجاح — أهلاً بك قبل الافتتاح الرسمي!',
    accessDeniedMessage: 'هذا الكود غير صحيح أو موقوف أو استُخدم الحد الأقصى المسموح.',
    welcomeEmailEnabled: true,
    welcomeEmailSubject: 'تم تسجيلك في فضفض!',
    welcomeEmailBody:
      'تم تسجيلك بنجاح في قائمة انتظار فضفض. عند افتتاح فضفض سيتم إرسال رسالة لك على هذا البريد فوراً.',
    socials: { telegram: '', instagram: '', x: '', tiktok: '', whatsapp: '' },
  };
}

function createDefaultUpdates(): UpdateItem[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return [
    {
      id: 'upd-v3-3',
      version: 'v3.3',
      title: 'صفحة الافتتاح بالعد التنازلي وسجل التحديثات',
      summary: 'أضفنا شاشة افتتاح رسمية بحركات جذابة وعدّ تنازلي مباشر وصفحة تحديثات منظمة يتحكم بها المالك بالكامل.',
      details: [
        'عدّ تنازلي حي بالأيام والساعات والدقائق والثواني مع شريط تقدّم نحو لحظة الإطلاق.',
        'قائمة انتظار للتنبيه عند الافتتاح مع إمكانية إدارتها وتصديرها من لوحة الإدارة.',
        'صفحة تحديثات مصنّفة (جديد، تحسين، أمان، إصلاح) قابلة للتعديل والإخفاء والتثبيت.',
        'دعم مرن لمفاتيح الذكاء الاصطناعي عبر متغيرات البيئة على الخادم.',
      ],
      category: 'feature',
      pinned: true,
      published: true,
      dateLabel: '23 ديسمبر 2026',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'upd-v3-2',
      version: 'v3.2',
      title: 'نظام المساحات الإعلانية والتحكم الكامل',
      summary: 'مساحات رعاية أنيقة فوق حائط الفضفضة وبعد انتهاء المحادثة مع تحكم شامل وتحديث فوري لجميع الزوار.',
      details: [
        'تشغيل أو إخفاء جميع الإعلانات بضغطة واحدة أو لكل إعلان بشكل منفصل.',
        '6 أنظمة ألوان و3 أنماط بطاقات ومعاينة حية قبل النشر.',
        'جدولة بتاريخ بداية ونهاية وعداد مباشر للمشاهدات والنقرات ونسبة النقر.',
      ],
      category: 'feature',
      pinned: false,
      published: true,
      dateLabel: '23 ديسمبر 2026',
      createdAt: now - day,
      updatedAt: now - day,
    },
    {
      id: 'upd-v3-1',
      version: 'v3.1',
      title: 'تحديث مركز الإدارة والصلاحيات المستقلة والأمان',
      summary: 'تعزيز حماية الخادم وفصل كل صلاحية بشكل مستقل مع حظر بمدد وأسباب مخصصة وأكواد دعوة عشوائية.',
      details: [
        'فصل صلاحيات الصيانة، الشريط والبث الفوري، حظر الشبكات، حذف الفضفضات، الإعلانات، الافتتاح، والتحديثات.',
        'حظر مؤقت بمدة مخصصة (دقائق/ساعات/أيام حتى سنة أو دائم) مع أسباب جاهزة أو نص حر.',
        'توليد أكواد دعوة عشوائية فردية وبالدفعات، وزر «الرئيسية» داخل شريط المحادثة.',
        'تشفير كلمات المرور والتحقق الصارم من الجلسات وحماية كل مسارات الإدارة.',
      ],
      category: 'security',
      pinned: false,
      published: true,
      dateLabel: '22 ديسمبر 2026',
      createdAt: now - 2 * day,
      updatedAt: now - 2 * day,
    },
    {
      id: 'upd-v3-0',
      version: 'v3.0',
      title: 'إطلاق فضفض وتناغم الذكاء الاصطناعي والوضع السري',
      summary: 'هوية جديدة أهدأ وأكثر ترتيباً مع نظام أصدقاء دائم، تناغم ذكي، ووضع سري يحمي خصوصية الاسم.',
      details: [
        'قياس نسبة التناغم داخل المحادثة واقتراح أسئلة لكسر الصمت.',
        'إمكانية إضافة اسم اختياري وتفعيل الوضع السري لمنع ظهوره وحظر السائل مؤقتاً.',
        'حائط الفضفضة المجهول وتحديثات الواجهة المتجاوبة مع الجوال.',
      ],
      category: 'improvement',
      pinned: false,
      published: true,
      dateLabel: '20 ديسمبر 2026',
      createdAt: now - 4 * day,
      updatedAt: now - 4 * day,
    },
  ];
}

function normalizeLaunchReadinessItems(raw: unknown): LaunchReadinessItem[] {
  if (!Array.isArray(raw)) return createDefaultReadinessItems();
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 10)
    .map((item, idx) => {
      const statusRaw = String(item.status || 'todo');
      const status: LaunchReadinessStatus = VALID_LAUNCH_READINESS_STATUSES.includes(
        statusRaw as LaunchReadinessStatus
      )
        ? (statusRaw as LaunchReadinessStatus)
        : 'todo';
      const defaultPct = status === 'done' ? 100 : status === 'active' ? 50 : 0;
      const pctRaw = Number(item.percent);
      const percent = Number.isFinite(pctRaw)
        ? Math.min(100, Math.max(0, Math.round(pctRaw)))
        : defaultPct;
      const cleanId = String(item.id || `ms-${idx + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48);
      return {
        id: cleanId || `ms-${idx + 1}`,
        label: String(item.label || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80) || 'مرحلة تجهيز',
        status,
        percent,
      };
    });
}

function normalizeLaunchSocials(raw: unknown): LaunchSocialLinks {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    telegram: s.telegram ? sanitizeAdUrl(String(s.telegram)) : '',
    instagram: s.instagram ? sanitizeAdUrl(String(s.instagram)) : '',
    x: s.x ? sanitizeAdUrl(String(s.x)) : '',
    tiktok: s.tiktok ? sanitizeAdUrl(String(s.tiktok)) : '',
    whatsapp: s.whatsapp ? sanitizeAdUrl(String(s.whatsapp)) : '',
  };
}

function normalizeLaunchConfig(raw: unknown): LaunchConfig {
  const def = createDefaultLaunchConfig();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<LaunchConfig>;
  const targetAt =
    typeof obj.targetAt === 'number' && Number.isFinite(obj.targetAt) && obj.targetAt > 0
      ? Math.floor(obj.targetAt)
      : def.targetAt;
  const startedAt =
    typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt) && obj.startedAt > 0
      ? Math.floor(obj.startedAt)
      : def.startedAt;
  const highlights = Array.isArray(obj.highlights)
    ? obj.highlights
        .map((h) => String(h || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 6)
    : def.highlights;
  const readinessMode: LaunchReadinessMode = VALID_LAUNCH_READINESS_MODES.includes(
    obj.readinessMode as LaunchReadinessMode
  )
    ? (obj.readinessMode as LaunchReadinessMode)
    : def.readinessMode;
  const accentTheme: LaunchAccentTheme = VALID_LAUNCH_THEMES.includes(
    obj.accentTheme as LaunchAccentTheme
  )
    ? (obj.accentTheme as LaunchAccentTheme)
    : def.accentTheme;
  const pctRaw = Number(obj.readinessPercent);
  const readinessPercent = Number.isFinite(pctRaw)
    ? Math.min(100, Math.max(0, Math.round(pctRaw)))
    : def.readinessPercent;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    badgeText:
      typeof obj.badgeText === 'string'
        ? obj.badgeText.replace(/[\r\n]+/g, ' ').trim().slice(0, 50)
        : def.badgeText,
    title:
      typeof obj.title === 'string'
        ? obj.title.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || def.title
        : def.title,
    subtitle:
      typeof obj.subtitle === 'string'
        ? obj.subtitle.replace(/[\r\n]+/g, ' ').trim().slice(0, 320)
        : def.subtitle,
    targetAt,
    startedAt,
    autoOpenOnZero:
      typeof obj.autoOpenOnZero === 'boolean' ? obj.autoOpenOnZero : def.autoOpenOnZero,
    waitlistEnabled:
      typeof obj.waitlistEnabled === 'boolean' ? obj.waitlistEnabled : def.waitlistEnabled,
    highlights,
    ctaText:
      typeof obj.ctaText === 'string'
        ? obj.ctaText.replace(/[\r\n]+/g, ' ').trim().slice(0, 50)
        : '',
    ctaUrl: obj.ctaUrl !== undefined ? sanitizeAdUrl(obj.ctaUrl) : '',
    readinessMode,
    readinessPercent,
    readinessLabel:
      typeof obj.readinessLabel === 'string'
        ? obj.readinessLabel.replace(/[\r\n]+/g, ' ').trim().slice(0, 40) || def.readinessLabel
        : def.readinessLabel,
    showReadinessBar:
      typeof obj.showReadinessBar === 'boolean' ? obj.showReadinessBar : def.showReadinessBar,
    showMilestones:
      typeof obj.showMilestones === 'boolean' ? obj.showMilestones : def.showMilestones,
    readinessItems:
      obj.readinessItems !== undefined
        ? normalizeLaunchReadinessItems(obj.readinessItems)
        : def.readinessItems,
    accentTheme,
    tickerText:
      typeof obj.tickerText === 'string'
        ? obj.tickerText.replace(/[\r\n]+/g, ' ').trim().slice(0, 140)
        : def.tickerText,
    showWaitlistCount:
      typeof obj.showWaitlistCount === 'boolean' ? obj.showWaitlistCount : def.showWaitlistCount,
    codesSystemEnabled:
      typeof obj.codesSystemEnabled === 'boolean' ? obj.codesSystemEnabled : def.codesSystemEnabled,
    earlyAccessEnabled:
      typeof obj.earlyAccessEnabled === 'boolean' ? obj.earlyAccessEnabled : def.earlyAccessEnabled,
    allowPersonalCodeUnlock:
      typeof obj.allowPersonalCodeUnlock === 'boolean'
        ? obj.allowPersonalCodeUnlock
        : def.allowPersonalCodeUnlock,
    earlyAccessTitle:
      typeof obj.earlyAccessTitle === 'string'
        ? obj.earlyAccessTitle.replace(/[\r\n]+/g, ' ').trim().slice(0, 80) || def.earlyAccessTitle
        : def.earlyAccessTitle,
    earlyAccessHint:
      typeof obj.earlyAccessHint === 'string'
        ? obj.earlyAccessHint.replace(/[\r\n]+/g, ' ').trim().slice(0, 140)
        : def.earlyAccessHint,
    vipWelcomeMessage:
      typeof obj.vipWelcomeMessage === 'string'
        ? obj.vipWelcomeMessage.replace(/[\r\n]+/g, ' ').trim().slice(0, 180)
        : def.vipWelcomeMessage,
    accessDeniedMessage:
      typeof obj.accessDeniedMessage === 'string'
        ? obj.accessDeniedMessage.replace(/[\r\n]+/g, ' ').trim().slice(0, 180)
        : def.accessDeniedMessage,
    welcomeEmailEnabled:
      typeof obj.welcomeEmailEnabled === 'boolean' ? obj.welcomeEmailEnabled : def.welcomeEmailEnabled,
    welcomeEmailSubject:
      typeof obj.welcomeEmailSubject === 'string'
        ? obj.welcomeEmailSubject.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || def.welcomeEmailSubject
        : def.welcomeEmailSubject,
    welcomeEmailBody:
      typeof obj.welcomeEmailBody === 'string'
        ? obj.welcomeEmailBody.trim().slice(0, 500) || def.welcomeEmailBody
        : def.welcomeEmailBody,
    socials: obj.socials !== undefined ? normalizeLaunchSocials(obj.socials) : def.socials,
  };
}

function normalizeUpdateItem(raw: Partial<UpdateItem>, fallback?: UpdateItem): UpdateItem {
  const now = Date.now();
  const base: UpdateItem = fallback || {
    id: `upd-${now}-${crypto.randomBytes(3).toString('hex')}`,
    version: 'v1.0',
    title: '',
    summary: '',
    details: [],
    category: 'feature',
    pinned: false,
    published: true,
    dateLabel: new Intl.DateTimeFormat('ar-IQ', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(now)),
    createdAt: now,
    updatedAt: now,
  };
  const details = Array.isArray(raw.details)
    ? raw.details
        .map((d) => String(d || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 12)
    : base.details;
  return {
    id: base.id,
    version:
      typeof raw.version === 'string'
        ? raw.version.replace(/[\r\n]+/g, ' ').trim().slice(0, 24) || base.version
        : base.version,
    title:
      typeof raw.title === 'string'
        ? raw.title.replace(/[\r\n]+/g, ' ').trim().slice(0, 120)
        : base.title,
    summary:
      typeof raw.summary === 'string'
        ? raw.summary.replace(/[\r\n]+/g, ' ').trim().slice(0, 320)
        : base.summary,
    details,
    category: VALID_UPDATE_CATEGORIES.includes(raw.category as UpdateCategory)
      ? (raw.category as UpdateCategory)
      : base.category,
    pinned: typeof raw.pinned === 'boolean' ? raw.pinned : base.pinned,
    published: typeof raw.published === 'boolean' ? raw.published : base.published,
    dateLabel:
      typeof raw.dateLabel === 'string'
        ? raw.dateLabel.replace(/[\r\n]+/g, ' ').trim().slice(0, 48) || base.dateLabel
        : base.dateLabel,
    createdAt: base.createdAt,
    updatedAt: now,
  };
}

interface StoreData {
  secret: string;
  adminPasswordHash: string | null;
  ownerTokenVersion: number;
  ownerUserId: string | null;
  ownerTagline: string;
  announcement: SiteAnnouncement | null;
  adsConfig: AdsConfig;
  launchConfig: LaunchConfig;
  launchWaitlist: LaunchWaitlistEntry[];
  launchAccessCodes: LaunchAccessCode[];
  updates: UpdateItem[];
  delegatedAdmins: DelegatedAdminAccount[];
  invites: {
    active: ActiveInvite[];
    used: UsedInvite[];
  };
  users: Record<string, StoredUser>;
  dms: Record<string, DmMessage[]>;
  reports: ReportRecord[];
  securityConfig: SecurityConfig;
  securityEvents: SecurityEvent[];
  blockedIpHashes: BlockedIpEntry[];
  customBannedWords: string[];
  vents: VentPost[];
}

const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  iraqOnlyEnabled: true,
  blockVpn: false,
  blockLinks: true,
  blockPhones: true,
  strictProfanity: true,
  antiBlackmail: true,
  antiFlood: true,
  maxStrikesBeforeBan: 5,
  minChatSecondsBeforeSkip: 20,
  fastSkipLimit: 3,
  fastSkipCooldownSec: 45,
  secretNameBanMinutes: 15,
  ventWallEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: 'نعمل حالياً على تحديث وتطوير منصة فضفض لتجربة أفضل وأسرع. نرجع لكم قريباً ❤️',
  maintenanceEta: 'دقائق قليلة',
};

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
        ownerTokenVersion:
          typeof parsed.ownerTokenVersion === 'number' && parsed.ownerTokenVersion >= 1
            ? Math.floor(parsed.ownerTokenVersion)
            : 1,
        ownerUserId: typeof parsed.ownerUserId === 'string' ? parsed.ownerUserId : null,
        ownerTagline:
          typeof parsed.ownerTagline === 'string' ? parsed.ownerTagline.slice(0, 80) : '',
        announcement:
          parsed.announcement && typeof parsed.announcement === 'object' && parsed.announcement.text
            ? parsed.announcement
            : null,
        adsConfig:
          parsed.adsConfig !== undefined
            ? normalizeAdsConfig(parsed.adsConfig)
            : createDefaultAdsConfig(),
        launchConfig:
          parsed.launchConfig !== undefined
            ? normalizeLaunchConfig(parsed.launchConfig)
            : createDefaultLaunchConfig(),
        launchWaitlist: Array.isArray(parsed.launchWaitlist)
          ? parsed.launchWaitlist.slice(0, 500)
          : [],
        launchAccessCodes: Array.isArray(parsed.launchAccessCodes)
          ? parsed.launchAccessCodes.slice(0, 500)
          : [],
        updates: Array.isArray(parsed.updates)
          ? parsed.updates
              .filter((u): u is UpdateItem => Boolean(u && typeof u === 'object' && typeof u.id === 'string'))
              .slice(0, 60)
              .map((u) => normalizeUpdateItem(u, u))
          : createDefaultUpdates(),
        delegatedAdmins: Array.isArray(parsed.delegatedAdmins) ? parsed.delegatedAdmins : [],
        invites: {
          active: Array.isArray(parsed.invites?.active) ? parsed.invites.active : [],
          used: Array.isArray(parsed.invites?.used) ? parsed.invites.used : [],
        },
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        dms: parsed.dms && typeof parsed.dms === 'object' ? parsed.dms : {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        securityConfig: {
          ...DEFAULT_SECURITY_CONFIG,
          ...(parsed.securityConfig && typeof parsed.securityConfig === 'object'
            ? parsed.securityConfig
            : {}),
        },
        securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
        blockedIpHashes: Array.isArray(parsed.blockedIpHashes) ? parsed.blockedIpHashes : [],
        customBannedWords: Array.isArray(parsed.customBannedWords) ? parsed.customBannedWords : [],
        vents: Array.isArray(parsed.vents) ? parsed.vents : [],
      };
    }
  } catch (err) {
    console.error('Failed to read store.json, initializing fresh store:', err);
  }

  const fresh: StoreData = {
    secret: crypto.randomBytes(32).toString('hex'),
    adminPasswordHash: null,
    ownerTokenVersion: 1,
    ownerUserId: null,
    ownerTagline: '',
    announcement: null,
    adsConfig: createDefaultAdsConfig(),
    launchConfig: createDefaultLaunchConfig(),
    launchWaitlist: [],
    launchAccessCodes: [],
    updates: createDefaultUpdates(),
    delegatedAdmins: [],
    invites: { active: [], used: [] },
    users: {},
    dms: {},
    reports: [],
    securityConfig: { ...DEFAULT_SECURITY_CONFIG },
    securityEvents: [],
    blockedIpHashes: [],
    customBannedWords: [],
    vents: [],
  };
  persistStore(fresh);
  return fresh;
}

function persistStore(target: StoreData = state): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    } else {
      try {
        fs.chmodSync(DATA_DIR, 0o700);
      } catch {
        // ignore if unsupported on platform
      }
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
    try {
      fs.chmodSync(STORE_PATH, 0o600);
    } catch {
      // ignore if unsupported on platform
    }
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function getStoreSecret(): string {
  return process.env.TOKEN_SECRET?.trim() || state.secret;
}

function hmacSign(payload: string): string {
  return crypto.createHmac('sha256', getStoreSecret()).update(payload).digest('base64url');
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
      role: 'chat',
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
    if (!user.role) {
      user.role = 'chat';
      changed = true;
    }
  }

  if (changed) persistStore();
  return user;
}

export function setUserRole(userId: string, role: ChatRole): void {
  const user = state.users[userId.trim()];
  if (!user) return;
  if (user.role !== role) {
    user.role = role;
    persistStore();
  }
}

export function getUser(userId: string): StoredUser | undefined {
  return state.users[userId.trim()];
}

export function findUserByShortCode(rawCode: string): StoredUser | undefined {
  const clean = rawCode.replace(/^#/, '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,10}$/.test(clean)) return undefined;
  return Object.values(state.users).find((u) => (u.shortCode || '').toUpperCase() === clean);
}

export function setUserShortCode(
  userId: string,
  rawCode: string
): { ok: boolean; shortCode?: string; message?: string } {
  const clean = rawCode.replace(/^#/, '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,10}$/.test(clean)) {
    return {
      ok: false,
      message: 'الكود يجب أن يكون من 2 إلى 10 أحرف إنجليزية أو أرقام (أو - و _).',
    };
  }
  const user = getOrCreateUser(userId);
  const taken = Object.values(state.users).find(
    (u) => u.userId !== user.userId && (u.shortCode || '').toUpperCase() === clean
  );
  if (taken) {
    return { ok: false, message: 'هذا الكود مستخدم بالفعل من شخص آخر.' };
  }
  const oldCode = user.shortCode;
  user.shortCode = clean;

  if (Array.isArray(state.delegatedAdmins)) {
    for (const adm of state.delegatedAdmins) {
      if (adm.userId === user.userId) {
        adm.shortCode = clean;
      }
    }
  }
  if (state.announcement && state.announcement.authorShortCode === oldCode) {
    state.announcement.authorShortCode = clean;
  }

  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: `تم تغيير كود المستخدم من #${oldCode} إلى #${clean}`,
    actorShortCode: clean,
  });
  persistStore();
  return { ok: true, shortCode: clean };
}

export function setUserBio(userId: string, rawBio: string): string {
  const user = getOrCreateUser(userId);
  const bio = rawBio.replace(/[\r\n]+/g, ' ').trim().slice(0, 90);
  user.bio = bio;
  persistStore();
  return bio;
}

export function setUserProfileSettings(
  userId: string,
  patch: { displayName?: string; secretMode?: boolean }
): { displayName: string; secretMode: boolean } {
  const user = getOrCreateUser(userId);
  if (typeof patch.displayName === 'string') {
    user.displayName = patch.displayName.replace(/[\r\n]+/g, ' ').trim().slice(0, 22);
  }
  if (typeof patch.secretMode === 'boolean') {
    user.secretMode = patch.secretMode;
  }
  persistStore();
  return {
    displayName: user.displayName || '',
    secretMode: Boolean(user.secretMode),
  };
}

export function getActiveTempBan(
  userId: string
): { active: boolean; until: number | null; remainingSec: number; reason: string | null } {
  const user = state.users[userId.trim()];
  if (!user || !user.tempBanUntil) {
    return { active: false, until: null, remainingSec: 0, reason: null };
  }
  const now = Date.now();
  if (user.tempBanUntil <= now) {
    user.tempBanUntil = null;
    user.tempBanReason = null;
    persistStore();
    return { active: false, until: null, remainingSec: 0, reason: null };
  }
  return {
    active: true,
    until: user.tempBanUntil,
    remainingSec: Math.max(1, Math.ceil((user.tempBanUntil - now) / 1000)),
    reason: user.tempBanReason || 'حظر مؤقت بسبب مخالفة الخصوصية',
  };
}

export function setUserTempBan(
  userId: string,
  minutes: number,
  reason: string,
  eventType: SecurityEventType = 'TEMP_BAN'
): { until: number; remainingSec: number; reason: string } | null {
  const user = state.users[userId.trim()];
  if (!user) return null;
  if (minutes <= 0) {
    user.tempBanUntil = null;
    user.tempBanReason = null;
    persistStore();
    return { until: 0, remainingSec: 0, reason: '' };
  }
  const clampedMin = Math.min(525600, Math.max(1, Math.round(minutes)));
  const until = Date.now() + clampedMin * 60_000;
  user.tempBanUntil = until;
  user.tempBanReason = reason.trim().slice(0, 200) || 'حظر مؤقت من المنصة';
  user.reputation = Math.max(0, user.reputation - 10);
  logSecurityEvent({
    type: eventType,
    severity: 'high',
    summary: `حظر مؤقت (${clampedMin} د) للمستخدم #${user.shortCode}: ${user.tempBanReason}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return {
    until,
    remainingSec: clampedMin * 60,
    reason: user.tempBanReason,
  };
}

export function getAnnouncement(): SiteAnnouncement | null {
  return state.announcement;
}

export function setAnnouncement(text: string, authorShortCode?: string | null): SiteAnnouncement | null {
  const clean = text.replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  if (!clean) {
    state.announcement = null;
  } else {
    state.announcement = {
      text: clean,
      updatedAt: Date.now(),
      authorShortCode: authorShortCode || null,
    };
  }
  logSecurityEvent({
    type: 'ANNOUNCEMENT_UPDATED',
    severity: 'info',
    summary: clean ? `تحديث الإعلان العالمي: ${clean.slice(0, 50)}` : 'إزالة الإعلان العالمي',
    actorShortCode: authorShortCode || undefined,
  });
  persistStore();
  return state.announcement;
}

export function getOwnerTagline(): string {
  return state.ownerTagline || '';
}

export function setOwnerTagline(raw: string): string {
  state.ownerTagline = raw.replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  persistStore();
  return state.ownerTagline;
}

export function recordReferral(referrerCode: string, newUserId: string): boolean {
  const newUser = getOrCreateUser(newUserId);
  if (newUser.referredBy) return false;
  const target = findUserByShortCode(referrerCode);
  if (!target || target.userId === newUser.userId) return false;
  newUser.referredBy = target.shortCode;
  target.invitesCount = (target.invitesCount || 0) + 1;
  persistStore();
  return true;
}

export function recordGratitudeStamp(
  targetUserId: string,
  tag: 'heard' | 'kind' | 'funny' | 'wise'
): { gratitudeCount: number; trustScore: number } | null {
  const target = state.users[targetUserId.trim()];
  if (!target) return null;
  target.gratitudeCount = (target.gratitudeCount || 0) + 1;
  if (!target.gratitudeTags) target.gratitudeTags = {};
  target.gratitudeTags[tag] = (target.gratitudeTags[tag] || 0) + 1;
  // Gentle trust recovery capped at 100
  target.reputation = Math.min(100, target.reputation + 2);
  persistStore();
  return { gratitudeCount: target.gratitudeCount, trustScore: target.reputation };
}

export const DEFAULT_BADGE_PRESETS: Record<BadgeKey, { label: string; color: BadgeColor; glow: boolean }> = {
  owner: { label: 'راعي فضفض', color: 'gold', glow: true },
  admin: { label: 'مشرف فضفض', color: 'indigo', glow: true },
  vip: { label: 'عضو مميز', color: 'emerald', glow: true },
  listener_pro: { label: 'مستمع ذهبي', color: 'teal', glow: false },
  founder: { label: 'مبادر أوائل', color: 'violet', glow: true },
  peacemaker: { label: 'صانع سلام', color: 'emerald', glow: false },
  spark: { label: 'روح الحوار', color: 'rose', glow: false },
};

const ALLOWED_BADGE_KEYS = new Set<string>(Object.keys(DEFAULT_BADGE_PRESETS));
const ALLOWED_BADGE_COLORS = new Set<string>(['gold', 'indigo', 'emerald', 'rose', 'violet', 'teal']);

export function normalizeUserBadge(raw: unknown, allowOwnerBadge: boolean): UserBadge | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawKey = typeof obj.key === 'string' ? obj.key.trim() : '';
  if (!ALLOWED_BADGE_KEYS.has(rawKey)) return null;
  const key = rawKey as BadgeKey;
  if (key === 'owner' && !allowOwnerBadge) return null;
  const preset = DEFAULT_BADGE_PRESETS[key];
  const label =
    typeof obj.label === 'string' && obj.label.trim().length >= 2
      ? obj.label.trim().slice(0, 24)
      : preset.label;
  const color =
    typeof obj.color === 'string' && ALLOWED_BADGE_COLORS.has(obj.color)
      ? (obj.color as BadgeColor)
      : preset.color;
  const glow = typeof obj.glow === 'boolean' ? obj.glow : preset.glow;
  return { key, label, color, glow };
}

export function setUserBadge(userId: string, badge: UserBadge | null): StoredUser | null {
  const user = state.users[userId.trim()];
  if (!user) return null;
  user.badge = badge;
  logSecurityEvent({
    type: 'BADGE_UPDATED',
    severity: 'info',
    summary: badge
      ? `تم منح ودجت "${badge.label}" للمستخدم #${user.shortCode}`
      : `تمت إزالة الودجت من المستخدم #${user.shortCode}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return user;
}

export function getOwnerUserId(): string | null {
  return state.ownerUserId;
}

export function claimOwnerAccount(userId: string): {
  ok: boolean;
  owner?: StoredUser;
  locked?: boolean;
  message?: string;
} {
  const user = getOrCreateUser(userId);
  if (state.ownerUserId && state.ownerUserId !== user.userId) {
    const existing = state.users[state.ownerUserId];
    return {
      ok: false,
      locked: true,
      message: `تم ربط حساب راعي الموقع مسبقاً (${existing ? `#${existing.shortCode}` : state.ownerUserId}) ولا يمكن لغيره أخذه. المالك الحالي فقط يقدر ينقل الملكية.`,
    };
  }
  state.ownerUserId = user.userId;
  user.staffRole = 'owner';
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== user.userId);
  if (!user.badge || user.badge.key === 'admin') {
    user.badge = {
      key: 'owner',
      label: DEFAULT_BADGE_PRESETS.owner.label,
      color: 'gold',
      glow: true,
    };
  }
  logSecurityEvent({
    type: 'STAFF_UPDATED',
    severity: 'info',
    summary: `تم قفل وربط حساب راعي الموقع الأول #${user.shortCode}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return { ok: true, owner: user };
}

export function resolveUserByIdOrCode(raw: string): StoredUser | undefined {
  const clean = raw.trim();
  if (!clean) return undefined;
  if (state.users[clean]) return state.users[clean];
  return findUserByShortCode(clean);
}

export function transferOwnerAccount(targetRaw: string): {
  ok: boolean;
  oldOwnerId?: string | null;
  newOwner?: StoredUser;
  message?: string;
} {
  const target = resolveUserByIdOrCode(targetRaw);
  if (!target) {
    return { ok: false, message: 'المستخدم المطلوب نقل الملكية له غير موجود.' };
  }
  const oldOwnerId = state.ownerUserId;
  if (oldOwnerId && oldOwnerId !== target.userId) {
    const prev = state.users[oldOwnerId];
    if (prev) {
      prev.staffRole = null;
      if (prev.badge?.key === 'owner') prev.badge = null;
    }
  }
  state.ownerUserId = target.userId;
  target.staffRole = 'owner';
  target.banned = false;
  target.banReason = null;
  target.tempBanUntil = null;
  target.tempBanReason = null;
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== target.userId);
  target.badge = {
    key: 'owner',
    label: DEFAULT_BADGE_PRESETS.owner.label,
    color: 'gold',
    glow: true,
  };
  logSecurityEvent({
    type: 'STAFF_UPDATED',
    severity: 'warn',
    summary: `تم نقل ملكية الموقع إلى #${target.shortCode}`,
    actorShortCode: target.shortCode,
  });
  persistStore();
  return { ok: true, oldOwnerId, newOwner: target };
}

export function listDelegatedAdmins(): Array<{
  userId: string;
  shortCode: string;
  label: string;
  permissions: AdminPermissions;
  createdAt: number;
}> {
  return state.delegatedAdmins.map((a) => ({
    userId: a.userId,
    shortCode: a.shortCode,
    label: a.label,
    permissions: normalizeAdminPermissions(a.permissions),
    createdAt: a.createdAt,
  }));
}

export function grantAdminToUser(params: {
  userId: string;
  password: string;
  label?: string;
  permissions?: Partial<AdminPermissions>;
}): {
  ok: boolean;
  message?: string;
  admin?: {
    userId: string;
    shortCode: string;
    label: string;
    permissions: AdminPermissions;
    createdAt: number;
  };
} {
  const user = resolveUserByIdOrCode(params.userId);
  if (!user) return { ok: false, message: 'المستخدم غير موجود. تأكد من اختياره من القائمة أو كتابة كوده #XXXX.' };
  if (user.userId === state.ownerUserId) {
    return { ok: false, message: 'هذا الحساب هو راعي الموقع بالفعل.' };
  }
  const pass = params.password.trim();
  if (pass.length < 6) {
    return { ok: false, message: 'يجب أن تتكون كلمة مرور المشرف من 6 أحرف على الأقل.' };
  }
  const label = (params.label || '').trim().slice(0, 32) || `مشرف #${user.shortCode}`;
  const permissions = normalizeAdminPermissions(params.permissions);
  const entry: DelegatedAdminAccount = {
    userId: user.userId,
    shortCode: user.shortCode,
    label,
    passwordHash: hashPassword(pass),
    permissions,
    createdAt: Date.now(),
  };
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== user.userId);
  state.delegatedAdmins.unshift(entry);
  user.staffRole = 'admin';
  if (!user.badge || user.badge.key === 'admin') {
    user.badge = {
      key: 'admin',
      label: label || DEFAULT_BADGE_PRESETS.admin.label,
      color: 'indigo',
      glow: true,
    };
  }
  logSecurityEvent({
    type: 'STAFF_UPDATED',
    severity: 'info',
    summary: `تم منح صلاحية مشرف للمستخدم #${user.shortCode}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return {
    ok: true,
    admin: {
      userId: entry.userId,
      shortCode: entry.shortCode,
      label: entry.label,
      permissions,
      createdAt: entry.createdAt,
    },
  };
}

export function updateDelegatedAdmin(params: {
  userId: string;
  password?: string;
  label?: string;
  permissions?: Partial<AdminPermissions>;
}): {
  ok: boolean;
  message?: string;
  admin?: {
    userId: string;
    shortCode: string;
    label: string;
    permissions: AdminPermissions;
    createdAt: number;
  };
} {
  const entry = state.delegatedAdmins.find((a) => a.userId === params.userId.trim());
  if (!entry) return { ok: false, message: 'المشرف غير موجود.' };
  if (typeof params.password === 'string' && params.password.trim()) {
    const pass = params.password.trim();
    if (pass.length < 6 || pass.length > 128) {
      return { ok: false, message: 'كلمة مرور المشرف يجب أن تكون بين 6 و 128 حرفاً.' };
    }
    entry.passwordHash = hashPassword(pass);
    entry.tokenVersion = (entry.tokenVersion || 1) + 1;
  }
  if (typeof params.label === 'string' && params.label.trim()) {
    entry.label = params.label.trim().slice(0, 32);
    const u = state.users[entry.userId];
    if (u?.badge?.key === 'admin') {
      u.badge.label = entry.label;
    }
  }
  if (params.permissions && typeof params.permissions === 'object') {
    entry.permissions = normalizeAdminPermissions({
      ...normalizeAdminPermissions(entry.permissions),
      ...params.permissions,
    });
  }
  logSecurityEvent({
    type: 'STAFF_UPDATED',
    severity: 'info',
    summary: `تم تحديث صلاحيات/رمز المشرف #${entry.shortCode}`,
    actorShortCode: entry.shortCode,
  });
  persistStore();
  return {
    ok: true,
    admin: {
      userId: entry.userId,
      shortCode: entry.shortCode,
      label: entry.label,
      permissions: normalizeAdminPermissions(entry.permissions),
      createdAt: entry.createdAt,
    },
  };
}

export function revokeAdminFromUser(userId: string): boolean {
  const id = userId.trim();
  if (id === state.ownerUserId) return false;
  const before = state.delegatedAdmins.length;
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== id);
  const user = state.users[id];
  if (user) {
    user.staffRole = null;
    if (user.badge?.key === 'admin') {
      user.badge = null;
    }
    logSecurityEvent({
      type: 'STAFF_UPDATED',
      severity: 'warn',
      summary: `تم سحب صلاحية المشرف من #${user.shortCode}`,
      actorShortCode: user.shortCode,
    });
  }
  persistStore();
  return state.delegatedAdmins.length !== before || Boolean(user);
}

export function updateUserByAdmin(
  userId: string,
  patch: {
    gender?: Gender | null;
    displayName?: string;
    bio?: string;
    secretMode?: boolean;
    role?: ChatRole;
    reputation?: number;
  }
): StoredUser | null {
  const user = state.users[userId.trim()];
  if (!user) return null;
  if ('gender' in patch) {
    user.gender = patch.gender === 'boy' || patch.gender === 'girl' ? patch.gender : null;
  }
  if (typeof patch.displayName === 'string') {
    user.displayName = patch.displayName.replace(/[\r\n]+/g, ' ').trim().slice(0, 22);
  }
  if (typeof patch.bio === 'string') {
    user.bio = patch.bio.replace(/[\r\n]+/g, ' ').trim().slice(0, 90);
  }
  if (typeof patch.secretMode === 'boolean') {
    user.secretMode = patch.secretMode;
  }
  if (patch.role === 'venter' || patch.role === 'listener' || patch.role === 'chat') {
    user.role = patch.role;
  }
  if (typeof patch.reputation === 'number' && Number.isFinite(patch.reputation)) {
    user.reputation = Math.max(0, Math.min(100, Math.round(patch.reputation)));
  }
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: `تم تعديل بيانات المستخدم #${user.shortCode} من لوحة الإدارة`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return user;
}

export function resetUserByAdmin(userId: string, clearFriends = false): StoredUser | null {
  const user = state.users[userId.trim()];
  if (!user) return null;
  user.gender = null;
  user.role = 'chat';
  user.bio = '';
  user.displayName = '';
  user.secretMode = false;
  user.reputation = 100;
  user.reportsCount = 0;
  user.profanityStrikes = 0;
  user.gratitudeCount = 0;
  user.gratitudeTags = {};
  user.banned = false;
  user.banReason = null;
  user.bannedAt = null;
  user.tempBanUntil = null;
  user.tempBanReason = null;
  if (clearFriends) {
    for (const fid of user.friendIds) {
      const f = state.users[fid];
      if (f) {
        f.friendIds = f.friendIds.filter((id) => id !== user.userId);
        delete f.friendAddedAt[user.userId];
      }
      delete state.dms[dmKey(user.userId, fid)];
    }
    user.friendIds = [];
    user.friendAddedAt = {};
    user.pinnedFriendIds = [];
    user.blockedUserIds = [];
    user.pendingRequests = [];
  }
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'warn',
    summary: `تم تصفير بيانات المستخدم #${user.shortCode}${clearFriends ? ' مع الأصدقاء والرسائل' : ''}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return user;
}

export function resetDatabase(preserveAdminPassword = true): void {
  const next: StoreData = {
    secret: state.secret,
    adminPasswordHash: preserveAdminPassword ? state.adminPasswordHash : null,
    ownerTokenVersion: (state.ownerTokenVersion || 1) + 1,
    ownerUserId: null,
    ownerTagline: '',
    announcement: null,
    adsConfig: state.adsConfig || createDefaultAdsConfig(),
    launchConfig: state.launchConfig || createDefaultLaunchConfig(),
    launchWaitlist: [],
    launchAccessCodes: [],
    updates: state.updates || createDefaultUpdates(),
    delegatedAdmins: [],
    invites: { active: [], used: [] },
    users: {},
    dms: {},
    reports: [],
    securityConfig: { ...DEFAULT_SECURITY_CONFIG },
    securityEvents: [
      {
        id: `ev-${Date.now()}-reset`,
        type: 'CONFIG_UPDATED',
        severity: 'warn',
        summary: 'تم تصفير قاعدة البيانات بالكامل',
        timestamp: Date.now(),
      },
    ],
    blockedIpHashes: [],
    customBannedWords: [],
    vents: [],
  };
  state = next;
  persistStore(next);
}

export function purgeNonOwnerUsers(mode: 'inactive' | 'all', onlineUserIds: Set<string>): number {
  let removed = 0;
  const adminIds = new Set(state.delegatedAdmins.map((a) => a.userId));
  const keptUsers: Record<string, StoredUser> = {};
  const removedIds = new Set<string>();

  for (const [uid, u] of Object.entries(state.users)) {
    const isProtected = uid === state.ownerUserId || adminIds.has(uid);
    const shouldRemove =
      !isProtected && (mode === 'all' || !onlineUserIds.has(uid));
    if (shouldRemove) {
      removed += 1;
      removedIds.add(uid);
    } else {
      keptUsers[uid] = u;
    }
  }

  if (removed > 0) {
    state.users = keptUsers;
    // Clean dangling friend/request/DM references to removed users
    for (const u of Object.values(state.users)) {
      u.friendIds = u.friendIds.filter((fid) => !removedIds.has(fid));
      u.pendingRequests = u.pendingRequests.filter((r) => !removedIds.has(r.fromUserId));
      if (u.pinnedFriendIds) u.pinnedFriendIds = u.pinnedFriendIds.filter((fid) => !removedIds.has(fid));
      if (u.blockedUserIds) u.blockedUserIds = u.blockedUserIds.filter((bid) => !removedIds.has(bid));
    }
    for (const key of Object.keys(state.dms)) {
      const [a, b] = key.split('::');
      if (removedIds.has(a) || removedIds.has(b)) {
        delete state.dms[key];
      }
    }
    logSecurityEvent({
      type: 'CONFIG_UPDATED',
      severity: 'warn',
      summary: `تم مسح ${removed} مستخدم (${mode === 'all' ? 'جميع غير المالك/المشرفين' : 'غير المتصلين فقط'})`,
    });
    persistStore();
  }
  return removed;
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

// --- Security Config, Events, Blocked IPs & Custom Words ---
export function getSecurityConfig(): SecurityConfig {
  return { ...state.securityConfig };
}

export function getModerationPolicy() {
  return {
    blockLinks: state.securityConfig.blockLinks,
    blockPhones: state.securityConfig.blockPhones,
    strictProfanity: state.securityConfig.strictProfanity,
    antiBlackmail: state.securityConfig.antiBlackmail,
    customBannedWords: state.customBannedWords,
  };
}

export function updateSecurityConfig(patch: Partial<SecurityConfig>): SecurityConfig {
  const next: SecurityConfig = { ...state.securityConfig };
  const boolKeys: Array<keyof SecurityConfig> = [
    'iraqOnlyEnabled',
    'blockVpn',
    'blockLinks',
    'blockPhones',
    'strictProfanity',
    'antiBlackmail',
    'antiFlood',
    'ventWallEnabled',
    'maintenanceMode',
  ];
  for (const key of boolKeys) {
    if (typeof patch[key] === 'boolean') {
      (next[key] as boolean) = patch[key] as boolean;
    }
  }
  if (typeof patch.maxStrikesBeforeBan === 'number' && Number.isFinite(patch.maxStrikesBeforeBan)) {
    next.maxStrikesBeforeBan = Math.min(10, Math.max(2, Math.round(patch.maxStrikesBeforeBan)));
  }
  if (
    typeof patch.minChatSecondsBeforeSkip === 'number' &&
    Number.isFinite(patch.minChatSecondsBeforeSkip)
  ) {
    next.minChatSecondsBeforeSkip = Math.min(90, Math.max(0, Math.round(patch.minChatSecondsBeforeSkip)));
  }
  if (typeof patch.fastSkipLimit === 'number' && Number.isFinite(patch.fastSkipLimit)) {
    next.fastSkipLimit = Math.min(10, Math.max(1, Math.round(patch.fastSkipLimit)));
  }
  if (typeof patch.fastSkipCooldownSec === 'number' && Number.isFinite(patch.fastSkipCooldownSec)) {
    next.fastSkipCooldownSec = Math.min(300, Math.max(10, Math.round(patch.fastSkipCooldownSec)));
  }
  if (
    typeof patch.secretNameBanMinutes === 'number' &&
    Number.isFinite(patch.secretNameBanMinutes)
  ) {
    next.secretNameBanMinutes = Math.min(180, Math.max(1, Math.round(patch.secretNameBanMinutes)));
  }
  if (typeof patch.maintenanceMessage === 'string') {
    next.maintenanceMessage = patch.maintenanceMessage.replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
  }
  if (typeof patch.maintenanceEta === 'string') {
    next.maintenanceEta = patch.maintenanceEta.replace(/[\r\n]+/g, ' ').trim().slice(0, 60);
  }
  state.securityConfig = next;
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: 'تم تحديث إعدادات درع الحماية المتطور',
  });
  persistStore();
  return { ...state.securityConfig };
}

export function logSecurityEvent(params: {
  type: SecurityEventType;
  severity: 'info' | 'warn' | 'high';
  summary: string;
  actorShortCode?: string;
  ipMasked?: string;
}): SecurityEvent {
  const ev: SecurityEvent = {
    id: `sec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    type: params.type,
    severity: params.severity,
    summary: params.summary.slice(0, 220),
    actorShortCode: params.actorShortCode,
    ipMasked: params.ipMasked,
    timestamp: Date.now(),
  };
  state.securityEvents.unshift(ev);
  if (state.securityEvents.length > 250) {
    state.securityEvents = state.securityEvents.slice(0, 250);
  }
  persistStore();
  return ev;
}

export function isIpHashBlocked(ipHash: string): boolean {
  return state.blockedIpHashes.some((e) => e.ipHash === ipHash);
}

export function addBlockedIpHash(ipHash: string, ipMasked: string, reason: string): BlockedIpEntry {
  const existing = state.blockedIpHashes.find((e) => e.ipHash === ipHash);
  if (existing) return existing;
  const entry: BlockedIpEntry = {
    ipHash,
    ipMasked,
    reason: reason.trim().slice(0, 140) || 'حظر إداري للشبكة',
    blockedAt: Date.now(),
  };
  state.blockedIpHashes.unshift(entry);
  if (state.blockedIpHashes.length > 200) {
    state.blockedIpHashes = state.blockedIpHashes.slice(0, 200);
  }
  logSecurityEvent({
    type: 'IP_BLOCKED',
    severity: 'high',
    summary: `تم حظر عنوان شبكة (${ipMasked})`,
    ipMasked,
  });
  persistStore();
  return entry;
}

export function removeBlockedIpHash(ipHash: string): boolean {
  const before = state.blockedIpHashes.length;
  state.blockedIpHashes = state.blockedIpHashes.filter((e) => e.ipHash !== ipHash);
  if (state.blockedIpHashes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function addCustomBannedWord(raw: string): string[] {
  const clean = raw.trim().slice(0, 60);
  if (clean.length >= 2 && !state.customBannedWords.includes(clean)) {
    state.customBannedWords.unshift(clean);
    if (state.customBannedWords.length > 100) {
      state.customBannedWords = state.customBannedWords.slice(0, 100);
    }
    persistStore();
  }
  return [...state.customBannedWords];
}

export function removeCustomBannedWord(word: string): string[] {
  const before = state.customBannedWords.length;
  state.customBannedWords = state.customBannedWords.filter((w) => w !== word);
  if (state.customBannedWords.length !== before) {
    persistStore();
  }
  return [...state.customBannedWords];
}

export function getSecurityOverview(stats: { onlineCount: number; activeRooms: number }) {
  const now = Date.now();
  const last24hEvents = state.securityEvents.filter((e) => now - e.timestamp < 24 * 60 * 60 * 1000);
  const threatsBlocked24h = last24hEvents.filter(
    (e) =>
      e.type === 'MODERATION_BLOCK' ||
      e.type === 'FLOOD_BLOCK' ||
      e.type === 'AUTO_BAN' ||
      e.type === 'ADMIN_LOCKOUT' ||
      e.type === 'VPN_BLOCKED' ||
      e.type === 'IP_BLOCKED'
  ).length;

  return {
    config: { ...state.securityConfig },
    events: state.securityEvents.slice(0, 100),
    blockedIps: state.blockedIpHashes,
    customBannedWords: state.customBannedWords,
    stats: {
      onlineCount: stats.onlineCount,
      activeRooms: stats.activeRooms,
      totalUsers: Object.keys(state.users).length,
      bannedUsers: Object.values(state.users).filter((u) => u.banned).length,
      pendingReports: state.reports.filter((r) => r.status === 'pending').length,
      threatsBlocked24h,
      ventsCount: state.vents.length,
    },
  };
}

// --- Vent Wall (حائط الفضفضة) ---
export function listPublicVents(viewerUserId?: string | null): PublicVentPost[] {
  return state.vents.slice(0, 40).map((v) => {
    const author = state.users[v.authorUserId];
    return {
      id: v.id,
      authorShortCode: v.authorShortCode,
      authorBadge: author?.badge || null,
      authorStaffRole: author?.staffRole || null,
      mood: v.mood,
      text: v.text,
      hearts: v.hearts,
      heartedByMe: Boolean(viewerUserId && v.heartedBy.includes(viewerUserId)),
      createdAt: v.createdAt,
    };
  });
}

export function createVentPost(params: {
  authorUserId: string;
  authorShortCode: string;
  mood: string;
  text: string;
}): VentPost {
  const post: VentPost = {
    id: `v_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    authorUserId: params.authorUserId,
    authorShortCode: params.authorShortCode,
    mood: params.mood.slice(0, 32) || 'فضفضة مفتوحة',
    text: params.text.trim().slice(0, 260),
    hearts: 0,
    heartedBy: [],
    createdAt: Date.now(),
  };
  state.vents.unshift(post);
  if (state.vents.length > 80) {
    state.vents = state.vents.slice(0, 80);
  }
  persistStore();
  return post;
}

export function toggleHeartVent(ventId: string, userId: string): PublicVentPost | null {
  const post = state.vents.find((v) => v.id === ventId);
  if (!post) return null;
  const idx = post.heartedBy.indexOf(userId);
  if (idx === -1) {
    post.heartedBy.push(userId);
    post.hearts = post.heartedBy.length;
  } else {
    post.heartedBy.splice(idx, 1);
    post.hearts = post.heartedBy.length;
  }
  persistStore();
  return {
    id: post.id,
    authorShortCode: post.authorShortCode,
    mood: post.mood,
    text: post.text,
    hearts: post.hearts,
    heartedByMe: post.heartedBy.includes(userId),
    createdAt: post.createdAt,
  };
}

export function deleteVentPost(ventId: string): boolean {
  const before = state.vents.length;
  state.vents = state.vents.filter((v) => v.id !== ventId);
  if (state.vents.length !== before) {
    logSecurityEvent({
      type: 'VENT_DELETED',
      severity: 'info',
      summary: 'تم حذف منشور من حائط الفضفضة بواسطة الإدارة',
    });
    persistStore();
    return true;
  }
  return false;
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
  if (!password || password.length > 128) return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  if (!salt || !hash || !/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(hash)) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return safeEqual(derived, hash);
  } catch {
    return false;
  }
}

export function setupAdminPassword(password: string): boolean {
  if (getAdminStatus().configured) return false;
  state.adminPasswordHash = hashPassword(password);
  state.ownerTokenVersion = (state.ownerTokenVersion || 1) + 1;
  persistStore();
  return true;
}

export function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): { ok: boolean; message?: string } {
  const status = getAdminStatus();
  if (status.usesEnvOverride) {
    return {
      ok: false,
      message: 'رمز الإدارة مضبوط عبر متغيرات البيئة في الخادم ولا يمكن تعديله من الواجهة.',
    };
  }
  if (!verifyAdminPassword(currentPassword)) {
    return { ok: false, message: 'رمز الإدارة الحالي غير صحيح.' };
  }
  if (newPassword.trim().length < 8 || newPassword.trim().length > 128) {
    return { ok: false, message: 'يجب أن يتكون الرمز الجديد من 8 أحرف على الأقل.' };
  }
  state.adminPasswordHash = hashPassword(newPassword.trim());
  state.ownerTokenVersion = (state.ownerTokenVersion || 1) + 1;
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: 'تم تغيير رمز دخول راعي الموقع بنجاح وإبطال الجلسات القديمة',
  });
  persistStore();
  return { ok: true };
}

export function verifyAdminPassword(password: string): boolean {
  if (!password || password.length > 128) return false;
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeEqual(password, envPass);
  }
  if (!state.adminPasswordHash) return false;
  return verifyPasswordHash(password, state.adminPasswordHash);
}

export function verifyStaffLogin(password: string): {
  staffRole: StaffRole;
  userId: string | null;
  shortCode: string | null;
  label: string;
  permissions: AdminPermissions;
} | null {
  if (!password || password.length > 128) return null;
  if (verifyAdminPassword(password)) {
    const owner = state.ownerUserId ? state.users[state.ownerUserId] : null;
    return {
      staffRole: 'owner',
      userId: owner?.userId || null,
      shortCode: owner?.shortCode || null,
      label: 'راعي الموقع',
      permissions: { ...OWNER_PERMISSIONS },
    };
  }
  for (const admin of state.delegatedAdmins) {
    if (verifyPasswordHash(password, admin.passwordHash)) {
      return {
        staffRole: 'admin',
        userId: admin.userId,
        shortCode: admin.shortCode,
        label: admin.label,
        permissions: normalizeAdminPermissions(admin.permissions),
      };
    }
  }
  return null;
}

export function signAdminToken(meta?: {
  staffRole?: StaffRole;
  userId?: string | null;
  shortCode?: string | null;
  label?: string;
  permissions?: AdminPermissions;
}): string {
  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const isAdmin = meta?.staffRole === 'admin';
  const adminEntry =
    isAdmin && meta?.userId
      ? state.delegatedAdmins.find((a) => a.userId === meta.userId)
      : null;
  const tv = isAdmin
    ? adminEntry?.tokenVersion || 1
    : state.ownerTokenVersion || 1;
  const payloadObj: AdminTokenPayload = {
    role: 'admin',
    staffRole: isAdmin ? 'admin' : 'owner',
    userId: meta?.userId ?? null,
    shortCode: meta?.shortCode ?? null,
    label: meta?.label || (isAdmin ? 'مشرف' : 'راعي الموقع'),
    permissions: isAdmin ? normalizeAdminPermissions(meta?.permissions) : { ...OWNER_PERMISSIONS },
    tv,
    exp,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = hmacSign(`admin:${payload}`);
  return `${payload}.${sig}`;
}

export function parseAdminToken(authHeader: unknown): AdminTokenPayload | null {
  if (typeof authHeader !== 'string') return null;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  if (!token.includes('.')) return null;
  const dotIdx = token.lastIndexOf('.');
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = hmacSign(`admin:${payload}`);
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<AdminTokenPayload>;
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    const staffRole: StaffRole = parsed.staffRole === 'admin' ? 'admin' : 'owner';
    // Ensure revoked delegated admins lose access immediately and permissions/password versions stay live
    if (staffRole === 'admin') {
      const liveEntry = parsed.userId
        ? state.delegatedAdmins.find((a) => a.userId === parsed.userId)
        : null;
      if (!liveEntry) return null;
      const expectedTv = liveEntry.tokenVersion || 1;
      if (parsed.tv !== expectedTv) return null;
      return {
        role: 'admin',
        staffRole: 'admin',
        userId: liveEntry.userId,
        shortCode: liveEntry.shortCode,
        label: liveEntry.label,
        permissions: normalizeAdminPermissions(liveEntry.permissions),
        tv: expectedTv,
        exp: parsed.exp,
      };
    }
    const expectedOwnerTv = state.ownerTokenVersion || 1;
    if (parsed.tv !== expectedOwnerTv) return null;
    const owner = state.ownerUserId ? state.users[state.ownerUserId] : null;
    return {
      role: 'admin',
      staffRole: 'owner',
      userId: owner?.userId ?? (typeof parsed.userId === 'string' ? parsed.userId : null),
      shortCode: owner?.shortCode ?? (typeof parsed.shortCode === 'string' ? parsed.shortCode : null),
      label: typeof parsed.label === 'string' ? parsed.label : 'راعي الموقع',
      permissions: { ...OWNER_PERMISSIONS },
      tv: expectedOwnerTv,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function verifyAdminToken(authHeader: unknown): boolean {
  return Boolean(parseAdminToken(authHeader));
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
    code = `FD-${randomSegment(4)}-${randomSegment(4)}`;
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

export function generateBatchInvites(count: number, note: string, prefixRaw = ''): ActiveInvite[] {
  const safeCount = Math.min(20, Math.max(1, Math.round(count)));
  const cleanPrefix = normalizeCustomInviteCode(prefixRaw).replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'FD';
  const allCodes = new Set([
    ...state.invites.active.map((c) => c.code.toUpperCase()),
    ...state.invites.used.map((c) => c.code.toUpperCase()),
  ]);
  const created: ActiveInvite[] = [];
  const cleanNote = note.trim().slice(0, 60);
  const now = Date.now();
  for (let i = 0; i < safeCount; i++) {
    let code = '';
    do {
      code = `${cleanPrefix}-${randomSegment(4)}-${randomSegment(4)}`;
    } while (allCodes.has(code));
    allCodes.add(code);
    const invite: ActiveInvite = {
      code,
      note: cleanNote,
      createdAt: now,
    };
    created.push(invite);
    state.invites.active.unshift(invite);
  }
  persistStore();
  return created;
}

function normalizeCustomInviteCode(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function createCustomInvite(
  rawCode: string,
  note: string
): { ok: boolean; invite?: ActiveInvite; message?: string } {
  const code = normalizeCustomInviteCode(rawCode);
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return {
      ok: false,
      message: 'الكود المخصص يجب أن يكون من 3 إلى 24 حرفاً إنجليزياً أو رقماً (أو - و _).',
    };
  }
  const allCodes = new Set([
    ...state.invites.active.map((c) => c.code.toUpperCase()),
    ...state.invites.used.map((c) => c.code.toUpperCase()),
  ]);
  if (allCodes.has(code)) {
    return { ok: false, message: 'هذا الكود موجود أو مستخدم مسبقاً.' };
  }
  const invite: ActiveInvite = {
    code,
    note: note.trim().slice(0, 60),
    createdAt: Date.now(),
  };
  state.invites.active.unshift(invite);
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: `تم إنشاء كود دعوة مخصص (${code})`,
  });
  persistStore();
  return { ok: true, invite };
}

export function updateInviteCode(
  oldCodeRaw: string,
  newCodeRaw: string,
  newNote?: string
): { ok: boolean; invite?: ActiveInvite; message?: string } {
  const oldCode = normalizeCustomInviteCode(oldCodeRaw);
  const newCode = normalizeCustomInviteCode(newCodeRaw);
  if (!/^[A-Z0-9_-]{3,24}$/.test(newCode)) {
    return {
      ok: false,
      message: 'الكود الجديد يجب أن يكون من 3 إلى 24 حرفاً إنجليزياً أو رقماً (أو - و _).',
    };
  }
  const idx = state.invites.active.findIndex((i) => i.code.toUpperCase() === oldCode);
  if (idx === -1) {
    return { ok: false, message: 'الكود المطلوب تعديله غير موجود.' };
  }
  if (oldCode !== newCode) {
    const clash =
      state.invites.active.some((i, j) => j !== idx && i.code.toUpperCase() === newCode) ||
      state.invites.used.some((i) => i.code.toUpperCase() === newCode);
    if (clash) {
      return { ok: false, message: 'الكود الجديد مستخدم أو موجود مسبقاً.' };
    }
  }
  const target = state.invites.active[idx];
  target.code = newCode;
  if (typeof newNote === 'string') {
    target.note = newNote.trim().slice(0, 60);
  }
  logSecurityEvent({
    type: 'CONFIG_UPDATED',
    severity: 'info',
    summary: `تم تعديل كود دعوة مغترب من (${oldCode}) إلى (${newCode})`,
  });
  persistStore();
  return { ok: true, invite: target };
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
  logSecurityEvent({
    type: 'INVITE_REDEEMED',
    severity: 'info',
    summary: `تم تفعيل كود مغترب (${invite.code})`,
    ipMasked,
  });
  persistStore();
  return signExpatToken(invite.code);
}

// --- Bans & Moderation Strikes ---
export function recordModerationStrike(userId: string): { banned: boolean; banReason: string | null } {
  const user = getOrCreateUser(userId);
  const maxStrikes = state.securityConfig.maxStrikesBeforeBan || 5;
  const penalty = Math.max(15, Math.ceil(100 / maxStrikes));
  user.profanityStrikes += 1;
  user.reputation = Math.max(0, user.reputation - penalty);

  if (!user.banned && (user.profanityStrikes >= maxStrikes || user.reputation <= 0)) {
    user.banned = true;
    user.banReason = 'تجاوز الحد المسموح من المخالفات وفق درع الحماية';
    user.bannedAt = Date.now();
    logSecurityEvent({
      type: 'AUTO_BAN',
      severity: 'high',
      summary: `حظر تلقائي للمستخدم #${user.shortCode} لتكرار المخالفات`,
      actorShortCode: user.shortCode,
    });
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
    logSecurityEvent({
      type: 'AUTO_BAN',
      severity: 'high',
      summary: `حظر تلقائي للمستخدم #${user.shortCode} بعد تعدد البلاغات`,
      actorShortCode: user.shortCode,
    });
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

export function listTempBannedUsers(): Array<{
  userId: string;
  shortCode: string;
  tempBanUntil: number;
  tempBanReason: string;
  remainingSec: number;
}> {
  const now = Date.now();
  return Object.values(state.users)
    .filter((u) => typeof u.tempBanUntil === 'number' && u.tempBanUntil > now)
    .sort((a, b) => (a.tempBanUntil || 0) - (b.tempBanUntil || 0))
    .map((u) => ({
      userId: u.userId,
      shortCode: u.shortCode,
      tempBanUntil: u.tempBanUntil!,
      tempBanReason: u.tempBanReason || 'حظر مؤقت',
      remainingSec: Math.max(1, Math.ceil((u.tempBanUntil! - now) / 1000)),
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
  logSecurityEvent({
    type: 'AUTO_BAN',
    severity: 'high',
    summary: `حظر إداري للمستخدم #${user.shortCode}`,
    actorShortCode: user.shortCode,
  });
  persistStore();
  return user;
}

export function listAllUsers(isOnlineFn: (uid: string) => boolean): AdminUserRecord[] {
  return Object.values(state.users)
    .map((u) => ({
      userId: u.userId,
      shortCode: u.shortCode || deriveShortCode(u.userId),
      gender: u.gender,
      role: u.role || 'chat',
      staffRole: u.staffRole || null,
      badge: u.badge || null,
      bio: u.bio || '',
      displayName: u.displayName || '',
      secretMode: Boolean(u.secretMode),
      gratitudeCount: u.gratitudeCount || 0,
      reputation: u.reputation,
      reportsCount: u.reportsCount,
      profanityStrikes: u.profanityStrikes,
      banned: u.banned,
      banReason: u.banReason,
      bannedAt: u.bannedAt,
      tempBanUntil: u.tempBanUntil && u.tempBanUntil > Date.now() ? u.tempBanUntil : null,
      tempBanReason: u.tempBanUntil && u.tempBanUntil > Date.now() ? u.tempBanReason || null : null,
      friendsCount: u.friendIds.length,
      createdAt: u.createdAt || u.lastSeen,
      lastSeen: u.lastSeen,
      online: isOnlineFn(u.userId),
    }))
    .sort((a, b) => {
      if (a.staffRole === 'owner' && b.staffRole !== 'owner') return -1;
      if (b.staffRole === 'owner' && a.staffRole !== 'owner') return 1;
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
  logSecurityEvent({
    type: 'REPORT_CREATED',
    severity: 'warn',
    summary: `بلاغ جديد ضد #${params.reportedShortCode} (${rec.reason})`,
    actorShortCode: params.reporterShortCode,
  });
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
    const maxStrikes = state.securityConfig.maxStrikesBeforeBan || 5;
    if (!target.banned && (target.profanityStrikes >= maxStrikes || target.reputation <= 0)) {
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

  logSecurityEvent({
    type: 'REPORT_REVIEWED',
    severity: 'info',
    summary: `مراجعة بلاغ #${report.reportedShortCode} — إجراء: ${action === 'ban' ? 'حظر' : action === 'warn' ? 'إنذار' : 'رفض'}`,
    actorShortCode: report.reportedShortCode,
  });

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

export function isBlockedBetween(a: string, b: string): boolean {
  const ua = state.users[a];
  const ub = state.users[b];
  if (ua?.blockedUserIds?.includes(b)) return true;
  if (ub?.blockedUserIds?.includes(a)) return true;
  return false;
}

export function removeFriend(userId: string, friendUserId: string): boolean {
  const user = state.users[userId];
  const other = state.users[friendUserId];
  if (!user) return false;
  const before = user.friendIds.length;
  user.friendIds = user.friendIds.filter((id) => id !== friendUserId);
  if (user.pinnedFriendIds) user.pinnedFriendIds = user.pinnedFriendIds.filter((id) => id !== friendUserId);
  delete user.friendAddedAt[friendUserId];
  if (other) {
    other.friendIds = other.friendIds.filter((id) => id !== userId);
    if (other.pinnedFriendIds) other.pinnedFriendIds = other.pinnedFriendIds.filter((id) => id !== userId);
    delete other.friendAddedAt[userId];
  }
  persistStore();
  return user.friendIds.length !== before;
}

export function blockUserForUser(userId: string, targetUserId: string): boolean {
  const user = getOrCreateUser(userId);
  if (!targetUserId || userId === targetUserId) return false;
  if (!user.blockedUserIds) user.blockedUserIds = [];
  if (!user.blockedUserIds.includes(targetUserId)) {
    user.blockedUserIds.unshift(targetUserId);
    if (user.blockedUserIds.length > 200) user.blockedUserIds = user.blockedUserIds.slice(0, 200);
  }
  user.pendingRequests = user.pendingRequests.filter((r) => r.fromUserId !== targetUserId);
  const target = state.users[targetUserId];
  if (target) {
    target.pendingRequests = target.pendingRequests.filter((r) => r.fromUserId !== userId);
  }
  removeFriend(userId, targetUserId);
  persistStore();
  return true;
}

export function unblockUserForUser(userId: string, targetUserId: string): boolean {
  const user = state.users[userId];
  if (!user?.blockedUserIds) return false;
  const before = user.blockedUserIds.length;
  user.blockedUserIds = user.blockedUserIds.filter((id) => id !== targetUserId);
  persistStore();
  return user.blockedUserIds.length !== before;
}

export function togglePinFriend(userId: string, friendUserId: string): boolean {
  const user = getOrCreateUser(userId);
  if (!user.friendIds.includes(friendUserId)) return false;
  if (!user.pinnedFriendIds) user.pinnedFriendIds = [];
  let pinned = false;
  if (user.pinnedFriendIds.includes(friendUserId)) {
    user.pinnedFriendIds = user.pinnedFriendIds.filter((id) => id !== friendUserId);
  } else {
    user.pinnedFriendIds.unshift(friendUserId);
    pinned = true;
  }
  persistStore();
  return pinned;
}

export function getFriendsSnapshot(
  userId: string,
  isOnlineFn: (uid: string) => boolean
): {
  friends: Array<{
    userId: string;
    shortCode: string;
    gender: Gender | null;
    online: boolean;
    addedAt: number;
    badge: UserBadge | null;
    staffRole: StaffRole | null;
    bio: string;
    displayName: string;
    secretMode: boolean;
    pinned: boolean;
    trustScore: number;
    gratitudeCount: number;
    lastMessage: string;
    lastMessageAt: number | null;
  }>;
  pending: Array<{
    fromUserId: string;
    shortCode: string;
    gender: Gender | null;
    badge: UserBadge | null;
    staffRole: StaffRole | null;
    bio: string;
    displayName: string;
    secretMode: boolean;
  }>;
  blocked: Array<{
    userId: string;
    shortCode: string;
    gender: Gender | null;
  }>;
} {
  const user = getOrCreateUser(userId);
  const pinnedSet = new Set(user.pinnedFriendIds || []);
  const friends = user.friendIds
    .map((fid) => {
      const f = state.users[fid];
      const history = state.dms[dmKey(userId, fid)];
      const last = history && history.length > 0 ? history[history.length - 1] : null;
      const isSecret = Boolean(f?.secretMode);
      return {
        userId: fid,
        shortCode: f?.shortCode || deriveShortCode(fid),
        gender: f?.gender ?? null,
        online: isOnlineFn(fid),
        addedAt: user.friendAddedAt[fid] || Date.now(),
        badge: f?.badge || null,
        staffRole: f?.staffRole || null,
        bio: f?.bio || '',
        displayName: isSecret ? '' : f?.displayName || '',
        secretMode: isSecret,
        pinned: pinnedSet.has(fid),
        trustScore: f?.reputation ?? 100,
        gratitudeCount: f?.gratitudeCount || 0,
        lastMessage: last ? last.text.slice(0, 60) : '',
        lastMessageAt: last ? last.timestamp : null,
      };
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return (b.lastMessageAt || b.addedAt) - (a.lastMessageAt || a.addedAt);
    });

  const pending = user.pendingRequests.map((r) => {
    const reqUser = state.users[r.fromUserId];
    const isSecret = Boolean(reqUser?.secretMode);
    return {
      fromUserId: r.fromUserId,
      shortCode: reqUser?.shortCode || deriveShortCode(r.fromUserId),
      gender: reqUser?.gender ?? r.gender ?? null,
      badge: reqUser?.badge || null,
      staffRole: reqUser?.staffRole || null,
      bio: reqUser?.bio || '',
      displayName: isSecret ? '' : reqUser?.displayName || '',
      secretMode: isSecret,
    };
  });

  const blocked = (user.blockedUserIds || []).map((bid) => {
    const bu = state.users[bid];
    return {
      userId: bid,
      shortCode: bu?.shortCode || deriveShortCode(bid),
      gender: bu?.gender ?? null,
    };
  });

  return { friends, pending, blocked };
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

// --- Sponsored Ads Management ---
export function getAdsConfig(): AdsConfig {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  return {
    masterEnabled: state.adsConfig.masterEnabled,
    rotateSeconds: state.adsConfig.rotateSeconds,
    ads: [...state.adsConfig.ads].sort((a, b) =>
      b.priority !== a.priority ? b.priority - a.priority : b.updatedAt - a.updatedAt
    ),
  };
}

export function getPublicAds(now = Date.now()): PublicAdsPayload {
  const cfg = getAdsConfig();
  if (!cfg.masterEnabled) {
    return { masterEnabled: false, rotateSeconds: cfg.rotateSeconds, ads: [] };
  }
  const active = cfg.ads
    .filter((ad) => {
      if (!ad.enabled) return false;
      if (ad.startsAt && now < ad.startsAt) return false;
      if (ad.endsAt && now > ad.endsAt) return false;
      return Boolean(ad.title.trim() || ad.description.trim() || ad.imageUrl);
    })
    .map(({ clicks: _c, impressions: _i, ...pub }) => pub);
  return { masterEnabled: true, rotateSeconds: cfg.rotateSeconds, ads: active };
}

export function updateAdsSettings(patch: {
  masterEnabled?: boolean;
  rotateSeconds?: number;
}): AdsConfig {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (typeof patch.masterEnabled === 'boolean') {
    state.adsConfig.masterEnabled = patch.masterEnabled;
  }
  if (typeof patch.rotateSeconds === 'number' && Number.isFinite(patch.rotateSeconds)) {
    state.adsConfig.rotateSeconds = Math.max(0, Math.min(120, Math.round(patch.rotateSeconds)));
  }
  logSecurityEvent({
    type: 'ADS_UPDATED',
    severity: 'info',
    summary: `تحديث إعدادات الإعلانات (الحالة: ${state.adsConfig.masterEnabled ? 'مفعّلة' : 'مخفية'})`,
  });
  persistStore();
  return getAdsConfig();
}

export function createAd(payload: Partial<AdItem>): { ok: boolean; ad?: AdItem; message?: string } {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (state.adsConfig.ads.length >= 30) {
    return { ok: false, message: 'الحد الأقصى للإعلانات هو 30 إعلاناً.' };
  }
  const ad = normalizeAdItem({ ...payload, clicks: 0, impressions: 0 });
  if (!ad.title && !ad.description && !ad.imageUrl) {
    return { ok: false, message: 'أضف عنواناً أو وصفاً أو صورة للإعلان.' };
  }
  state.adsConfig.ads.unshift(ad);
  logSecurityEvent({
    type: 'ADS_UPDATED',
    severity: 'info',
    summary: `إضافة إعلان جديد: ${ad.title.slice(0, 40) || ad.id}`,
  });
  persistStore();
  return { ok: true, ad };
}

export function updateAd(
  id: string,
  payload: Partial<AdItem>
): { ok: boolean; ad?: AdItem; message?: string } {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  const idx = state.adsConfig.ads.findIndex((a) => a.id === id);
  if (idx === -1) return { ok: false, message: 'الإعلان غير موجود.' };
  const updated = normalizeAdItem(
    { ...payload, clicks: state.adsConfig.ads[idx].clicks, impressions: state.adsConfig.ads[idx].impressions },
    state.adsConfig.ads[idx]
  );
  if (!updated.title && !updated.description && !updated.imageUrl) {
    return { ok: false, message: 'لا يمكن ترك الإعلان فارغاً تماماً.' };
  }
  state.adsConfig.ads[idx] = updated;
  logSecurityEvent({
    type: 'ADS_UPDATED',
    severity: 'info',
    summary: `تعديل إعلان: ${updated.title.slice(0, 40) || updated.id} (${updated.enabled ? 'مفعّل' : 'مخفي'})`,
  });
  persistStore();
  return { ok: true, ad: updated };
}

export function duplicateAd(id: string): { ok: boolean; ad?: AdItem; message?: string } {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (state.adsConfig.ads.length >= 30) {
    return { ok: false, message: 'الحد الأقصى للإعلانات هو 30 إعلاناً.' };
  }
  const source = state.adsConfig.ads.find((a) => a.id === id);
  if (!source) return { ok: false, message: 'الإعلان غير موجود.' };
  const now = Date.now();
  const copy: AdItem = {
    ...source,
    id: `ad-${now}-${crypto.randomBytes(3).toString('hex')}`,
    enabled: false,
    title: source.title ? `${source.title.slice(0, 108)} (نسخة)` : '',
    clicks: 0,
    impressions: 0,
    createdAt: now,
    updatedAt: now,
  };
  state.adsConfig.ads.unshift(copy);
  persistStore();
  return { ok: true, ad: copy };
}

export function deleteAd(id: string): boolean {
  if (!state.adsConfig) return false;
  const before = state.adsConfig.ads.length;
  state.adsConfig.ads = state.adsConfig.ads.filter((a) => a.id !== id);
  if (state.adsConfig.ads.length !== before) {
    logSecurityEvent({
      type: 'ADS_UPDATED',
      severity: 'info',
      summary: `حذف مساحة إعلانية (${id})`,
    });
    persistStore();
    return true;
  }
  return false;
}

export function resetAdStats(id: string): AdItem | null {
  if (!state.adsConfig) return null;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad) return null;
  ad.clicks = 0;
  ad.impressions = 0;
  persistStore();
  return ad;
}

export function recordAdClick(id: string): boolean {
  if (!state.adsConfig) return false;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad || !ad.enabled) return false;
  ad.clicks = (ad.clicks || 0) + 1;
  persistStore();
  return true;
}

export function recordAdImpression(id: string): boolean {
  if (!state.adsConfig) return false;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad || !ad.enabled) return false;
  ad.impressions = (ad.impressions || 0) + 1;
  persistStore();
  return true;
}

// --- Launch Countdown Page, Readiness, Waitlist & Early-Access Codes ---
const LAUNCH_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateUniqueLaunchCode(): string {
  const existing = new Set((state.launchAccessCodes || []).map((c) => c.code.toUpperCase()));
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const bytes = crypto.randomBytes(4);
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += LAUNCH_CODE_ALPHABET[bytes[i] % LAUNCH_CODE_ALPHABET.length];
    }
    const candidate = `FDFD-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `FDFD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function sanitizeLaunchCodeStr(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function normalizeFriendCodeStr(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^#+/, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
}

export function getLaunchConfig(): LaunchConfig {
  if (!state.launchConfig) state.launchConfig = createDefaultLaunchConfig();
  return {
    ...state.launchConfig,
    highlights: [...state.launchConfig.highlights],
    readinessItems: (state.launchConfig.readinessItems || []).map((x) => ({ ...x })),
    socials: { ...(state.launchConfig.socials || { telegram: '', instagram: '', x: '', tiktok: '', whatsapp: '' }) },
  };
}

export function getPublicLaunchConfig() {
  const cfg = getLaunchConfig();
  const isZeroAndAutoOpen = cfg.autoOpenOnZero && Date.now() >= cfg.targetAt;
  return {
    ...cfg,
    enabled: cfg.enabled && !isZeroAndAutoOpen,
    waitlistCount: (state.launchWaitlist || []).length,
  };
}

export function updateLaunchConfig(patch: Partial<LaunchConfig>): LaunchConfig {
  const current = getLaunchConfig();
  const cleanPatch: Partial<LaunchConfig> = {};
  if (typeof patch.enabled === 'boolean') cleanPatch.enabled = patch.enabled;
  if (typeof patch.badgeText === 'string') cleanPatch.badgeText = patch.badgeText;
  if (typeof patch.title === 'string') cleanPatch.title = patch.title;
  if (typeof patch.subtitle === 'string') cleanPatch.subtitle = patch.subtitle;
  if (typeof patch.targetAt === 'number' && Number.isFinite(patch.targetAt) && patch.targetAt > 0) {
    cleanPatch.targetAt = Math.floor(patch.targetAt);
  }
  if (typeof patch.startedAt === 'number' && Number.isFinite(patch.startedAt) && patch.startedAt > 0) {
    cleanPatch.startedAt = Math.floor(patch.startedAt);
  }
  if (typeof patch.autoOpenOnZero === 'boolean') cleanPatch.autoOpenOnZero = patch.autoOpenOnZero;
  if (typeof patch.waitlistEnabled === 'boolean') cleanPatch.waitlistEnabled = patch.waitlistEnabled;
  if (Array.isArray(patch.highlights)) cleanPatch.highlights = patch.highlights;
  if (typeof patch.ctaText === 'string') cleanPatch.ctaText = patch.ctaText;
  if (typeof patch.ctaUrl === 'string') cleanPatch.ctaUrl = patch.ctaUrl;
  if (patch.readinessMode !== undefined) cleanPatch.readinessMode = patch.readinessMode;
  if (typeof patch.readinessPercent === 'number') cleanPatch.readinessPercent = patch.readinessPercent;
  if (typeof patch.readinessLabel === 'string') cleanPatch.readinessLabel = patch.readinessLabel;
  if (typeof patch.showReadinessBar === 'boolean') cleanPatch.showReadinessBar = patch.showReadinessBar;
  if (typeof patch.showMilestones === 'boolean') cleanPatch.showMilestones = patch.showMilestones;
  if (Array.isArray(patch.readinessItems)) cleanPatch.readinessItems = patch.readinessItems;
  if (patch.accentTheme !== undefined) cleanPatch.accentTheme = patch.accentTheme;
  if (typeof patch.tickerText === 'string') cleanPatch.tickerText = patch.tickerText;
  if (typeof patch.showWaitlistCount === 'boolean') cleanPatch.showWaitlistCount = patch.showWaitlistCount;
  if (typeof patch.codesSystemEnabled === 'boolean') cleanPatch.codesSystemEnabled = patch.codesSystemEnabled;
  if (typeof patch.earlyAccessEnabled === 'boolean') cleanPatch.earlyAccessEnabled = patch.earlyAccessEnabled;
  if (typeof patch.allowPersonalCodeUnlock === 'boolean') {
    cleanPatch.allowPersonalCodeUnlock = patch.allowPersonalCodeUnlock;
  }
  if (typeof patch.earlyAccessTitle === 'string') cleanPatch.earlyAccessTitle = patch.earlyAccessTitle;
  if (typeof patch.earlyAccessHint === 'string') cleanPatch.earlyAccessHint = patch.earlyAccessHint;
  if (typeof patch.vipWelcomeMessage === 'string') cleanPatch.vipWelcomeMessage = patch.vipWelcomeMessage;
  if (typeof patch.accessDeniedMessage === 'string') cleanPatch.accessDeniedMessage = patch.accessDeniedMessage;
  if (typeof patch.welcomeEmailEnabled === 'boolean') cleanPatch.welcomeEmailEnabled = patch.welcomeEmailEnabled;
  if (typeof patch.welcomeEmailSubject === 'string') cleanPatch.welcomeEmailSubject = patch.welcomeEmailSubject;
  if (typeof patch.welcomeEmailBody === 'string') cleanPatch.welcomeEmailBody = patch.welcomeEmailBody;
  if (patch.socials && typeof patch.socials === 'object') cleanPatch.socials = patch.socials;

  const targetChanged =
    typeof cleanPatch.targetAt === 'number' && cleanPatch.targetAt !== current.targetAt;

  const next = normalizeLaunchConfig({
    ...current,
    ...cleanPatch,
    startedAt: targetChanged
      ? Math.min(Date.now(), cleanPatch.targetAt! - 1000)
      : cleanPatch.startedAt ?? current.startedAt,
  });
  state.launchConfig = next;
  logSecurityEvent({
    type: 'LAUNCH_UPDATED',
    severity: 'info',
    summary: `تحديث صفحة الافتتاح (الحالة: ${next.enabled ? 'مفعّلة' : 'مغلقة'})`,
  });
  persistStore();
  return getLaunchConfig();
}

export function listLaunchAccessCodes(): LaunchAccessCode[] {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  return [...state.launchAccessCodes].sort((a, b) => b.createdAt - a.createdAt);
}

export function getLaunchAccessCode(rawCode: string): LaunchAccessCode | null {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!code) return null;
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  return state.launchAccessCodes.find((c) => c.code.toUpperCase() === code) || null;
}

export function getLaunchAccessCodeByAny(rawCode: string, allowFriendCode = true): LaunchAccessCode | null {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!code) return null;
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const direct = state.launchAccessCodes.find((c) => c.code.toUpperCase() === code);
  if (direct) return direct;
  if (!allowFriendCode) return null;
  return (
    state.launchAccessCodes.find(
      (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === code
    ) || null
  );
}

export function listKnownFriendCodeUsers(): Array<{
  userId: string;
  shortCode: string;
  displayName: string;
  gender: Gender | null;
  unlocked: boolean;
  code?: string;
}> {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const byFriend = new Map<string, LaunchAccessCode>();
  const byUserId = new Map<string, LaunchAccessCode>();
  for (const c of state.launchAccessCodes) {
    if (c.friendCode) byFriend.set(normalizeFriendCodeStr(c.friendCode), c);
    if (c.userId) byUserId.set(c.userId, c);
  }
  return Object.values(state.users || {})
    .filter((u) => Boolean(u && u.shortCode))
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))
    .slice(0, 60)
    .map((u) => {
      const sc = normalizeFriendCodeStr(u.shortCode);
      const linked = byUserId.get(u.userId) || byFriend.get(sc);
      return {
        userId: u.userId,
        shortCode: sc,
        displayName: (u.displayName || '').trim(),
        gender: u.gender || null,
        unlocked: Boolean(linked?.enabled),
        ...(linked ? { code: linked.code } : {}),
      };
    });
}

export function createLaunchAccessCode(params: {
  code?: string;
  label?: string;
  email?: string;
  note?: string;
  enabled?: boolean;
  maxUses?: number;
  expiresAt?: number | null;
  waitlistId?: string;
  friendCode?: string;
  userId?: string;
}): { ok: boolean; item?: LaunchAccessCode; message?: string } {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (state.launchAccessCodes.length >= 500) {
    return { ok: false, message: 'وصلت للحد الأقصى لأكواد الدخول الخاص (500 كود).' };
  }
  const friendCode = normalizeFriendCodeStr(params.friendCode || '');
  const matchedUser = friendCode ? findUserByShortCode(friendCode) : undefined;
  const resolvedUserId = (params.userId || matchedUser?.userId || '').slice(0, 80);

  const desiredCode = params.code ? sanitizeLaunchCodeStr(params.code) : '';
  const code = desiredCode.length >= 3 ? desiredCode : generateUniqueLaunchCode();
  if (state.launchAccessCodes.some((c) => c.code.toUpperCase() === code)) {
    return { ok: false, message: 'هذا الكود موجود مسبقاً. اختر كوداً مختلفاً.' };
  }
  if (
    friendCode &&
    state.launchAccessCodes.some(
      (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === friendCode
    )
  ) {
    return {
      ok: false,
      message: `الكود الشخصي #${friendCode} مرتبط بكود دخول آخر بالفعل. عدّله أو فعّله من القائمة.`,
    };
  }
  const maxUsesRaw = Number(params.maxUses ?? 1);
  const maxUses = Number.isFinite(maxUsesRaw) ? Math.min(500, Math.max(1, Math.round(maxUsesRaw))) : 1;
  const expiresAt =
    typeof params.expiresAt === 'number' && Number.isFinite(params.expiresAt) && params.expiresAt > 0
      ? Math.floor(params.expiresAt)
      : null;
  const autoLabel =
    String(params.label || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80) ||
    (matchedUser?.displayName ? `${matchedUser.displayName} (#${friendCode})` : '') ||
    (friendCode ? `مستخدم #${friendCode}` : '');
  const item: LaunchAccessCode = {
    code,
    label: autoLabel,
    email: String(params.email || '').replace(/[\r\n]+/g, ' ').trim().toLowerCase().slice(0, 120),
    note: String(params.note || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160),
    enabled: params.enabled !== false,
    maxUses,
    usesCount: 0,
    expiresAt,
    createdAt: Date.now(),
    lastUsedAt: null,
    ...(params.waitlistId ? { waitlistId: params.waitlistId.slice(0, 100) } : {}),
    ...(friendCode ? { friendCode } : {}),
    ...(resolvedUserId ? { userId: resolvedUserId } : {}),
    tokenVersion: 1,
  };
  state.launchAccessCodes.unshift(item);
  persistStore();
  return { ok: true, item };
}

export function updateLaunchAccessCode(
  rawCode: string,
  patch: Partial<{
    label: string;
    email: string;
    note: string;
    enabled: boolean;
    maxUses: number;
    expiresAt: number | null;
    friendCode: string;
    resetUses: boolean;
    bumpTokenVersion: boolean;
  }>
): { ok: boolean; item?: LaunchAccessCode; message?: string } {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const item = state.launchAccessCodes.find((c) => c.code.toUpperCase() === code);
  if (!item) return { ok: false, message: 'الكود غير موجود.' };
  if (typeof patch.label === 'string') {
    item.label = patch.label.replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  }
  if (typeof patch.email === 'string') {
    item.email = patch.email.replace(/[\r\n]+/g, ' ').trim().toLowerCase().slice(0, 120);
  }
  if (typeof patch.note === 'string') {
    item.note = patch.note.replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  }
  if (typeof patch.friendCode === 'string') {
    const cleanFc = normalizeFriendCodeStr(patch.friendCode);
    if (cleanFc) {
      const clash = state.launchAccessCodes.find(
        (c) =>
          c.code.toUpperCase() !== item.code.toUpperCase() &&
          c.friendCode &&
          normalizeFriendCodeStr(c.friendCode) === cleanFc
      );
      if (clash) {
        return { ok: false, message: `الكود الشخصي #${cleanFc} مستخدم بالفعل في كود آخر.` };
      }
      item.friendCode = cleanFc;
      const u = findUserByShortCode(cleanFc);
      if (u) item.userId = u.userId;
    } else {
      delete item.friendCode;
      delete item.userId;
    }
  }
  if (typeof patch.enabled === 'boolean') {
    if (!patch.enabled && item.enabled) {
      item.tokenVersion = (item.tokenVersion || 1) + 1;
    }
    item.enabled = patch.enabled;
  }
  if (typeof patch.maxUses === 'number' && Number.isFinite(patch.maxUses)) {
    item.maxUses = Math.min(500, Math.max(1, Math.round(patch.maxUses)));
  }
  if (patch.expiresAt !== undefined) {
    item.expiresAt =
      typeof patch.expiresAt === 'number' && Number.isFinite(patch.expiresAt) && patch.expiresAt > 0
        ? Math.floor(patch.expiresAt)
        : null;
  }
  if (patch.resetUses) {
    item.usesCount = 0;
  }
  if (patch.bumpTokenVersion) {
    item.tokenVersion = (item.tokenVersion || 1) + 1;
  }
  persistStore();
  return { ok: true, item: { ...item } };
}

export function deleteLaunchAccessCode(rawCode: string): boolean {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!Array.isArray(state.launchAccessCodes)) return false;
  const before = state.launchAccessCodes.length;
  state.launchAccessCodes = state.launchAccessCodes.filter((c) => c.code.toUpperCase() !== code);
  if (state.launchAccessCodes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function upsertLaunchCodesFromCloud(
  codes: LaunchAccessCode[],
  waitlist: LaunchWaitlistEntry[] = [],
  cloudConfig?: Partial<LaunchConfig> | null
): { codesMerged: number; waitlistMerged: number } {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];

  if (cloudConfig && typeof cloudConfig === 'object') {
    state.launchConfig = normalizeLaunchConfig({ ...getLaunchConfig(), ...cloudConfig });
  }

  let codesMerged = 0;
  const codeMap = new Map<string, LaunchAccessCode>();
  for (const existing of state.launchAccessCodes) {
    codeMap.set(existing.code.toUpperCase(), existing);
  }
  for (const raw of codes.slice(0, 500)) {
    const code = sanitizeLaunchCodeStr(String(raw?.code || ''));
    if (code.length < 3) continue;
    const next: LaunchAccessCode = {
      code,
      label: String(raw.label || '').slice(0, 80),
      email: String(raw.email || '').toLowerCase().slice(0, 120),
      note: String(raw.note || '').slice(0, 160),
      enabled: Boolean(raw.enabled),
      maxUses: Math.min(500, Math.max(1, Math.round(Number(raw.maxUses) || 1))),
      usesCount: Math.max(0, Math.round(Number(raw.usesCount) || 0)),
      expiresAt: typeof raw.expiresAt === 'number' && raw.expiresAt > 0 ? Math.floor(raw.expiresAt) : null,
      createdAt: typeof raw.createdAt === 'number' && raw.createdAt > 0 ? raw.createdAt : Date.now(),
      lastUsedAt: typeof raw.lastUsedAt === 'number' && raw.lastUsedAt > 0 ? raw.lastUsedAt : null,
      ...(raw.waitlistId ? { waitlistId: String(raw.waitlistId).slice(0, 100) } : {}),
      ...(raw.friendCode ? { friendCode: normalizeFriendCodeStr(raw.friendCode) } : {}),
      ...(raw.userId ? { userId: String(raw.userId).slice(0, 80) } : {}),
      tokenVersion: Math.max(1, Math.round(Number(raw.tokenVersion) || 1)),
    };
    codeMap.set(code, next);
    codesMerged += 1;
  }
  state.launchAccessCodes = Array.from(codeMap.values());

  let waitlistMerged = 0;
  const wlByEmail = new Map<string, LaunchWaitlistEntry>();
  for (const w of state.launchWaitlist) {
    wlByEmail.set(w.contact.toLowerCase(), w);
  }
  for (const raw of waitlist.slice(0, 500)) {
    const contact = String(raw?.contact || '').trim().toLowerCase().slice(0, 120);
    if (contact.length < 3) continue;
    const prev = wlByEmail.get(contact);
    if (!prev) {
      wlByEmail.set(contact, {
        id: String(raw.id || `wl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`).slice(0, 80),
        contact,
        note: String(raw.note || '').slice(0, 160),
        createdAt: typeof raw.createdAt === 'number' && raw.createdAt > 0 ? raw.createdAt : Date.now(),
        ...(raw.code ? { code: sanitizeLaunchCodeStr(String(raw.code)) } : {}),
        ...(raw.friendCode ? { friendCode: normalizeFriendCodeStr(raw.friendCode) } : {}),
        ...(raw.referredByCode ? { referredByCode: sanitizeLaunchCodeStr(String(raw.referredByCode)) } : {}),
        ...(typeof raw.position === 'number' && raw.position > 0 ? { position: Math.floor(raw.position) } : {}),
        ...(typeof raw.welcomeEmailSent === 'boolean' ? { welcomeEmailSent: raw.welcomeEmailSent } : {}),
        ...(typeof raw.welcomeEmailError === 'string' && raw.welcomeEmailError
          ? { welcomeEmailError: raw.welcomeEmailError.slice(0, 220) }
          : {}),
      });
      waitlistMerged += 1;
    } else {
      if (!prev.code && raw.code) prev.code = sanitizeLaunchCodeStr(String(raw.code));
      if (!prev.friendCode && raw.friendCode) prev.friendCode = normalizeFriendCodeStr(raw.friendCode);
      if (!prev.referredByCode && raw.referredByCode) {
        prev.referredByCode = sanitizeLaunchCodeStr(String(raw.referredByCode));
      }
      if (prev.welcomeEmailSent === undefined && typeof raw.welcomeEmailSent === 'boolean') {
        prev.welcomeEmailSent = raw.welcomeEmailSent;
      }
    }
  }
  state.launchWaitlist = Array.from(wlByEmail.values()).sort((a, b) => b.createdAt - a.createdAt);
  persistStore();
  return { codesMerged, waitlistMerged };
}

export function signLaunchPass(code: string, tokenVersion: number): string {
  const safeCode = sanitizeLaunchCodeStr(code);
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(6).toString('hex');
  const payload = `${safeCode}.${tokenVersion}.${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', state.secret)
    .update(`launch::${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyLaunchPassToken(
  token: string | null | undefined
): { code: string; label: string; welcomeMessage: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 5) return null;
  const [code, verStr, expStr, nonce, sig] = parts;
  if (!code || !verStr || !expStr || !nonce || !sig) return null;
  const exp = Number(expStr);
  const ver = Number(verStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !Number.isFinite(ver)) return null;
  const payload = `${code}.${verStr}.${expStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', state.secret)
    .update(`launch::${payload}`)
    .digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const cfg = getLaunchConfig();
  if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) return null;
  const record = getLaunchAccessCode(code);
  if (!record || !record.enabled) return null;
  if (record.expiresAt && Date.now() > record.expiresAt) return null;
  if ((record.tokenVersion || 1) !== ver) return null;
  return {
    code: record.code,
    label: record.label,
    welcomeMessage: cfg.vipWelcomeMessage,
  };
}

export function redeemLaunchAccessCode(
  rawCode: string,
  existingToken?: string | null
): { ok: boolean; token?: string; code?: string; label?: string; welcomeMessage?: string; message?: string } {
  const cfg = getLaunchConfig();
  if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) {
    return { ok: false, message: 'نظام أكواد الدخول الخاص متوقف حالياً.' };
  }
  const deniedMsg =
    cfg.accessDeniedMessage || 'هذا الكود غير صحيح أو موقوف أو استُخدم الحد الأقصى المسموح.';
  const code = sanitizeLaunchCodeStr(rawCode);
  if (code.length < 3) {
    return { ok: false, message: 'يرجى إدخال كود دخول صحيح.' };
  }
  const record = getLaunchAccessCodeByAny(code, cfg.allowPersonalCodeUnlock !== false);
  if (!record || !record.enabled) {
    return { ok: false, message: deniedMsg };
  }
  if (record.expiresAt && Date.now() > record.expiresAt) {
    return { ok: false, message: 'انتهت صلاحية هذا الكود.' };
  }
  // If same browser already holds a valid pass for this exact code, re-issue without burning another use
  const existingVerified = verifyLaunchPassToken(existingToken);
  if (existingVerified && existingVerified.code === record.code) {
    return {
      ok: true,
      token: existingToken!,
      code: record.code,
      label: record.label,
      welcomeMessage: cfg.vipWelcomeMessage,
    };
  }
  if (record.usesCount >= record.maxUses) {
    return { ok: false, message: 'تم استخدام هذا الكود الحد الأقصى المسموح به.' };
  }
  record.usesCount += 1;
  record.lastUsedAt = Date.now();
  persistStore();
  logSecurityEvent({
    type: 'LAUNCH_CODE_USED',
    severity: 'info',
    summary: `دخول خاص بكود ${record.code}${record.friendCode ? ` (#${record.friendCode})` : ''}${record.label ? ` (${record.label})` : ''} [${record.usesCount}/${record.maxUses}]`,
  });
  const token = signLaunchPass(record.code, record.tokenVersion || 1);
  return {
    ok: true,
    token,
    code: record.code,
    label: record.label,
    welcomeMessage: cfg.vipWelcomeMessage,
  };
}

export function listLaunchWaitlist(): Array<LaunchWaitlistEntry & { unlocked: boolean; referralsCount: number }> {
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const codeByStr = new Map<string, LaunchAccessCode>();
  const codeByEmail = new Map<string, LaunchAccessCode>();
  const codeByFriend = new Map<string, LaunchAccessCode>();
  for (const c of state.launchAccessCodes) {
    codeByStr.set(c.code.toUpperCase(), c);
    if (c.email) codeByEmail.set(c.email.toLowerCase(), c);
    if (c.friendCode) codeByFriend.set(normalizeFriendCodeStr(c.friendCode), c);
  }
  const refCounts = new Map<string, number>();
  for (const entry of state.launchWaitlist) {
    const ref = entry.referredByCode ? sanitizeLaunchCodeStr(entry.referredByCode) : '';
    if (ref) refCounts.set(ref, (refCounts.get(ref) || 0) + 1);
  }
  const sortedAsc = [...state.launchWaitlist].sort((a, b) => a.createdAt - b.createdAt);
  const posById = new Map<string, number>();
  sortedAsc.forEach((entry, idx) => {
    posById.set(entry.id, entry.position && entry.position > 0 ? entry.position : idx + 1);
  });

  return [...state.launchWaitlist]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((entry) => {
      const cleanFriend = normalizeFriendCodeStr(entry.friendCode || '');
      const linked =
        (entry.code && codeByStr.get(entry.code.toUpperCase())) ||
        (cleanFriend && codeByFriend.get(cleanFriend)) ||
        codeByEmail.get(entry.contact.toLowerCase());
      const resolvedCode = entry.code || linked?.code;
      const resolvedFriend = cleanFriend || linked?.friendCode || '';
      const countA = resolvedCode ? refCounts.get(resolvedCode.toUpperCase()) || 0 : 0;
      const countB =
        resolvedFriend && resolvedFriend !== (resolvedCode || '').toUpperCase()
          ? refCounts.get(resolvedFriend) || 0
          : 0;
      return {
        ...entry,
        code: resolvedCode,
        ...(resolvedFriend ? { friendCode: resolvedFriend } : {}),
        referralsCount: countA + countB,
        position: posById.get(entry.id) || 1,
        unlocked: Boolean(linked?.enabled),
      };
    });
}

export function lookupWaitlistCodeByEmail(rawEmail: string): {
  found: boolean;
  code?: string;
  friendCode?: string;
  referralsCount?: number;
  position?: number;
  unlocked?: boolean;
} {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return { found: false };
  const match = listLaunchWaitlist().find((w) => w.contact.toLowerCase() === email);
  if (!match || !match.code) return { found: false };
  return {
    found: true,
    code: match.code,
    ...(match.friendCode ? { friendCode: match.friendCode } : {}),
    referralsCount: match.referralsCount || 0,
    position: match.position || 1,
    unlocked: Boolean(match.unlocked),
  };
}

export function updateWaitlistWelcomeEmailStatus(
  id: string,
  sent: boolean,
  error?: string
): void {
  if (!Array.isArray(state.launchWaitlist)) return;
  const entry = state.launchWaitlist.find((x) => x.id === id);
  if (!entry) return;
  entry.welcomeEmailSent = sent;
  if (error) entry.welcomeEmailError = error.slice(0, 220);
  else delete entry.welcomeEmailError;
  persistStore();
}

export function addLaunchWaitlistEntry(
  contactRaw: string,
  noteRaw = '',
  friendCodeRaw = '',
  referredByCodeRaw = ''
): { ok: boolean; message?: string; entry?: LaunchWaitlistEntry; linkedCode?: LaunchAccessCode } {
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (state.launchWaitlist.length >= 500) {
    return { ok: false, message: 'اكتملت قائمة الانتظار حالياً.' };
  }
  const contact = contactRaw.replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
  if (contact.length < 3) {
    return { ok: false, message: 'أدخل بريداً إلكترونياً صحيحاً للتنبيه.' };
  }
  const note = noteRaw.replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  const friendCode = normalizeFriendCodeStr(friendCodeRaw);
  const rawRef = sanitizeLaunchCodeStr(referredByCodeRaw);
  const existing = state.launchWaitlist.find(
    (x) => x.contact.toLowerCase() === contact.toLowerCase()
  );
  if (existing) {
    if (friendCode && !existing.friendCode) {
      existing.friendCode = friendCode;
      const linked = existing.code ? getLaunchAccessCode(existing.code) : null;
      if (linked && !linked.friendCode) {
        linked.friendCode = friendCode;
        const u = findUserByShortCode(friendCode);
        if (u) linked.userId = u.userId;
      }
      persistStore();
    }
    if (!existing.code) {
      const code = generateUniqueLaunchCode();
      existing.code = code;
      const created = createLaunchAccessCode({
        code,
        label: existing.note || contact.split('@')[0],
        email: contact,
        note: 'كود تلقائي من قائمة الانتظار',
        enabled: false,
        maxUses: 1,
        waitlistId: existing.id,
        friendCode: existing.friendCode,
      });
      persistStore();
      return {
        ok: true,
        entry: existing,
        linkedCode: created.item,
        message: 'أنت مسجّل بالفعل — هذا هو كودك الخاص!',
      };
    }
    return {
      ok: true,
      entry: existing,
      linkedCode: getLaunchAccessCode(existing.code) || undefined,
      message: 'أنت مسجّل بالفعل — هذا هو كودك الخاص!',
    };
  }
  const position = state.launchWaitlist.length + 1;
  const code = generateUniqueLaunchCode();
  const referredByCode =
    rawRef && rawRef !== code && rawRef !== friendCode ? rawRef : '';
  const entry: LaunchWaitlistEntry = {
    id: `wl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    contact,
    note,
    code,
    ...(friendCode ? { friendCode } : {}),
    ...(referredByCode ? { referredByCode } : {}),
    position,
    createdAt: Date.now(),
  };
  state.launchWaitlist.unshift(entry);
  const existingCodeByFriend = friendCode
    ? state.launchAccessCodes.find(
        (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === friendCode
      )
    : undefined;
  let linkedCode = existingCodeByFriend;
  if (!linkedCode) {
    const createdCode = createLaunchAccessCode({
      code,
      label: note || contact.split('@')[0],
      email: contact,
      note: 'كود تلقائي من قائمة الانتظار',
      enabled: false,
      maxUses: 1,
      waitlistId: entry.id,
      friendCode,
    });
    linkedCode = createdCode.item;
  } else {
    entry.code = linkedCode.code;
    if (!linkedCode.email) linkedCode.email = contact.toLowerCase();
  }
  persistStore();
  return { ok: true, entry, linkedCode };
}

export function deleteLaunchWaitlistEntry(id: string): boolean {
  if (!Array.isArray(state.launchWaitlist)) return false;
  const before = state.launchWaitlist.length;
  state.launchWaitlist = state.launchWaitlist.filter((e) => e.id !== id);
  if (state.launchWaitlist.length !== before) {
    persistStore();
    return true;
  }
  return false;
}

export function clearLaunchWaitlist(): number {
  const count = (state.launchWaitlist || []).length;
  state.launchWaitlist = [];
  persistStore();
  return count;
}

// --- Updates / Changelog ---
export function listUpdates(includeUnpublished = false): UpdateItem[] {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  return [...state.updates]
    .filter((u) => includeUnpublished || u.published)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
}

export function createUpdateItem(
  payload: Partial<UpdateItem>
): { ok: boolean; update?: UpdateItem; message?: string } {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  if (state.updates.length >= 60) {
    return { ok: false, message: 'الحد الأقصى لسجل التحديثات هو 60 تحديثاً.' };
  }
  const item = normalizeUpdateItem(payload);
  if (!item.title) {
    return { ok: false, message: 'اكتب عنوان التحديث.' };
  }
  state.updates.unshift(item);
  logSecurityEvent({
    type: 'UPDATES_CHANGED',
    severity: 'info',
    summary: `إضافة تحديث جديد ${item.version}: ${item.title.slice(0, 40)}`,
  });
  persistStore();
  return { ok: true, update: item };
}

export function editUpdateItem(
  id: string,
  payload: Partial<UpdateItem>
): { ok: boolean; update?: UpdateItem; message?: string } {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  const idx = state.updates.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, message: 'التحديث غير موجود.' };
  const next = normalizeUpdateItem(payload, state.updates[idx]);
  if (!next.title) {
    return { ok: false, message: 'عنوان التحديث مطلوب.' };
  }
  state.updates[idx] = next;
  logSecurityEvent({
    type: 'UPDATES_CHANGED',
    severity: 'info',
    summary: `تعديل تحديث ${next.version}: ${next.title.slice(0, 40)}`,
  });
  persistStore();
  return { ok: true, update: next };
}

export function deleteUpdateItem(id: string): boolean {
  if (!Array.isArray(state.updates)) return false;
  const before = state.updates.length;
  state.updates = state.updates.filter((u) => u.id !== id);
  if (state.updates.length !== before) {
    logSecurityEvent({
      type: 'UPDATES_CHANGED',
      severity: 'info',
      summary: `حذف تحديث (${id})`,
    });
    persistStore();
    return true;
  }
  return false;
}


