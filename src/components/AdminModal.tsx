import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  Dices,
  Flag,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROLE_BADGE_LABELS, getStoredUserToken } from '../lib/storage';
import type {
  AdminPermissions,
  AdminSessionMeta,
  AdminUserRecord,
  BadgeColor,
  BadgeKey,
  ChatRole,
  DelegatedAdminItem,
  Gender,
  ReportRecord,
  SecurityConfig,
  SecurityOverview,
  StaffRole,
  UserBadge,
} from '../types';
import type { User } from 'firebase/auth';
import {
  deleteCloudBlockedIp,
  deleteCloudInvite,
  fetchCloudBlockedIps,
  fetchCloudInvites,
  fetchCloudReports,
  fetchCloudSecurityConfig,
  fetchCloudSiteSettings,
  saveCloudBlockedIp,
  saveCloudInvite,
  saveCloudReport,
  saveCloudSecurityConfig,
  saveCloudSiteSettings,
} from '../lib/cloudStore';
import AdminAdsTab from './AdminAdsTab';
import {
  AdminLaunchTab,
  AdminUpdatesTab,
  AiProviderStatusCard,
  CloudSyncCard,
} from './AdminLaunchUpdatesTab';
import UserBadgeWidget, { BADGE_COLOR_OPTIONS, BADGE_PRESETS } from './UserBadgeWidget';

const PERM_OPTIONS: Array<{ key: keyof AdminPermissions; label: string }> = [
  { key: 'reports', label: 'البلاغات' },
  { key: 'users', label: 'عرض المستخدمين' },
  { key: 'editProfiles', label: 'تعديل وتصفير البيانات' },
  { key: 'bans', label: 'الحظر والمؤقت والطرد' },
  { key: 'badges', label: 'تعيين الودجات' },
  { key: 'invites', label: 'أكواد المغتربين' },
  { key: 'security', label: 'درع الحماية والكلمات' },
  { key: 'maintenance', label: 'الصيانة وإغلاق الموقع' },
  { key: 'announcements', label: 'الشريط والبث الفوري' },
  { key: 'ads', label: 'المساحات الإعلانية' },
  { key: 'launch', label: 'صفحة الافتتاح' },
  { key: 'updates', label: 'إدارة التحديثات' },
  { key: 'vents', label: 'إدارة حائط الفضفضة' },
  { key: 'ipBlocks', label: 'حظر الشبكات (IP)' },
];

