import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { canReviewTourPlan } from '../utils/domainRules';
import type {
  DirectoryEntry,
  TourPlan,
  TourPlanDay,
  TourPlanStop,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

interface TourPlanViewProps {
  user: UserProfile;
  visibleUsers: UserProfile[];
  directory: DirectoryEntry[];
  tourPlans: TourPlan[];
  onSaveTourPlan: (
    targetMrId: string,
    monthKey: string,
    days: TourPlanDay[],
    submit: boolean
  ) => void;
  onApproveTourPlan: (plan: TourPlan) => void;
  onRejectTourPlan: (plan: TourPlan, reason: string) => void;
  onRequestTourPlanEdit: (plan: TourPlan, reason: string) => void;
  onApproveTourPlanEdit: (plan: TourPlan) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function TourPlanView({
  user,
  visibleUsers,
  directory,
  tourPlans,
  onSaveTourPlan,
  onApproveTourPlan,
  onRejectTourPlan,
  onRequestTourPlanEdit,
  onApproveTourPlanEdit,
}: TourPlanViewProps) {
  const mrList = useMemo(
    () => visibleUsers.filter((u) => u.isActive && !u.blocked && u.role === 'MR'),
    [visibleUsers]
  );

  const defaultMrId = user.role === 'MR' ? user.uid : mrList[0]?.uid ?? user.uid;
  const [selectedMrId, setSelectedMrId] = useState<string>(defaultMrId);
  const effectiveMrId = useMemo(() => {
    if (user.role === 'MR') return user.uid;
    return mrList.some((m) => m.uid === selectedMrId) ? selectedMrId : defaultMrId;
  }, [user.role, user.uid, mrList, selectedMrId, defaultMrId]);

  const [viewMode, setViewMode] = useState<'plan' | 'pending'>('plan');
  const [monthKey, setMonthKey] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [editingStopsOpen, setEditingStopsOpen] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [editReqReason, setEditReqReason] = useState('');
  const [showEditReqBox, setShowEditReqBox] = useState(false);
  const [pendingRejectPlanId, setPendingRejectPlanId] = useState<string | null>(null);
  const [pendingRejectReason, setPendingRejectReason] = useState('');
  const [pendingLimit, setPendingLimit] = useState(8);

  const activeMr = visibleUsers.find((u) => u.uid === effectiveMrId) ?? user;

  const existingPlan = useMemo(
    () =>
      tourPlans.find(
        (tp) => tp.isActive && tp.mrId === effectiveMrId && tp.monthKey === monthKey
      ),
    [tourPlans, effectiveMrId, monthKey]
  );

  const pendingPlans = useMemo(
    () =>
      tourPlans.filter(
        (tp) =>
          tp.isActive &&
          (tp.status === 'SUBMITTED' || tp.status === 'EDIT_REQUESTED') &&
          (user.role === 'MR' ? tp.mrId === user.uid : canReviewTourPlan(user, tp))
      ),
    [tourPlans, user]
  );

  const [draftDaysMap, setDraftDaysMap] = useState<Record<string, TourPlanDay[]>>({});
  const bufferKey = `${effectiveMrId}-${monthKey}`;
  const currentDays: TourPlanDay[] =
    draftDaysMap[bufferKey] ?? existingPlan?.days ?? [];

  const updateCurrentDays = (nextDays: TourPlanDay[]) => {
    setDraftDaysMap((prev) => ({ ...prev, [bufferKey]: nextDays }));
  };

  const canManagerReview = existingPlan ? canReviewTourPlan(user, existingPlan) : false;
  const isOwner = user.uid === effectiveMrId;
  const isLocked = Boolean(existingPlan?.locked);
  const canEditCalendar =
    user.role === 'ADMIN' ||
    (isOwner && !isLocked) ||
    (canManagerReview && existingPlan?.status === 'SUBMITTED');

  const selectedDay: TourPlanDay = currentDays.find((d) => d.dateKey === selectedDateKey) ?? {
    dateKey: selectedDateKey,
    area: activeMr.hq,
    distanceKm: 0,
    stops: [],
  };

  const scopedProviders = useMemo(
    () =>
      directory.filter(
        (d) =>
          d.isActive &&
          (d.assignedMrId === effectiveMrId || d.teamId === activeMr.teamId)
      ),
    [directory, effectiveMrId, activeMr.teamId]
  );

  const shiftMonth = (delta: number) => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    const nextMonth = d.toISOString().slice(0, 7);
    setMonthKey(nextMonth);
    setSelectedDateKey(`${nextMonth}-01`);
  };

  const calendarCells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const sunFirst = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const monOffset = (sunFirst + 6) % 7;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells: Array<{ dateKey: string; dayNum: number } | null> = [];
    for (let i = 0; i < monOffset; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dd = String(day).padStart(2, '0');
      cells.push({ dateKey: `${monthKey}-${dd}`, dayNum: day });
    }
    return cells;
  }, [monthKey]);

  const upsertSelectedDay = (patch: Partial<TourPlanDay>) => {
    if (!canEditCalendar) return;
    const updated: TourPlanDay = { ...selectedDay, ...patch };
    const others = currentDays.filter((d) => d.dateKey !== selectedDateKey);
    const cleaned =
      updated.stops.length === 0 && !updated.area.trim() && updated.distanceKm === 0
        ? others
        : [...others, updated].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    updateCurrentDays(cleaned);
  };

  const toggleStop = (entry: DirectoryEntry) => {
    if (!canEditCalendar) return;
    const exists = selectedDay.stops.some((s) => s.providerId === entry.id);
    const nextStops: TourPlanStop[] = exists
      ? selectedDay.stops.filter((s) => s.providerId !== entry.id)
      : [
          ...selectedDay.stops,
          {
            providerId: entry.id,
            providerName: entry.name,
            providerKind: entry.kind,
            specialty: entry.specialty,
            area: entry.area,
            scheduledTime: entry.kind === 'DOCTOR' ? '10:30 AM' : '05:00 PM',
          },
        ];
    upsertSelectedDay({ stops: nextStops });
  };

  const flashToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2200);
  };

  const monthLabel = new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const selectedDateHeading = new Date(`${selectedDateKey}T00:00:00Z`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  const selectedDayShort = new Date(`${selectedDateKey}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={viewMode}
        onChange={setViewMode}
        options={[
          { id: 'plan', label: 'My plan' },
          { id: 'pending', label: 'Pending approval', count: pendingPlans.length },
        ]}
      />

      {user.role !== 'MR' && mrList.length > 0 && (
        <div className="figma-card p-3.5 flex items-center justify-between gap-2">
          <label
            htmlFor="tp-mr-select"
            className="text-[13px] font-medium text-[#5F706F] dark:text-slate-400 shrink-0"
          >
            Representative
          </label>
          <select
            id="tp-mr-select"
            value={effectiveMrId}
            onChange={(e) => setSelectedMrId(e.target.value)}
            className="bg-transparent text-[14px] font-bold text-[#0D2626] dark:text-white focus:outline-none text-right"
          >
            {mrList.map((mr) => (
              <option key={mr.uid} value={mr.uid}>
                {mr.name} ({mr.hq})
              </option>
            ))}
          </select>
        </div>
      )}

      {existingPlan?.status === 'REJECTED' && existingPlan.rejectionReason && (
        <div className="figma-card border-[1.5px] border-[#C85A17] p-4 flex items-center gap-2 text-[13px] text-[#C85A17]">
          <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>ASM Note: {existingPlan.rejectionReason}</span>
        </div>
      )}

      {actionToast && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white px-5 flex items-center justify-center gap-2 text-[13px] font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast}</span>
        </motion.div>
      )}

      {viewMode === 'pending' ? (
        <div className="space-y-3">
          {pendingPlans.length === 0 ? (
            <EmptyStateCard
              title="No pending tour plans"
              subtitle="All submitted tour plans in your scope have been reviewed."
            />
          ) : (
            <>
              {pendingPlans.slice(0, pendingLimit).map((plan) => (
                <div key={plan.id} className="figma-card p-4 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
                    {plan.status} · {plan.monthKey}
                  </p>
                  <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                    {plan.mrName} · {plan.days.length} planned days
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                    {plan.region}
                  </p>
                  {canReviewTourPlan(user, plan) && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (plan.status === 'EDIT_REQUESTED') onApproveTourPlanEdit(plan);
                            else onApproveTourPlan(plan);
                            setPendingRejectPlanId(null);
                            flashToast(`Updated ${plan.mrName}'s tour plan.`);
                          }}
                          className="min-h-[44px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
                        >
                          {plan.status === 'EDIT_REQUESTED' ? 'Unlock edit' : 'Approve'}
                        </button>
                        {plan.status === 'SUBMITTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPendingRejectPlanId((cur) => (cur === plan.id ? null : plan.id));
                              setPendingRejectReason('');
                            }}
                            className="min-h-[44px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                      {pendingRejectPlanId === plan.id && (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            aria-label={`Rejection reason for ${plan.mrName}`}
                            value={pendingRejectReason}
                            onChange={(e) => setPendingRejectReason(e.target.value)}
                            placeholder="Reason for rejection (min 3 characters)..."
                            className="w-full min-h-[42px] rounded-2xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-sm"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setPendingRejectPlanId(null)}
                              className="min-h-[40px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[12px] font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={pendingRejectReason.trim().length < 3}
                              onClick={() => {
                                if (pendingRejectReason.trim().length < 3) return;
                                onRejectTourPlan(plan, pendingRejectReason.trim());
                                setPendingRejectPlanId(null);
                                setPendingRejectReason('');
                                flashToast(`Returned ${plan.mrName}'s tour plan.`);
                              }}
                              className="min-h-[40px] rounded-full bg-[#C85A17] text-white text-[12px] font-semibold disabled:opacity-50"
                            >
                              Confirm reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {pendingPlans.length > pendingLimit && (
                <button
                  type="button"
                  onClick={() => setPendingLimit((l) => l + 8)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Load more pending plans ({pendingPlans.length - pendingLimit} remaining)
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {/* Calendar Card matching Tour plan calendar@2x.png */}
          <div className="figma-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                {monthLabel}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => shiftMonth(-1)}
                  className="w-9 h-9 rounded-full hover:bg-[#E8F1F0] flex items-center justify-center text-[#0B5D5E]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => shiftMonth(1)}
                  className="w-9 h-9 rounded-full hover:bg-[#E8F1F0] flex items-center justify-center text-[#0B5D5E]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold text-[#5F706F] dark:text-slate-400">
              {WEEKDAYS.map((w, i) => (
                <div key={`${w}-${i}`} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-2 gap-x-1 text-center">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-9" />;
                const planned = currentDays.find((d) => d.dateKey === cell.dateKey);
                const isSelected = cell.dateKey === selectedDateKey;
                const hasStops = Boolean(planned && planned.stops.length > 0);
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`h-9 w-9 mx-auto rounded-full text-[14px] font-medium flex flex-col items-center justify-center transition-colors tabular-nums ${
                      isSelected
                        ? 'bg-[#0B5D5E] text-white font-bold'
                        : hasStops
                          ? 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-bold'
                          : 'text-[#0D2626] dark:text-slate-200 hover:bg-[#F6F9F8] dark:hover:bg-slate-800'
                    }`}
                  >
                    {cell.dayNum}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <p className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
                {selectedDayShort} · {selectedDay.stops.length} visits planned
              </p>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2E7D32]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Locked</span>
                </span>
              )}
            </div>
          </div>

          {/* Selected Date Stops */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h4 className="text-[19px] font-bold text-[#0D2626] dark:text-white">
                {selectedDateHeading}
              </h4>
              {canEditCalendar && (
                <button
                  type="button"
                  onClick={() => setEditingStopsOpen((v) => !v)}
                  className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 hover:underline min-h-[36px]"
                >
                  {editingStopsOpen ? 'Done editing' : 'Edit stops'}
                </button>
              )}
            </div>

            {selectedDay.stops.length === 0 ? (
              <button
                type="button"
                disabled={!canEditCalendar}
                onClick={() => setEditingStopsOpen(true)}
                className="w-full figma-card p-4 flex items-center justify-between text-left"
              >
                <div className="space-y-0.5">
                  <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                    No stops added for this day
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                    {canEditCalendar ? 'Tap to add doctors or chemists' : 'Plan is locked'}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#0B5D5E]" />
              </button>
            ) : (
              selectedDay.stops.map((stop) => (
                <div
                  key={stop.providerId}
                  className="figma-card p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                      {stop.providerName} · {stop.scheduledTime}
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate">
                      {selectedDay.area || stop.area} ·{' '}
                      {stop.providerKind === 'DOCTOR' ? 'Product follow-up' : 'Order collection'}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
                </div>
              ))
            )}

            {/* Collapsible Stop & Distance Editor */}
            {editingStopsOpen && canEditCalendar && (
              <div className="figma-card p-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="tp-area" className="text-[12px] font-medium text-[#5F706F]">
                      Area / HQ
                    </label>
                    <input
                      id="tp-area"
                      type="text"
                      value={selectedDay.area}
                      onChange={(e) => upsertSelectedDay({ area: e.target.value })}
                      className="w-full min-h-[42px] rounded-2xl border border-[#E5ECEA] dark:border-slate-700 bg-[#F6F9F8] dark:bg-slate-900 px-3 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tp-km" className="text-[12px] font-medium text-[#5F706F]">
                      Distance (km)
                    </label>
                    <input
                      id="tp-km"
                      type="number"
                      min={0}
                      max={1000}
                      value={selectedDay.distanceKm}
                      onChange={(e) =>
                        upsertSelectedDay({ distanceKm: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full min-h-[42px] rounded-2xl border border-[#E5ECEA] dark:border-slate-700 bg-[#F6F9F8] dark:bg-slate-900 px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {scopedProviders.map((entry) => {
                    const picked = selectedDay.stops.some((s) => s.providerId === entry.id);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => toggleStop(entry)}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-2xl border text-left flex items-center justify-between gap-2 ${
                          picked
                            ? 'bg-[#E8F1F0] border-[#0B5D5E] text-[#0D2626]'
                            : 'border-[#E5ECEA] dark:border-slate-800'
                        }`}
                      >
                        <span className="text-[13px] font-semibold truncate">
                          {entry.name} · {entry.area}
                        </span>
                        {picked && <Check className="w-4 h-4 text-[#0B5D5E] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-1">
            {isOwner && !isLocked && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSaveTourPlan(effectiveMrId, monthKey, currentDays, true);
                    flashToast('Tour plan submitted to ASM.');
                  }}
                  className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
                >
                  Submit tour plan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveTourPlan(effectiveMrId, monthKey, currentDays, false);
                    flashToast('Tour plan draft saved.');
                  }}
                  className="w-full min-h-[48px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Save draft
                </button>
              </>
            )}

            {isOwner && isLocked && existingPlan?.status === 'APPROVED' && (
              <button
                type="button"
                onClick={() => setShowEditReqBox((v) => !v)}
                className="w-full min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
              >
                Request edit unlock
              </button>
            )}

            {canManagerReview && existingPlan?.status === 'SUBMITTED' && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onApproveTourPlan({ ...existingPlan, days: currentDays });
                    flashToast('Tour plan approved & locked.');
                  }}
                  className="min-h-[52px] rounded-full bg-[#0B5D5E] text-white font-semibold text-[15px]"
                >
                  Approve & lock
                </button>
                <button
                  type="button"
                  onClick={() => setShowRejectBox((v) => !v)}
                  className="min-h-[52px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] font-semibold text-[15px]"
                >
                  Reject
                </button>
              </div>
            )}

            {canManagerReview && existingPlan?.status === 'EDIT_REQUESTED' && (
              <button
                type="button"
                onClick={() => {
                  onApproveTourPlanEdit(existingPlan);
                  flashToast('Tour plan unlocked for MR edit.');
                }}
                className="w-full min-h-[52px] rounded-full bg-[#E5A03B] text-[#0D2626] font-bold text-[15px]"
              >
                Approve edit unlock
              </button>
            )}

            {showRejectBox && existingPlan && (
              <div className="figma-card p-4 space-y-2.5">
                <input
                  type="text"
                  aria-label="Rejection reason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Short rejection reason..."
                  className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (rejectReason.trim().length >= 3) {
                      onRejectTourPlan(existingPlan, rejectReason.trim());
                      setShowRejectBox(false);
                      setRejectReason('');
                      flashToast('Tour plan rejected.');
                    }
                  }}
                  className="w-full min-h-[46px] rounded-full bg-[#C85A17] text-white text-sm font-semibold"
                >
                  Confirm rejection
                </button>
              </div>
            )}

            {showEditReqBox && existingPlan && (
              <div className="figma-card p-4 space-y-2.5">
                <input
                  type="text"
                  aria-label="Tour plan edit request reason"
                  value={editReqReason}
                  onChange={(e) => setEditReqReason(e.target.value)}
                  placeholder="Reason to unlock tour plan..."
                  className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (editReqReason.trim().length >= 4) {
                      onRequestTourPlanEdit(existingPlan, editReqReason.trim());
                      setShowEditReqBox(false);
                      setEditReqReason('');
                      flashToast('Edit unlock request sent.');
                    }
                  }}
                  className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-sm font-semibold"
                >
                  Send request
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
