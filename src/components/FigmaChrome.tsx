import React from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  ClipboardList,
  Home,
  Target,
  User,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type BottomNavTabId = 'home' | 'visits' | 'targets' | 'profile';

interface TopAppBarProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  onOpenNotifications: () => void;
  unreadCount?: number;
  warmSurface?: boolean;
}

export function TopAppBar({
  title,
  onBack,
  backLabel = 'Go back',
  onOpenNotifications,
  unreadCount = 0,
  warmSurface = false,
}: TopAppBarProps) {
  return (
    <header
      className={`sticky top-0 z-30 h-14 px-3 flex items-center justify-between border-b border-[#E5ECEA]/70 dark:border-slate-800 ${
        warmSurface
          ? 'bg-[#FAF8F5]/95 dark:bg-[#0B1215]/95'
          : 'bg-white/95 dark:bg-[#111A1C]/95'
      } backdrop-blur-md`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="w-11 h-11 rounded-full flex items-center justify-center text-[#0B5D5E] dark:text-teal-300 hover:bg-[#E8F1F0] dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <h1 className="text-[19px] font-bold tracking-tight text-[#0D2626] dark:text-slate-100 truncate">
          {title}
        </h1>
      </div>

      <button
        type="button"
        onClick={onOpenNotifications}
        aria-label="Open notifications"
        className="relative w-11 h-11 rounded-full flex items-center justify-center text-[#0B5D5E] dark:text-teal-300 hover:bg-[#E8F1F0] dark:hover:bg-slate-800 transition-colors shrink-0"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E5A03B] text-[#0D2626] text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </header>
  );
}

interface BottomNav4Props {
  activeTab: BottomNavTabId;
  labels: Record<BottomNavTabId, string>;
  onSelectTab: (tab: BottomNavTabId) => void;
  visitsBadge?: number;
}

export function BottomNav4({
  activeTab,
  labels,
  onSelectTab,
  visitsBadge = 0,
}: BottomNav4Props) {
  const items: Array<{ id: BottomNavTabId; label: string; Icon: typeof Home; badge?: number }> = [
    { id: 'home', label: labels.home, Icon: Home },
    { id: 'visits', label: labels.visits, Icon: ClipboardList, badge: visitsBadge },
    { id: 'targets', label: labels.targets, Icon: Target },
    { id: 'profile', label: labels.profile, Icon: User },
  ];

  return (
    <nav
      aria-label="Primary bottom navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white/95 dark:bg-[#111A1C]/95 backdrop-blur-md border-t border-[#E5ECEA] dark:border-slate-800 px-3 py-1.5 grid grid-cols-4 gap-1"
    >
      {items.map(({ id, label, Icon, badge }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative min-h-[54px] rounded-[16px] flex flex-col items-center justify-center gap-1 px-2 transition-colors ${
              active
                ? 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold'
                : 'text-[#5F706F] dark:text-slate-400 hover:bg-[#F6F9F8] dark:hover:bg-slate-800/50 font-medium'
            }`}
          >
            <div className="relative">
              <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              {Boolean(badge && badge > 0) && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E5A03B] text-[#0D2626] text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {badge}
                </span>
              )}
            </div>
            <span className="text-[11px] leading-none truncate max-w-full">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

interface SegmentedPillProps<T extends string> {
  options: ReadonlyArray<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: SegmentedPillProps<T>) {
  const compact = options.length >= 4;
  return (
    <div
      className={`w-full rounded-full bg-[#E8F1F0] dark:bg-teal-950/50 ${
        compact ? 'p-1 gap-0.5' : 'p-1.5 gap-1'
      } flex items-center justify-between overflow-x-auto ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`min-h-[38px] flex-1 ${
              compact ? 'px-2 text-[11.5px]' : 'px-3 text-[13px]'
            } rounded-full transition-all whitespace-nowrap flex items-center justify-center gap-0.5 ${
              active
                ? 'bg-white dark:bg-[#111A1C] text-[#0B5D5E] dark:text-teal-300 font-bold shadow-[0_1px_3px_rgba(11,31,30,0.08)]'
                : 'text-[#0B5D5E]/85 dark:text-teal-200/80 font-semibold hover:text-[#0B5D5E]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="tabular-nums opacity-85">({opt.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface ActionRowCardProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  eyebrowTone?: 'teal' | 'green' | 'rust' | 'muted';
  onClick?: () => void;
  rightSlot?: React.ReactNode;
  borderTone?: 'default' | 'green' | 'rust';
  children?: React.ReactNode;
}

export function ActionRowCard({
  title,
  subtitle,
  eyebrow,
  eyebrowTone = 'teal',
  onClick,
  rightSlot,
  borderTone = 'default',
  children,
}: ActionRowCardProps) {
  const borderClass =
    borderTone === 'green'
      ? 'border-[1.5px] border-[#2E7D32] dark:border-emerald-500'
      : borderTone === 'rust'
        ? 'border-[1.5px] border-[#C85A17] dark:border-amber-500'
        : 'border border-[#E5ECEA] dark:border-slate-800';

  const eyebrowClass =
    eyebrowTone === 'green'
      ? 'text-[#2E7D32] dark:text-emerald-400'
      : eyebrowTone === 'rust'
        ? 'text-[#C85A17] dark:text-amber-400'
        : eyebrowTone === 'muted'
          ? 'text-[#5F706F] dark:text-slate-400'
          : 'text-[#0B5D5E] dark:text-teal-300';

  const content = (
    <div className="flex items-center justify-between gap-3 w-full">
      <div className="min-w-0 flex-1 space-y-1 text-left">
        {eyebrow && (
          <p className={`text-[11px] font-bold uppercase tracking-wider ${eyebrowClass}`}>
            {eyebrow}
          </p>
        )}
        <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100 leading-snug">
          {title}
        </p>
        {subtitle && (
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
            {subtitle}
          </p>
        )}
        {children}
      </div>
      {rightSlot !== undefined ? (
        rightSlot
      ) : onClick ? (
        <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" aria-hidden="true" />
      ) : null}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left bg-white dark:bg-[#111A1C] ${borderClass} rounded-[22px] p-4 shadow-[0_2px_10px_rgba(11,31,30,0.04)] hover:border-[#0B5D5E]/40 transition-colors`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`w-full bg-white dark:bg-[#111A1C] ${borderClass} rounded-[22px] p-4 shadow-[0_2px_10px_rgba(11,31,30,0.04)]`}
    >
      {content}
    </div>
  );
}

interface WeeklyBarChartProps {
  title: string;
  subtitle: string;
  footer: string;
  bars: Array<{ label: string; pct: number; isHighlight?: boolean }>;
}

export function WeeklyBarChart({ title, subtitle, footer, bars }: WeeklyBarChartProps) {
  return (
    <div className="figma-card p-5 space-y-4">
      <div className="space-y-1">
        <h3 className="text-[17px] font-bold text-[#0D2626] dark:text-slate-100">{title}</h3>
        <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">{subtitle}</p>
      </div>

      <div className="h-[132px] pt-4 flex items-end justify-between gap-3">
        {bars.map((bar, idx) => {
          const clamped = Math.max(8, Math.min(100, bar.pct));
          const highlight = bar.isHighlight ?? idx === bars.length - 1;
          return (
            <div key={bar.label} className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full">
              <span className="text-[11px] font-semibold text-[#0D2626] dark:text-slate-200 tabular-nums">
                {Math.round(bar.pct)}%
              </span>
              <div className="w-full flex-1 flex items-end justify-center">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${clamped}%` }}
                  transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  className={`w-full max-w-[30px] rounded-[7px] ${
                    highlight ? 'bg-[#E5A03B]' : 'bg-[#0B5D5E]'
                  }`}
                />
              </div>
              <span className="text-[11px] text-[#5F706F] dark:text-slate-400 font-medium">
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-[12px] text-[#5F706F] dark:text-slate-400 pt-1">{footer}</p>
    </div>
  );
}

interface SparkLineChartProps {
  title: string;
  subtitle: string;
  footer: string;
  points: Array<{ label: string; value: number }>;
}

export function SparkLineChart({ title, subtitle, footer, points }: SparkLineChartProps) {
  const maxVal = Math.max(...points.map((p) => p.value), 1);
  const minVal = Math.min(...points.map((p) => p.value), 0);
  const span = Math.max(maxVal - minVal, 1);

  const width = 300;
  const height = 74;
  const coords = points.map((p, i) => {
    const x = points.length <= 1 ? width / 2 : (i / (points.length - 1)) * (width - 16) + 8;
    const y = height - 10 - ((p.value - minVal) / span) * (height - 20);
    return { x, y, label: p.label };
  });
  const d = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <div className="figma-card p-5 space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-[17px] font-bold text-[#0D2626] dark:text-slate-100">{title}</h3>
        <p className="text-[13px] text-[#5F706F] dark:text-slate-400">{subtitle}</p>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[76px] overflow-visible"
        role="img"
        aria-label={title}
      >
        <path
          d={d}
          fill="none"
          stroke="#0B5D5E"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="flex items-center justify-between text-[12px] text-[#5F706F] dark:text-slate-400 px-1">
        {points.map((p) => (
          <span key={p.label}>{p.label}</span>
        ))}
      </div>

      <p className="text-[12px] text-[#5F706F] dark:text-slate-400">{footer}</p>
    </div>
  );
}

interface QuickActionsSheetProps {
  open: boolean;
  onClose: () => void;
  onAddVisit: () => void;
  onAddExpense: () => void;
  onAddOrder: () => void;
}

export function QuickActionsSheet({
  open,
  onClose,
  onAddVisit,
  onAddExpense,
  onAddOrder,
}: QuickActionsSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/25 backdrop-blur-[2px] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-actions-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] px-5 pt-6 pb-8 space-y-3.5 shadow-2xl border-t border-[#E5ECEA] dark:border-slate-800"
          >
            <h2
              id="quick-actions-title"
              className="text-[20px] font-bold text-[#0D2626] dark:text-slate-100 pb-1"
            >
              Quick actions
            </h2>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAddVisit();
              }}
              className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
            >
              Add Visit
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAddExpense();
              }}
              className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 hover:bg-[#dce9e7] text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] transition-colors"
            >
              Add Expense
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAddOrder();
              }}
              className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 hover:bg-[#dce9e7] text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] transition-colors"
            >
              Add Order
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] pt-1"
            >
              Close
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface SavedConfirmationSheetProps {
  message: string | null;
  onDismiss: () => void;
}

export function SavedConfirmationSheet({ message, onDismiss }: SavedConfirmationSheetProps) {
  return (
    <AnimatePresence>
      {message && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/20 backdrop-blur-[1px] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Action saved"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 48, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] p-5 space-y-3.5 shadow-2xl border-t border-[#E5ECEA] dark:border-slate-800"
          >
            <div className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] text-white px-5 flex items-center gap-3 font-medium text-[15px]">
              <Check className="w-5 h-5 animate-check-pop shrink-0" aria-hidden="true" />
              <span>{message}</span>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
            >
              Done
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function HomeSkeletonState() {
  return (
    <div className="space-y-4 py-1" aria-label="Refreshing your day">
      <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-slate-100">
        Refreshing your day...
      </h2>
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="figma-card p-4 space-y-3">
          <div className="h-3.5 w-1/2 rounded-full figma-skeleton" />
          <div className="h-3.5 w-11/12 rounded-full figma-skeleton" />
          <div className="h-3.5 w-3/4 rounded-full figma-skeleton" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateCardProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyStateCard({
  title,
  subtitle,
  actionLabel,
  onAction,
}: EmptyStateCardProps) {
  return (
    <div className="figma-card p-6 text-center space-y-3">
      <svg
        viewBox="0 0 120 72"
        className="w-24 h-14 mx-auto"
        aria-hidden="true"
      >
        <rect x="22" y="14" width="76" height="48" rx="12" fill="#E8F1F0" />
        <rect x="34" y="26" width="52" height="6" rx="3" fill="#0B5D5E" fillOpacity="0.35" />
        <rect x="34" y="38" width="36" height="6" rx="3" fill="#0B5D5E" fillOpacity="0.2" />
        <circle cx="88" cy="18" r="10" fill="#E5A03B" />
        <path
          d="M84 18h8M88 14v8"
          stroke="#0D2626"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div className="space-y-1">
        <p className="text-[15px] font-bold text-[#0D2626] dark:text-slate-100">{title}</p>
        {subtitle && (
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[44px] px-5 rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold hover:bg-[#DCE9E7] transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ListLoadingSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-label="Loading records">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="figma-card p-4 space-y-2.5">
          <div className="h-3 w-1/3 rounded-full figma-skeleton" />
          <div className="h-4 w-2/3 rounded-full figma-skeleton" />
          <div className="h-3 w-1/2 rounded-full figma-skeleton" />
        </div>
      ))}
    </div>
  );
}

interface ErrorStateCardProps {
  title: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorStateCard({
  title,
  message,
  retryLabel,
  onRetry,
}: ErrorStateCardProps) {
  return (
    <div className="rounded-[22px] border-[1.5px] border-[#C85A17] bg-white dark:bg-[#111A1C] p-5 space-y-3">
      <div className="flex items-start gap-3">
        <svg
          viewBox="0 0 36 36"
          className="w-9 h-9 shrink-0"
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="16" fill="#FFF3E8" />
          <path
            d="M18 11v9M18 24.5h.01"
            stroke="#C85A17"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <div className="space-y-1 flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#C85A17] dark:text-amber-400">{title}</p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-300 leading-relaxed">
            {message}
          </p>
        </div>
      </div>
      {retryLabel && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="w-full min-h-[44px] rounded-full bg-[#C85A17] text-white text-[13px] font-semibold hover:bg-[#A64810] transition-colors"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

