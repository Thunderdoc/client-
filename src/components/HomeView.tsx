import { useMemo, useState } from 'react';
import { Bell, ChevronRight, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { t } from '../i18n/translations';
import {
  computeDailyCoverageMetrics,
  computeMonthlySalesGaugeMetrics,
  computeWeeklyPulseMetrics,
} from '../utils/domainRules';
import type {
  AppLanguage,
  CallReport,
  DayLog,
  MonthlyTarget,
  PlannedVisit,
  SyncState,
  UserProfile,
} from '../types/fieldForce';
import { ProgressRing } from './ProgressRing';
import { HomeSkeletonState } from './FigmaChrome';
import { MonthlySalesGaugeCard, WeeklyPulseCard } from './HomeCharts';

interface HomeViewProps {
  user: UserProfile;
  language: AppLanguage;
  syncState: SyncState;
  pendingCount: number;
  todayDayLog: DayLog | undefined;
  doctorCallsToday: number;
  chemistCallsToday: number;
  todaysPlan: PlannedVisit[];
  recentReports?: CallReport[];
  targets?: MonthlyTarget[];
  pendingApprovalCount: number;
  onStartDay: (lat: number, lng: number, label: string) => void;
  onEndDay: (lat: number, lng: number, label: string) => void;
  onOpenNewVisit: (presetProviderId?: string) => void;
  onReviewApprovals: () => void;
  onOpenTargets: () => void;
  onOpenTourPlan: () => void;
  onOpenOfflineSync?: () => void;
  onOpenAdminDashboard?: () => void;
  onOpenNoticeBoard?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationCount?: number;
  onRefreshHome?: () => void;
  isRefreshing?: boolean;
}

export function HomeView({
  user,
  language,
  syncState,
  pendingCount,
  todayDayLog,
  doctorCallsToday,
  chemistCallsToday,
  todaysPlan,
  recentReports = [],
  targets = [],
  pendingApprovalCount,
  onStartDay,
  onEndDay,
  onOpenNewVisit,
  onReviewApprovals,
  onOpenTargets,
  onOpenTourPlan,
  onOpenOfflineSync,
  onOpenNotifications,
  unreadNotificationCount = 0,
  isRefreshing = false,
}: HomeViewProps) {
  const [locating, setLocating] = useState(false);
  const [confirmEndDay, setConfirmEndDay] = useState(false);

  const now = new Date();
  const hour = now.getHours();
  const greetingKey =
    hour < 12 ? 'greetingMorning' : hour < 17 ? 'greetingAfternoon' : 'greetingEvening';

  const dateChip = now
    .toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    })
    .toUpperCase();

  const fallbackCoords =
    user.region === 'West Bengal'
      ? { lat: 22.5726, lng: 88.3639, label: `${user.hq}` }
      : { lat: 25.5941, lng: 85.1376, label: `${user.hq}` };

  const captureGpsAndRun = (action: (lat: number, lng: number, label: string) => void) => {
    if (!user.gpsConsent) {
      action(fallbackCoords.lat, fallbackCoords.lng, `${user.hq}`);
      return;
    }
    setLocating(true);
    if (!navigator.geolocation) {
      setLocating(false);
      action(fallbackCoords.lat, fallbackCoords.lng, fallbackCoords.label);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        action(
          Number(pos.coords.latitude.toFixed(4)),
          Number(pos.coords.longitude.toFixed(4)),
          `${user.hq}`
        );
      },
      () => {
        setLocating(false);
        action(fallbackCoords.lat, fallbackCoords.lng, fallbackCoords.label);
      },
      { timeout: 3500, enableHighAccuracy: false }
    );
  };

  const formatTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const todayDateKey = now.toISOString().slice(0, 10);
  const currentMonthKey = todayDateKey.slice(0, 7);
  const monthLabel = now.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const coverageMetrics = useMemo(
    () =>
      computeDailyCoverageMetrics({
        user,
        doctorCallsToday,
        chemistCallsToday,
        todaysPlan,
        reports: recentReports,
        todayDateKey,
      }),
    [user, doctorCallsToday, chemistCallsToday, todaysPlan, recentReports, todayDateKey]
  );

  const salesGaugeMetrics = useMemo(
    () =>
      computeMonthlySalesGaugeMetrics({
        user,
        targets,
        currentMonthKey,
      }),
    [user, targets, currentMonthKey]
  );

  const weeklyPulseMetrics = useMemo(
    () =>
      computeWeeklyPulseMetrics({
        user,
        doctorCallsToday,
        chemistCallsToday,
        reports: recentReports,
        todayDateKey,
      }),
    [user, doctorCallsToday, chemistCallsToday, recentReports, todayDateKey]
  );

  if (isRefreshing) {
    return <HomeSkeletonState />;
  }

  const isStarted = todayDayLog?.status === 'STARTED';
  const isEnded = todayDayLog?.status === 'ENDED';
  const firstName = user.name.split(' ')[0] || user.name;

  return (
    <div className="space-y-4">
      {/* Greeting + Notification Bell */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-[25px] font-bold tracking-tight text-[#0D2626] dark:text-white leading-tight truncate">
          {t(language, greetingKey)}, {firstName}
        </h2>
        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative w-10 h-10 rounded-full flex items-center justify-center text-[#0B5D5E] dark:text-teal-300 hover:bg-[#E8F1F0] dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E5A03B] text-[#0D2626] text-[9px] font-bold flex items-center justify-center tabular-nums leading-none">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Date & HQ Pill (taps to Offline & Sync) */}
      <button
        type="button"
        onClick={onOpenOfflineSync}
        className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center text-center transition-colors hover:bg-[#dce9e7]"
      >
        <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
          {dateChip} · {user.hq.toUpperCase()}
          {syncState === 'OFFLINE'
            ? ' · OFFLINE'
            : pendingCount > 0
              ? ` · ${pendingCount} PENDING`
              : ''}
        </span>
      </button>

      {/* Primary Start Day / Day Started Pill */}
      {!todayDayLog && (
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          disabled={locating}
          onClick={() => captureGpsAndRun(onStartDay)}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors shadow-xs disabled:opacity-60"
        >
          {locating ? 'Locating GPS...' : t(language, 'startDay')}
        </motion.button>
      )}

      {isStarted && (
        <div className="space-y-2">
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            disabled={locating}
            onClick={() => setConfirmEndDay((v) => !v)}
            className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors shadow-xs tabular-nums"
          >
            Day started · {formatTime(todayDayLog.startTime)}
          </motion.button>
          {confirmEndDay && (
            <button
              type="button"
              disabled={locating}
              onClick={() => {
                setConfirmEndDay(false);
                captureGpsAndRun(onEndDay);
              }}
              className="w-full min-h-[48px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px] transition-colors"
            >
              {locating ? 'Locating GPS...' : t(language, 'endDay')}
            </button>
          )}
        </div>
      )}

      {isEnded && (
        <div className="w-full min-h-[54px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] flex items-center justify-center gap-2 tabular-nums">
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          <span>
            {t(language, 'dayEnded')} · {formatTime(todayDayLog.endTime)}
          </span>
        </div>
      )}

      {/* Daily Coverage Dual Rings + Progress Bars + 6-Day Pace Mini-Chart */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="figma-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold text-[#0D2626] dark:text-slate-100">
            Daily coverage
          </h3>
          <button
            type="button"
            onClick={onOpenTargets}
            aria-label="Open full targets and incentives"
            className="px-3 py-1 rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[12px] font-bold tabular-nums hover:bg-[#dce9e7] transition-colors"
          >
            {coverageMetrics.totalTarget > 0
              ? `${coverageMetrics.overallPct}% today`
              : `${coverageMetrics.totalDone} logged`}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 py-1">
          <button
            type="button"
            onClick={onOpenTargets}
            className="rounded-2xl p-1 hover:bg-[#F6F9F8] dark:hover:bg-slate-800/40 transition-colors"
          >
            <ProgressRing
              label={t(language, 'doctors')}
              current={doctorCallsToday}
              target={user.dailyDoctorTarget}
              accentColor="#0B5D5E"
            />
          </button>
          <button
            type="button"
            onClick={onOpenTargets}
            className="rounded-2xl p-1 hover:bg-[#F6F9F8] dark:hover:bg-slate-800/40 transition-colors"
          >
            <ProgressRing
              label={t(language, 'chemists')}
              current={chemistCallsToday}
              target={user.dailyChemistTarget}
              accentColor="#E5A03B"
            />
          </button>
        </div>

        {/* Daily Target Achievement Progress Bars */}
        <div className="pt-3.5 border-t border-[#E5ECEA]/80 dark:border-slate-800 space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-[#0D2626] dark:text-slate-200">
                Doctor calls
              </span>
              <span className="font-semibold text-[#5F706F] dark:text-slate-400 tabular-nums">
                {doctorCallsToday}/{user.dailyDoctorTarget} · {coverageMetrics.doctorPct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Doctor calls daily achievement"
              aria-valuenow={coverageMetrics.doctorPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2 rounded-full bg-[#E8F1F0] dark:bg-slate-800 overflow-hidden"
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${coverageMetrics.doctorPct}%` }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-[#0B5D5E]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-[#0D2626] dark:text-slate-200">
                Chemist calls
              </span>
              <span className="font-semibold text-[#5F706F] dark:text-slate-400 tabular-nums">
                {chemistCallsToday}/{user.dailyChemistTarget} · {coverageMetrics.chemistPct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Chemist calls daily achievement"
              aria-valuenow={coverageMetrics.chemistPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2 rounded-full bg-[#E8F1F0] dark:bg-slate-800 overflow-hidden"
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${coverageMetrics.chemistPct}%` }}
                transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-[#E5A03B]"
              />
            </div>
          </div>

          {coverageMetrics.planTotal > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-[#0D2626] dark:text-slate-200">
                  Planned stops
                </span>
                <span className="font-semibold text-[#5F706F] dark:text-slate-400 tabular-nums">
                  {coverageMetrics.planCompleted}/{coverageMetrics.planTotal} ·{' '}
                  {coverageMetrics.planPct}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Planned stops completion"
                aria-valuenow={coverageMetrics.planPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2 rounded-full bg-[#E8F1F0] dark:bg-slate-800 overflow-hidden"
              >
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${coverageMetrics.planPct}%` }}
                  transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-[#2E7D32]"
                />
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Monthly Sales Achievement Radial Gauge (Recharts) */}
      <MonthlySalesGaugeCard
        metrics={salesGaugeMetrics}
        monthLabel={monthLabel}
        onOpenTargets={onOpenTargets}
      />

      {/* Weekly Pulse 7-Day Call Bar Chart (Recharts) */}
      <WeeklyPulseCard pulse={weeklyPulseMetrics} onOpenTargets={onOpenTargets} />

      {/* Today's Plan Section */}
      <section className="space-y-3 pt-1">
        <h3 className="text-[20px] font-bold text-[#0D2626] dark:text-white tracking-tight px-0.5">
          {t(language, 'todaysPlan')}
        </h3>

        {todaysPlan.length === 0 ? (
          <button
            type="button"
            onClick={onOpenTourPlan}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-slate-100">
                No scheduled stops today
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Tap to plan visits in Tour Plan
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>
        ) : (
          <div className="space-y-3">
            {todaysPlan.slice(0, 4).map((item, idx) => (
              <motion.button
                key={item.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.2), duration: 0.2 }}
                type="button"
                onClick={() => onOpenNewVisit(item.providerId)}
                className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left hover:border-[#0B5D5E]/40 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100 truncate">
                      {item.providerName}
                    </p>
                    {item.completed && (
                      <CheckCircle2
                        className="w-4 h-4 text-[#0B5D5E] dark:text-teal-300 shrink-0"
                        aria-label="Completed"
                      />
                    )}
                  </div>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                    {item.scheduledTime} · {item.area}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Only show Pending Approvals alert card for managers when actionable items exist */}
      {pendingApprovalCount > 0 &&
        (user.role === 'ASM' || user.role === 'RM' || user.role === 'ADMIN') && (
          <button
            type="button"
            onClick={onReviewApprovals}
            className="w-full figma-card border-[1.5px] border-[#C85A17] p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
                PENDING APPROVALS · {pendingApprovalCount}
              </p>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100">
                Review team approvals
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Expenses, tour plans, leave &amp; edit unlocks
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>
        )}
    </div>
  );
}
