import { useMemo, useState } from 'react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import {
  computeLast6DaysCallSeries,
  computeNormalizedRoutePins,
  computeTargetProgress,
  deriveMrLiveStatus,
  findDoctorsNotVisitedInDays,
} from '../utils/domainRules';
import { EmptyStateCard, WeeklyBarChart } from './FigmaChrome';
import type {
  CallReport,
  DayLog,
  DirectoryEntry,
  IncentiveSlab,
  LeaveRequest,
  MonthlyTarget,
  UserProfile,
} from '../types/fieldForce';

interface DashboardsViewProps {
  user: UserProfile;
  visibleUsers: UserProfile[];
  directory: DirectoryEntry[];
  reports: CallReport[];
  dayLogs: DayLog[];
  leaves: LeaveRequest[];
  targets: MonthlyTarget[];
  incentiveSlabs: IncentiveSlab[];
  canViewVisitMap: boolean;
  onLogVisit?: (providerId: string) => void;
  onOpenVisitReports?: () => void;
}

export function DashboardsView({
  user,
  visibleUsers,
  directory,
  reports,
  dayLogs,
  leaves,
  targets,
  incentiveSlabs,
  canViewVisitMap,
  onLogVisit,
  onOpenVisitReports,
}: DashboardsViewProps) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const currentMonth = todayKey.slice(0, 7);

  const mrs = useMemo(
    () => visibleUsers.filter((u) => u.isActive && !u.blocked && u.role === 'MR'),
    [visibleUsers]
  );

  const [detailMrId, setDetailMrId] = useState<string | null>(null);
  const [showOverdueList, setShowOverdueList] = useState(false);
  const [mrLimit, setMrLimit] = useState(8);

  const mrCards = useMemo(() => {
    return mrs.map((mr) => {
      const status = deriveMrLiveStatus(mr, dayLogs, leaves, todayKey);
      const callsToday = reports.filter(
        (r) =>
          r.isActive &&
          r.mrId === mr.uid &&
          r.status !== 'DRAFT' &&
          r.visitDateTime.slice(0, 10) === todayKey
      ).length;
      const target =
        targets.find((t) => t.isActive && t.mrId === mr.uid && t.monthKey === currentMonth) ??
        targets.find((t) => t.isActive && t.mrId === mr.uid);
      const metrics = target
        ? computeTargetProgress(target, reports, incentiveSlabs, todayKey)
        : null;
      return {
        mr,
        status,
        callsToday,
        dailyQuota: (mr.dailyDoctorTarget || 10) + (mr.dailyChemistTarget || 5),
        salesPct: metrics?.salesPct ?? 0,
        salesAchieved: target?.salesAchieved ?? 0,
        salesTarget: target?.salesTarget ?? 0,
      };
    });
  }, [mrs, dayLogs, leaves, reports, targets, incentiveSlabs, todayKey, currentMonth]);

  const teamCallsToday = useMemo(
    () => mrCards.reduce((s, c) => s + c.callsToday, 0),
    [mrCards]
  );
  const teamDailyTarget = useMemo(
    () => Math.max(10, mrCards.reduce((s, c) => s + c.dailyQuota, 0)),
    [mrCards]
  );
  const totalSalesAchieved = useMemo(
    () => mrCards.reduce((s, c) => s + c.salesAchieved, 0),
    [mrCards]
  );
  const totalSalesTarget = useMemo(
    () => Math.max(100000, mrCards.reduce((s, c) => s + c.salesTarget, 0)),
    [mrCards]
  );

  const weeklyBars = useMemo(
    () =>
      computeLast6DaysCallSeries(reports, todayKey, teamDailyTarget).map((b) => ({
        label: b.label,
        pct: b.pct,
        isHighlight: b.isHighlight,
      })),
    [reports, todayKey, teamDailyTarget]
  );

  const overdueDoctors = useMemo(
    () => findDoctorsNotVisitedInDays(directory, reports, todayKey, 30),
    [directory, reports, todayKey]
  );

  const regionalStats = useMemo(() => {
    const regions: Array<'Bihar' | 'West Bengal'> = ['Bihar', 'West Bengal'];
    return regions.map((reg) => {
      const regMrs = mrCards.filter((c) => c.mr.region === reg);
      const regTarget = Math.max(1, regMrs.reduce((s, c) => s + c.salesTarget, 0));
      const regAchieved = regMrs.reduce((s, c) => s + c.salesAchieved, 0);
      return {
        region: reg,
        mrCount: regMrs.length,
        pct: Math.round((regAchieved / regTarget) * 100),
      };
    });
  }, [mrCards]);

  // Selected MR Detail view
  const detailCard = detailMrId ? mrCards.find((c) => c.mr.uid === detailMrId) : null;
  const detailReports = useMemo(() => {
    if (!detailCard) return [];
    return reports
      .filter((r) => r.isActive && r.mrId === detailCard.mr.uid && r.status !== 'DRAFT')
      .slice(0, 6);
  }, [detailCard, reports]);

  const detailTodayDayLog = useMemo(() => {
    if (!detailCard) return undefined;
    return (
      dayLogs.find((d) => d.userId === detailCard.mr.uid && d.dateKey === todayKey) ??
      dayLogs.find((d) => d.userId === detailCard.mr.uid)
    );
  }, [detailCard, dayLogs, todayKey]);

  const detailRoute = useMemo(() => {
    if (!detailCard) return { pins: [], points: '' };
    const matchingReports = reports.filter(
      (r) =>
        r.isActive &&
        r.mrId === detailCard.mr.uid &&
        r.status !== 'DRAFT' &&
        (!detailTodayDayLog || r.visitDateTime.slice(0, 10) === detailTodayDayLog.dateKey)
    );
    return computeNormalizedRoutePins(detailTodayDayLog, matchingReports);
  }, [detailCard, reports, detailTodayDayLog]);

  const detailRouteLabels = useMemo(() => {
    if (!detailCard) return [];
    if (detailRoute.pins.length > 0) {
      return detailRoute.pins.slice(0, 4).map((p) => p.label);
    }
    const areas = detailReports
      .map((r) => r.locationLabel || directory.find((d) => d.id === r.providerId)?.area || detailCard.mr.hq)
      .filter(Boolean);
    return Array.from(new Set(areas)).slice(0, 3);
  }, [detailCard, detailRoute.pins, detailReports, directory]);

  if (detailCard) {
    const mr = detailCard.mr;
    const statusLabel =
      detailCard.status === 'ACTIVE'
        ? 'ON FIELD · SYNCED'
        : detailCard.status === 'ON_LEAVE'
          ? 'ON LEAVE'
          : 'NOT STARTED';

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setDetailMrId(null)}
            className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300"
          >
            ← Team dashboard
          </button>
        </div>

        {/* MR Summary Card */}
        <section className="figma-card p-5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            {statusLabel}
          </p>
          <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white leading-tight">
            {mr.name}
          </h2>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400">MR · {mr.hq}</p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
            {detailCard.callsToday} calls today · {detailCard.salesPct}% monthly coverage
          </p>
        </section>

        {/* Stylized Street Grid Route Card */}
        {canViewVisitMap && (
          <section className="figma-card p-5 space-y-3">
            <h3 className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100">
              Today&apos;s route · {mr.hq}
            </h3>

            {!mr.gpsConsent ? (
              <div className="rounded-[16px] bg-[#E8F1F0] dark:bg-teal-950/40 p-4 flex items-center gap-3 text-[13px] text-[#0B5D5E] dark:text-teal-200">
                <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>GPS stamps hidden until {mr.name} enables location consent.</span>
              </div>
            ) : (
              <>
                <svg
                  viewBox="0 0 320 116"
                  className="w-full h-[116px] rounded-[14px] bg-[#F6F9F8] dark:bg-slate-900/60"
                  role="img"
                  aria-label={`Route map for ${mr.name}`}
                >
                  <g stroke="#E2ECEA" strokeWidth="4" fill="none" strokeLinecap="square">
                    <line x1="22" y1="0" x2="22" y2="116" />
                    <line x1="108" y1="0" x2="108" y2="116" />
                    <line x1="234" y1="0" x2="234" y2="116" />
                    <line x1="0" y1="26" x2="320" y2="26" />
                    <line x1="0" y1="74" x2="320" y2="74" />
                  </g>
                  {detailRoute.points && (
                    <polyline
                      points={detailRoute.points}
                      fill="none"
                      stroke="#0B5D5E"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="5 4"
                    />
                  )}
                  {detailRoute.pins.map((pin) => (
                    <g key={`${pin.kind}-${pin.order}`}>
                      <circle
                        cx={pin.x}
                        cy={pin.y}
                        r={pin.kind === 'START' ? 10 : 8.5}
                        fill={pin.kind === 'START' ? '#E5A03B' : '#0B5D5E'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={pin.x}
                        y={pin.y + 3.5}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill={pin.kind === 'START' ? '#0D2626' : '#FFFFFF'}
                      >
                        {pin.order}
                      </text>
                    </g>
                  ))}
                </svg>
                <p className="text-[12px] font-semibold text-[#0B5D5E] dark:text-teal-300">
                  {detailRouteLabels.length > 0
                    ? detailRouteLabels.map((lbl, idx) => `${idx + 1} ${lbl}`).join('  →  ')
                    : `1 ${mr.hq}`}
                </p>
              </>
            )}
          </section>
        )}

        {/* Today's Visits List */}
        <section className="space-y-3">
          <h3 className="text-[19px] font-bold text-[#0D2626] dark:text-white tracking-tight">
            Today&apos;s visits
          </h3>
          {detailReports.length === 0 ? (
            <div className="figma-card p-4 text-[13px] text-[#5F706F] dark:text-slate-400">
              No submitted visits recorded yet for {mr.name}.
            </div>
          ) : (
            <div className="space-y-3">
              {detailReports.map((rep) => {
                const packCount = rep.samplesGiven.reduce((s, item) => s + item.quantity, 0);
                const areaLabel =
                  rep.locationLabel || directory.find((d) => d.id === rep.providerId)?.area || mr.hq;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={onOpenVisitReports}
                    className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100 truncate">
                        {rep.providerName} · Completed
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                        {rep.visitDateTime.slice(11, 16) || 'Visit'} · {packCount} packs · {areaLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {onOpenVisitReports && (
          <button
            type="button"
            onClick={onOpenVisitReports}
            className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px]"
          >
            View visit reports
          </button>
        )}
      </div>
    );
  }

  const activeMrCount = mrCards.filter((c) => c.status === 'ACTIVE').length;
  const notStartedCount = mrCards.filter((c) => c.status === 'NOT_STARTED').length;

  return (
    <div className="space-y-4">
      {/* Team Calls Today Card */}
      <section className="figma-card p-5 space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
          TEAM CALLS · TODAY
        </p>
        <p className="text-[30px] font-bold text-[#0D2626] dark:text-white tabular-nums leading-tight">
          {teamCallsToday} / {teamDailyTarget}
        </p>
        <p className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
          {activeMrCount} MRs active · {notStartedCount} yet to start
        </p>
      </section>

      {/* Team Target vs Achievement Bar Chart */}
      <WeeklyBarChart
        title="Team target vs achievement"
        subtitle={`₹${(totalSalesAchieved / 100000).toFixed(1)}L achieved / ₹${(totalSalesTarget / 100000).toFixed(1)}L target`}
        footer="Cumulative attainment · Target 100%"
        bars={weeklyBars}
      />

      {/* RM / Admin Regional Breakdown */}
      {(user.role === 'RM' || user.role === 'ADMIN') && (
        <div className="grid grid-cols-2 gap-3">
          {regionalStats
            .filter((r) => user.region === 'All' || user.region === r.region)
            .map((r) => (
              <div key={r.region} className="figma-card p-4 space-y-1">
                <p className="text-[12px] font-bold text-[#0B5D5E] dark:text-teal-300">{r.region}</p>
                <p className="text-[20px] font-bold text-[#0D2626] dark:text-white tabular-nums">
                  {r.pct}%
                </p>
                <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
                  {r.mrCount} representatives
                </p>
              </div>
            ))}
        </div>
      )}

      {/* MR Status Cards */}
      <section className="space-y-3 pt-1">
        <h3 className="text-[20px] font-bold text-[#0D2626] dark:text-white tracking-tight">
          MR status
        </h3>

        {mrCards.length === 0 ? (
          <EmptyStateCard
            title="No MRs in your team scope"
            subtitle="Active field representatives assigned to your territory will appear here."
          />
        ) : (
          <div className="space-y-3">
            {mrCards.slice(0, mrLimit).map((item) => {
              const statusText =
                item.status === 'ACTIVE'
                  ? 'On field'
                  : item.status === 'ON_LEAVE'
                    ? 'On leave'
                    : 'Not started';
              return (
                <button
                  key={item.mr.uid}
                  type="button"
                  onClick={() => setDetailMrId(item.mr.uid)}
                  className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left hover:border-[#0B5D5E]/40 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100 truncate">
                      {item.mr.name} · {statusText}
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                      {item.mr.hq} · {item.callsToday} / {item.dailyQuota} calls · Synced
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                </button>
              );
            })}
            {mrCards.length > mrLimit && (
              <button
                type="button"
                onClick={() => setMrLimit((l) => l + 8)}
                className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
              >
                Load more representatives ({mrCards.length - mrLimit} remaining)
              </button>
            )}
          </div>
        )}
      </section>

      {/* 30+ Day Overdue Doctors Alert Card */}
      {overdueDoctors.length > 0 && (
        <div className="figma-card border-[1.5px] border-[#C85A17] p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowOverdueList((v) => !v)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
                COVERAGE ALERT · 30+ DAYS
              </p>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-slate-100">
                {overdueDoctors.length} doctors awaiting visit
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#C85A17] shrink-0" />
          </button>

          {showOverdueList && (
            <div className="space-y-2 pt-2 border-t border-[#E5ECEA] dark:border-slate-800">
              {overdueDoctors.slice(0, 6).map(({ entry, daysSinceVisit }) => (
                <div key={entry.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0D2626] dark:text-white truncate">{entry.name}</p>
                    <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
                      {entry.area} · {daysSinceVisit >= 999 ? 'Not visited' : `${daysSinceVisit}d ago`}
                    </p>
                  </div>
                  {onLogVisit && (
                    <button
                      type="button"
                      onClick={() => onLogVisit(entry.id)}
                      className="min-h-[38px] px-3.5 rounded-full bg-[#0B5D5E] text-white text-[12px] font-semibold shrink-0"
                    >
                      Visit
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