const DEFAULT_DELEGATED_PERMS: AdminPermissions = {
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

const BAN_REASON_PRESETS = [
  'ألفاظ مسيئة أو سبّ',
  'تحرش أو إزعاج مستمر',
  'السؤال عن الاسم في الوضع السري',
  'إرسال روابط أو أرقام هواتف',
  'ابتزاز أو تهديد',
  'سبام أو تخريب المحادثات',
  'انتحال صفة أو حساب وهمي',
];

const BAN_DURATION_PRESETS: Array<{ label: string; minutes: number | 'permanent' }> = [
  { label: '15 دقيقة', minutes: 15 },
  { label: '30 دقيقة', minutes: 30 },
  { label: 'ساعة', minutes: 60 },
  { label: '6 ساعات', minutes: 360 },
  { label: 'يوم', minutes: 1440 },
  { label: '3 أيام', minutes: 4320 },
  { label: 'أسبوع', minutes: 10080 },
  { label: 'شهر', minutes: 43200 },
  { label: 'حظر دائم', minutes: 'permanent' },
];

interface ActiveInvite {
  code: string;
  note: string;
  createdAt: number;
}

interface UsedInvite {
  code: string;
  note: string;
  createdAt: number;
  usedAt: number;
  usedIpMasked: string;
}

interface BanRecord {
  userId: string;
  shortCode: string;
  banReason: string;
  bannedAt: number;
  reportsCount: number;
  profanityStrikes: number;
}

interface TempBanRecord {
  userId: string;
  shortCode: string;
  tempBanUntil: number;
  tempBanReason: string;
  remainingSec: number;
}

function formatRemainingArabic(sec: number): string {
  if (sec <= 0) return 'منتهٍ';
  if (sec < 60) return `${sec} ثانية`;
  const mins = Math.ceil(sec / 60);
  if (mins < 60) return `${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hours < 24) return remM > 0 ? `${hours} س و ${remM} د` : `${hours} ساعة`;
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0 ? `${days} يوم و ${remH} س` : `${days} يوم`;
}

const SHIELD_TOGGLES: Array<{
  key: keyof Pick<
    SecurityConfig,
    | 'iraqOnlyEnabled'
    | 'blockVpn'
    | 'blockLinks'
    | 'blockPhones'
    | 'strictProfanity'
    | 'antiBlackmail'
    | 'antiFlood'
    | 'ventWallEnabled'
  >;
  label: string;
  desc: string;
}> = [
  { key: 'iraqOnlyEnabled', label: 'حصر الدخول بالعراق', desc: 'منع الاتصالات القادمة من خارج العراق بدون كود مغترب' },
  { key: 'blockVpn', label: 'حجب VPN / Proxy', desc: 'رفض الشبكات الوسيطة والخوادم المستضافة تلقائياً' },
  { key: 'blockLinks', label: 'منع الروابط الخارجية', desc: 'حجب الروابط المباشرة والمختصرة والتمويه النصي' },
  { key: 'blockPhones', label: 'منع أرقام الهواتف والمعرّفات', desc: 'حجب الأرقام العراقية والدولية ويوزرات التواصل' },
  { key: 'strictProfanity', label: 'فلتر الألفاظ والمحتوى غير اللائق', desc: 'تطبيع الحروف العراقية وكشف التمديد والزخرفة' },
  { key: 'antiBlackmail', label: 'درع ضد الابتزاز والتهديد', desc: 'حجب عبارات التهديد والتتبع والابتزاز فوراً' },
  { key: 'antiFlood', label: 'صد التكرار والسبام', desc: 'منع إغراق الجلسة بالرسائل المتسارعة أو المكررة' },
  { key: 'ventWallEnabled', label: 'تفعيل حائط الفضفضة', desc: 'السماح بقراءة ونشر فضفضات مجهولة بالصفحة الرئيسية' },
];

function formatBaghdadShort(ts?: number | null): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: 'Asia/Baghdad',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function reportStatusLabel(status: ReportRecord['status']): { text: string; cls: string } {
  switch (status) {
    case 'pending':
      return {
        text: 'بانتظار المراجعة',
        cls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60',
      };
    case 'reviewed_banned':
      return {
        text: 'تم حظر المستخدم',
        cls: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/60',
      };
    case 'reviewed_warned':
      return {
        text: 'تم توجيه إنذار',
        cls: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800/60',
      };
    case 'dismissed':
      return {
        text: 'مرفوض',
        cls: 'text-[#64748b] dark:text-[#9aa7c2] bg-[#f4f6fa] dark:bg-[#0d111a] border-[#dde3ee] dark:border-[#1f293d]',
      };
  }
}

function eventSeverityStyle(sev: 'info' | 'warn' | 'high'): string {
  if (sev === 'high') return 'text-red-700 dark:text-red-300';
  if (sev === 'warn') return 'text-amber-700 dark:text-amber-300';
  return 'text-[#2e7d6b] dark:text-[#5eead4]';
}

export default function AdminModal({
  onClose,
  currentUserId,
  onSelfBadgeUpdated,
  onPreviewLaunch,
}: {
  onClose: () => void;
  currentUserId?: string;
  onSelfBadgeUpdated?: (badge: UserBadge | null, staffRole: StaffRole | null) => void;
  onPreviewLaunch?: () => void;
}) {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [usesEnvOverride, setUsesEnvOverride] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [staffSession, setStaffSession] = useState<AdminSessionMeta | null>(null);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [delegatedStaff, setDelegatedStaff] = useState<DelegatedAdminItem[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [claimingOwner, setClaimingOwner] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantLabel, setGrantLabel] = useState('مشرف فضفض');
  const [grantPassword, setGrantPassword] = useState('');
  const [grantPerms, setGrantPerms] = useState<AdminPermissions>(DEFAULT_DELEGATED_PERMS);
  const [grantBusy, setGrantBusy] = useState(false);

  // Edit existing delegated admin
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffLabel, setEditStaffLabel] = useState('');
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [editStaffPerms, setEditStaffPerms] = useState<AdminPermissions>(DEFAULT_DELEGATED_PERMS);
  const [editStaffBusy, setEditStaffBusy] = useState(false);

  // Owner transfer & DB reset
  const [transferTarget, setTransferTarget] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [dbResetConfirm, setDbResetConfirm] = useState('');
  const [dbResetKeepPass, setDbResetKeepPass] = useState(true);
  const [dbResetBusy, setDbResetBusy] = useState(false);

  // Maintenance custom message & ETA
  const [maintMessageInput, setMaintMessageInput] = useState('');
  const [maintEtaInput, setMaintEtaInput] = useState('');
  const [maintSaving, setMaintSaving] = useState(false);

  // Profile editor & user reset
  const [profileEditorUserId, setProfileEditorUserId] = useState<string | null>(null);
  const [profGender, setProfGender] = useState<Gender | ''>('');
  const [profDisplayName, setProfDisplayName] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profSecretMode, setProfSecretMode] = useState(false);
  const [profRole, setProfRole] = useState<ChatRole>('chat');
  const [profReputation, setProfReputation] = useState(100);
  const [profSaving, setProfSaving] = useState(false);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetClearFriends, setResetClearFriends] = useState(false);

  const [announcementInput, setAnnouncementInput] = useState('');
  const [ownerTaglineInput, setOwnerTaglineInput] = useState('');
  const [ownerPerkBusy, setOwnerPerkBusy] = useState(false);
  const [badgeEditorUserId, setBadgeEditorUserId] = useState<string | null>(null);
  const [badgeKey, setBadgeKey] = useState<BadgeKey>('vip');
  const [badgeLabel, setBadgeLabel] = useState('عضو مميز');
  const [badgeColor, setBadgeColor] = useState<BadgeColor>('emerald');
  const [badgeGlow, setBadgeGlow] = useState(true);
  const [badgeSaving, setBadgeSaving] = useState(false);
  const [codeEditorUserId, setCodeEditorUserId] = useState<string | null>(null);
  const [codeEditorValue, setCodeEditorValue] = useState('');
  const [codeSaving, setCodeSaving] = useState(false);
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [passChanging, setPassChanging] = useState(false);
  const [activeTab, setActiveTab] = useState<
    | 'security'
    | 'maintenance'
    | 'launch'
    | 'updates'
    | 'ads'
    | 'broadcast'
    | 'reports'
    | 'users'
    | 'staff'
    | 'bans'
    | 'invites'
  >('security');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Security overview
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [security, setSecurity] = useState<SecurityOverview | null>(null);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [blockIpInput, setBlockIpInput] = useState('');
  const [blockIpReason, setBlockIpReason] = useState('');
  const [secFeedback, setSecFeedback] = useState<string | null>(null);

  // Live broadcast notice
  const [broadcastInput, setBroadcastInput] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);

  // Reports
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [loadingReports, setLoadingReports] = useState(false);
  const [reportFilter, setReportFilter] = useState<'pending' | 'resolved' | 'all'>('pending');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [reviewingReportId, setReviewingReportId] = useState<string | null>(null);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});

  // Users
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'banned' | 'temp' | 'staff'>('all');
  const [userActionId, setUserActionId] = useState<string | null>(null);
  const [purgeConfirmMode, setPurgeConfirmMode] = useState<'inactive' | 'all' | null>(null);
  const [purgingUsers, setPurgingUsers] = useState(false);

  // Custom Ban composer
  const [banDialogUser, setBanDialogUser] = useState<AdminUserRecord | null>(null);
  const [banMode, setBanMode] = useState<'temp' | 'permanent'>('temp');
  const [banCustomVal, setBanCustomVal] = useState(1);
  const [banCustomUnit, setBanCustomUnit] = useState<'minutes' | 'hours' | 'days'>('hours');
  const [banReasonText, setBanReasonText] = useState(BAN_REASON_PRESETS[0]);
  const [banSubmitting, setBanSubmitting] = useState(false);

  // Bans
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [tempBans, setTempBans] = useState<TempBanRecord[]>([]);
  const [loadingBans, setLoadingBans] = useState(false);
  const [banSearch, setBanSearch] = useState('');
  const [unbanningId, setUnbanningId] = useState<string | null>(null);
  const [confirmUnbanAll, setConfirmUnbanAll] = useState(false);

  // Invites
  const [activeInvites, setActiveInvites] = useState<ActiveInvite[]>([]);
  const [usedInvites, setUsedInvites] = useState<UsedInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [customInviteInput, setCustomInviteInput] = useState('');
  const [batchCount, setBatchCount] = useState(5);
  const [batchPrefix, setBatchPrefix] = useState('FD');
  const [editingInviteCode, setEditingInviteCode] = useState<string | null>(null);
  const [editingInviteNewCode, setEditingInviteNewCode] = useState('');
  const [editingInviteNote, setEditingInviteNote] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [latestCode, setLatestCode] = useState<string | null>(null);
  const [latestBatchCodes, setLatestBatchCodes] = useState<string[]>([]);

  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const handleCopy = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedValue(val);
      window.setTimeout(() => setCopiedValue(null), 1500);
    } catch {}
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/status', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setUsesEnvOverride(Boolean(data.usesEnvOverride));
      })
      .catch(() => {
        if (!cancelled) setAuthError('تعذر الاتصال بالخادم للتحقق من حالة اللوحة.');
      })
      .finally(() => {
        if (!cancelled) setCheckingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    setAdminToken(null);
    setStaffSession(null);
    setDelegatedStaff([]);
    setAuthError('انتهت جلسة الدخول. يرجى إدخال كلمة المرور مجدداً.');
  }, []);

  const loadSecurity = useCallback(
    async (token: string) => {
      setLoadingSecurity(true);
      try {
        const res = await fetch('/api/admin/security', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (data.ok) {
          let nextConfig: SecurityConfig = data.config;
          let nextBlockedIps = data.blockedIps || [];
          let nextWords: string[] = data.customBannedWords || [];
          if (cloudUser) {
            const [cloudSec, cloudSettings, cloudIps] = await Promise.all([
              fetchCloudSecurityConfig().catch(() => null),
              fetchCloudSiteSettings().catch(() => null),
              nextBlockedIps.length === 0
                ? fetchCloudBlockedIps().catch(() => [])
                : Promise.resolve(nextBlockedIps),
            ]);
            if (cloudSec) {
              const { customBannedWords: cw, ...restSec } = cloudSec;
              if (nextWords.length === 0 && cw.length > 0) nextWords = cw;
              if (!data.config) nextConfig = { ...restSec, maintenanceMode: false };
            }
            if (cloudSettings) {
              setMaintMessageInput(cloudSettings.maintenanceMessage || data.config?.maintenanceMessage || '');
              setMaintEtaInput(cloudSettings.maintenanceEta || data.config?.maintenanceEta || '');
              if (cloudSettings.announcementText) {
                setAnnouncementInput((prev) => prev || cloudSettings.announcementText);
              }
              nextConfig = {
                ...nextConfig,
                maintenanceMode: cloudSettings.maintenanceMode,
                maintenanceMessage: cloudSettings.maintenanceMessage,
                maintenanceEta: cloudSettings.maintenanceEta,
              };
            } else {
              setMaintMessageInput(data.config?.maintenanceMessage || '');
              setMaintEtaInput(data.config?.maintenanceEta || '');
            }
            if (nextBlockedIps.length === 0 && cloudIps.length > 0) {
              nextBlockedIps = cloudIps;
            }
          } else {
            setMaintMessageInput(data.config?.maintenanceMessage || '');
            setMaintEtaInput(data.config?.maintenanceEta || '');
          }
          setSecurity({
            config: nextConfig,
            events: data.events || [],
            blockedIps: nextBlockedIps,
            customBannedWords: nextWords,
            stats: data.stats,
          });
          setPendingReportsCount(data.stats?.pendingReports ?? 0);
        }
      } finally {
        setLoadingSecurity(false);
      }
    },
    [cloudUser, handleUnauthorized]
  );

  const loadReports = useCallback(
    async (token: string) => {
      setLoadingReports(true);
      try {
        const res = await fetch('/api/admin/reports', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (data.ok) {
          let nextReports: ReportRecord[] = data.reports || [];
          if (cloudUser && nextReports.length === 0) {
            const cloudReps = await fetchCloudReports().catch(() => []);
            if (cloudReps.length > 0) nextReports = cloudReps;
          }
          setReports(nextReports);
          setPendingReportsCount(
            data.pendingCount || nextReports.filter((r) => r.status === 'pending').length
          );
        }
      } finally {
        setLoadingReports(false);
      }
    },
    [cloudUser, handleUnauthorized]
  );

  const loadUsers = useCallback(
    async (token: string) => {
      setLoadingUsers(true);
      try {
        const res = await fetch('/api/admin/users', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (data.ok) setUsers(data.users || []);
      } finally {
        setLoadingUsers(false);
      }
    },
    [handleUnauthorized]
  );

  const loadBans = useCallback(
    async (token: string) => {
      setLoadingBans(true);
      try {
        const res = await fetch('/api/admin/bans', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (data.ok) {
          setBans(data.bans || []);
          setTempBans(data.tempBans || []);
        }
      } finally {
        setLoadingBans(false);
      }
    },
    [handleUnauthorized]
  );

  const loadInvites = useCallback(
    async (token: string) => {
      setLoadingInvites(true);
      try {
        const res = await fetch('/api/admin/invites', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (data.ok) {
          let activeList: ActiveInvite[] = data.active || [];
          let usedList: UsedInvite[] = data.used || [];
          if (cloudUser && activeList.length === 0 && usedList.length === 0) {
            const cloudInvs = await fetchCloudInvites().catch(() => []);
            if (cloudInvs.length > 0) {
              activeList = cloudInvs
                .filter((x) => !x.used)
                .map((x) => ({ code: x.code, note: x.note, createdAt: x.createdAt }));
              usedList = cloudInvs
                .filter((x) => x.used)
                .map((x) => ({
                  code: x.code,
                  note: x.note,
                  createdAt: x.createdAt,
                  usedAt: x.usedAt,
                  usedIpMasked: x.usedIpMasked,
                }));
            }
          }
          setActiveInvites(activeList);
          setUsedInvites(usedList);
        }
      } finally {
        setLoadingInvites(false);
      }
    },
    [cloudUser, handleUnauthorized]
  );

  const loadMeAndStaff = useCallback(
    async (token: string) => {
      setLoadingStaff(true);
      try {
        const meRes = await fetch('/api/admin/me', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.status === 401) return handleUnauthorized();
        const meData = await meRes.json();
        if (meData.ok && meData.staff) {
          setStaffSession(meData.staff);
          setOwnerUserId(meData.ownerUserId || null);
          if (meData.staff.staffRole === 'owner') {
            const stRes = await fetch('/api/admin/staff', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (stRes.ok) {
              const stData = await stRes.json();
              if (stData.ok) {
                setDelegatedStaff(stData.staff || []);
                if (stData.ownerUserId) setOwnerUserId(stData.ownerUserId);
              }
            }
            const tagRes = await fetch('/api/admin/owner/tagline', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (tagRes.ok) {
              const tagData = await tagRes.json();
              if (tagData.ok) setOwnerTaglineInput(tagData.tagline || '');
            }
          } else {
            setDelegatedStaff([]);
          }
        }
      } finally {
        setLoadingStaff(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    if (!adminToken) return;
    loadMeAndStaff(adminToken);
    loadSecurity(adminToken);
  }, [adminToken, loadMeAndStaff, loadSecurity]);

  useEffect(() => {
    if (!adminToken || !staffSession) return;
    const isOwn = staffSession.staffRole === 'owner';
    const perms = staffSession.permissions;
    if (isOwn || perms?.reports) loadReports(adminToken);
    if (isOwn || perms?.users) loadUsers(adminToken);
    if (isOwn || perms?.bans) loadBans(adminToken);
    if (isOwn || perms?.invites) loadInvites(adminToken);
    if (!isOwn && perms) {
      const order: Array<{ id: typeof activeTab; ok: boolean }> = [
        { id: 'security', ok: Boolean(perms.security || perms.ipBlocks) },
        { id: 'maintenance', ok: Boolean(perms.maintenance) },
        { id: 'launch', ok: Boolean(perms.launch) },
        { id: 'updates', ok: Boolean(perms.updates) },
        { id: 'ads', ok: Boolean(perms.ads) },
        { id: 'broadcast', ok: Boolean(perms.announcements) },
        { id: 'reports', ok: Boolean(perms.reports) },
        { id: 'users', ok: Boolean(perms.users) },
        { id: 'bans', ok: Boolean(perms.bans) },
        { id: 'invites', ok: Boolean(perms.invites) },
        { id: 'staff', ok: true },
      ];
      const currentAllowed = order.find((t) => t.id === activeTab)?.ok;
      if (!currentAllowed) {
        const firstAllowed = order.find((t) => t.ok);
        if (firstAllowed) setActiveTab(firstAllowed.id);
      }
    }
  }, [adminToken, loadBans, loadInvites, loadReports, loadUsers, staffSession]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!configured && password !== confirmPassword) {
      setAuthError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch(configured ? '/api/admin/login' : '/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        // Fix stuck setup screen: if password was already configured, switch straight to login
        if (!configured && res.status === 409) {
          setConfigured(true);
          setConfirmPassword('');
          setAuthError('تم إعداد كلمة المرور مسبقاً — أدخلها الآن لتسجيل الدخول.');
          return;
        }
        setAuthError(data.message || 'تعذر تسجيل الدخول.');
        return;
      }
      setConfigured(true);
      if (data.staff) setStaffSession(data.staff);
      setAdminToken(data.token);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const isOwner = staffSession?.staffRole === 'owner';
  const canPerm = (perm: keyof AdminPermissions): boolean =>
    isOwner || Boolean(staffSession?.permissions?.[perm]);

  const handleClaimOwner = async () => {
    if (!adminToken) return;
    setClaimingOwner(true);
    try {
      const res = await fetch('/api/admin/owner/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          userId: currentUserId,
          userToken: getStoredUserToken(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر ربط حساب راعي الموقع.');
        return;
      }
      if (data.token) setAdminToken(data.token);
      setOwnerUserId(data.ownerUserId || null);
      if (data.ownerUserId === currentUserId) {
        onSelfBadgeUpdated?.(data.badge || null, 'owner');
      }
      showToast('تم ربط حسابك كأول راعٍ للموقع وقُفل التملك نهائياً.');
      loadUsers(data.token || adminToken);
      loadMeAndStaff(data.token || adminToken);
    } finally {
      setClaimingOwner(false);
    }
  };

  const handleTransferOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !transferTarget.trim()) return;
    setTransferBusy(true);
    try {
      const res = await fetch('/api/admin/owner/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ targetUserId: transferTarget.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر نقل الملكية.');
        return;
      }
      if (data.token) setAdminToken(data.token);
      setOwnerUserId(data.ownerUserId || null);
      setTransferTarget('');
      if (data.ownerUserId === currentUserId) {
        onSelfBadgeUpdated?.({ key: 'owner', label: 'راعي فضفض', color: 'gold', glow: true }, 'owner');
      } else {
        onSelfBadgeUpdated?.(null, null);
      }
      showToast('تم نقل ملكية الموقع وتحديث التاج الذهبي فوراً.');
      loadUsers(data.token || adminToken);
      loadMeAndStaff(data.token || adminToken);
    } finally {
      setTransferBusy(false);
    }
  };

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !grantUserId.trim() || grantPassword.trim().length < 6) return;
    setGrantBusy(true);
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          userId: grantUserId.trim(),
          label: grantLabel.trim() || 'مشرف فضفض',
          password: grantPassword.trim(),
          permissions: grantPerms,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر منح صلاحية المشرف.');
        return;
      }
      setDelegatedStaff(data.staff || []);
      setGrantPassword('');
      setGrantUserId('');
      setGrantPerms(DEFAULT_DELEGATED_PERMS);
      showToast('تم منح صلاحية الإشراف بكلمة المرور والصلاحيات المحددة.');
      loadUsers(adminToken);
    } finally {
      setGrantBusy(false);
    }
  };

  const openEditStaff = (st: DelegatedAdminItem) => {
    if (editingStaffId === st.userId) {
      setEditingStaffId(null);
      return;
    }
    setEditingStaffId(st.userId);
    setEditStaffLabel(st.label || 'مشرف فضفض');
    setEditStaffPassword('');
    setEditStaffPerms(st.permissions || DEFAULT_DELEGATED_PERMS);
  };

  const handleSaveEditStaff = async (userId: string) => {
    if (!adminToken) return;
    if (editStaffPassword.trim() && editStaffPassword.trim().length < 6) {
      showToast('كلمة مرور المشرف يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    setEditStaffBusy(true);
    try {
      const body: Record<string, unknown> = {
        label: editStaffLabel.trim() || 'مشرف فضفض',
        permissions: editStaffPerms,
      };
      if (editStaffPassword.trim()) body.password = editStaffPassword.trim();
      const res = await fetch(`/api/admin/staff/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تعديل بيانات المشرف.');
        return;
      }
      setDelegatedStaff(data.staff || []);
      setEditingStaffId(null);
      setEditStaffPassword('');
      showToast('تم تحديث صلاحيات وكلمة مرور المشرف وتطبيقها فوراً.');
      loadUsers(adminToken);
    } finally {
      setEditStaffBusy(false);
    }
  };

  const handleRevokeAdmin = async (userId: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/staff/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setDelegatedStaff(data.staff || []);
      showToast('تم سحب صلاحية الإشراف وإلغاء جلسته فوراً.');
      loadUsers(adminToken);
    } else {
      showToast(data.message || 'تعذر سحب الصلاحية.');
    }
  };

  const handleSaveMaintenance = async (nextActive?: boolean) => {
    if (!adminToken || !security) return;
    setMaintSaving(true);
    try {
      const active = nextActive !== undefined ? nextActive : security.config.maintenanceMode;
      const res = await fetch('/api/admin/maintenance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          maintenanceMode: active,
          maintenanceMessage: maintMessageInput.trim(),
          maintenanceEta: maintEtaInput.trim(),
        }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (data.ok && data.config) {
        setSecurity((prev) => (prev ? { ...prev, config: data.config } : prev));
        if (cloudUser) {
          await saveCloudSiteSettings({
            maintenanceMode: Boolean(data.config.maintenanceMode),
            maintenanceMessage: maintMessageInput.trim(),
            maintenanceEta: maintEtaInput.trim(),
          }).catch(() => {});
        }
        showToast(
          data.config.maintenanceMode
            ? 'تم إغلاق الموقع للزوار وتفعيل شاشة التحديث (يبقى المالك والمشرفون متصلين).'
            : 'تم فتح الموقع للجميع وإنهاء وضع التحديث.'
        );
      } else {
        showToast(data.message || 'ليس لديك صلاحية تعديل وضع الصيانة.');
      }
    } finally {
      setMaintSaving(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !broadcastInput.trim()) return;
    setBroadcastSending(true);
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ text: broadcastInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBroadcastInput('');
        showToast(`تم إرسال التنبيه الفوري إلى ${data.delivered} متصل.`);
      } else {
        showToast(data.message || 'تعذر إرسال التنبيه.');
      }
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleKickUser = async (u: AdminUserRecord) => {
    if (!adminToken) return;
    setUserActionId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}/kick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ reason: 'تم إنهاء جلستك الحالية بواسطة الإدارة.' }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        showToast(`تم طرد #${u.shortCode} من الجلسة النشطة.`);
        loadUsers(adminToken);
      }
    } finally {
      setUserActionId(null);
    }
  };

  const handlePurgeUsers = async (mode: 'inactive' | 'all') => {
    if (!adminToken) return;
    setPurgingUsers(true);
    try {
      const res = await fetch('/api/admin/users/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPurgeConfirmMode(null);
        showToast(`تم حذف ${data.removed} مستخدم سابق بنجاح.`);
        loadUsers(adminToken);
        loadBans(adminToken);
        loadSecurity(adminToken);
      } else {
        showToast(data.message || 'تعذر حذف المستخدمين.');
      }
    } finally {
      setPurgingUsers(false);
    }
  };

  const openProfileEditor = (u: AdminUserRecord) => {
    if (profileEditorUserId === u.userId) {
      setProfileEditorUserId(null);
      return;
    }
    setProfileEditorUserId(u.userId);
    setProfGender(u.gender || '');
    setProfDisplayName(u.displayName || '');
    setProfBio(u.bio || '');
    setProfSecretMode(Boolean(u.secretMode));
    setProfRole(u.role || 'chat');
    setProfReputation(typeof u.reputation === 'number' ? u.reputation : 100);
  };

  const handleSaveUserProfile = async (u: AdminUserRecord) => {
    if (!adminToken) return;
    setProfSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          gender: profGender || null,
          displayName: profDisplayName.trim(),
          bio: profBio.trim(),
          secretMode: profSecretMode,
          role: profRole,
          reputation: Number(profReputation) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر حفظ تعديلات المستخدم.');
        return;
      }
      setProfileEditorUserId(null);
      showToast(`تم تعديل بيانات #${u.shortCode} وتحديث جلسته مباشرة.`);
      loadUsers(adminToken);
    } finally {
      setProfSaving(false);
    }
  };

  const handleResetUser = async (u: AdminUserRecord) => {
    if (!adminToken) return;
    setUserActionId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ clearFriends: resetClearFriends }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تصفير الحساب.');
        return;
      }
      setResetUserId(null);
      setResetClearFriends(false);
      showToast(`تم تصفير بيانات المستخدم #${u.shortCode} بنجاح.`);
      loadUsers(adminToken);
      loadBans(adminToken);
    } finally {
      setUserActionId(null);
    }
  };

  const handleDatabaseReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || dbResetConfirm.trim() !== 'RESET') return;
    setDbResetBusy(true);
    try {
      const res = await fetch('/api/admin/database/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          confirm: 'RESET',
          preserveAdminPassword: dbResetKeepPass,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تصفير قاعدة البيانات.');
        return;
      }
      setDbResetConfirm('');
      setOwnerUserId(null);
      setDelegatedStaff([]);
      onSelfBadgeUpdated?.(null, null);
      if (!dbResetKeepPass) {
        setAdminToken(null);
        setStaffSession(null);
        setConfigured(false);
        showToast('تم تصفير قاعدة البيانات بالكامل وكلمة مرور الإدارة. أنشئ كلمة مرور جديدة.');
        return;
      }
      const nextToken = typeof data.token === 'string' ? data.token : adminToken;
      if (data.token) setAdminToken(data.token);
      showToast('تم تصفير قاعدة البيانات بالكامل. يمكنك الآن ربط حساب المالك الجديد.');
      loadSecurity(nextToken);
      loadUsers(nextToken);
      loadReports(nextToken);
      loadBans(nextToken);
      loadInvites(nextToken);
      loadMeAndStaff(nextToken);
    } finally {
      setDbResetBusy(false);
    }
  };

  const handleSaveAnnouncement = async (clear = false) => {
    if (!adminToken) return;
    setOwnerPerkBusy(true);
    try {
      const res = await fetch('/api/admin/announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ text: clear ? '' : announcementInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        const nextText = clear ? '' : announcementInput.trim();
        if (clear) setAnnouncementInput('');
        if (cloudUser) {
          await saveCloudSiteSettings({
            announcementText: nextText,
            announcementUpdatedAt: nextText ? Date.now() : 0,
          }).catch(() => {});
        }
        showToast(clear ? 'تمت إزالة الإعلان العالمي.' : 'تم بث الإعلان العالمي فوراً لجميع المتصلين!');
      } else {
        showToast(data.message || 'تعذر تحديث الإعلان.');
      }
    } finally {
      setOwnerPerkBusy(false);
    }
  };

  const handleSaveOwnerTagline = async () => {
    if (!adminToken) return;
    setOwnerPerkBusy(true);
    try {
      const res = await fetch('/api/admin/owner/tagline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ tagline: ownerTaglineInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        showToast('تم حفظ رسالتك الترحيبية الخاصة كراعي الموقع.');
      }
    } finally {
      setOwnerPerkBusy(false);
    }
  };

  const handleTempBanUser = async (user: AdminUserRecord, minutes: number, reason = '') => {
    if (!adminToken) return;
    setUserActionId(user.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.userId)}/temp-ban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          minutes,
          reason:
            minutes > 0
              ? reason.trim() || `حظر مؤقت (${formatRemainingArabic(minutes * 60)}) من الإدارة`
              : '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        showToast(
          minutes > 0
            ? `تم حظر #${user.shortCode} مؤقتاً لمدة ${formatRemainingArabic(minutes * 60)}.`
            : `تم رفع الحظر المؤقت عن #${user.shortCode}.`
        );
        loadUsers(adminToken);
        loadBans(adminToken);
      } else {
        showToast(data.message || 'تعذر تنفيذ الحظر المؤقت.');
      }
    } finally {
      setUserActionId(null);
    }
  };

  const openBanComposer = (u: AdminUserRecord) => {
    setBanDialogUser(u);
    setBanMode('temp');
    setBanCustomVal(1);
    setBanCustomUnit('hours');
    setBanReasonText(BAN_REASON_PRESETS[0]);
  };

  const handleSubmitBanComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !banDialogUser) return;
    setBanSubmitting(true);
    try {
      const reason = banReasonText.trim() || 'مخالفة قواعد المجتمع';
      if (banMode === 'permanent') {
        const res = await fetch(`/api/admin/bans/${encodeURIComponent(banDialogUser.userId)}/ban`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ reason }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          showToast(`تم حظر #${banDialogUser.shortCode} دائماً.`);
          setBanDialogUser(null);
          loadUsers(adminToken);
          loadBans(adminToken);
          loadSecurity(adminToken);
        } else {
          showToast(data.message || 'تعذر تنفيذ الحظر.');
        }
      } else {
        const mult = banCustomUnit === 'days' ? 1440 : banCustomUnit === 'hours' ? 60 : 1;
        const minutes = Math.max(1, Math.min(525600, Math.round((Number(banCustomVal) || 1) * mult)));
        await handleTempBanUser(banDialogUser, minutes, reason);
        setBanDialogUser(null);
      }
    } finally {
      setBanSubmitting(false);
    }
  };

  const openBadgeEditor = (user: AdminUserRecord) => {
    if (badgeEditorUserId === user.userId) {
      setBadgeEditorUserId(null);
      return;
    }
    setBadgeEditorUserId(user.userId);
    if (user.badge) {
      setBadgeKey(user.badge.key);
      setBadgeLabel(user.badge.label);
      setBadgeColor(user.badge.color);
      setBadgeGlow(Boolean(user.badge.glow));
    } else {
      setBadgeKey('vip');
      setBadgeLabel('عضو مميز');
      setBadgeColor('emerald');
      setBadgeGlow(true);
    }
  };

  const handleSaveBadge = async (user: AdminUserRecord, remove = false) => {
    if (!adminToken) return;
    setBadgeSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.userId)}/badge`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          badge: remove
            ? null
            : {
                key: badgeKey,
                label: badgeLabel.trim() || 'عضو مميز',
                color: badgeColor,
                glow: badgeGlow,
              },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تحديث الودجت.');
        return;
      }
      if (user.userId === currentUserId) {
        onSelfBadgeUpdated?.(data.badge || null, user.staffRole || null);
      }
      setBadgeEditorUserId(null);
      showToast(remove ? `تمت إزالة الودجت عن #${user.shortCode}` : `تم تثبيت الودجت على #${user.shortCode}`);
      loadUsers(adminToken);
    } finally {
      setBadgeSaving(false);
    }
  };

  const handleToggleConfig = async (key: keyof SecurityConfig, value: boolean | number) => {
    if (!adminToken) return;
    setSecFeedback(null);
    try {
      const res = await fetch('/api/admin/security/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ [key]: value }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (data.ok && data.config) {
        setSecurity((prev) => (prev ? { ...prev, config: data.config } : prev));
        if (cloudUser) {
          await saveCloudSecurityConfig(data.config, security?.customBannedWords || []).catch(() => {});
        }
        setSecFeedback('تم حفظ إعدادات الحماية وتطبيقها فوراً.');
        loadSecurity(adminToken);
      }
    } catch {}
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || newWord.trim().length < 2) return;
    const res = await fetch('/api/admin/security/words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ word: newWord.trim() }),
    });
    const data = await res.json();
    if (data.ok) {
      setSecurity((prev) => (prev ? { ...prev, customBannedWords: data.customBannedWords } : prev));
      if (cloudUser && security?.config) {
        await saveCloudSecurityConfig(security.config, data.customBannedWords || []).catch(() => {});
      }
      setNewWord('');
      showToast('تمت إضافة العبارة لقائمة الحظر.');
    }
  };

  const handleRemoveWord = async (word: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/security/words/${encodeURIComponent(word)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setSecurity((prev) => (prev ? { ...prev, customBannedWords: data.customBannedWords } : prev));
      if (cloudUser && security?.config) {
        await saveCloudSecurityConfig(security.config, data.customBannedWords || []).catch(() => {});
      }
    }
  };

  const handleBlockIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !blockIpInput.trim()) return;
    const res = await fetch('/api/admin/security/block-ip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ ip: blockIpInput.trim(), reason: blockIpReason.trim() }),
    });
    const data = await res.json();
    if (data.ok) {
      setBlockIpInput('');
      setBlockIpReason('');
      if (cloudUser) {
        const sRes = await fetch('/api/admin/security', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${adminToken}` },
        }).catch(() => null);
        const sData = sRes?.ok ? await sRes.json().catch(() => null) : null;
        if (sData?.ok && Array.isArray(sData.blockedIps)) {
          for (const entry of sData.blockedIps) {
            await saveCloudBlockedIp(entry).catch(() => {});
          }
        }
      }
      loadSecurity(adminToken);
      showToast('تم حظر تجزئة عنوان الشبكة.');
    }
  };

  const handleUnblockIp = async (ipHash: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/security/block-ip/${encodeURIComponent(ipHash)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      if (cloudUser) {
        await deleteCloudBlockedIp(ipHash).catch(() => {});
      }
      loadSecurity(adminToken);
      showToast('تم رفع الحظر عن الشبكة.');
    }
  };

  const handleReviewReport = async (reportId: string, action: 'ban' | 'warn' | 'dismiss') => {
    if (!adminToken) return;
    setReviewingReportId(reportId);
    try {
      const note = reportNotes[reportId] || '';
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ action, adminNote: note }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (data.ok) {
        if (cloudUser) {
          const rep = reports.find((r) => r.id === reportId);
          const nextStatus =
            action === 'ban'
              ? 'reviewed_banned'
              : action === 'warn'
              ? 'reviewed_warned'
              : 'dismissed';
          await saveCloudReport({
            id: reportId,
            reporterShortCode: rep?.reporterShortCode || '',
            reportedShortCode: rep?.reportedShortCode || '',
            reason: rep?.reason || 'بلاغ',
            details: rep?.details || '',
            status: nextStatus,
            adminNote: note,
          }).catch(() => {});
        }
        showToast(
          action === 'ban' ? 'تم حظر المستخدم وإغلاق البلاغ.' : action === 'warn' ? 'تم توجيه إنذار.' : 'تم رفض البلاغ.'
        );
        loadReports(adminToken);
        loadUsers(adminToken);
        loadBans(adminToken);
        loadSecurity(adminToken);
      }
    } finally {
      setReviewingReportId(null);
    }
  };

  const handleUserBanToggle = async (user: AdminUserRecord) => {
    if (!adminToken) return;
    setUserActionId(user.userId);
    try {
      const url = user.banned
        ? `/api/admin/bans/${encodeURIComponent(user.userId)}/unban`
        : `/api/admin/bans/${encodeURIComponent(user.userId)}/ban`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ reason: 'إجراء إداري من سجل المستخدمين' }),
      });
      if (res.ok) {
        showToast(user.banned ? `تم فك الحظر عن #${user.shortCode}` : `تم حظر #${user.shortCode}`);
        loadUsers(adminToken);
        loadBans(adminToken);
        loadSecurity(adminToken);
      }
    } finally {
      setUserActionId(null);
    }
  };

  const handleUserIpBlock = async (user: AdminUserRecord) => {
    if (!adminToken) return;
    setUserActionId(user.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.userId)}/block-ip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ reason: `حظر شبكة المستخدم #${user.shortCode}` }),
      });
      const data = await res.json();
      if (data.ok) {
        showToast(
          data.ipBlocked
            ? `تم حظر المستخدم #${user.shortCode} وتجزئة شبكته فوراً.`
            : `تم حظر المستخدم #${user.shortCode} (غير متصل حالياً لالتقاط شبكته).`
        );
        loadUsers(adminToken);
        loadBans(adminToken);
        loadSecurity(adminToken);
      }
    } finally {
      setUserActionId(null);
    }
  };

  const handleUnban = async (userId: string) => {
    if (!adminToken) return;
    setUnbanningId(userId);
    try {
      const res = await fetch(`/api/admin/bans/${encodeURIComponent(userId)}/unban`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        loadBans(adminToken);
        loadUsers(adminToken);
        showToast('تم رفع الحظر.');
      }
    } finally {
      setUnbanningId(null);
    }
  };

  const handleUnbanAll = async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/bans/unban-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      setConfirmUnbanAll(false);
      loadBans(adminToken);
      loadUsers(adminToken);
      showToast('تم فك الحظر عن جميع المستخدمين.');
    }
  };

  const handleSaveUserShortCode = async (user: AdminUserRecord) => {
    if (!adminToken || codeSaving) return;
    const cleaned = codeEditorValue.replace(/^#/, '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,10}$/.test(cleaned)) {
      showToast('الكود يجب أن يكون من 2 إلى 10 أحرف إنجليزية أو أرقام.');
      return;
    }
    setCodeSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.userId)}/short-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ shortCode: cleaned }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تغيير الكود.');
        return;
      }
      setCodeEditorUserId(null);
      setCodeEditorValue('');
      loadUsers(adminToken);
      loadMeAndStaff(adminToken);
      showToast(`تم تغيير الكود إلى #${data.shortCode} بنجاح.`);
    } finally {
      setCodeSaving(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || passChanging) return;
    setPassChanging(true);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          currentPassword: currentPassInput,
          newPassword: newPassInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تغيير رمز الإدارة.');
        return;
      }
      if (data.token) setAdminToken(data.token);
      setCurrentPassInput('');
      setNewPassInput('');
      showToast('تم تغيير رمز دخول راعي الموقع بنجاح وإبطال الجلسات القديمة.');
    } finally {
      setPassChanging(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || inviteBusy) return;
    setInviteBusy(true);
    try {
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          note: noteInput.trim(),
          customCode: customInviteInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.invite) {
        showToast(data.message || 'تعذر إنشاء الكود.');
        return;
      }
      setLatestCode(data.invite.code);
      if (cloudUser) {
        await saveCloudInvite({
          code: data.invite.code,
          note: data.invite.note || noteInput.trim(),
          used: false,
        }).catch(() => {});
      }
      setNoteInput('');
      setCustomInviteInput('');
      loadInvites(adminToken);
      showToast(`تم إنشاء الكود ${data.invite.code}`);
    } finally {
      setInviteBusy(false);
    }
  };

  const handleUpdateInvite = async (oldCode: string) => {
    if (!adminToken || inviteBusy) return;
    setInviteBusy(true);
    try {
      const res = await fetch(`/api/admin/invites/${encodeURIComponent(oldCode)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          newCode: editingInviteNewCode.trim(),
          note: editingInviteNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر تعديل الكود.');
        return;
      }
      if (cloudUser) {
        if (data.invite.code && data.invite.code.toUpperCase() !== oldCode.toUpperCase()) {
          await deleteCloudInvite(oldCode).catch(() => {});
        }
        await saveCloudInvite({
          code: data.invite.code,
          note: data.invite.note || editingInviteNote.trim(),
          used: false,
        }).catch(() => {});
      }
      setEditingInviteCode(null);
      loadInvites(adminToken);
      showToast(`تم تحديث الكود إلى ${data.invite.code}`);
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCreateBatchInvites = async () => {
    if (!adminToken || inviteBusy) return;
    setInviteBusy(true);
    try {
      const res = await fetch('/api/admin/invites/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          count: batchCount,
          note: noteInput.trim(),
          prefix: batchPrefix.trim() || 'FD',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.message || 'تعذر توليد الدفعة.');
        return;
      }
      const invList = (data.invites as ActiveInvite[]) || [];
      const codes = invList.map((x) => x.code);
      if (cloudUser) {
        for (const inv of invList) {
          await saveCloudInvite({
            code: inv.code,
            note: inv.note || noteInput.trim(),
            used: false,
          }).catch(() => {});
        }
      }
      setLatestBatchCodes(codes);
      if (codes[0]) setLatestCode(codes[0]);
      setNoteInput('');
      loadInvites(adminToken);
      showToast(`تم توليد ${codes.length} كود عشوائي بنجاح.`);
    } finally {
      setInviteBusy(false);
    }
  };

  const fillRandomCustomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const seg = (n: number) =>
      Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const pref = batchPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'FD';
    setCustomInviteInput(`${pref}-${seg(4)}-${seg(4)}`);
  };

  const handleDeleteInvite = async (code: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/invites/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      if (cloudUser) {
        await deleteCloudInvite(code).catch(() => {});
      }
      loadInvites(adminToken);
    }
  };

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (reportFilter === 'pending') return r.status === 'pending';
      if (reportFilter === 'resolved') return r.status !== 'pending';
      return true;
    });
  }, [reportFilter, reports]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase().replace(/^#/, '');
    return users.filter((u) => {
      if (userFilter === 'online' && !u.online) return false;
      if (userFilter === 'banned' && !u.banned) return false;
      if (userFilter === 'temp' && (!u.tempBanUntil || u.tempBanUntil <= Date.now())) return false;
      if (userFilter === 'staff' && !u.staffRole) return false;
      if (!q) return true;
      return (
        u.shortCode.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q)
      );
    });
  }, [userFilter, userSearch, users]);

  const filteredBans = useMemo(() => {
    const q = banSearch.trim().toLowerCase().replace(/^#/, '');
    if (!q) return bans;
    return bans.filter((b) => b.shortCode.toLowerCase().includes(q) || b.userId.toLowerCase().includes(q));
  }, [banSearch, bans]);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-5xl h-[92vh] max-h-[820px] rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#111827] dark:text-[#eef2ff] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-14 border-b border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#3b4cca] dark:text-[#818cf8] shrink-0" />
            <h2 className="font-display text-base font-bold truncate">
              مركز الإدارة والأمان — فضفض
            </h2>
            {staffSession && (
              <UserBadgeWidget
                compact
                staffRole={staffSession.staffRole}
                badge={
                  staffSession.staffRole === 'owner'
                    ? { key: 'owner', label: 'راعي الموقع', color: 'gold', glow: true }
                    : { key: 'admin', label: staffSession.label || 'مشرف فضفض', color: 'indigo', glow: false }
                }
              />
            )}
            {security?.config.maintenanceMode && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                <Wrench className="w-3 h-3" />
                <span>الموقع قيد التحديث</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق لوحة الإدارة"
            className="p-1.5 rounded-lg text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Gate */}
        {!adminToken ? (
          <div className="flex-1 flex items-center justify-center p-6">
            {checkingStatus ? (
              <p className="text-sm text-[#64748b]">جاري التحقق من حالة اللوحة...</p>
            ) : (
              <form
                onSubmit={handleAuthSubmit}
                className="w-full max-w-sm rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-6 space-y-4"
              >
                <div className="flex items-center gap-2 text-[#3b4cca] dark:text-[#818cf8]">
                  <Lock className="w-5 h-5" />
                  <h3 className="text-base font-bold text-[#111827] dark:text-[#eef2ff]">
                    {configured ? 'دخول المدير' : 'إعداد كلمة مرور الإدارة'}
                  </h3>
                </div>
                <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
                  {configured
                    ? usesEnvOverride
                      ? 'أدخل كلمة المرور المعيّنة في متغيرات البيئة.'
                      : 'أدخل كلمة مرور لوحة الإدارة (محمية بقفل مؤقت ضد التخمين).'
                    : 'أول تشغيل: اختر كلمة مرور قوية (8 أحرف على الأقل) لحماية مركز الإدارة والأمان.'}
                </p>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="كلمة المرور"
                  required
                  minLength={configured ? 1 : 8}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-sm focus:outline-none focus:border-[#3b4cca]"
                />
                {!configured && (
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="تأكيد كلمة المرور"
                    required
                    minLength={8}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-sm focus:outline-none focus:border-[#3b4cca]"
                  />
                )}
                {authError && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full h-11 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] text-white dark:text-[#0b0f19] text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {authSubmitting ? 'جاري التحقق...' : configured ? 'تسجيل الدخول' : 'حفظ ودخول'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="border-b border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] px-3 sm:px-5 flex items-center gap-1 overflow-x-auto shrink-0">
              {[
                { id: 'security' as const, label: 'درع الحماية', icon: ShieldCheck, show: canPerm('security') || canPerm('ipBlocks') },
                { id: 'maintenance' as const, label: 'الصيانة', icon: Wrench, show: canPerm('maintenance') },
                { id: 'launch' as const, label: 'صفحة الافتتاح', icon: Rocket, show: canPerm('launch') },
                { id: 'updates' as const, label: 'التحديثات', icon: Sparkles, show: canPerm('updates') },
                { id: 'ads' as const, label: 'المساحات الإعلانية', icon: Sparkles, show: canPerm('ads') },
                { id: 'broadcast' as const, label: 'الشريط والبث', icon: Megaphone, show: canPerm('announcements') },
                {
                  id: 'reports' as const,
                  label: `البلاغات${pendingReportsCount > 0 ? ` (${pendingReportsCount})` : ''}`,
                  icon: Flag,
                  show: canPerm('reports'),
                },
                { id: 'users' as const, label: `المستخدمون (${users.length})`, icon: Users, show: canPerm('users') },
                { id: 'staff' as const, label: isOwner ? 'المالك والإشراف' : 'صلاحياتي', icon: Crown, show: true },
                { id: 'bans' as const, label: `المحظورون (${bans.length + tempBans.length})`, icon: Ban, show: canPerm('bans') },
                { id: 'invites' as const, label: 'الأكواد العشوائية', icon: KeyRound, show: canPerm('invites') },
              ]
                .filter((t) => t.show)
                .map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#3b4cca] dark:border-[#818cf8] text-[#3b4cca] dark:text-[#818cf8]'
                        : 'border-transparent text-[#64748b] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {toastMsg && (
              <div className="px-5 py-2 bg-[#2e7d6b]/12 border-b border-[#2e7d6b]/25 text-xs font-bold text-[#1f5c4e] dark:text-[#5eead4] shrink-0">
                {toastMsg}
              </div>
            )}

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
              {adminToken && (
                <CloudSyncCard
                  adminToken={adminToken}
                  showToast={showToast}
                  onSynced={setCloudUser}
                  onFullSyncDone={() => {
                    loadSecurity(adminToken);
                    loadReports(adminToken);
                    loadInvites(adminToken);
                  }}
                />
              )}
              {/* TAB 1: ADVANCED SECURITY CENTER */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">لوحة الأمان المباشرة</h3>
                    <button
                      type="button"
                      onClick={() => loadSecurity(adminToken)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSecurity ? 'animate-spin' : ''}`} />
                      <span>تحديث</span>
                    </button>
                  </div>

                  {security && (
                    <>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                          { label: 'متصلون الآن', val: security.stats.onlineCount },
                          { label: 'غرف نشطة', val: security.stats.activeRooms },
                          { label: 'بلاغات معلّقة', val: security.stats.pendingReports },
                          { label: 'تهديدات محجوبة (24س)', val: security.stats.threatsBlocked24h },
                        ].map((k) => (
                          <div
                            key={k.label}
                            className="rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4"
                          >
                            <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">{k.label}</p>
                            <p className="mt-1 text-2xl font-mono font-bold tabular-nums">{k.val}</p>
                          </div>
                        ))}
                      </div>

                      {/* Security Shield toggles */}

                      {/* Shield Toggles */}
                      {canPerm('security') && (
                      <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold">قواعد درع الحماية الفعّالة</h4>
                          {secFeedback && (
                            <span className="text-xs font-semibold text-[#2e7d6b] dark:text-[#5eead4]">
                              {secFeedback}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {SHIELD_TOGGLES.map((item) => {
                            const checked = Boolean(security.config[item.key]);
                            return (
                              <label
                                key={item.key}
                                className="flex items-start justify-between gap-3 p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] cursor-pointer"
                              >
                                <div className="space-y-0.5">
                                  <p className="text-xs font-bold">{item.label}</p>
                                  <p className="text-[11px] text-[#64748b] dark:text-[#9aa7c2]">{item.desc}</p>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => handleToggleConfig(item.key, e.target.checked)}
                                  className="mt-1 w-4 h-4 accent-[#3b4cca] shrink-0"
                                />
                              </label>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#dde3ee] dark:border-[#1f293d] text-xs">
                          <label className="space-y-1.5">
                            <span className="font-semibold block">حد المخالفات قبل الحظر التلقائي</span>
                            <select
                              value={security.config.maxStrikesBeforeBan}
                              onChange={(e) =>
                                handleToggleConfig('maxStrikesBeforeBan', Number(e.target.value))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono font-bold"
                            >
                              {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                                <option key={n} value={n}>
                                  {n} مخالفات
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5">
                            <span className="font-semibold block">المدة قبل فتح زر التخطي (منع السكب السريع)</span>
                            <select
                              value={security.config.minChatSecondsBeforeSkip ?? 20}
                              onChange={(e) =>
                                handleToggleConfig('minChatSecondsBeforeSkip', Number(e.target.value))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono font-bold"
                            >
                              {[0, 10, 15, 20, 30, 45, 60].map((n) => (
                                <option key={n} value={n}>
                                  {n === 0 ? 'معطّل (فوري)' : `${n} ثانية`}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5">
                            <span className="font-semibold block">حد التخطي السريع قبل التهدئة</span>
                            <select
                              value={security.config.fastSkipLimit ?? 3}
                              onChange={(e) =>
                                handleToggleConfig('fastSkipLimit', Number(e.target.value))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono font-bold"
                            >
                              {[2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  {n} مرات
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5">
                            <span className="font-semibold block">مدة التهدئة عند التكرار</span>
                            <select
                              value={security.config.fastSkipCooldownSec ?? 45}
                              onChange={(e) =>
                                handleToggleConfig('fastSkipCooldownSec', Number(e.target.value))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono font-bold"
                            >
                              {[30, 45, 60, 90, 120].map((n) => (
                                <option key={n} value={n}>
                                  {n} ثانية
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5">
                            <span className="font-semibold block">حظر السؤال عن الاسم (الوضع السري)</span>
                            <select
                              value={security.config.secretNameBanMinutes ?? 15}
                              onChange={(e) =>
                                handleToggleConfig('secretNameBanMinutes', Number(e.target.value))
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono font-bold"
                            >
                              {[5, 10, 15, 30, 60, 120].map((n) => (
                                <option key={n} value={n}>
                                  {n} دقيقة تلقائياً
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>
                      )}

                      {/* Custom Words + Hashed IP Blocklist */}
                      <div className={`grid grid-cols-1 ${canPerm('security') && canPerm('ipBlocks') ? 'lg:grid-cols-2' : ''} gap-4`}>
                        {canPerm('security') && (
                        <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3">
                          <h4 className="text-sm font-bold">كلمات وعبارات محظورة مخصصة</h4>
                          <form onSubmit={handleAddWord} className="flex gap-2">
                            <input
                              type="text"
                              value={newWord}
                              onChange={(e) => setNewWord(e.target.value)}
                              placeholder="أضف كلمة أو عبارة..."
                              className="flex-1 h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                            />
                            <button
                              type="submit"
                              className="h-9 px-3 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer"
                            >
                              إضافة
                            </button>
                          </form>
                          <div className="flex flex-wrap gap-2">
                            {security.customBannedWords.length === 0 ? (
                              <p className="text-xs text-[#64748b]">لا توجد كلمات مخصصة مضافة بعد.</p>
                            ) : (
                              security.customBannedWords.map((w) => (
                                <span
                                  key={w}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs font-semibold"
                                >
                                  <span>{w}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveWord(w)}
                                    className="text-red-600 cursor-pointer"
                                    aria-label={`حذف ${w}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                        )}

                        {canPerm('ipBlocks') && (
                        <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3">
                          <h4 className="text-sm font-bold">حظر عناوين الشبكة (مشفّرة بتجزئة)</h4>
                          <form onSubmit={handleBlockIp} className="space-y-2">
                            <div className="flex gap-2">
                              <input
                                type="text"
                                dir="ltr"
                                value={blockIpInput}
                                onChange={(e) => setBlockIpInput(e.target.value)}
                                placeholder="IP address"
                                className="flex-1 h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs font-mono"
                              />
                              <button
                                type="submit"
                                className="h-9 px-3 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                              >
                                حظر
                              </button>
                            </div>
                            <input
                              type="text"
                              value={blockIpReason}
                              onChange={(e) => setBlockIpReason(e.target.value)}
                              placeholder="سبب الحظر (اختياري)"
                              className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                            />
                          </form>
                          <div className="space-y-2 max-h-40 overflow-y-auto">
                            {security.blockedIps.length === 0 ? (
                              <p className="text-xs text-[#64748b]">لا توجد شبكات محظورة حالياً.</p>
                            ) : (
                              security.blockedIps.map((entry) => (
                                <div
                                  key={entry.ipHash}
                                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs"
                                >
                                  <div>
                                    <p className="font-mono font-bold" dir="ltr">
                                      {entry.ipMasked}
                                    </p>
                                    <p className="text-[11px] text-[#64748b]">{entry.reason}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleUnblockIp(entry.ipHash)}
                                    className="px-2.5 py-1 rounded-md border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold cursor-pointer"
                                  >
                                    إزالة
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                        )}
                      </div>

                      {/* Security Events Log */}
                      {canPerm('security') && (
                      <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold">
                          <Activity className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" />
                          <span>سجل الأحداث الأمنية الأخير</span>
                        </div>
                        {security.events.length === 0 ? (
                          <p className="text-xs text-[#64748b]">لا توجد أحداث أمنية مسجلة حتى الآن.</p>
                        ) : (
                          <div className="divide-y divide-[#dde3ee] dark:divide-[#1f293d] max-h-72 overflow-y-auto">
                            {security.events.map((ev) => (
                              <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`font-mono font-bold ${eventSeverityStyle(ev.severity)}`}>
                                    {ev.type}
                                  </span>
                                  <span>{ev.summary}</span>
                                  {ev.ipMasked && (
                                    <span dir="ltr" className="font-mono text-[#64748b]">
                                      ({ev.ipMasked})
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-[#64748b] tabular-nums">
                                  {formatBaghdadShort(ev.timestamp)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      )}
                    </>
                  )}
                  <AiProviderStatusCard adminToken={adminToken} />
                </div>
              )}

              {/* DEDICATED TAB: MAINTENANCE & LOCKOUT */}
              {activeTab === 'maintenance' && security && (
                <div className="space-y-5">
                  <div
                    className={`rounded-2xl border p-6 space-y-4 ${
                      security.config.maintenanceMode
                        ? 'border-amber-400/70 bg-amber-50/75 dark:bg-amber-950/30'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Wrench className={`w-5 h-5 ${security.config.maintenanceMode ? 'text-amber-600' : 'text-[#4353e5] dark:text-[#818cf8]'}`} />
                        <div>
                          <h3 className="text-base font-bold">
                            {security.config.maintenanceMode
                              ? 'الموقع مغلق الآن (وضع التحديث فعّال)'
                              : 'الموقع مفتوح للجميع'}
                          </h3>
                          <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                            صلاحية مستقلة للتحكم بشاشة الصيانة دون منح صلاحيات الأمان الأخرى.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={maintSaving}
                        onClick={() => handleSaveMaintenance(!security.config.maintenanceMode)}
                        className={`h-10 px-5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                          security.config.maintenanceMode
                            ? 'bg-[#0f8b76] hover:bg-[#0c7462] text-white'
                            : 'bg-amber-500 hover:bg-amber-600 text-[#0f172a]'
                        }`}
                      >
                        {maintSaving
                          ? 'جاري...'
                          : security.config.maintenanceMode
                          ? 'فتح الموقع للجميع'
                          : 'إغلاق الموقع للتحديث'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input
                        type="text"
                        maxLength={220}
                        value={maintMessageInput}
                        onChange={(e) => setMaintMessageInput(e.target.value)}
                        placeholder="رسالة التحديث التي تظهر للزوار..."
                        className="md:col-span-2 h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
                      />
                      <input
                        type="text"
                        maxLength={60}
                        value={maintEtaInput}
                        onChange={(e) => setMaintEtaInput(e.target.value)}
                        placeholder="الوقت المتوقع (مثال: 15 دقيقة)"
                        className="h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={maintSaving}
                      onClick={() => handleSaveMaintenance()}
                      className="h-9 px-4 rounded-xl bg-[#4353e5] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      حفظ رسالة الصيانة
                    </button>
                  </div>
                </div>
              )}

              {/* DEDICATED TAB: LAUNCH COUNTDOWN */}
              {activeTab === 'launch' && adminToken && (
                <AdminLaunchTab
                  adminToken={adminToken}
                  showToast={showToast}
                  onPreviewLaunch={onPreviewLaunch}
                />
              )}

              {/* DEDICATED TAB: UPDATES CHANGELOG */}
              {activeTab === 'updates' && adminToken && (
                <AdminUpdatesTab adminToken={adminToken} showToast={showToast} />
              )}

              {/* DEDICATED TAB: SPONSORED ADS MANAGER */}
              {activeTab === 'ads' && adminToken && (
                <AdminAdsTab adminToken={adminToken} showToast={showToast} />
              )}

              {/* DEDICATED TAB: ANNOUNCEMENTS & LIVE BROADCAST */}
              {activeTab === 'broadcast' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3">
                    <h4 className="text-sm font-bold">الشريط العلوي الدائم (إعلان الموقع)</h4>
                    <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                      يظهر لجميع الزوار في أعلى الموقع حتى تقوم بإزالته.
                    </p>
                    <input
                      type="text"
                      maxLength={160}
                      value={announcementInput}
                      onChange={(e) => setAnnouncementInput(e.target.value)}
                      placeholder="مثال: سهرة الليلة مفتوحة للجميع ❤️"
                      className="w-full h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={ownerPerkBusy || !announcementInput.trim()}
                        onClick={() => handleSaveAnnouncement(false)}
                        className="h-9 px-4 rounded-xl bg-[#4353e5] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        تثبيت الإعلان
                      </button>
                      <button
                        type="button"
                        disabled={ownerPerkBusy}
                        onClick={() => handleSaveAnnouncement(true)}
                        className="h-9 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-semibold cursor-pointer"
                      >
                        إزالة
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSendBroadcast}
                    className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-[#0f8b76] dark:text-[#2dd4bf]" />
                      <h4 className="text-sm font-bold">تنبيه فوري لكل المتصلين الآن</h4>
                    </div>
                    <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                      يرسل إشعاراً لحظياً داخل المحادثات المفتوحة لكل المستخدمين المتصلين.
                    </p>
                    <input
                      type="text"
                      maxLength={180}
                      value={broadcastInput}
                      onChange={(e) => setBroadcastInput(e.target.value)}
                      placeholder="اكتب رسالة التنبيه الفوري..."
                      className="w-full h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={broadcastSending || !broadcastInput.trim()}
                      className="h-9 px-4 rounded-xl bg-[#0f8b76] hover:bg-[#0c7462] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {broadcastSending ? 'جاري الإرسال...' : 'إرسال للمتصلين الآن'}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 2: REPORTS REVIEW */}
              {activeTab === 'reports' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {(['pending', 'resolved', 'all'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setReportFilter(f)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            reportFilter === f
                              ? 'bg-[#3b4cca] text-white'
                              : 'bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d]'
                          }`}
                        >
                          {f === 'pending' ? 'معلّقة' : f === 'resolved' ? 'تمت مراجعتها' : 'الكل'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => loadReports(adminToken)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingReports ? 'animate-spin' : ''}`} />
                      <span>تحديث</span>
                    </button>
                  </div>

                  {filteredReports.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[#64748b]">لا توجد بلاغات في هذا القسم.</div>
                  ) : (
                    <div className="space-y-4">
                      {filteredReports.map((rep) => {
                        const badge = reportStatusLabel(rep.status);
                        const isExpanded = Boolean(expandedTranscripts[rep.id]);
                        return (
                          <div
                            key={rep.id}
                            className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={`px-2.5 py-0.5 rounded-md border font-bold ${badge.cls}`}>
                                  {badge.text}
                                </span>
                                <span className="font-bold">ضد: #{rep.reportedShortCode}</span>
                                <span className="text-[#64748b]">· من: #{rep.reporterShortCode}</span>
                                <span className="text-[#64748b]">· {formatBaghdadShort(rep.createdAt)}</span>
                              </div>
                            </div>

                            <div className="text-sm font-bold text-red-700 dark:text-red-300">
                              السبب: {rep.reason}
                            </div>
                            {rep.details && (
                              <p className="text-xs text-[#4b5565] dark:text-[#a8b3cc]">{rep.details}</p>
                            )}

                            <div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTranscripts((prev) => ({
                                    ...prev,
                                    [rep.id]: !prev[rep.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3b4cca] dark:text-[#818cf8] cursor-pointer"
                              >
                                <MessageSquareText className="w-3.5 h-3.5" />
                                <span>
                                  {isExpanded
                                    ? 'إخفاء سجل المحادثة'
                                    : `عرض سجل المحادثة (${rep.transcript.length} رسالة)`}
                                </span>
                              </button>

                              {isExpanded && (
                                <div className="mt-2 p-3 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] space-y-1.5 max-h-56 overflow-y-auto text-xs">
                                  {rep.transcript.length === 0 ? (
                                    <p className="text-[#64748b]">لا توجد رسائل مسجلة.</p>
                                  ) : (
                                    rep.transcript.map((m, idx) => (
                                      <div key={idx} className="flex items-start gap-2">
                                        <span className="font-mono font-bold text-[#3b4cca] dark:text-[#818cf8] shrink-0">
                                          #{m.senderShortCode}:
                                        </span>
                                        <span className="break-words">{m.text}</span>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>

                            {rep.status === 'pending' ? (
                              <div className="pt-2 border-t border-[#dde3ee] dark:border-[#1f293d] space-y-2.5">
                                <input
                                  type="text"
                                  value={reportNotes[rep.id] || ''}
                                  onChange={(e) =>
                                    setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                                  }
                                  placeholder="ملاحظة إدارية (اختياري)..."
                                  className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                                />
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={reviewingReportId === rep.id}
                                    onClick={() => handleReviewReport(rep.id, 'ban')}
                                    className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                                  >
                                    حظر المستخدم
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewingReportId === rep.id}
                                    onClick={() => handleReviewReport(rep.id, 'warn')}
                                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                                  >
                                    توجيه إنذار
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewingReportId === rep.id}
                                    onClick={() => handleReviewReport(rep.id, 'dismiss')}
                                    className="px-3.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold cursor-pointer"
                                  >
                                    رفض البلاغ
                                  </button>
                                </div>
                              </div>
                            ) : (
                              rep.adminNote && (
                                <p className="text-xs text-[#64748b]">ملاحظة الإدارة: {rep.adminNote}</p>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: USERS & ALL IDs */}
              {activeTab === 'users' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="ابحث بـ #الكود أو المعرّف الكامل..."
                        className="w-full h-10 pr-9 pl-3 rounded-xl bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                      />
                    </div>
                    {(['all', 'online', 'banned', 'temp', 'staff'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setUserFilter(f)}
                        className={`h-10 px-3 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                          userFilter === f
                            ? 'bg-[#4353e5] text-white'
                            : 'bg-white dark:bg-[#111829] border border-[#dde3ee] dark:border-[#1e2a42]'
                        }`}
                      >
                        {f === 'all'
                          ? 'الكل'
                          : f === 'online'
                          ? 'متصل'
                          : f === 'banned'
                          ? 'دائم'
                          : f === 'temp'
                          ? 'مؤقت'
                          : 'مشرفون'}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => loadUsers(adminToken)}
                      className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] text-xs cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingUsers ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {isOwner && users.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-red-200/80 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-xs">
                      <span className="font-semibold text-red-800 dark:text-red-300">
                        تنظيف المستخدمين السابقين (يحمي حساب المالك والمشرفين تلقائياً):
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {purgeConfirmMode ? (
                          <>
                            <button
                              type="button"
                              disabled={purgingUsers}
                              onClick={() => handlePurgeUsers(purgeConfirmMode)}
                              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                            >
                              {purgingUsers
                                ? 'جاري المسح...'
                                : purgeConfirmMode === 'all'
                                ? 'تأكيد مسح الجميع'
                                : 'تأكيد مسح غير المتصلين'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPurgeConfirmMode(null)}
                              className="px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] font-semibold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setPurgeConfirmMode('inactive')}
                              className="px-3 py-1.5 rounded-lg border border-amber-400/60 bg-amber-500/10 text-amber-800 dark:text-amber-200 font-bold cursor-pointer"
                            >
                              مسح غير المتصلين
                            </button>
                            <button
                              type="button"
                              onClick={() => setPurgeConfirmMode('all')}
                              className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold cursor-pointer"
                            >
                              مسح كل السابقين
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {filteredUsers.map((u) => {
                      const isTargetOwner = u.staffRole === 'owner' || u.userId === ownerUserId;
                      const isEditingBadge = badgeEditorUserId === u.userId;
                      return (
                        <div
                          key={u.userId}
                          className="rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span dir="ltr" className="font-mono text-sm font-bold text-[#3b4cca] dark:text-[#818cf8]">
                                  #{u.shortCode}
                                </span>
                                <UserBadgeWidget badge={u.badge} staffRole={u.staffRole} compact />
                                <span>{u.online ? 'متصل' : 'غير متصل'}</span>
                                <span className="text-[#64748b]">· {ROLE_BADGE_LABELS[u.role || 'chat']}</span>
                                <span className="text-[#64748b]">
                                  · {u.gender === 'boy' ? 'ولد' : u.gender === 'girl' ? 'بنية' : 'غير محدد'}
                                </span>
                                {u.banned && (
                                  <span className="font-bold text-red-700 dark:text-red-300">· محظور</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748b]" dir="ltr">
                                <span className="truncate">{u.userId}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(u.userId)}
                                  className="cursor-pointer hover:text-[#3b4cca]"
                                  title="نسخ المعرّف"
                                >
                                  {copiedValue === u.userId ? <Check className="w-3 h-3 text-[#2e7d6b]" /> : <Copy className="w-3 h-3" />}
                                </button>
                              </div>
                              <p className="text-[11px] text-[#64748b] tabular-nums">
                                الثقة: {u.reputation} · البلاغات: {u.reportsCount} · المخالفات: {u.profanityStrikes} · آخر ظهور: {formatBaghdadShort(u.lastSeen)}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {canPerm('editProfiles') && (isOwner || !isTargetOwner) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openProfileEditor(u)}
                                    className="px-3 py-1.5 rounded-lg border border-[#2e7d6b]/40 bg-[#eff6f4] dark:bg-[#101f1c] text-[#2e7d6b] dark:text-[#5eead4] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>{profileEditorUserId === u.userId ? 'إغلاق التعديل' : 'تعديل البيانات'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setResetUserId(resetUserId === u.userId ? null : u.userId)}
                                    className="px-3 py-1.5 rounded-lg border border-orange-300 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/30 text-orange-800 dark:text-orange-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>تصفير</span>
                                  </button>
                                </>
                              )}
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (codeEditorUserId === u.userId) {
                                      setCodeEditorUserId(null);
                                    } else {
                                      setCodeEditorUserId(u.userId);
                                      setCodeEditorValue(u.shortCode);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-[#3b4cca]/40 bg-[#eef1ff] dark:bg-[#1a223e] text-[#3b4cca] dark:text-[#c7d2fe] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{codeEditorUserId === u.userId ? 'إغلاق الكود' : 'تغيير الكود'}</span>
                                </button>
                              )}
                              {canPerm('badges') && (isOwner || !isTargetOwner) && (
                                <button
                                  type="button"
                                  onClick={() => openBadgeEditor(u)}
                                  className="px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{isEditingBadge ? 'إغلاق الودجت' : 'تعيين ودجت'}</span>
                                </button>
                              )}
                              {isOwner && !isTargetOwner && u.staffRole !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGrantUserId(u.userId);
                                    setActiveTab('staff');
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-[#3b4cca]/40 bg-[#3b4cca]/10 text-[#3b4cca] dark:text-[#a5b4fc] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>ترقية مشرف</span>
                                </button>
                              )}
                              {canPerm('bans') && (isOwner || !isTargetOwner) && (
                                <>
                                  {u.online && (
                                    <button
                                      type="button"
                                      disabled={userActionId === u.userId}
                                      onClick={() => handleKickUser(u)}
                                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <LogOut className="w-3 h-3" />
                                      <span>طرد</span>
                                    </button>
                                  )}
                                  {u.banned ? (
                                    <button
                                      type="button"
                                      disabled={userActionId === u.userId}
                                      onClick={() => handleUserBanToggle(u)}
                                      className="px-3 py-1.5 rounded-lg bg-[#0f8b76] text-white text-xs font-bold cursor-pointer"
                                    >
                                      فك الدائم
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={userActionId === u.userId}
                                      onClick={() => openBanComposer(u)}
                                      className="px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>حظر بالوقت والسبب</span>
                                    </button>
                                  )}
                                  {u.tempBanUntil && u.tempBanUntil > Date.now() && (
                                    <button
                                      type="button"
                                      disabled={userActionId === u.userId}
                                      onClick={() => handleTempBanUser(u, 0)}
                                      className="px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-bold cursor-pointer"
                                    >
                                      فك المؤقت
                                    </button>
                                  )}
                                </>
                              )}
                              {canPerm('ipBlocks') && (isOwner || !isTargetOwner) && (
                                <button
                                  type="button"
                                  disabled={userActionId === u.userId}
                                  onClick={() => handleUserIpBlock(u)}
                                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer"
                                >
                                  حظر الشبكة
                                </button>
                              )}
                            </div>
                          </div>

                          {canPerm('editProfiles') && profileEditorUserId === u.userId && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleSaveUserProfile(u);
                              }}
                              className="pt-3 border-t border-[#dde3ee] dark:border-[#1f293d] space-y-3"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                                <label className="space-y-1">
                                  <span className="font-semibold text-[#64748b] block">الجنس</span>
                                  <select
                                    value={profGender}
                                    onChange={(e) => setProfGender(e.target.value as Gender | '')}
                                    className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                  >
                                    <option value="">غير محدد</option>
                                    <option value="boy">ولد</option>
                                    <option value="girl">بنية</option>
                                  </select>
                                </label>
                                <label className="space-y-1">
                                  <span className="font-semibold text-[#64748b] block">الدور</span>
                                  <select
                                    value={profRole}
                                    onChange={(e) => setProfRole(e.target.value as ChatRole)}
                                    className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                  >
                                    <option value="chat">دردشة</option>
                                    <option value="venter">أريد أفضفض</option>
                                    <option value="listener">أريد أسمع</option>
                                  </select>
                                </label>
                                <label className="space-y-1">
                                  <span className="font-semibold text-[#64748b] block">الاسم الاختياري</span>
                                  <input
                                    type="text"
                                    maxLength={22}
                                    value={profDisplayName}
                                    onChange={(e) => setProfDisplayName(e.target.value)}
                                    placeholder="بدون اسم"
                                    className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="font-semibold text-[#64748b] block">نقاط الثقة</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={profReputation}
                                    onChange={(e) => setProfReputation(Number(e.target.value))}
                                    className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono"
                                  />
                                </label>
                              </div>
                              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                                <input
                                  type="text"
                                  maxLength={90}
                                  value={profBio}
                                  onChange={(e) => setProfBio(e.target.value)}
                                  placeholder="النبذة التعريفية..."
                                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                />
                                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={profSecretMode}
                                    onChange={(e) => setProfSecretMode(e.target.checked)}
                                    className="w-4 h-4 accent-[#3b4cca]"
                                  />
                                  <span>الوضع السري</span>
                                </label>
                                <button
                                  type="submit"
                                  disabled={profSaving}
                                  className="h-9 px-4 rounded-lg bg-[#2e7d6b] text-white font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {profSaving ? 'جاري...' : 'حفظ البيانات'}
                                </button>
                              </div>
                            </form>
                          )}

                          {canPerm('editProfiles') && resetUserId === u.userId && (
                            <div className="pt-3 border-t border-orange-300/60 dark:border-orange-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                              <div className="space-y-1">
                                <p className="font-bold text-orange-800 dark:text-orange-300">
                                  سيتم تصفير الجنس، الاسم، النبذة، الحظر، البلاغات، والمخالفات لـ #{u.shortCode}.
                                </p>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={resetClearFriends}
                                    onChange={(e) => setResetClearFriends(e.target.checked)}
                                    className="w-4 h-4 accent-orange-600"
                                  />
                                  <span>مسح قائمة الأصدقاء والدردشات أيضاً</span>
                                </label>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={userActionId === u.userId}
                                  onClick={() => handleResetUser(u)}
                                  className="h-9 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold cursor-pointer"
                                >
                                  تأكيد التصفير
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetUserId(null);
                                    setResetClearFriends(false);
                                  }}
                                  className="h-9 px-3 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] font-semibold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          )}

                          {isOwner && codeEditorUserId === u.userId && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleSaveUserShortCode(u);
                              }}
                              className="pt-3 border-t border-[#dde3ee] dark:border-[#1f293d] flex flex-wrap items-center gap-2"
                            >
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={12}
                                value={codeEditorValue}
                                onChange={(e) => setCodeEditorValue(e.target.value)}
                                placeholder="مثال: VIP1 أو 7777"
                                className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono text-xs uppercase"
                              />
                              <button
                                type="submit"
                                disabled={codeSaving || !codeEditorValue.trim()}
                                className="h-9 px-4 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {codeSaving ? 'جاري...' : 'حفظ الكود'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setCodeEditorUserId(null)}
                                className="h-9 px-3 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </form>
                          )}

                          {isEditingBadge && (
                            <div className="pt-3 border-t border-[#dde3ee] dark:border-[#1f293d] space-y-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-[#64748b]">معاينة:</span>
                                <UserBadgeWidget
                                  badge={{
                                    key: badgeKey,
                                    label: badgeLabel.trim() || 'عضو مميز',
                                    color: badgeColor,
                                    glow: badgeGlow,
                                  }}
                                />
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {BADGE_PRESETS.filter((p) => isOwner || !p.ownerOnly).map((preset) => (
                                  <button
                                    key={preset.key}
                                    type="button"
                                    onClick={() => {
                                      setBadgeKey(preset.key);
                                      setBadgeLabel(preset.label);
                                      setBadgeColor(preset.color);
                                      setBadgeGlow(preset.glow);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                      badgeKey === preset.key
                                        ? 'border-[#3b4cca] bg-[#3b4cca]/12 text-[#3b4cca] dark:text-[#c7d2fe]'
                                        : 'border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a]'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                                <input
                                  type="text"
                                  maxLength={24}
                                  value={badgeLabel}
                                  onChange={(e) => setBadgeLabel(e.target.value)}
                                  placeholder="نص الودجت المخصص..."
                                  className="h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                                />
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {BADGE_COLOR_OPTIONS.map((opt) => (
                                    <button
                                      key={opt.color}
                                      type="button"
                                      title={opt.label}
                                      onClick={() => setBadgeColor(opt.color)}
                                      className={`w-6 h-6 rounded-full ${opt.swatch} cursor-pointer transition-transform ${
                                        badgeColor === opt.color ? 'scale-110 ring-2 ring-offset-1 ring-[#3b4cca]' : 'opacity-75'
                                      }`}
                                    />
                                  ))}
                                </div>
                                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={badgeGlow}
                                    onChange={(e) => setBadgeGlow(e.target.checked)}
                                    className="w-4 h-4 accent-[#3b4cca]"
                                  />
                                  <span>توهّج مميز حول الودجت</span>
                                </label>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={badgeSaving}
                                  onClick={() => handleSaveBadge(u, false)}
                                  className="px-4 py-1.5 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  حفظ وتثبيت الودجت
                                </button>
                                {u.badge && (
                                  <button
                                    type="button"
                                    disabled={badgeSaving}
                                    onClick={() => handleSaveBadge(u, true)}
                                    className="px-3.5 py-1.5 rounded-lg border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
                                  >
                                    إزالة الودجت
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3.5: OWNER, STAFF DELEGATION & SIGNATURE WIDGET */}
              {activeTab === 'staff' && (
                <div className="space-y-5">
                  {!isOwner ? (
                    <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-6 text-center space-y-3">
                      <ShieldCheck className="w-7 h-7 mx-auto text-[#3b4cca] dark:text-[#818cf8]" />
                      <h3 className="text-sm font-bold">أنت مسجّل بصفة مشرف مفوّض</h3>
                      <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                        الصلاحيات المفعّلة لك حالياً من قِبل راعي الموقع:
                      </p>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {PERM_OPTIONS.map((p) => {
                          const enabled = Boolean(staffSession?.permissions?.[p.key]);
                          return (
                            <span
                              key={p.key}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                enabled
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'border-[#dde3ee] dark:border-[#1f293d] text-[#8492a6] line-through'
                              }`}
                            >
                              {p.label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Owner Signature Widget Card (First-Claim Lock + Ownership Transfer) */}
                      <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-l from-amber-500/10 via-white to-amber-500/5 dark:from-amber-500/15 dark:via-[#131926] dark:to-amber-500/10 p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Crown className="w-5 h-5 text-amber-500" />
                              <h3 className="text-sm font-bold">هوية وودجت راعي الموقع (مقفول لأول مالك)</h3>
                              <UserBadgeWidget
                                badge={{ key: 'owner', label: 'راعي فضفض', color: 'gold', glow: true }}
                              />
                            </div>
                            <p className="text-xs text-[#64748b] dark:text-[#9aa7c2] leading-relaxed">
                              {ownerUserId
                                ? ownerUserId === currentUserId
                                  ? 'حسابك الحالي مرتبط كـ المالك الوحيد والمقفول للموقع. لا يستطيع أي شخص آخر انتحال الملكية؛ يمكنك فقط نقلها يدوياً من هنا.'
                                  : 'الملكية مقفولة لحساب آخر حالياً. لمنع الانتحال لا يمكن إعادة الربط مباشرة إلا بنقل الملكية من حساب المالك الأصلي.'
                                : 'لم يتم ربط مالك بعد! اضغط على الزر لربط حسابك الحالي كأول مالك وقفل الصلاحية لك نهائياً.'}
                            </p>
                            {ownerUserId && (
                              <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300" dir="ltr">
                                Owner ID: {ownerUserId}
                                {ownerUserId === currentUserId ? ' (حسابك الحالي ✓)' : ' (مقفول)'}
                              </p>
                            )}
                          </div>
                          {!ownerUserId && (
                            <button
                              type="button"
                              disabled={claimingOwner || !currentUserId}
                              onClick={handleClaimOwner}
                              className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#111827] text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {claimingOwner ? 'جاري الربط...' : 'ربط حسابي كأول مالك'}
                            </button>
                          )}
                        </div>

                        {ownerUserId && (
                          <form
                            onSubmit={handleTransferOwner}
                            className="pt-3 border-t border-amber-300/40 flex flex-wrap items-center gap-2 text-xs"
                          >
                            <span className="font-bold text-amber-900 dark:text-amber-200">نقل الملكية لشخص آخر:</span>
                            <input
                              type="text"
                              value={transferTarget}
                              onChange={(e) => setTransferTarget(e.target.value)}
                              placeholder="اكتب #الكود أو User ID"
                              className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-white dark:bg-[#0d111a] border border-amber-300/60 font-mono text-xs"
                            />
                            <button
                              type="submit"
                              disabled={transferBusy || !transferTarget.trim()}
                              className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-600 text-[#111827] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {transferBusy ? 'جاري النقل...' : 'نقل الملكية'}
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Owner Exclusive: Global Announcement & Custom Greeting */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4 space-y-2.5">
                          <h4 className="text-sm font-bold">إعلان عالمي فوري لكل المتصلين</h4>
                          <p className="text-[11px] text-[#64748b]">
                            يظهر أعلى الموقع فوراً لكل المتواجدين برسالة ذهبية مميزة.
                          </p>
                          <input
                            type="text"
                            maxLength={160}
                            value={announcementInput}
                            onChange={(e) => setAnnouncementInput(e.target.value)}
                            placeholder="مثال: سهرة الليلة مفتوحة للجميع ❤️"
                            className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={ownerPerkBusy || !announcementInput.trim()}
                              onClick={() => handleSaveAnnouncement(false)}
                              className="h-9 px-4 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              بث الآن
                            </button>
                            <button
                              type="button"
                              disabled={ownerPerkBusy}
                              onClick={() => handleSaveAnnouncement(true)}
                              className="h-9 px-3 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] text-xs font-semibold cursor-pointer"
                            >
                              إزالة الإعلان
                            </button>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4 space-y-2.5">
                          <h4 className="text-sm font-bold">رسالتك الترحيبية عند المطابقة</h4>
                          <p className="text-[11px] text-[#64748b]">
                            تظهر تلقائياً لشريكك عندما يدخل محادثة مع راعي الموقع.
                          </p>
                          <input
                            type="text"
                            maxLength={80}
                            value={ownerTaglineInput}
                            onChange={(e) => setOwnerTaglineInput(e.target.value)}
                            placeholder="أهلاً بيك في بيتك الثاني — فضفض"
                            className="w-full h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                          />
                          <button
                            type="button"
                            disabled={ownerPerkBusy}
                            onClick={handleSaveOwnerTagline}
                            className="h-9 px-4 rounded-lg bg-amber-500 text-[#111827] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            حفظ الترحيب
                          </button>
                        </div>
                      </div>

                      {/* Owner Exclusive: Change Owner Login Password */}
                      <div className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-4 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" />
                          <h4 className="text-sm font-bold">تغيير رمز دخول الإدارة (الأونر)</h4>
                        </div>
                        {usesEnvOverride ? (
                          <p className="text-xs text-[#64748b]">
                            رمز الإدارة مضبوط من متغيرات البيئة في الخادم حالياً.
                          </p>
                        ) : (
                          <form onSubmit={handleChangeAdminPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="password"
                              value={currentPassInput}
                              onChange={(e) => setCurrentPassInput(e.target.value)}
                              placeholder="الرمز الحالي"
                              className="h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                            />
                            <input
                              type="password"
                              value={newPassInput}
                              onChange={(e) => setNewPassInput(e.target.value)}
                              placeholder="الرمز الجديد (8+ أحرف)"
                              className="h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                            />
                            <button
                              type="submit"
                              disabled={passChanging || !currentPassInput || newPassInput.trim().length < 8}
                              className="h-9 px-4 rounded-lg bg-[#3b4cca] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {passChanging ? 'جاري التغيير...' : 'حفظ الرمز الجديد'}
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Grant Admin Form */}
                      <form
                        onSubmit={handleGrantAdmin}
                        className="rounded-2xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] p-5 space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <UserPlus className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" />
                          <h4 className="text-sm font-bold">منح صلاحية مشرف بكلمة مرور وصلاحيات مخصصة</h4>
                        </div>
                        <p className="text-xs text-[#64748b] dark:text-[#9aa7c2]">
                          اختر المستخدم أو اكتب #الكود الخاص به، خصص له كلمة مرور (6 أحرف فأكثر)، وحدد الصلاحيات التي يمكنه استخدامها فقط.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          <input
                            list="grant-users-list"
                            value={grantUserId}
                            onChange={(e) => setGrantUserId(e.target.value)}
                            required
                            placeholder="اختر أو اكتب #الكود أو ID"
                            className="h-10 px-3 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs font-mono"
                          />
                          <datalist id="grant-users-list">
                            {users
                              .filter((u) => u.userId !== ownerUserId)
                              .map((u) => (
                                <option key={u.userId} value={u.shortCode}>
                                  #{u.shortCode} {u.displayName ? `(${u.displayName})` : ''} {u.staffRole === 'admin' ? '— مشرف' : ''}
                                </option>
                              ))}
                          </datalist>
                          <input
                            type="text"
                            maxLength={24}
                            value={grantLabel}
                            onChange={(e) => setGrantLabel(e.target.value)}
                            placeholder="لقب المشرف (مثال: مشرف الليل)"
                            className="h-10 px-3 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                          />
                          <input
                            type="password"
                            minLength={6}
                            required
                            value={grantPassword}
                            onChange={(e) => setGrantPassword(e.target.value)}
                            placeholder="كلمة مرور المشرف (6 أحرف+)"
                            className="h-10 px-3 rounded-xl bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-bold text-[#64748b]">صلاحيات هذا المشرف:</span>
                          <div className="flex flex-wrap gap-2">
                            {PERM_OPTIONS.map((p) => (
                              <label
                                key={p.key}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs font-semibold cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(grantPerms[p.key])}
                                  onChange={(e) =>
                                    setGrantPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                                  }
                                  className="w-3.5 h-3.5 accent-[#3b4cca]"
                                />
                                <span>{p.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={grantBusy || !grantUserId.trim() || grantPassword.trim().length < 6}
                          className="h-10 px-5 rounded-xl bg-[#3b4cca] hover:bg-[#303fa8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {grantBusy ? 'جاري التفعيل...' : 'منح صلاحية المشرف وتثبيت الودجت'}
                        </button>
                      </form>

                      {/* Delegated Admins List */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold">المشرفون المفوّضون ({delegatedStaff.length})</h4>
                          <button
                            type="button"
                            onClick={() => loadMeAndStaff(adminToken)}
                            className="p-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${loadingStaff ? 'animate-spin' : ''}`} />
                          </button>
                        </div>
                        {delegatedStaff.length === 0 ? (
                          <p className="text-xs text-[#64748b] py-6 text-center bg-white dark:bg-[#131926] rounded-xl border border-[#dde3ee] dark:border-[#1f293d]">
                            لا يوجد مشرفون مفوّضون حالياً.
                          </p>
                        ) : (
                          delegatedStaff.map((st) => {
                            const isEditing = editingStaffId === st.userId;
                            return (
                              <div
                                key={st.userId}
                                className="p-4 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] space-y-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span dir="ltr" className="font-mono font-bold text-[#3b4cca] dark:text-[#818cf8]">
                                        #{st.shortCode}
                                      </span>
                                      <UserBadgeWidget
                                        compact
                                        staffRole="admin"
                                        badge={{ key: 'admin', label: st.label || 'مشرف فضفض', color: 'indigo', glow: false }}
                                      />
                                    </div>
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {PERM_OPTIONS.filter((p) => st.permissions?.[p.key]).map((p) => (
                                        <span
                                          key={p.key}
                                          className="px-2 py-0.5 rounded bg-[#eef1ff] dark:bg-[#1a223e] text-[#3b4cca] dark:text-[#c7d2fe] text-[10px] font-bold"
                                        >
                                          {p.label}
                                        </span>
                                      ))}
                                    </div>
                                    <p className="text-[11px] text-[#64748b]">
                                      مُنح في {formatBaghdadShort(st.createdAt)}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openEditStaff(st)}
                                      className="px-3 py-1.5 rounded-lg border border-[#3b4cca]/40 text-[#3b4cca] dark:text-[#a5b4fc] text-xs font-bold cursor-pointer"
                                    >
                                      {isEditing ? 'إغلاق' : 'تعديل الصلاحيات / الرمز'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeAdmin(st.userId)}
                                      className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer"
                                    >
                                      سحب
                                    </button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <div className="pt-3 border-t border-[#dde3ee] dark:border-[#1f293d] space-y-2.5 text-xs">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <input
                                        type="text"
                                        maxLength={24}
                                        value={editStaffLabel}
                                        onChange={(e) => setEditStaffLabel(e.target.value)}
                                        placeholder="لقب المشرف"
                                        className="h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                      />
                                      <input
                                        type="password"
                                        value={editStaffPassword}
                                        onChange={(e) => setEditStaffPassword(e.target.value)}
                                        placeholder="كلمة مرور جديدة اختيارية (6+)"
                                        className="h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d]"
                                      />
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {PERM_OPTIONS.map((p) => (
                                        <label
                                          key={p.key}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] font-semibold cursor-pointer"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={Boolean(editStaffPerms[p.key])}
                                            onChange={(e) =>
                                              setEditStaffPerms((prev) => ({
                                                ...prev,
                                                [p.key]: e.target.checked,
                                              }))
                                            }
                                            className="w-3.5 h-3.5 accent-[#3b4cca]"
                                          />
                                          <span>{p.label}</span>
                                        </label>
                                      ))}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={editStaffBusy}
                                      onClick={() => handleSaveEditStaff(st.userId)}
                                      className="h-9 px-4 rounded-lg bg-[#3b4cca] text-white font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {editStaffBusy ? 'جاري الحفظ...' : 'حفظ التعديلات فوراً'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Danger Zone: Full Database Reset */}
                      <form
                        onSubmit={handleDatabaseReset}
                        className="rounded-2xl border border-red-300 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/25 p-5 space-y-3"
                      >
                        <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
                          <AlertTriangle className="w-4 h-4" />
                          <h4 className="text-sm font-bold">تصفير قاعدة البيانات بالكامل (منطقة خطرة)</h4>
                        </div>
                        <p className="text-xs text-red-800/80 dark:text-red-200/80 leading-relaxed">
                          يحذف جميع المستخدمين، الأصدقاء، الدردشات، البلاغات، الحظورات، والأكواد ويعيد ربط المالك من جديد. للتأكيد اكتب <strong className="font-mono">RESET</strong>.
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <input
                            type="text"
                            dir="ltr"
                            value={dbResetConfirm}
                            onChange={(e) => setDbResetConfirm(e.target.value)}
                            placeholder="RESET"
                            className="w-36 h-9 px-3 rounded-lg bg-white dark:bg-[#0d111a] border border-red-300 dark:border-red-800 font-mono font-bold"
                          />
                          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={dbResetKeepPass}
                              onChange={(e) => setDbResetKeepPass(e.target.checked)}
                              className="w-4 h-4 accent-red-600"
                            />
                            <span>الاحتفاظ بكلمة مرور الإدارة الحالية</span>
                          </label>
                          <button
                            type="submit"
                            disabled={dbResetBusy || dbResetConfirm.trim() !== 'RESET'}
                            className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-40"
                          >
                            {dbResetBusy ? 'جاري التصفير...' : 'تصفير قاعدة البيانات'}
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: BANS */}
              {activeTab === 'bans' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={banSearch}
                      onChange={(e) => setBanSearch(e.target.value)}
                      placeholder="ابحث عن محظور بـ #الكود..."
                      className="h-10 px-3 rounded-xl bg-white dark:bg-[#131926] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                    />
                    <div className="flex items-center gap-2">
                      {bans.length > 0 && (
                        confirmUnbanAll ? (
                          <button
                            type="button"
                            onClick={handleUnbanAll}
                            className="h-10 px-3 rounded-xl bg-[#2e7d6b] text-white text-xs font-bold cursor-pointer"
                          >
                            تأكيد فك حظر الجميع ({bans.length})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnbanAll(true)}
                            className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] text-xs font-semibold cursor-pointer"
                          >
                            فك حظر الجميع
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => loadBans(adminToken)}
                        className="h-10 px-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 ${loadingBans ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {tempBans.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        <span>الحظورات المؤقتة النشطة ({tempBans.length})</span>
                      </h4>
                      {tempBans.map((tb) => (
                        <div
                          key={tb.userId}
                          className="rounded-xl border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span dir="ltr" className="font-mono font-bold text-amber-800 dark:text-amber-200">
                                #{tb.shortCode}
                              </span>
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                · المتبقي: {formatRemainingArabic(tb.remainingSec)}
                              </span>
                              <span className="text-[#64748b]">· ينتهي: {formatBaghdadShort(tb.tempBanUntil)}</span>
                            </div>
                            <p className="text-xs text-amber-900 dark:text-amber-200">{tb.tempBanReason}</p>
                          </div>
                          <button
                            type="button"
                            disabled={userActionId === tb.userId}
                            onClick={() =>
                              handleTempBanUser(
                                { userId: tb.userId, shortCode: tb.shortCode } as AdminUserRecord,
                                0
                              )
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-[#0f8b76] text-white text-xs font-bold cursor-pointer"
                          >
                            فك الحظر المؤقت
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <h4 className="text-sm font-bold text-red-700 dark:text-red-300">
                      الحظورات الدائمة ({filteredBans.length})
                    </h4>
                    {filteredBans.length === 0 ? (
                      <p className="text-sm text-center text-[#64748b] py-8">لا يوجد مستخدمون محظورون دائماً.</p>
                    ) : (
                      filteredBans.map((b) => (
                        <div
                          key={b.userId}
                          className="rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs">
                              <ShieldAlert className="w-4 h-4 text-red-600" />
                              <span dir="ltr" className="font-mono font-bold">#{b.shortCode}</span>
                              <span className="text-[#64748b]">· {formatBaghdadShort(b.bannedAt)}</span>
                            </div>
                            <p className="text-xs text-red-700 dark:text-red-300">{b.banReason}</p>
                          </div>
                          <button
                            type="button"
                            disabled={unbanningId === b.userId}
                            onClick={() => handleUnban(b.userId)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0f8b76] text-white text-xs font-bold cursor-pointer"
                          >
                            رفع الحظر
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: EXPAT INVITES */}
              {activeTab === 'invites' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCreateInvite}
                    className="rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-3"
                  >
                    <h4 className="text-sm font-bold flex items-center gap-2">
                      <Dices className="w-4 h-4 text-[#4353e5] dark:text-[#818cf8]" />
                      <span>توليد أكواد مغتربين عشوائية أو مخصصة</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          maxLength={24}
                          value={customInviteInput}
                          onChange={(e) => setCustomInviteInput(e.target.value)}
                          placeholder="كود مخصص أو اضغط عشوائي"
                          className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-xs uppercase"
                        />
                        <button
                          type="button"
                          onClick={fillRandomCustomCode}
                          title="تعبئة كود عشوائي"
                          className="h-10 px-3 rounded-xl border border-[#4353e5]/40 bg-[#4353e5]/10 text-[#4353e5] dark:text-[#a5b4fc] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Dices className="w-3.5 h-3.5" />
                          <span>عشوائي</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="ملاحظة للكود (مثلاً: اسم الصديق)..."
                        className="h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={inviteBusy}
                        className="h-10 px-4 rounded-xl bg-[#4353e5] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{customInviteInput.trim() ? 'إنشاء الكود' : 'توليد كود عشوائي'}</span>
                      </button>
                      <span className="text-xs text-[#64748b]">أو توليد دفعة عشوائية:</span>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={6}
                        value={batchPrefix}
                        onChange={(e) => setBatchPrefix(e.target.value.toUpperCase())}
                        placeholder="FD"
                        title="بادئة الأكواد"
                        className="w-16 h-10 px-2 text-center rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-xs uppercase"
                      />
                      <select
                        value={batchCount}
                        onChange={(e) => setBatchCount(Number(e.target.value))}
                        className="h-10 px-2.5 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-bold"
                      >
                        {[3, 5, 10, 15, 20].map((n) => (
                          <option key={n} value={n}>{n} أكواد</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={inviteBusy}
                        onClick={handleCreateBatchInvites}
                        className="h-10 px-4 rounded-xl bg-[#0f8b76] hover:bg-[#0c7462] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Dices className="w-4 h-4" />
                        <span>توليد الدفعة</span>
                      </button>
                    </div>
                  </form>

                  {latestBatchCodes.length > 1 && (
                    <div className="p-4 rounded-xl border border-[#0f8b76]/35 bg-[#0f8b76]/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0f8b76] dark:text-[#2dd4bf]">
                          تم توليد {latestBatchCodes.length} أكواد عشوائية:
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(latestBatchCodes.join('\n'))}
                          className="px-3 py-1 rounded-lg bg-[#0f8b76] text-white text-xs font-bold cursor-pointer"
                        >
                          نسخ الكل
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2" dir="ltr">
                        {latestBatchCodes.map((c) => (
                          <span key={c} className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-xs font-bold">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {latestCode && latestBatchCodes.length <= 1 && (
                    <div className="p-4 rounded-xl border border-[#4353e5]/30 bg-[#4353e5]/10 flex items-center justify-between gap-3">
                      <span dir="ltr" className="font-mono font-bold text-base tracking-wider">
                        {latestCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(latestCode)}
                        className="px-3 py-1.5 rounded-lg bg-[#4353e5] text-white text-xs font-bold cursor-pointer"
                      >
                        {copiedValue === latestCode ? 'تم النسخ' : 'نسخ'}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold">الأكواد المتاحة ({activeInvites.length})</h4>
                      <button
                        type="button"
                        onClick={() => loadInvites(adminToken)}
                        className="p-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 ${loadingInvites ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    {activeInvites.map((inv) => {
                      const isEditing = editingInviteCode === inv.code;
                      return (
                        <div
                          key={inv.code}
                          className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] space-y-2 text-xs"
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleUpdateInvite(inv.code);
                              }}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={24}
                                value={editingInviteNewCode}
                                onChange={(e) => setEditingInviteNewCode(e.target.value)}
                                className="flex-1 min-w-[130px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] font-mono text-xs uppercase"
                              />
                              <input
                                type="text"
                                maxLength={60}
                                value={editingInviteNote}
                                onChange={(e) => setEditingInviteNote(e.target.value)}
                                placeholder="ملاحظة..."
                                className="flex-1 min-w-[130px] h-9 px-3 rounded-lg bg-[#f4f6fa] dark:bg-[#0d111a] border border-[#dde3ee] dark:border-[#1f293d] text-xs"
                              />
                              <button
                                type="submit"
                                disabled={inviteBusy || !editingInviteNewCode.trim()}
                                className="h-9 px-3 rounded-lg bg-[#3b4cca] text-white font-bold cursor-pointer disabled:opacity-50"
                              >
                                حفظ
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingInviteCode(null)}
                                className="h-9 px-3 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] font-semibold cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <span dir="ltr" className="font-mono font-bold">{inv.code}</span>
                                {inv.note && <span className="text-[#64748b] mr-2">· {inv.note}</span>}
                              </div>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  title="تعديل الكود"
                                  onClick={() => {
                                    setEditingInviteCode(inv.code);
                                    setEditingInviteNewCode(inv.code);
                                    setEditingInviteNote(inv.note || '');
                                  }}
                                  className="cursor-pointer text-[#64748b] hover:text-[#3b4cca]"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(inv.code)}
                                  className="cursor-pointer text-[#3b4cca]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteInvite(inv.code)}
                                  className="cursor-pointer text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {usedInvites.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-[#dde3ee] dark:border-[#1f293d]">
                      <h4 className="text-sm font-bold">الأكواد المستخدمة ({usedInvites.length})</h4>
                      {usedInvites.map((inv) => (
                        <div
                          key={inv.code}
                          className="p-3 rounded-xl border border-[#dde3ee] dark:border-[#1f293d] bg-white/60 dark:bg-[#131926]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748b]"
                        >
                          <span dir="ltr" className="font-mono font-semibold">{inv.code}</span>
                          <span>{inv.note || '—'}</span>
                          <span dir="ltr" className="font-mono">{inv.usedIpMasked}</span>
                          <span>{formatBaghdadShort(inv.usedAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Custom Ban Duration & Reason Modal */}
      {banDialogUser && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitBanComposer}
            className="w-full max-w-lg rounded-2xl border border-[#dde3ee] dark:border-[#1e2a42] bg-white dark:bg-[#111829] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2 text-red-700 dark:text-red-300">
                <Ban className="w-4 h-4" />
                <span>حظر المستخدم #{banDialogUser.shortCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setBanDialogUser(null)}
                className="p-1.5 rounded-lg hover:bg-[#f5f7fc] dark:hover:bg-[#0a0f1d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold block">مدة الحظر (اختر جاهز أو حدد الوقت الذي تريده):</span>
              <div className="flex flex-wrap gap-1.5">
                {BAN_DURATION_PRESETS.map((preset) => {
                  const active =
                    preset.minutes === 'permanent'
                      ? banMode === 'permanent'
                      : banMode === 'temp' &&
                        ((preset.minutes < 60 && banCustomUnit === 'minutes' && banCustomVal === preset.minutes) ||
                          (preset.minutes >= 60 && preset.minutes < 1440 && banCustomUnit === 'hours' && banCustomVal === preset.minutes / 60) ||
                          (preset.minutes >= 1440 && banCustomUnit === 'days' && banCustomVal === preset.minutes / 1440));
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        if (preset.minutes === 'permanent') {
                          setBanMode('permanent');
                        } else {
                          setBanMode('temp');
                          if (preset.minutes >= 1440) {
                            setBanCustomUnit('days');
                            setBanCustomVal(preset.minutes / 1440);
                          } else if (preset.minutes >= 60) {
                            setBanCustomUnit('hours');
                            setBanCustomVal(preset.minutes / 60);
                          } else {
                            setBanCustomUnit('minutes');
                            setBanCustomVal(preset.minutes);
                          }
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        active
                          ? preset.minutes === 'permanent'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-[#4353e5] text-white border-[#4353e5]'
                          : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {banMode === 'temp' && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={banCustomVal}
                    onChange={(e) => setBanCustomVal(Math.max(1, Number(e.target.value) || 1))}
                    className="w-24 h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] font-mono text-xs font-bold"
                  />
                  <select
                    value={banCustomUnit}
                    onChange={(e) => setBanCustomUnit(e.target.value as 'minutes' | 'hours' | 'days')}
                    className="h-9 px-3 rounded-lg bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-bold"
                  >
                    <option value="minutes">دقيقة</option>
                    <option value="hours">ساعة</option>
                    <option value="days">يوم</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold block">سبب الحظر (اختر سبباً ثابتاً أو اكتب سبباً مخصصاً):</span>
              <div className="flex flex-wrap gap-1.5">
                {BAN_REASON_PRESETS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setBanReasonText(r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      banReasonText === r
                        ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : 'border-[#dde3ee] dark:border-[#1e2a42] bg-[#f5f7fc] dark:bg-[#0a0f1d]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={200}
                value={banReasonText}
                onChange={(e) => setBanReasonText(e.target.value)}
                placeholder="اكتب سبب الحظر بالتفصيل..."
                className="w-full h-10 px-3 rounded-xl bg-[#f5f7fc] dark:bg-[#0a0f1d] border border-[#dde3ee] dark:border-[#1e2a42] text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBanDialogUser(null)}
                className="h-10 px-4 rounded-xl border border-[#dde3ee] dark:border-[#1e2a42] text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={banSubmitting}
                className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {banSubmitting
                  ? 'جاري التنفيذ...'
                  : banMode === 'permanent'
                  ? 'تأكيد الحظر الدائم'
                  : 'تأكيد الحظر المؤقت'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
