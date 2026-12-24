export type ThemeMode = 'light' | 'dark';
export type Gender = 'boy' | 'girl';
export type ChatRole = 'venter' | 'listener' | 'chat';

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

export interface HarmonyBreakdown {
  intellectual: number;
  warmth: number;
  balance: number;
  listening: number;
}

export interface LiveHarmonyMetrics {
  score: number;
  label: string;
  messageCount: number;
  breakdown: HarmonyBreakdown;
}

export interface HarmonyResult {
  score: number;
  title: string;
  summary: string;
  sharedVibes: string[];
  nextPrompt: string;
  tip: string;
  breakdown?: HarmonyBreakdown;
  generatedAt: number;
}

export interface SiteAnnouncement {
  text: string;
  updatedAt: number;
  authorShortCode?: string | null;
}

export interface BlockedUserItem {
  userId: string;
  shortCode: string;
  gender: Gender | null;
}

export interface SparkResult {
  question: string;
  category: string;
  why: string;
}

export interface ReflectionResult {
  reflection: string;
  gentleOpening: string;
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

export interface DelegatedAdminItem {
  userId: string;
  shortCode: string;
  label: string;
  permissions: AdminPermissions;
  createdAt: number;
}

export interface AdminSessionMeta {
  staffRole: StaffRole;
  userId: string | null;
  shortCode: string | null;
  label: string;
  permissions: AdminPermissions;
}

export interface GeoAccess {
  allowed: boolean;
  countryCode: string;
  countryName: string;
  city: string;
  ipMasked: string;
  isProxy?: boolean;
  isHosting?: boolean;
  reason: string;
  onlineCount: number;
  activeRooms?: number;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  maintenanceEta?: string;
  ventWallEnabled?: boolean;
  minChatSecondsBeforeSkip?: number;
  secretNameBanMinutes?: number;
  announcement?: SiteAnnouncement | null;
  dailyQuestion?: string;
  ads?: PublicAdsPayload;
  launch?: LaunchPublicConfig;
  launchUnlocked?: boolean;
  launchAccess?: LaunchAccessSession | null;
  updatesCount?: number;
}

export interface FriendItem {
  userId: string;
  shortCode?: string;
  gender: Gender | null;
  nickname: string | null;
  online: boolean;
  addedAt?: number;
  badge?: UserBadge | null;
  staffRole?: StaffRole | null;
  bio?: string;
  displayName?: string;
  secretMode?: boolean;
  pinned?: boolean;
  muted?: boolean;
  trustScore?: number;
  gratitudeCount?: number;
  lastMessage?: string;
  lastMessageAt?: number | null;
}

export interface PendingFriendRequest {
  fromUserId: string;
  shortCode?: string;
  gender: Gender | null;
  badge?: UserBadge | null;
  staffRole?: StaffRole | null;
  bio?: string;
  displayName?: string;
  secretMode?: boolean;
}

export interface DmMessage {
  id: string;
  senderId: string;
  text: string;
  timestamp: number;
}

export interface ReplyPreview {
  id: string;
  text: string;
  sender: 'self' | 'stranger';
}

export interface ChatMessageItem {
  id: string;
  type: 'message' | 'system' | 'icebreaker';
  sender?: 'self' | 'stranger';
  text: string;
  timestamp: number;
  isMatchReason?: boolean;
  replyTo?: ReplyPreview;
  reactions?: string[];
  senderBadge?: UserBadge | null;
  senderStaffRole?: StaffRole | null;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export type GameState =
  | {
      type: 'xo';
      mySymbol: 'X' | 'O';
      turn: 'X' | 'O';
      board: Array<'X' | 'O' | null>;
      winner: 'X' | 'O' | 'draw' | null;
      winningLine: number[] | null;
      scores: { self: number; stranger: number };
    }
  | {
      type: 'rps';
      round: number;
      myPick: RpsChoice | null;
      strangerPick: RpsChoice | null;
      strangerPicked: boolean;
      winner: 'self' | 'stranger' | 'draw' | null;
      scores: { self: number; stranger: number };
    };

export interface PendingGameInvite {
  game: 'xo' | 'rps';
  from: 'self' | 'stranger';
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
  maintenanceMessage?: string;
  maintenanceEta?: string;
}

export interface SecurityEvent {
  id: string;
  type: string;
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

export interface SecurityOverview {
  config: SecurityConfig;
  events: SecurityEvent[];
  blockedIps: BlockedIpEntry[];
  customBannedWords: string[];
  stats: {
    onlineCount: number;
    activeRooms: number;
    totalUsers: number;
    bannedUsers: number;
    pendingReports: number;
    threatsBlocked24h: number;
    ventsCount: number;
  };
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

export interface LaunchKnownUser {
  userId: string;
  shortCode: string;
  displayName: string;
  gender: Gender | null;
  unlocked: boolean;
  code?: string;
}

export interface LaunchAccessSession {
  code: string;
  label: string;
  welcomeMessage: string;
}

export interface LaunchWaitlistEntry {
  id: string;
  contact: string;
  note: string;
  createdAt: number;
  code?: string;
  friendCode?: string;
  referredByCode?: string;
  referralsCount?: number;
  position?: number;
  unlocked?: boolean;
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

export interface LaunchPublicConfig extends LaunchConfig {
  waitlistCount: number;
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

export interface AiProviderStatus {
  configured: boolean;
  activeProvider: 'gemini' | 'openai_compat' | 'none';
  geminiConfigured: boolean;
  openaiCompatConfigured: boolean;
  activeModel: string;
}

