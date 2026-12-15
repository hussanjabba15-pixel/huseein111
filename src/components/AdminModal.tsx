import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Flag,
  KeyRound,
  Lock,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminUserRecord, ReportRecord } from '../types';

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

function normalizeSearchCode(val: string): string {
  return val
    .replace(/[٠-٩]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1632 + 48))
    .replace(/[۰-۹]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1776 + 48))
    .replace(/[#\s]/g, '')
    .trim()
    .toLowerCase();
}

function formatBaghdadFull(ts?: number | null): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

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

function reportStatusLabel(status: ReportRecord['status']): {
  text: string;
  cls: string;
} {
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
        text: 'تم رفض البلاغ',
        cls: 'text-[#526562] dark:text-[#94aba7] bg-[#f6f8f7] dark:bg-[#0b1214] border-[#dfe6e3] dark:border-[#223238]',
      };
  }
}

export default function AdminModal({ onClose }: { onClose: () => void }) {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [usesEnvOverride, setUsesEnvOverride] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'reports' | 'users' | 'bans' | 'invites'>('reports');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Invites state
  const [activeInvites, setActiveInvites] = useState<ActiveInvite[]>([]);
  const [usedInvites, setUsedInvites] = useState<UsedInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [latestCode, setLatestCode] = useState<string | null>(null);
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Bans state
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [loadingBans, setLoadingBans] = useState(false);
  const [banSearch, setBanSearch] = useState('');
  const [unbanningId, setUnbanningId] = useState<string | null>(null);
  const [confirmUnbanAll, setConfirmUnbanAll] = useState(false);
  const [unbanningAll, setUnbanningAll] = useState(false);
  const [banSuccess, setBanSuccess] = useState<string | null>(null);
  const [banError, setBanError] = useState<string | null>(null);

  // Users & IDs state
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'banned'>('all');
  const [userActionId, setUserActionId] = useState<string | null>(null);
  const [userFeedback, setUserFeedback] = useState<string | null>(null);

  // Reports state
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [loadingReports, setLoadingReports] = useState(false);
  const [reportFilter, setReportFilter] = useState<'pending' | 'resolved' | 'all'>('pending');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [reviewingReportId, setReviewingReportId] = useState<string | null>(null);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/status', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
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
    setAuthError('انتهت جلسة الدخول. يرجى إدخال كلمة المرور مجدداً.');
  }, []);

  const loadInvites = useCallback(
    async (token: string) => {
      setLoadingInvites(true);
      setInviteError(null);
      try {
        const res = await fetch('/api/admin/invites', {
          cache: 'no-store',
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setInviteError(data.message || 'تعذر تحميل قائمة الأكواد.');
          return;
        }
        setActiveInvites(data.active || []);
        setUsedInvites(data.used || []);
      } catch {
        setInviteError('حدث خطأ أثناء الاتصال بالخادم.');
      } finally {
        setLoadingInvites(false);
      }
    },
    [handleUnauthorized]
  );

  const loadBans = useCallback(
    async (token: string) => {
      setLoadingBans(true);
      setBanError(null);
      try {
        const res = await fetch('/api/admin/bans', {
          cache: 'no-store',
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setBanError(data.message || 'تعذر تحميل قائمة المحظورين.');
          return;
        }
        setBans(data.bans || []);
      } catch {
        setBanError('حدث خطأ أثناء تحميل قائمة المحظورين.');
      } finally {
        setLoadingBans(false);
      }
    },
    [handleUnauthorized]
  );

  const loadUsers = useCallback(
    async (token: string) => {
      setLoadingUsers(true);
      try {
        const res = await fetch('/api/admin/users', {
          cache: 'no-store',
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (res.ok && data.ok) {
          setUsers(data.users || []);
        }
      } catch {}
      finally {
        setLoadingUsers(false);
      }
    },
    [handleUnauthorized]
  );

  const loadReports = useCallback(
    async (token: string) => {
      setLoadingReports(true);
      try {
        const res = await fetch('/api/admin/reports', {
          cache: 'no-store',
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return handleUnauthorized();
        const data = await res.json();
        if (res.ok && data.ok) {
          setReports(data.reports || []);
          setPendingReportsCount(typeof data.pendingCount === 'number' ? data.pendingCount : 0);
        }
      } catch {}
      finally {
        setLoadingReports(false);
      }
    },
    [handleUnauthorized]
  );

  const loadAllAdminData = useCallback(
    (token: string) => {
      loadReports(token);
      loadUsers(token);
      loadBans(token);
      loadInvites(token);
    },
    [loadBans, loadInvites, loadReports, loadUsers]
  );

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    if (password.trim().length < 8) {
      setAuthError('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.message || 'تعذر حفظ كلمة المرور.');
        return;
      }
      setConfigured(true);
      setPassword('');
      setConfirmPassword('');
      setAdminToken(data.token);
      loadAllAdminData(data.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || authSubmitting) return;
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.message || 'كلمة المرور غير صحيحة.');
        return;
      }
      setPassword('');
      setAdminToken(data.token);
      loadAllAdminData(data.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || generatingInvite) return;
    setGeneratingInvite(true);
    setInviteError(null);
    try {
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (!res.ok || !data.ok || !data.invite) {
        setInviteError(data.message || 'تعذر توليد كود جديد.');
        return;
      }
      setLatestCode(data.invite.code);
      setNoteInput('');
      setActiveInvites((prev) => [data.invite, ...prev]);
    } catch {
      setInviteError('تعذر الاتصال بالخادم لتوليد الكود.');
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleDeleteInvite = async (code: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/invites/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        setActiveInvites((prev) => prev.filter((item) => item.code !== code));
        if (latestCode === code) setLatestCode(null);
      }
    } catch {}
  };

  const handleUnban = async (userId: string, shortCode: string) => {
    if (!adminToken || unbanningId || unbanningAll) return;
    setUnbanningId(userId);
    setUserActionId(userId);
    setBanError(null);
    setBanSuccess(null);
    setUserFeedback(null);
    try {
      const res = await fetch(`/api/admin/bans/${encodeURIComponent(userId)}/unban`, {
        method: 'POST',
        headers: { Accept: 'application/json', Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanError(data.message || 'تعذر رفع الحظر عن المستخدم.');
        return;
      }
      setBans((prev) => prev.filter((b) => b.userId !== userId));
      setUsers((prev) =>
        prev.map((u) =>
          u.userId === userId
            ? { ...u, banned: false, banReason: null, reportsCount: 0, profanityStrikes: 0, reputation: 100 }
            : u
        )
      );
      const msg = `تم رفع الحظر عن #${shortCode} وتصفير المخالفات.`;
      setBanSuccess(msg);
      setUserFeedback(msg);
    } catch {
      setBanError('حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setUnbanningId(null);
      setUserActionId(null);
    }
  };

  const handleBanUser = async (user: AdminUserRecord) => {
    if (!adminToken || userActionId) return;
    setUserActionId(user.userId);
    setUserFeedback(null);
    try {
      const res = await fetch(`/api/admin/bans/${encodeURIComponent(user.userId)}/ban`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reason: 'حظر إداري مباشر من لوحة التحكم' }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (res.ok && data.ok) {
        setUsers((prev) =>
          prev.map((u) =>
            u.userId === user.userId
              ? { ...u, banned: true, banReason: 'حظر إداري مباشر من لوحة التحكم' }
              : u
          )
        );
        loadBans(adminToken);
        setUserFeedback(`تم حظر المستخدم #${user.shortCode} وفصل جلساته النشطة.`);
      }
    } catch {}
    finally {
      setUserActionId(null);
    }
  };

  const handleUnbanAll = async () => {
    if (!adminToken || unbanningAll || bans.length === 0) return;
    setUnbanningAll(true);
    setBanError(null);
    setBanSuccess(null);
    try {
      const res = await fetch('/api/admin/bans/unban-all', {
        method: 'POST',
        headers: { Accept: 'application/json', Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanError(data.message || 'تعذر رفع الحظر عن الجميع.');
        return;
      }
      const count = typeof data.count === 'number' ? data.count : bans.length;
      setBans([]);
      setUsers((prev) =>
        prev.map((u) => ({
          ...u,
          banned: false,
          banReason: null,
          reportsCount: 0,
          profanityStrikes: 0,
          reputation: 100,
        }))
      );
      setConfirmUnbanAll(false);
      setBanSuccess(`تم رفع الحظر عن الجميع (${count}) وإعادة السمعة للوضع الطبيعي.`);
    } catch {
      setBanError('حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setUnbanningAll(false);
    }
  };

  const handleReviewReport = async (
    reportId: string,
    action: 'ban' | 'warn' | 'dismiss'
  ) => {
    if (!adminToken || reviewingReportId) return;
    setReviewingReportId(reportId);
    setReportFeedback(null);
    try {
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action,
          adminNote: (reportNotes[reportId] || '').trim(),
        }),
      });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (res.ok && data.ok && data.report) {
        setReports((prev) => {
          const updated = prev.map((r) => (r.id === reportId ? data.report : r));
          setPendingReportsCount(updated.filter((r) => r.status === 'pending').length);
          return updated;
        });
        loadUsers(adminToken);
        loadBans(adminToken);
        setReportFeedback(
          action === 'ban'
            ? 'تم قبول البلاغ وحظر المستخدم فوراً.'
            : action === 'warn'
              ? 'تم تسجيل إنذار وخصم نقاط سمعة للمستخدم.'
              : 'تم إغلاق البلاغ كرفض دون عقوبة.'
        );
      }
    } catch {}
    finally {
      setReviewingReportId(null);
    }
  };

  const handleCopy = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedValue(val);
      window.setTimeout(() => {
        setCopiedValue((prev) => (prev === val ? null : prev));
      }, 1800);
    } catch {}
  };

  const filteredBans = useMemo(() => {
    const clean = normalizeSearchCode(banSearch);
    return clean
      ? bans.filter(
          (b) =>
            b.shortCode.toLowerCase().includes(clean) ||
            b.userId.toLowerCase().includes(clean)
        )
      : bans;
  }, [banSearch, bans]);

  const filteredUsers = useMemo(() => {
    const clean = normalizeSearchCode(userSearch);
    return users.filter((u) => {
      if (userFilter === 'online' && !u.online) return false;
      if (userFilter === 'banned' && !u.banned) return false;
      if (!clean) return true;
      return (
        u.shortCode.toLowerCase().includes(clean) ||
        u.userId.toLowerCase().includes(clean)
      );
    });
  }, [userFilter, userSearch, users]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (reportFilter === 'pending') return r.status === 'pending';
      if (reportFilter === 'resolved') return r.status !== 'pending';
      return true;
    });
  }, [reportFilter, reports]);

  const onlineUsersTotal = useMemo(() => users.filter((u) => u.online).length, [users]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="لوحة الإدارة — سمَر"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 font-bold text-base">
            <KeyRound className="w-4 h-4 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
            <span>لوحة الإدارة — سمَر</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] hover:bg-[#f6f8f7] dark:hover:bg-[#19262b] cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {adminToken && !checkingStatus && (
          <div className="px-5 py-2.5 border-b border-[#dfe6e3] dark:border-[#223238] bg-white/70 dark:bg-[#121c20]/70 flex items-center gap-2 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('reports');
                setReportFeedback(null);
                if (adminToken) loadReports(adminToken);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'reports'
                  ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                  : 'bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7] border border-[#dfe6e3] dark:border-[#223238] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>مراجعة البلاغات</span>
              <span className="font-mono tabular-nums opacity-85">({pendingReportsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                setUserFeedback(null);
                if (adminToken) loadUsers(adminToken);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'users'
                  ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                  : 'bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7] border border-[#dfe6e3] dark:border-[#223238] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>المستخدمون والمعرّفات</span>
              <span className="font-mono tabular-nums opacity-85">({users.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('bans');
                setBanSuccess(null);
                setBanError(null);
                if (adminToken) loadBans(adminToken);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'bans'
                  ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                  : 'bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7] border border-[#dfe6e3] dark:border-[#223238] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>المحظورون</span>
              <span className="font-mono tabular-nums opacity-85">({bans.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('invites')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'invites'
                  ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                  : 'bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7] border border-[#dfe6e3] dark:border-[#223238] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>أكواد المغتربين</span>
              <span className="font-mono tabular-nums opacity-85">({activeInvites.length})</span>
            </button>
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-5">
          {checkingStatus ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-6 h-6 mx-auto rounded-full border-2 border-[#dfe6e3] dark:border-[#223238] border-t-[#0d746b] dark:border-t-[#2dd4bf] animate-spin" />
              <p className="text-xs text-[#526562] dark:text-[#94aba7]">جاري التحقق من حالة اللوحة...</p>
            </div>
          ) : adminToken ? (
            activeTab === 'reports' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238]">
                    <button
                      type="button"
                      onClick={() => setReportFilter('pending')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        reportFilter === 'pending'
                          ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                          : 'text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
                      }`}
                    >
                      قيد المراجعة ({pendingReportsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportFilter('resolved')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        reportFilter === 'resolved'
                          ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                          : 'text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
                      }`}
                    >
                      تمت مراجعتها ({reports.length - pendingReportsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        reportFilter === 'all'
                          ? 'bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                          : 'text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2]'
                      }`}
                    >
                      الكل ({reports.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => adminToken && loadReports(adminToken)}
                    disabled={loadingReports}
                    className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingReports ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>تحديث</span>
                  </button>
                </div>

                {reportFeedback && (
                  <div className="rounded-xl border border-[#0d746b]/30 dark:border-[#2dd4bf]/30 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                    <span>{reportFeedback}</span>
                    <button
                      type="button"
                      onClick={() => setReportFeedback(null)}
                      className="p-0.5 cursor-pointer"
                      aria-label="إغلاق"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {loadingReports && reports.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#526562] dark:text-[#94aba7]">
                    جاري تحميل البلاغات...
                  </div>
                ) : filteredReports.length === 0 ? (
                  <div className="py-10 text-center space-y-2 rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]">
                    <ShieldCheck className="w-6 h-6 mx-auto text-[#0d746b] dark:text-[#2dd4bf]" />
                    <p className="text-xs font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
                      {reportFilter === 'pending'
                        ? 'لا توجد بلاغات قيد المراجعة حالياً.'
                        : 'لا توجد بلاغات مسجلة في هذا التصنيف.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredReports.map((rep) => {
                      const badge = reportStatusLabel(rep.status);
                      const isTranscriptOpen = Boolean(expandedTranscripts[rep.id]);
                      return (
                        <div
                          key={rep.id}
                          className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${badge.cls}`}
                              >
                                {badge.text}
                              </span>
                              <span className="text-xs font-bold text-red-700 dark:text-red-300">
                                {rep.reason}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#526562] dark:text-[#94aba7] tabular-nums">
                              {formatBaghdadFull(rep.createdAt)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs rounded-xl bg-[#f6f8f7] dark:bg-[#0b1214] border border-[#dfe6e3] dark:border-[#223238] p-3">
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">
                                المُبلَّغ عنه ({rep.reportedGender === 'boy' ? 'ولد' : rep.reportedGender === 'girl' ? 'بنية' : 'غير محدد'}):
                              </p>
                              <div className="flex items-center gap-2">
                                <span dir="ltr" className="font-mono font-bold text-red-700 dark:text-red-300">
                                  #{rep.reportedShortCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(rep.reportedUserId)}
                                  className="font-mono text-[10px] text-[#526562] dark:text-[#94aba7] truncate hover:text-[#0d746b] dark:hover:text-[#2dd4bf] cursor-pointer"
                                  dir="ltr"
                                  title="نسخ المعرّف الكامل"
                                >
                                  {copiedValue === rep.reportedUserId ? 'تم النسخ ✓' : rep.reportedUserId}
                                </button>
                              </div>
                            </div>

                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">
                                المُبلِّغ:
                              </p>
                              <div className="flex items-center gap-2">
                                <span dir="ltr" className="font-mono font-bold text-[#0d746b] dark:text-[#2dd4bf]">
                                  #{rep.reporterShortCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(rep.reporterUserId)}
                                  className="font-mono text-[10px] text-[#526562] dark:text-[#94aba7] truncate hover:text-[#0d746b] dark:hover:text-[#2dd4bf] cursor-pointer"
                                  dir="ltr"
                                  title="نسخ المعرّف الكامل"
                                >
                                  {copiedValue === rep.reporterUserId ? 'تم النسخ ✓' : rep.reporterUserId}
                                </button>
                              </div>
                            </div>
                          </div>

                          {rep.details && (
                            <p className="text-xs text-[#3d4f4c] dark:text-[#c7d7d4] leading-relaxed">
                              <strong className="text-[#0f1f1d] dark:text-[#eef4f2]">تفاصيل المُبلِّغ:</strong>{' '}
                              {rep.details}
                            </p>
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
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d746b] dark:text-[#2dd4bf] hover:underline cursor-pointer"
                            >
                              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {isTranscriptOpen
                                  ? `إخفاء سجل المحادثة (${rep.transcript.length})`
                                  : `عرض سجل المحادثة المرفق (${rep.transcript.length} رسالة)`}
                              </span>
                            </button>

                            {isTranscriptOpen && (
                              <div className="mt-2 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] p-3 max-h-48 overflow-y-auto space-y-1.5 text-xs">
                                {rep.transcript.length === 0 ? (
                                  <p className="text-[#526562] dark:text-[#94aba7] text-center py-2">
                                    لم يتم إرسال رسائل نصية قبل تقديم البلاغ.
                                  </p>
                                ) : (
                                  rep.transcript.map((entry, idx) => {
                                    const isReported = entry.senderUserId === rep.reportedUserId;
                                    return (
                                      <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2">
                                        <span
                                          dir="ltr"
                                          className={`font-mono font-bold shrink-0 ${
                                            isReported
                                              ? 'text-red-700 dark:text-red-300'
                                              : 'text-[#0d746b] dark:text-[#2dd4bf]'
                                          }`}
                                        >
                                          #{entry.senderShortCode}:
                                        </span>
                                        <span className="text-[#0f1f1d] dark:text-[#eef4f2] break-words flex-1">
                                          {entry.text}
                                        </span>
                                        <span className="text-[10px] font-mono text-[#526562] dark:text-[#94aba7] shrink-0">
                                          {formatBaghdadShort(entry.timestamp)}
                                        </span>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>

                          {rep.status === 'pending' ? (
                            <div className="pt-2 border-t border-[#dfe6e3] dark:border-[#223238] space-y-2.5">
                              <input
                                type="text"
                                value={reportNotes[rep.id] || ''}
                                onChange={(e) =>
                                  setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                                }
                                placeholder="ملاحظة أو سبب القرار (اختياري)..."
                                maxLength={200}
                                className="w-full h-9 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] px-3 text-xs text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={reviewingReportId === rep.id}
                                  onClick={() => handleReviewReport(rep.id, 'ban')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>حظر المستخدم</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingReportId === rep.id}
                                  onClick={() => handleReviewReport(rep.id, 'warn')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer disabled:opacity-50"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>توجيه إنذار</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingReportId === rep.id}
                                  onClick={() => handleReviewReport(rep.id, 'dismiss')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#526562] dark:text-[#94aba7] text-xs font-semibold hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] cursor-pointer disabled:opacity-50"
                                >
                                  <span>رفض البلاغ</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="pt-2 border-t border-[#dfe6e3] dark:border-[#223238] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526562] dark:text-[#94aba7]">
                              <span>تمت المراجعة: {formatBaghdadFull(rep.reviewedAt)}</span>
                              {rep.adminNote && <span>الملاحظة: {rep.adminNote}</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeTab === 'users' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-3">
                    <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">إجمالي المستخدمين</p>
                    <p className="text-lg font-mono font-bold text-[#0f1f1d] dark:text-[#eef4f2] tabular-nums">
                      {users.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-3">
                    <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">متصلون الآن</p>
                    <p className="text-lg font-mono font-bold text-[#0d746b] dark:text-[#2dd4bf] tabular-nums">
                      {onlineUsersTotal}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-3">
                    <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">محظورون</p>
                    <p className="text-lg font-mono font-bold text-red-700 dark:text-red-300 tabular-nums">
                      {bans.length}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-4 h-4 text-[#526562] dark:text-[#94aba7] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="ابحث بالرقم #4821 أو المعرّف u_..."
                      className="w-full h-10 bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] rounded-xl pr-9 pl-8 text-sm text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                    />
                    {userSearch && (
                      <button
                        type="button"
                        onClick={() => setUserSearch('')}
                        className="p-1 text-[#526562] absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="مسح البحث"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(['all', 'online', 'banned'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setUserFilter(f)}
                        className={`h-10 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          userFilter === f
                            ? 'border-[#0d746b] dark:border-[#2dd4bf] bg-[#0d746b] dark:bg-[#14b8a6] text-white dark:text-[#071615]'
                            : 'border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-[#526562] dark:text-[#94aba7]'
                        }`}
                      >
                        {f === 'all' ? 'الكل' : f === 'online' ? 'متصل' : 'محظور'}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => adminToken && loadUsers(adminToken)}
                      disabled={loadingUsers}
                      className="h-10 px-3 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-bold cursor-pointer disabled:opacity-50"
                      title="تحديث"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {userFeedback && (
                  <div className="rounded-xl border border-[#0d746b]/30 dark:border-[#2dd4bf]/30 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                    <span>{userFeedback}</span>
                    <button
                      type="button"
                      onClick={() => setUserFeedback(null)}
                      className="p-0.5 cursor-pointer"
                      aria-label="إغلاق"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {loadingUsers && users.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#526562] dark:text-[#94aba7]">
                    جاري تحميل قائمة المستخدمين...
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="py-10 text-center rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs text-[#526562] dark:text-[#94aba7]">
                    لا يوجد مستخدمون مطابقون للبحث.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredUsers.map((u) => (
                      <div
                        key={u.userId}
                        className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleCopy(`#${u.shortCode}`)}
                              dir="ltr"
                              className="font-mono font-bold text-base text-[#0d746b] dark:text-[#2dd4bf] hover:underline tabular-nums cursor-pointer"
                              title="نسخ المعرّف القصير"
                            >
                              #{u.shortCode}
                            </button>
                            <span className="text-xs font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
                              {u.gender === 'boy' ? '👦 ولد' : u.gender === 'girl' ? '👧 بنية' : 'غير محدد'}
                            </span>
                            <span aria-hidden="true" className="text-[#8aa09c]">
                              ·
                            </span>
                            <span
                              className={`text-xs font-bold ${
                                u.online
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[#526562] dark:text-[#94aba7]'
                              }`}
                            >
                              {u.online ? 'متصل الآن' : 'غير متصل'}
                            </span>
                            {u.banned && (
                              <span className="px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-[11px] font-bold text-red-700 dark:text-red-300">
                                محظور
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleCopy(u.userId)}
                              dir="ltr"
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#526562] dark:text-[#94aba7] hover:text-[#0d746b] dark:hover:text-[#2dd4bf] cursor-pointer"
                              title="نسخ المعرّف الكامل"
                            >
                              <span>{u.userId}</span>
                              {copiedValue === u.userId ? (
                                <Check className="w-3 h-3 text-[#0d746b] dark:text-[#2dd4bf]" />
                              ) : (
                                <Copy className="w-3 h-3 opacity-60" />
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#526562] dark:text-[#94aba7] tabular-nums">
                            <span>السمعة: {u.reputation}</span>
                            <span aria-hidden="true">·</span>
                            <span>البلاغات: {u.reportsCount}</span>
                            <span aria-hidden="true">·</span>
                            <span>المخالفات: {u.profanityStrikes}</span>
                            <span aria-hidden="true">·</span>
                            <span>الأصدقاء: {u.friendsCount}</span>
                            <span aria-hidden="true">·</span>
                            <span>آخر ظهور: {formatBaghdadShort(u.lastSeen)}</span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {u.banned ? (
                            <button
                              type="button"
                              onClick={() => handleUnban(u.userId, u.shortCode)}
                              disabled={userActionId === u.userId}
                              className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>{userActionId === u.userId ? 'جاري...' : 'رفع الحظر'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBanUser(u)}
                              disabled={userActionId === u.userId}
                              className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-600 hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>{userActionId === u.userId ? 'جاري...' : 'حظر'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : activeTab === 'bans' ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-4 h-4 text-[#526562] dark:text-[#94aba7] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={banSearch}
                      onChange={(e) => setBanSearch(e.target.value)}
                      placeholder="ابحث برقم المعرّف (مثلاً 4821 أو u_...)"
                      maxLength={64}
                      className="w-full h-10 bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] rounded-xl pr-9 pl-8 text-sm text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                    />
                    {banSearch && (
                      <button
                        type="button"
                        onClick={() => setBanSearch('')}
                        className="p-1 text-[#526562] dark:text-[#94aba7] absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="مسح البحث"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => adminToken && loadBans(adminToken)}
                      disabled={loadingBans}
                      className="h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingBans ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>تحديث</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmUnbanAll(true)}
                      disabled={bans.length === 0 || unbanningAll || confirmUnbanAll}
                      className="h-10 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>رفع الحظر عن الجميع</span>
                    </button>
                  </div>
                </div>

                {confirmUnbanAll && bans.length > 0 && (
                  <div
                    role="alertdialog"
                    aria-label="تأكيد رفع الحظر عن الجميع"
                    className="rounded-2xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-4 space-y-3"
                  >
                    <p className="text-xs sm:text-sm font-bold text-red-700 dark:text-red-300">
                      هل أنت متأكد من رفع الحظر عن جميع المحظورين ({bans.length})؟
                    </p>
                    <p className="text-xs text-[#526562] dark:text-[#c7d7d4] leading-relaxed">
                      سيتم إلغاء حظر جميع الحسابات الحالية وتصفير البلاغات السابقة وإعادة نقاط السمعة
                      لكل مستخدم إلى 100 نقطة.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUnbanAll}
                        disabled={unbanningAll}
                        className="px-4 py-2 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {unbanningAll ? 'جاري التنفيذ...' : 'نعم، رفع الحظر عن الجميع'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmUnbanAll(false)}
                        disabled={unbanningAll}
                        className="px-3.5 py-2 rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-semibold text-[#526562] dark:text-[#94aba7] whitespace-nowrap cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}

                {banSuccess && (
                  <div className="rounded-xl border border-[#0d746b]/30 dark:border-[#2dd4bf]/30 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                    <span>{banSuccess}</span>
                    <button
                      type="button"
                      onClick={() => setBanSuccess(null)}
                      className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                      aria-label="إغلاق الرسالة"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {banError && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                    {banError}
                  </p>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#526562] dark:text-[#94aba7]">
                    <span>
                      المحظورون حالياً ({filteredBans.length}
                      {banSearch.trim() ? ` من ${bans.length}` : ''})
                    </span>
                    <span>التوقيت: بغداد</span>
                  </div>

                  {loadingBans && bans.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#526562] dark:text-[#94aba7]">
                      جاري تحميل قائمة المحظورين...
                    </div>
                  ) : bans.length === 0 ? (
                    <div className="py-8 text-center space-y-2 rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]">
                      <ShieldCheck
                        className="w-6 h-6 mx-auto text-[#0d746b] dark:text-[#2dd4bf]"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
                        لا يوجد مستخدمون محظورون حالياً.
                      </p>
                    </div>
                  ) : filteredBans.length === 0 ? (
                    <div className="py-7 text-center space-y-2.5 rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]">
                      <p className="text-xs text-[#526562] dark:text-[#94aba7]">
                        لا توجد نتائج مطابقة لـ «{banSearch}».
                      </p>
                      <button
                        type="button"
                        onClick={() => setBanSearch('')}
                        className="px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-xs font-semibold text-[#0f1f1d] dark:text-[#eef4f2] cursor-pointer"
                      >
                        عرض جميع المحظورين
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredBans.map((ban) => (
                        <div
                          key={ban.userId}
                          className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span
                                dir="ltr"
                                className="font-mono font-bold text-base text-[#0d746b] dark:text-[#2dd4bf] tabular-nums"
                              >
                                #{ban.shortCode}
                              </span>
                              <span aria-hidden="true" className="text-[#8aa09c]">
                                ·
                              </span>
                              <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                                {ban.banReason}
                              </span>
                            </div>
                            <p className="font-mono text-[11px] text-[#526562] dark:text-[#94aba7]" dir="ltr">
                              {ban.userId}
                            </p>
                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#526562] dark:text-[#94aba7] tabular-nums">
                              <span>توقيت الحظر: {formatBaghdadFull(ban.bannedAt)}</span>
                              {ban.reportsCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>البلاغات: {ban.reportsCount}</span>
                                </>
                              )}
                              {ban.profanityStrikes > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>المخالفات: {ban.profanityStrikes}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleUnban(ban.userId, ban.shortCode)}
                            disabled={unbanningId === ban.userId || unbanningAll}
                            className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{unbanningId === ban.userId ? 'جاري الرفع...' : 'رفع الحظر'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleGenerateInvite}
                  className="rounded-2xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="ملاحظة اختيارية (مثلاً: صديقي في ألمانيا)"
                      maxLength={60}
                      className="flex-1 min-w-0 h-10 bg-[#f6f8f7] dark:bg-[#0b1214] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3 text-base sm:text-sm text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                    />
                    <button
                      type="submit"
                      disabled={generatingInvite}
                      className="h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>{generatingInvite ? 'جاري التوليد...' : 'توليد كود جديد'}</span>
                    </button>
                  </div>

                  {latestCode && (
                    <div className="rounded-xl border border-[#0d746b]/30 dark:border-[#2dd4bf]/30 bg-emerald-50/70 dark:bg-[#0d2220] px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#0d746b] dark:text-[#2dd4bf]">
                          الكود الجديد جاهز:
                        </p>
                        <p
                          className="text-base font-mono font-bold tracking-wider text-[#0f1f1d] dark:text-[#eef4f2]"
                          dir="ltr"
                        >
                          {latestCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(latestCode)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] transition-colors shrink-0 cursor-pointer"
                      >
                        {copiedValue === latestCode ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                            <span>تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {inviteError && (
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      {inviteError}
                    </p>
                  )}
                </form>

                <div className="flex items-center justify-between text-xs text-[#526562] dark:text-[#94aba7]">
                  <span>محفوظة في قاعدة بيانات الخادم المشتركة</span>
                  <button
                    type="button"
                    onClick={() => adminToken && loadInvites(adminToken)}
                    disabled={loadingInvites}
                    className="inline-flex items-center gap-1 font-semibold text-[#0d746b] dark:text-[#2dd4bf] hover:underline cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingInvites ? 'animate-spin' : ''}`} />
                    <span>تحديث</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                    الأكواد الفعالة ({activeInvites.length})
                  </h3>
                  {activeInvites.length === 0 ? (
                    <p className="text-xs text-[#526562] dark:text-[#94aba7] py-3 text-center rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20]">
                      لا توجد أكواد فعالة حالياً.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activeInvites.map((inv) => (
                        <div
                          key={inv.code}
                          className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="font-mono font-bold text-sm text-[#0f1f1d] dark:text-[#eef4f2]"
                                dir="ltr"
                              >
                                {inv.code}
                              </span>
                              {inv.note && (
                                <span className="text-xs text-[#526562] dark:text-[#94aba7] truncate">
                                  · {inv.note}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#526562] dark:text-[#94aba7]">
                              {formatBaghdadShort(inv.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopy(inv.code)}
                              className="p-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] cursor-pointer"
                              title="نسخ الكود"
                              aria-label={`نسخ ${inv.code}`}
                            >
                              {copiedValue === inv.code ? (
                                <Check className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInvite(inv.code)}
                              className="p-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-red-700 dark:text-red-300 hover:border-red-500 cursor-pointer"
                              title="إلغاء الكود"
                              aria-label={`إلغاء ${inv.code}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#526562] dark:text-[#94aba7]">
                    الأكواد المستخدمة ({usedInvites.length})
                  </h3>
                  {usedInvites.length === 0 ? (
                    <p className="text-xs text-[#526562] dark:text-[#94aba7] py-3 text-center rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white/60 dark:bg-[#121c20]/60">
                      لم يتم استخدام أي كود بعد.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {usedInvites.map((inv) => (
                        <div
                          key={inv.code}
                          className="rounded-xl border border-[#dfe6e3]/70 dark:border-[#223238]/70 bg-white/60 dark:bg-[#121c20]/60 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#526562] dark:text-[#94aba7]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono line-through" dir="ltr">
                                {inv.code}
                              </span>
                              {inv.note && <span className="truncate">· {inv.note}</span>}
                            </div>
                            <p className="text-[11px]">
                              استُخدم: {formatBaghdadShort(inv.usedAt)}
                              {inv.usedIpMasked ? ` · ${inv.usedIpMasked}` : ''}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold shrink-0">مستخدم</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )
          ) : configured ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">إدخال كلمة المرور</p>
                <p className="text-xs text-[#526562] dark:text-[#94aba7]">
                  {usesEnvOverride
                    ? 'أدخل كلمة المرور المعرّفة في إعدادات الخادم (ADMIN_PASSCODE).'
                    : 'أدخل كلمة مرور المدير الخاصة بك لفتح لوحة الإدارة.'}
                </p>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور..."
                autoComplete="current-password"
                required
                className="w-full h-11 bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3.5 text-base text-[#0f1f1d] dark:text-[#eef4f2] placeholder:text-[#8aa09c] dark:placeholder:text-[#556f6c] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
              />
              {authError && (
                <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authSubmitting || !password.trim()}
                className="w-full h-11 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? 'جاري التحقق...' : 'فتح اللوحة'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="rounded-xl border border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                  <Lock className="w-4 h-4 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                  <span>تعيين كلمة مرور المدير لأول مرة</span>
                </div>
                <p className="text-xs text-[#526562] dark:text-[#94aba7] leading-relaxed">
                  هذه الخطوة تظهر مرة واحدة فقط لحفظ كلمة مرورك الخاصة مشفّرة على الخادم. لن يتمكن أحد
                  غيرك من فتح اللوحة بعدها.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#526562] dark:text-[#a6bbb7] mb-1">
                    كلمة المرور الجديدة (8 أحرف على الأقل)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    maxLength={128}
                    required
                    autoComplete="new-password"
                    className="w-full h-11 bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3.5 text-base text-[#0f1f1d] dark:text-[#eef4f2] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#526562] dark:text-[#a6bbb7] mb-1">
                    تأكيد كلمة المرور
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    maxLength={128}
                    required
                    autoComplete="new-password"
                    className="w-full h-11 bg-white dark:bg-[#121c20] border border-[#dfe6e3] dark:border-[#223238] rounded-xl px-3.5 text-base text-[#0f1f1d] dark:text-[#eef4f2] focus:outline-none focus:border-[#0d746b] dark:focus:border-[#2dd4bf]"
                  />
                </div>
              </div>
              {authError && (
                <p className="text-xs font-semibold text-red-700 dark:text-red-300" role="alert">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full h-11 rounded-xl bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? 'جاري الحفظ...' : 'حفظ كلمة المرور والدخول'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
