import { Crown, Feather, Flame, Headphones, ShieldCheck, Sparkles, Star } from 'lucide-react';
import type { BadgeColor, BadgeKey, StaffRole, UserBadge } from '../types';

export const BADGE_PRESETS: Array<{
  key: BadgeKey;
  label: string;
  color: BadgeColor;
  glow: boolean;
  ownerOnly?: boolean;
}> = [
  { key: 'owner', label: 'راعي فضفض', color: 'gold', glow: true, ownerOnly: true },
  { key: 'admin', label: 'مشرف فضفض', color: 'indigo', glow: true },
  { key: 'vip', label: 'عضو مميز', color: 'emerald', glow: true },
  { key: 'listener_pro', label: 'مستمع ذهبي', color: 'teal', glow: false },
  { key: 'founder', label: 'مبادر أوائل', color: 'violet', glow: true },
  { key: 'peacemaker', label: 'صانع سلام', color: 'emerald', glow: false },
  { key: 'spark', label: 'روح الحوار', color: 'rose', glow: false },
];

export const BADGE_COLOR_OPTIONS: Array<{ color: BadgeColor; label: string; swatch: string }> = [
  { color: 'gold', label: 'ذهبي ملكي', swatch: 'bg-amber-400' },
  { color: 'indigo', label: 'نيلي رسمي', swatch: 'bg-indigo-500' },
  { color: 'emerald', label: 'زمردي', swatch: 'bg-emerald-500' },
  { color: 'teal', label: 'فيروزي', swatch: 'bg-teal-500' },
  { color: 'violet', label: 'بنفسجي', swatch: 'bg-violet-500' },
  { color: 'rose', label: 'وردي دافئ', swatch: 'bg-rose-500' },
];

const COLOR_STYLES: Record<BadgeColor, string> = {
  gold:
    'bg-gradient-to-l from-amber-500/20 via-yellow-400/25 to-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/70 dark:border-amber-400/60',
  indigo:
    'bg-[#3b4cca]/12 dark:bg-[#818cf8]/18 text-[#2e3da8] dark:text-[#c7d2fe] border-[#3b4cca]/40 dark:border-[#818cf8]/45',
  emerald:
    'bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/40',
  teal:
    'bg-teal-500/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200 border-teal-500/40',
  violet:
    'bg-violet-500/12 dark:bg-violet-400/18 text-violet-800 dark:text-violet-200 border-violet-500/40',
  rose:
    'bg-rose-500/12 dark:bg-rose-400/15 text-rose-800 dark:text-rose-200 border-rose-500/40',
};

const GLOW_SHADOWS: Record<BadgeColor, string> = {
  gold: 'shadow-[0_0_12px_rgba(245,158,11,0.35)]',
  indigo: 'shadow-[0_0_10px_rgba(99,102,241,0.28)]',
  emerald: 'shadow-[0_0_10px_rgba(16,185,129,0.25)]',
  teal: 'shadow-[0_0_10px_rgba(20,184,166,0.25)]',
  violet: 'shadow-[0_0_10px_rgba(139,92,246,0.28)]',
  rose: 'shadow-[0_0_10px_rgba(244,63,94,0.25)]',
};

function BadgeIcon({ badgeKey, className }: { badgeKey: BadgeKey; className: string }) {
  switch (badgeKey) {
    case 'owner':
      return <Crown className={className} aria-hidden="true" />;
    case 'admin':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'vip':
      return <Star className={className} aria-hidden="true" />;
    case 'listener_pro':
      return <Headphones className={className} aria-hidden="true" />;
    case 'founder':
      return <Flame className={className} aria-hidden="true" />;
    case 'peacemaker':
      return <Feather className={className} aria-hidden="true" />;
    case 'spark':
    default:
      return <Sparkles className={className} aria-hidden="true" />;
  }
}

export default function UserBadgeWidget({
  badge,
  staffRole,
  compact = false,
}: {
  badge?: UserBadge | null;
  staffRole?: StaffRole | null;
  compact?: boolean;
}) {
  const effective: UserBadge | null =
    badge ||
    (staffRole === 'owner'
      ? { key: 'owner', label: 'راعي فضفض', color: 'gold', glow: true }
      : staffRole === 'admin'
      ? { key: 'admin', label: 'مشرف فضفض', color: 'indigo', glow: true }
      : null);

  if (!effective) return null;

  const isOwner = effective.key === 'owner' || staffRole === 'owner';
  const colorStyle = COLOR_STYLES[effective.color] || COLOR_STYLES.indigo;
  const glowStyle = effective.glow ? GLOW_SHADOWS[effective.color] || '' : '';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-bold whitespace-nowrap shrink-0 select-none ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${colorStyle} ${glowStyle} ${isOwner ? 'ring-1 ring-amber-400/50' : ''}`}
      title={effective.label}
    >
      <BadgeIcon
        badgeKey={effective.key}
        className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'}
      />
      <span>{effective.label}</span>
    </span>
  );
}
