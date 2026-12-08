import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import type { AppNotification } from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill, TopAppBar } from './FigmaChrome';

const NOTIF_PAGE_SIZE = 12;

interface NotificationsDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  fcmEnabled: boolean;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onEnableFcm: () => void;
}

export function NotificationsDrawer({
  open,
  notifications,
  fcmEnabled,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onEnableFcm,
}: NotificationsDrawerProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);

  const sorted = useMemo(
    () => [...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notifications]
  );

  const unreadCount = useMemo(() => sorted.filter((n) => !n.read).length, [sorted]);

  const displayed = useMemo(
    () => (filter === 'unread' ? sorted.filter((n) => !n.read) : sorted),
    [filter, sorted]
  );

  if (!open) return null;

  const formatAgo = (iso: string) => {
    const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (diffMin < 60) return `${diffMin} MIN AGO`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return `${diffHr} HR AGO`;
    return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }).toUpperCase();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#EEF3F2] dark:bg-[#070D0E] flex justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-[430px] h-full bg-[#F6F9F8] dark:bg-[#0B1215] flex flex-col border-x border-[#E5ECEA]/60 dark:border-slate-800/60"
      >
        <TopAppBar
          title="Notifications"
          onBack={onClose}
          backLabel="Close notifications"
          onOpenNotifications={onClose}
          unreadCount={unreadCount}
        />

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <SegmentedPill
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setPage(1);
            }}
            options={[
              { id: 'all', label: 'All notifications' },
              { id: 'unread', label: `Unread (${unreadCount})` },
            ]}
          />

          {displayed.length === 0 ? (
            <EmptyStateCard
              title={filter === 'unread' ? 'All notifications are read' : 'No notifications yet'}
              subtitle="Approvals, rejections, and schedule reminders appear here."
            />
          ) : (
            <div className="space-y-3">
              {displayed.slice(0, page * NOTIF_PAGE_SIZE).map((n) => {
                const isApproval = n.kind === 'APPROVAL';
                const isRejection = n.kind === 'REJECTION';
                const borderClass = isApproval
                  ? 'border-[1.5px] border-[#2E7D32]'
                  : isRejection
                    ? 'border-[1.5px] border-[#C85A17]'
                    : '';
                const eyebrowClass = isApproval
                  ? 'text-[#2E7D32]'
                  : isRejection
                    ? 'text-[#C85A17]'
                    : 'text-[#0B5D5E] dark:text-teal-300';

                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.read) onMarkRead(n.id);
                    }}
                    className={`w-full figma-card ${borderClass} p-4 text-left flex items-center justify-between gap-3 transition-opacity ${
                      n.read ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <p className={`text-[11px] font-bold uppercase tracking-wider ${eyebrowClass}`}>
                        {n.kind} · {formatAgo(n.createdAt)}
                      </p>
                      <p className="text-[17px] font-bold text-[#0D2626] dark:text-white leading-snug">
                        {n.title}
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                        {n.body}
                      </p>
                    </div>
                    {!n.read && (
                      <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                    )}
                  </button>
                );
              })}
              {displayed.length > page * NOTIF_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({displayed.length - page * NOTIF_PAGE_SIZE} remaining)
                </button>
              )}
            </div>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="w-full min-h-[46px] text-[14px] font-bold text-[#0B5D5E] dark:text-teal-300 hover:underline"
            >
              Mark all as read
            </button>
          )}

          {/* FCM Push Alert Opt-in Card */}
          <div className="figma-card p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-[#0D2626] dark:text-white">
                Push notifications
              </p>
              <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
                {fcmEnabled ? 'Active for approvals & reminders' : 'Enable browser/device alerts'}
              </p>
            </div>
            <button
              type="button"
              onClick={onEnableFcm}
              className={`min-h-[38px] px-4 rounded-full text-[12px] font-semibold shrink-0 ${
                fcmEnabled
                  ? 'bg-[#E8F1F0] text-[#0B5D5E]'
                  : 'bg-[#0B5D5E] text-white'
              }`}
            >
              {fcmEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
