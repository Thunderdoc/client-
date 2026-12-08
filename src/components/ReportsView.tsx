import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { computeLast6DaysCallSeries, computeTargetProgress } from '../utils/domainRules';
import { SegmentedPill, SparkLineChart } from './FigmaChrome';
import type {
  CallReport,
  ExpenseClaim,
  IncentiveSlab,
  LeaveRequest,
  MonthlyTarget,
  ProductCatalogItem,
  TourPlan,
  UserProfile,
} from '../types/fieldForce';

interface ReportsViewProps {
  user: UserProfile;
  visibleUsers: UserProfile[];
  reports: CallReport[];
  expenses: ExpenseClaim[];
  leaves: LeaveRequest[];
  targets: MonthlyTarget[];
  tourPlans: TourPlan[];
  products: ProductCatalogItem[];
  incentiveSlabs: IncentiveSlab[];
  canExport: boolean;
}

export function ReportsView({
  user,
  visibleUsers,
  reports,
  expenses,
  leaves,
  targets,
  tourPlans,
  products,
  incentiveSlabs,
  canExport,
}: ReportsViewProps) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  const monthTitle = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const [mode, setMode] = useState<'summary' | 'export'>('summary');
  const [filterDrawer, setFilterDrawer] = useState(false);
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(todayKey);
  const [mrFilter, setMrFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [productFilter, setProductFilter] = useState('ALL');
  const [reportType, setReportType] = useState<
    'Monthly territory performance' | 'Daily calls' | 'Expense claims' | 'Salary & incentive slip'
  >('Monthly territory performance');
  const [shareToast, setShareToast] = useState<string | null>(null);

  const uniqueTeams = useMemo(
    () => Array.from(new Set(visibleUsers.map((u) => u.teamId))),
    [visibleUsers]
  );

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (!r.isActive) return false;
      const d = r.visitDateTime.slice(0, 10);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      if (mrFilter !== 'ALL' && r.mrId !== mrFilter) return false;
      if (teamFilter !== 'ALL' && r.teamId !== teamFilter) return false;
      if (productFilter !== 'ALL' && !r.productsDetailed.includes(productFilter)) return false;
      return true;
    });
  }, [reports, fromDate, toDate, mrFilter, teamFilter, productFilter]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((c) => {
      if (!c.isActive) return false;
      if (fromDate && c.dateKey < fromDate) return false;
      if (toDate && c.dateKey > toDate) return false;
      if (mrFilter !== 'ALL' && c.mrId !== mrFilter) return false;
      if (teamFilter !== 'ALL' && c.teamId !== teamFilter) return false;
      return true;
    });
  }, [expenses, fromDate, toDate, mrFilter, teamFilter]);

  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => {
      if (!l.isActive) return false;
      if (mrFilter !== 'ALL' && l.userId !== mrFilter) return false;
      if (teamFilter !== 'ALL' && l.teamId !== teamFilter) return false;
      return true;
    });
  }, [leaves, mrFilter, teamFilter]);

  const filteredTargets = useMemo(() => {
    return targets.filter((t) => {
      if (!t.isActive) return false;
      if (mrFilter !== 'ALL' && t.mrId !== mrFilter) return false;
      if (teamFilter !== 'ALL' && t.teamId !== teamFilter) return false;
      return true;
    });
  }, [targets, mrFilter, teamFilter]);

  const selectedMember =
    visibleUsers.find((u) => u.uid === mrFilter) ??
    visibleUsers.find((u) => u.role === 'MR') ??
    user;
  const selectedMemberTourPlan = tourPlans.find((tp) => tp.mrId === selectedMember.uid) ?? tourPlans[0];
  const selectedMemberTarget = targets.find((t) => t.mrId === selectedMember.uid) ?? targets[0];

  const totalSalesAchieved = filteredTargets.reduce((s, t) => s + t.salesAchieved, 0);
  const totalSalesTarget = Math.max(1, filteredTargets.reduce((s, t) => s + t.salesTarget, 0));
  const achievedPct = ((totalSalesAchieved / totalSalesTarget) * 100).toFixed(1);
  const mrActiveCount = visibleUsers.filter((u) => u.isActive && u.role === 'MR').length;

  const sparkPoints = useMemo(() => {
    const series = computeLast6DaysCallSeries(
      filteredReports,
      todayKey,
      Math.max(10, mrActiveCount * 10)
    );
    return series.map((d) => ({ label: d.label, value: d.calls }));
  }, [filteredReports, todayKey, mrActiveCount]);

  const handleExportPdf = async () => {
    const exp = await import('../utils/exportGenerators');
    if (reportType === 'Daily calls') {
      exp.exportDailyCallReportPdf(user, filteredReports, `${fromDate}_to_${toDate}`);
    } else if (reportType === 'Expense claims') {
      exp.exportExpenseClaimPdf(user, filteredExpenses);
    } else if (reportType === 'Salary & incentive slip') {
      exp.exportSalaryIncentiveSlipPdf({
        actor: user,
        member: selectedMember,
        target: selectedMemberTarget,
        reports,
        expenses,
        slabs: incentiveSlabs,
      });
    } else {
      exp.exportMonthlySummaryPdf(user, filteredTargets, reports, incentiveSlabs);
    }
    setShareToast(`Downloaded ${reportType} PDF`);
    setTimeout(() => setShareToast(null), 2400);
  };

  const handleExportExcel = async () => {
    const exp = await import('../utils/exportGenerators');
    exp.exportWorkbookExcel({
      filename: `medipark-reports-${todayKey}.xlsx`,
      sheets: [
        {
          name: 'Daily Calls',
          rows: filteredReports.map((r) => ({
            Date: r.visitDateTime.replace('T', ' '),
            MR: r.mrName,
            Region: r.region,
            Party: r.providerName,
            Kind: r.providerKind,
            Products: r.productsDetailed.join(', '),
            Samples: r.samplesGiven.map((s) => `${s.drugName}:${s.quantity}`).join(', '),
            Status: r.status,
          })),
        },
        {
          name: 'Expenses',
          rows: filteredExpenses.map((c) => ({
            Date: c.dateKey,
            MR: c.mrName,
            Category: c.category,
            DistanceKm: c.distanceKm ?? 0,
            AmountINR: c.amount,
            Status: c.status,
            Notes: c.notes,
          })),
        },
        { name: 'Leave', rows: exp.buildLeaveExcelSheet(filteredLeaves) },
        {
          name: 'Targets',
          rows: filteredTargets.map((t) => {
            const p = computeTargetProgress(t, reports, incentiveSlabs, todayKey);
            return {
              MR: t.mrName,
              Month: t.monthKey,
              SalesTarget: t.salesTarget,
              SalesAchieved: t.salesAchieved,
              AchievementPct: p.salesPct,
              EstimatedIncentive: p.estimatedIncentive,
            };
          }),
        },
      ],
    });
    setShareToast('Exported Excel workbook');
    setTimeout(() => setShareToast(null), 2400);
  };

  const handleShare = async (channel: 'whatsapp' | 'email') => {
    const exp = await import('../utils/exportGenerators');
    const summaryText = exp.buildShareSummaryText({
      title: `${reportType} (${fromDate} to ${toDate})`,
      lines: [
        `User: ${user.name} (${user.role} · ${user.region})`,
        `Calls completed: ${filteredReports.length}`,
        `Expenses total: ₹${filteredExpenses.reduce((s, e) => s + e.amount, 0).toLocaleString()}`,
        `Leaves in period: ${filteredLeaves.length}`,
      ],
    });
    const outcome = await exp.shareViaNativeOrEmail({
      title: 'Medipark Field Summary',
      text: summaryText,
      channel,
    });
    setShareToast(
      outcome === 'copied'
        ? 'Summary copied to clipboard.'
        : `Opened ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} share.`
    );
    setTimeout(() => setShareToast(null), 2600);
  };

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={mode}
        onChange={setMode}
        options={[
          { id: 'summary', label: 'Team reports' },
          { id: 'export', label: 'Reports & export' },
        ]}
      />

      {shareToast && (
        <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
          {shareToast}
        </div>
      )}

      {/* Interactive Filter Sheet when expanded */}
      {filterDrawer && (
        <div className="figma-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-bold text-[#0D2626] dark:text-white">Filter criteria</p>
            <button
              type="button"
              onClick={() => setFilterDrawer(false)}
              className="text-[12px] font-semibold text-[#0B5D5E] dark:text-teal-300"
            >
              Done
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rep-from" className="text-[11px] font-medium text-[#5F706F] block mb-1">
                From
              </label>
              <input
                id="rep-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-2.5 text-[12px]"
              />
            </div>
            <div>
              <label htmlFor="rep-to" className="text-[11px] font-medium text-[#5F706F] block mb-1">
                To
              </label>
              <input
                id="rep-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-2.5 text-[12px]"
              />
            </div>
            <select
              aria-label="MR Filter"
              value={mrFilter}
              onChange={(e) => setMrFilter(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
            >
              <option value="ALL">All Visible MRs</option>
              {visibleUsers
                .filter((u) => u.role === 'MR')
                .map((mr) => (
                  <option key={mr.uid} value={mr.uid}>
                    {mr.name}
                  </option>
                ))}
            </select>
            <select
              aria-label="Product Filter"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
            >
              <option value="ALL">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {uniqueTeams.length > 1 && (
            <select
              aria-label="Team Filter"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
            >
              <option value="ALL">Bihar &amp; West Bengal · All teams</option>
              {uniqueTeams.map((tm) => (
                <option key={tm} value={tm}>
                  {tm}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {mode === 'summary' ? (
        <>
          <button
            type="button"
            onClick={() => setFilterDrawer((v) => !v)}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
                REPORTING PERIOD
              </p>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                {monthTitle} · {user.region === 'All' ? 'Bihar + West Bengal' : user.region}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>

          <section className="figma-card p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
              TOTAL CALLS COMPLETED
            </p>
            <p className="text-[32px] font-bold text-[#0D2626] dark:text-white tabular-nums leading-tight">
              {filteredReports.length.toLocaleString()}
            </p>
            <p className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
              {filteredReports.filter((r) => r.locked).length} locked reports · {filteredExpenses.length} expense claims
            </p>
          </section>

          <SparkLineChart
            title="Call productivity"
            subtitle="Team daily average · Last 7 days"
            footer="Completed calls · Mon–Sat"
            points={sparkPoints}
          />

          <button
            type="button"
            onClick={() => setMode('export')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100">
                {uniqueTeams.length} teams · {mrActiveCount} active MRs
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                ₹{(totalSalesAchieved / 100000).toFixed(1)} lakh sales · {achievedPct}% achieved
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>

          {canExport && (
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportPdf}
                className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
              >
                Export PDF report
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] transition-colors"
              >
                Export Excel data
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1">
            Turn field activity into insight
          </h2>

          <div className="figma-card p-4 space-y-1">
            <label htmlFor="rep-kind" className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block">
              Report
            </label>
            <select
              id="rep-kind"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as typeof reportType)}
              className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
            >
              <option value="Monthly territory performance" className="bg-white dark:bg-slate-900">
                Monthly territory performance
              </option>
              <option value="Daily calls" className="bg-white dark:bg-slate-900">
                Daily calls
              </option>
              <option value="Expense claims" className="bg-white dark:bg-slate-900">
                Expense claims
              </option>
              <option value="Salary & incentive slip" className="bg-white dark:bg-slate-900">
                Salary &amp; incentive slip
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setFilterDrawer((v) => !v)}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400">Period</p>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white tabular-nums">
                {fromDate} to {toDate}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setFilterDrawer((v) => !v)}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400">Scope</p>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                {user.region === 'All' ? 'Bihar & West Bengal' : user.region} ·{' '}
                {mrFilter === 'ALL' ? 'All territories' : selectedMember.name}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>

          <section className="figma-card p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
              PREVIEW
            </p>
            <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
              {monthTitle} field performance
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {mrActiveCount} representatives · {uniqueTeams.length} teams
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {filteredReports.length} calls · ₹{(totalSalesAchieved / 100000).toFixed(1)}L achieved
            </p>
          </section>

          {canExport && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleExportPdf}
                className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
              >
                Export PDF
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] transition-colors"
              >
                Export Excel
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleShare('whatsapp')}
                  className="min-h-[46px] rounded-full figma-card text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300"
                >
                  Share WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleShare('email')}
                  className="min-h-[46px] rounded-full figma-card text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300"
                >
                  Share Email
                </button>
              </div>

              {selectedMemberTourPlan && (
                <button
                  type="button"
                  onClick={async () => {
                    const exp = await import('../utils/exportGenerators');
                    exp.exportTourPlanPdf(user, selectedMemberTourPlan);
                  }}
                  className="w-full min-h-[44px] text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300"
                >
                  Download Tour Plan letterhead PDF
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
