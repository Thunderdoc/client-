import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { computeLast6DaysCallSeries, computeTargetProgress } from '../utils/domainRules';
import { EmptyStateCard, WeeklyBarChart } from './FigmaChrome';
import type {
  AppLanguage,
  CallReport,
  IncentiveSlab,
  MonthlyTarget,
  ProductCatalogItem,
  UserProfile,
} from '../types/fieldForce';

interface TargetsViewProps {
  user: UserProfile;
  language: AppLanguage;
  visibleUsers: UserProfile[];
  visibleReports: CallReport[];
  targets: MonthlyTarget[];
  incentiveSlabs: IncentiveSlab[];
  products: ProductCatalogItem[];
  onUpsertTarget: (payload: {
    mr: UserProfile;
    monthKey: string;
    salesTarget: number;
    salesAchieved: number;
    doctorCallsTarget: number;
    chemistCallsTarget: number;
  }) => void;
  initialMode?: 'overview' | 'setting';
}

export function TargetsView({
  user,
  visibleUsers,
  visibleReports,
  targets,
  incentiveSlabs,
  onUpsertTarget,
  initialMode = 'overview',
}: TargetsViewProps) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const currentMonth = todayKey.slice(0, 7);
  const monthLabel = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const mrList = useMemo(
    () => visibleUsers.filter((u) => u.isActive && !u.blocked && u.role === 'MR'),
    [visibleUsers]
  );

  const [selectedMrId, setSelectedMrId] = useState<string>(
    user.role === 'MR' ? user.uid : mrList[0]?.uid ?? ''
  );
  const effectiveSelectedMrId = useMemo(() => {
    if (user.role === 'MR') return user.uid;
    return mrList.some((m) => m.uid === selectedMrId) ? selectedMrId : (mrList[0]?.uid ?? '');
  }, [user.role, user.uid, mrList, selectedMrId]);

  const activeTarget = useMemo(() => {
    const idToMatch = effectiveSelectedMrId;
    return (
      targets.find((tgt) => tgt.isActive && tgt.mrId === idToMatch && tgt.monthKey === currentMonth) ??
      targets.find((tgt) => tgt.isActive && tgt.mrId === idToMatch) ??
      targets[0]
    );
  }, [targets, effectiveSelectedMrId, currentMonth]);

  const selectedMr = useMemo(
    () => visibleUsers.find((u) => u.uid === (activeTarget?.mrId ?? effectiveSelectedMrId)) ?? user,
    [visibleUsers, activeTarget, effectiveSelectedMrId, user]
  );

  const progress = useMemo(() => {
    if (!activeTarget) return null;
    return computeTargetProgress(activeTarget, visibleReports, incentiveSlabs, todayKey);
  }, [activeTarget, visibleReports, incentiveSlabs, todayKey]);

  const [mode, setMode] = useState<'overview' | 'setting'>(initialMode);
  const [milestoneOpen, setMilestoneOpen] = useState(false);

  const [formMrId, setFormMrId] = useState(mrList[0]?.uid ?? '');
  const effectiveFormMrId = mrList.some((m) => m.uid === formMrId)
    ? formMrId
    : (mrList[0]?.uid ?? '');
  const [salesTargetInput, setSalesTargetInput] = useState(
    String(activeTarget?.salesTarget ?? 500000)
  );
  const [salesAchievedInput, setSalesAchievedInput] = useState(
    String(activeTarget?.salesAchieved ?? 384000)
  );
  const [docTargetInput, setDocTargetInput] = useState(
    String(activeTarget?.doctorCallsTarget ?? 240)
  );
  const [chemTargetInput, setChemTargetInput] = useState(
    String(activeTarget?.chemistCallsTarget ?? 120)
  );
  const [publishedToast, setPublishedToast] = useState<string | null>(null);

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const mr = mrList.find((m) => m.uid === effectiveFormMrId) ?? mrList[0];
    if (!mr) return;
    onUpsertTarget({
      mr,
      monthKey: currentMonth,
      salesTarget: Math.max(10000, Number(salesTargetInput) || 500000),
      salesAchieved: Math.max(0, Number(salesAchievedInput) || 0),
      doctorCallsTarget: Math.max(20, Number(docTargetInput) || 240),
      chemistCallsTarget: Math.max(10, Number(chemTargetInput) || 120),
    });
    setSelectedMrId(mr.uid);
    setPublishedToast(`Target published for ${mr.name}`);
    setTimeout(() => {
      setPublishedToast(null);
      setMode('overview');
    }, 1100);
  };

  const weeklyBars = useMemo(() => {
    const scopedMrReports = visibleReports.filter((r) => r.mrId === selectedMr.uid);
    const dailyGoal = Math.max(1, (selectedMr.dailyDoctorTarget || 10) + (selectedMr.dailyChemistTarget || 6));
    return computeLast6DaysCallSeries(scopedMrReports, todayKey, dailyGoal).map((b) => ({
      label: b.label,
      pct: b.pct,
      isHighlight: b.isHighlight,
    }));
  }, [visibleReports, selectedMr.uid, selectedMr.dailyDoctorTarget, selectedMr.dailyChemistTarget, todayKey]);

  // Compute next milestone slab
  const nextMilestone = useMemo(() => {
    if (!activeTarget || !progress) return null;
    const sorted = [...incentiveSlabs]
      .filter((s) => s.isActive)
      .sort((a, b) => a.minAchievementPct - b.minAchievementPct);
    const higher = sorted.find((s) => s.minAchievementPct > progress.salesPct);
    if (!higher) {
      return {
        pct: 100,
        neededAmount: Math.max(0, activeTarget.salesTarget - activeTarget.salesAchieved),
        bonusAmount: sorted[sorted.length - 1]?.bonusAmount ?? progress.estimatedIncentive,
      };
    }
    const thresholdSales = Math.round((higher.minAchievementPct / 100) * activeTarget.salesTarget);
    return {
      pct: higher.minAchievementPct,
      neededAmount: Math.max(0, thresholdSales - activeTarget.salesAchieved),
      bonusAmount: higher.bonusAmount,
    };
  }, [activeTarget, progress, incentiveSlabs]);

  if (mode === 'setting' && user.role === 'ADMIN') {
    const formMr = mrList.find((m) => m.uid === effectiveFormMrId) ?? mrList[0];
    return (
      <form onSubmit={handleSaveTarget} className="space-y-4">
        <div className="flex items-center justify-between gap-2 pt-1">
          <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight">
            Set a focused monthly target
          </h2>
          <button
            type="button"
            onClick={() => setMode('overview')}
            className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300"
          >
            Overview
          </button>
        </div>

        <div className="figma-card p-4 space-y-1">
          <p className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400">Period</p>
          <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">{monthLabel}</p>
        </div>

        <div className="figma-card p-4 space-y-1.5">
          <label
            htmlFor="ts-mr"
            className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
          >
            Territory / Representative
          </label>
          <select
            id="ts-mr"
            value={effectiveFormMrId}
            onChange={(e) => {
              const id = e.target.value;
              setFormMrId(id);
              const existing = targets.find((t) => t.isActive && t.mrId === id);
              if (existing) {
                setSalesTargetInput(String(existing.salesTarget));
                setSalesAchievedInput(String(existing.salesAchieved));
                setDocTargetInput(String(existing.doctorCallsTarget));
                setChemTargetInput(String(existing.chemistCallsTarget));
              }
            }}
            className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
          >
            {mrList.map((mr) => (
              <option key={mr.uid} value={mr.uid} className="bg-white dark:bg-slate-900">
                {mr.hq} / {mr.name}
              </option>
            ))}
          </select>
        </div>

        <div className="figma-card p-4 space-y-1.5">
          <label
            htmlFor="ts-sales"
            className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
          >
            Sales target (₹)
          </label>
          <input
            id="ts-sales"
            type="number"
            min={10000}
            value={salesTargetInput}
            onChange={(e) => setSalesTargetInput(e.target.value)}
            className="w-full bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
            required
          />
        </div>

        <div className="figma-card p-4 space-y-1.5">
          <label
            htmlFor="ts-achieved"
            className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
          >
            Current sales achieved (₹)
          </label>
          <input
            id="ts-achieved"
            type="number"
            min={0}
            value={salesAchievedInput}
            onChange={(e) => setSalesAchievedInput(e.target.value)}
            className="w-full bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
            required
          />
        </div>

        <div className="figma-card p-4 space-y-1.5">
          <label
            htmlFor="ts-doc"
            className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
          >
            Doctor calls target
          </label>
          <input
            id="ts-doc"
            type="number"
            min={20}
            value={docTargetInput}
            onChange={(e) => setDocTargetInput(e.target.value)}
            className="w-full bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
            required
          />
        </div>

        <div className="figma-card p-4 space-y-1.5">
          <label
            htmlFor="ts-chem"
            className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
          >
            Chemist calls target
          </label>
          <input
            id="ts-chem"
            type="number"
            min={10}
            value={chemTargetInput}
            onChange={(e) => setChemTargetInput(e.target.value)}
            className="w-full bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
            required
          />
        </div>

        {publishedToast && (
          <div className="rounded-full bg-[#2E7D32] text-white px-5 py-3 text-center text-[13px] font-semibold">
            {publishedToast}
          </div>
        )}

        <button
          type="submit"
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
        >
          Publish target
        </button>

        <div className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center text-center">
          <span className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300">
            Changes notify {formMr ? formMr.name : 'the MR'} and manager
          </span>
        </div>
      </form>
    );
  }

  const lakhAchieved = ((activeTarget?.salesAchieved ?? 0) / 100000).toFixed(2);
  const lakhTarget = ((activeTarget?.salesTarget ?? 0) / 100000).toFixed(2);

  return (
    <div className="space-y-4">
      {/* Top Mint Pill */}
      <div className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center">
        <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
          {monthLabel.toUpperCase()} · {selectedMr.hq.toUpperCase()}
        </span>
      </div>

      {/* Manager/Admin Controls */}
      {user.role !== 'MR' && (
        <div className="flex items-center gap-2">
          {mrList.length > 0 && (
            <div className="flex-1 figma-card px-4 py-2.5">
              <select
                aria-label="Select MR target view"
                value={activeTarget?.mrId ?? effectiveSelectedMrId}
                onChange={(e) => setSelectedMrId(e.target.value)}
                className="w-full bg-transparent text-[13px] font-semibold text-[#0D2626] dark:text-white focus:outline-none"
              >
                {mrList.map((mr) => (
                  <option key={mr.uid} value={mr.uid} className="bg-white dark:bg-slate-900">
                    {mr.name} ({mr.hq})
                  </option>
                ))}
              </select>
            </div>
          )}
          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setMode('setting')}
              className="min-h-[46px] px-4 rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold shrink-0"
            >
              Set target
            </button>
          )}
        </div>
      )}

      {!activeTarget || !progress ? (
        <EmptyStateCard
          title="No monthly target configured"
          subtitle="Monthly sales and call targets for this territory appear once published."
        />
      ) : (
        <>
          {/* Monthly Achievement Card */}
          <section className="figma-card p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
              MONTHLY ACHIEVEMENT
            </p>
            <p className="text-[30px] font-bold text-[#0D2626] dark:text-white tabular-nums leading-tight">
              ₹{lakhAchieved} lakh
            </p>
            <p className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
              {progress.salesPct}% of ₹{lakhTarget} lakh target · {progress.daysLeft} days left
            </p>
          </section>

          {/* Weekly Bar Chart */}
          <WeeklyBarChart
            title="Target vs achievement"
            subtitle={`₹${lakhAchieved}L achieved / ₹${lakhTarget}L target`}
            footer="Cumulative attainment · Target 100%"
            bars={weeklyBars}
          />

          {/* Incentive Estimate Card */}
          <section className="figma-card p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
              INCENTIVE ESTIMATE
            </p>
            <p className="text-[30px] font-bold text-[#0D2626] dark:text-white tabular-nums leading-tight">
              ₹{progress.estimatedIncentive.toLocaleString()}
            </p>
            <p className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300">
              {progress.slabLabel} · Subject to final policy validation
            </p>
          </section>

          {/* Next Milestone Expandable Chevron Card */}
          {nextMilestone && (
            <div className="figma-card p-4 space-y-3">
              <button
                type="button"
                onClick={() => setMilestoneOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-3 text-left"
              >
                <div className="space-y-0.5">
                  <p className="text-[16px] font-bold text-[#0D2626] dark:text-slate-100">
                    Next milestone · {nextMilestone.pct}%
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                    ₹{nextMilestone.neededAmount.toLocaleString()} more to unlock ₹
                    {nextMilestone.bonusAmount.toLocaleString()} estimate
                  </p>
                </div>
                {milestoneOpen ? (
                  <ChevronDown className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                ) : (
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                )}
              </button>

              {milestoneOpen && (
                <div className="pt-3 border-t border-[#E5ECEA] dark:border-slate-800 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
                    Product breakdown ({progress.doctorCallsDone} Dr · {progress.chemistCallsDone} Ch calls)
                  </p>
                  {activeTarget.productTargets.map((prod) => {
                    const pct = Math.min(
                      100,
                      Math.round((prod.achievedUnits / Math.max(prod.targetUnits, 1)) * 100)
                    );
                    return (
                      <div key={prod.drugId} className="space-y-1">
                        <div className="flex items-center justify-between text-[12px] tabular-nums">
                          <span className="font-semibold text-[#0D2626] dark:text-slate-200">
                            {prod.drugName}
                          </span>
                          <span className="text-[#5F706F] dark:text-slate-400">
                            {prod.achievedUnits} / {prod.targetUnits} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E8F1F0] dark:bg-slate-800 overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.4 }}
                            className={`h-full rounded-full ${
                              pct >= 100 ? 'bg-[#0B5D5E]' : 'bg-[#E5A03B]'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
