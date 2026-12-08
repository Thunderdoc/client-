import React, { useState } from 'react';
import { motion, type PanInfo } from 'motion/react';
import {
  canApproveEdit,
  canReviewExpense,
  canReviewLeave,
  canReviewTourPlan,
} from '../utils/domainRules';
import type {
  CallReport,
  ExpenseClaim,
  LeaveRequest,
  TourPlan,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

const APPROVAL_PAGE_SIZE = 8;

type ApprovalTab = 'expenses' | 'tourPlans' | 'leave' | 'callReports';

interface ApprovalsViewProps {
  user: UserProfile;
  expenses: ExpenseClaim[];
  tourPlans: TourPlan[];
  leaves: LeaveRequest[];
  callReports: CallReport[];
  onApproveExpense: (claim: ExpenseClaim) => void;
  onRejectExpense: (claim: ExpenseClaim, reason: string) => void;
  onApproveExpenseEdit: (claim: ExpenseClaim) => void;
  onApproveTourPlan: (plan: TourPlan) => void;
  onRejectTourPlan: (plan: TourPlan, reason: string) => void;
  onApproveTourPlanEdit: (plan: TourPlan) => void;
  onApproveLeave: (req: LeaveRequest) => void;
  onRejectLeave: (req: LeaveRequest, reason: string) => void;
  onApproveReportEdit: (report: CallReport) => void;
}

interface SwipeCardProps {
  id: string;
  tone: 'pending' | 'approved' | 'rejected';
  onSwipeRight: () => void;
  onSwipeLeft?: () => void;
  children: React.ReactNode;
}

function SwipeApprovalBox({
  id,
  tone,
  onSwipeRight,
  onSwipeLeft,
  children,
}: SwipeCardProps) {
  const [dragSide, setDragSide] = useState<'none' | 'right' | 'left'>('none');

  const handleDrag = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 35) setDragSide('right');
    else if (info.offset.x < -35 && onSwipeLeft) setDragSide('left');
    else setDragSide('none');
  };

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 85) onSwipeRight();
    else if (info.offset.x < -85 && onSwipeLeft) onSwipeLeft();
    setDragSide('none');
  };

  const borderClass =
    tone === 'approved'
      ? 'border-[1.5px] border-[#2E7D32] dark:border-emerald-500'
      : tone === 'rejected'
        ? 'border-[1.5px] border-[#B71C1C] dark:border-red-500'
        : 'border-[1.5px] border-[#C85A17] dark:border-amber-500';

  return (
    <div className="relative overflow-hidden rounded-[22px]">
      {dragSide !== 'none' && (
        <div
          className={`absolute inset-0 flex items-center px-5 text-xs font-bold ${
            dragSide === 'right'
              ? 'justify-start bg-[#2E7D32] text-white'
              : 'justify-end bg-[#B71C1C] text-white'
          }`}
        >
          {dragSide === 'right' ? 'Approve' : 'Reject'}
        </div>
      )}
      <motion.div
        key={id}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.32}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        className={`relative z-10 bg-white dark:bg-[#111A1C] ${borderClass} rounded-[22px] p-5 space-y-1.5 shadow-[0_2px_10px_rgba(11,31,30,0.04)] touch-pan-y cursor-grab active:cursor-grabbing`}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function ApprovalsView({
  user,
  expenses,
  tourPlans,
  leaves,
  callReports,
  onApproveExpense,
  onRejectExpense,
  onApproveExpenseEdit,
  onApproveTourPlan,
  onRejectTourPlan,
  onApproveTourPlanEdit,
  onApproveLeave,
  onRejectLeave,
  onApproveReportEdit,
}: ApprovalsViewProps) {
  const [tab, setTab] = useState<ApprovalTab>('expenses');
  const [rejectKey, setRejectKey] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [page, setPage] = useState(1);

  const pendingExpenses = expenses.filter(
    (c) =>
      c.isActive &&
      canReviewExpense(user, c) &&
      (c.status === 'SUBMITTED' || c.status === 'EDIT_REQUESTED')
  );
  const pendingTourPlans = tourPlans.filter(
    (p) =>
      p.isActive &&
      canReviewTourPlan(user, p) &&
      (p.status === 'SUBMITTED' || p.status === 'EDIT_REQUESTED')
  );
  const pendingLeaves = leaves.filter(
    (l) => l.isActive && canReviewLeave(user, l) && l.status === 'PENDING'
  );
  const pendingCallReports = callReports.filter(
    (r) => r.isActive && canApproveEdit(user, r) && r.status === 'EDIT_REQUESTED'
  );

  const totalPending =
    pendingExpenses.length +
    pendingTourPlans.length +
    pendingLeaves.length +
    pendingCallReports.length;

  const triggerWithFeedback = (
    itemId: string,
    kind: 'approved' | 'rejected',
    fn: () => void
  ) => {
    setFeedbackMap((prev) => ({ ...prev, [itemId]: kind }));
    setTimeout(() => {
      fn();
      setFeedbackMap((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }, 320);
  };

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={tab}
        onChange={(next) => {
          setTab(next);
          setRejectKey(null);
          setPage(1);
        }}
        options={[
          { id: 'expenses', label: 'Expenses', count: pendingExpenses.length },
          { id: 'tourPlans', label: 'Tour plans', count: pendingTourPlans.length },
          { id: 'leave', label: 'Leave', count: pendingLeaves.length },
          { id: 'callReports', label: 'Reports', count: pendingCallReports.length },
        ]}
      />

      <h3 className="text-[20px] font-bold text-[#0D2626] dark:text-white px-0.5 tabular-nums">
        Pending review · {totalPending}
      </h3>

      {tab === 'expenses' && (
        <div className="space-y-4">
          {pendingExpenses.length === 0 ? (
            <EmptyStateCard
              title="No pending expense claims"
              subtitle="All submitted travel and allowance claims in your team are reviewed."
            />
          ) : (
            pendingExpenses.slice(0, page * APPROVAL_PAGE_SIZE).map((claim) => {
              const isEditReq = claim.status === 'EDIT_REQUESTED';
              const tone = feedbackMap[claim.id] ?? 'pending';
              const eyebrowText =
                tone === 'approved'
                  ? 'APPROVED · JUST NOW'
                  : tone === 'rejected'
                    ? 'REJECTED · JUST NOW'
                    : `EXPENSE · ${claim.dateKey}`;
              const eyebrowColor =
                tone === 'approved'
                  ? 'text-[#2E7D32]'
                  : tone === 'rejected'
                    ? 'text-[#B71C1C]'
                    : 'text-[#C85A17]';

              const doApprove = () =>
                triggerWithFeedback(claim.id, 'approved', () =>
                  isEditReq ? onApproveExpenseEdit(claim) : onApproveExpense(claim)
                );

              return (
                <div key={claim.id} className="space-y-3">
                  <SwipeApprovalBox
                    id={claim.id}
                    tone={tone}
                    onSwipeRight={doApprove}
                    onSwipeLeft={
                      isEditReq
                        ? undefined
                        : () => {
                            setRejectKey(claim.id);
                            setRejectReason('');
                          }
                    }
                  >
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${eyebrowColor}`}>
                      {eyebrowText}
                    </p>
                    <p className="text-[20px] font-bold text-[#0D2626] dark:text-white tabular-nums">
                      ₹{claim.amount.toLocaleString()} · {claim.category === 'TRAVEL' ? 'Travel' : claim.category === 'FOOD' ? 'Daily allowance' : 'Other'}
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {claim.mrName} · {claim.region}
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {claim.notes || 'Field claim'}
                      {claim.billPhotoDataUrl ? ' · Bill attached' : ''}
                    </p>
                  </SwipeApprovalBox>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={doApprove}
                      className="min-h-[50px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
                    >
                      {isEditReq ? 'Unlock edit' : 'Approve'}
                    </button>
                    {!isEditReq && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectKey(claim.id);
                          setRejectReason('');
                        }}
                        className="min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px]"
                      >
                        Reject
                      </button>
                    )}
                  </div>

                  {rejectKey === claim.id && (
                    <RejectBox
                      value={rejectReason}
                      onChange={setRejectReason}
                      onConfirm={() => {
                        if (rejectReason.trim().length >= 3) {
                          const r = rejectReason.trim();
                          setRejectKey(null);
                          triggerWithFeedback(claim.id, 'rejected', () =>
                            onRejectExpense(claim, r)
                          );
                        }
                      }}
                      onCancel={() => setRejectKey(null)}
                    />
                  )}
                </div>
              );
            })
          )}
          {pendingExpenses.length > page * APPROVAL_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              Load more ({pendingExpenses.length - page * APPROVAL_PAGE_SIZE} remaining)
            </button>
          )}
        </div>
      )}

      {tab === 'tourPlans' && (
        <div className="space-y-4">
          {pendingTourPlans.length === 0 ? (
            <EmptyStateCard
              title="No pending tour plans"
              subtitle="Your team's monthly tour plans are up to date."
            />
          ) : (
            pendingTourPlans.slice(0, page * APPROVAL_PAGE_SIZE).map((plan) => {
              const isEditReq = plan.status === 'EDIT_REQUESTED';
              const tone = feedbackMap[plan.id] ?? 'pending';
              const doApprove = () =>
                triggerWithFeedback(plan.id, 'approved', () =>
                  isEditReq ? onApproveTourPlanEdit(plan) : onApproveTourPlan(plan)
                );

              return (
                <div key={plan.id} className="space-y-3">
                  <SwipeApprovalBox
                    id={plan.id}
                    tone={tone}
                    onSwipeRight={doApprove}
                    onSwipeLeft={
                      isEditReq
                        ? undefined
                        : () => {
                            setRejectKey(plan.id);
                            setRejectReason('');
                          }
                    }
                  >
                    <p
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        tone === 'approved'
                          ? 'text-[#2E7D32]'
                          : tone === 'rejected'
                            ? 'text-[#B71C1C]'
                            : 'text-[#C85A17]'
                      }`}
                    >
                      {tone === 'approved'
                        ? 'APPROVED · JUST NOW'
                        : tone === 'rejected'
                          ? 'REJECTED · JUST NOW'
                          : `TOUR PLAN · ${plan.monthKey}`}
                    </p>
                    <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                      {plan.mrName} · {plan.days.length} planned days
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {plan.region} {plan.editReason ? `· ${plan.editReason}` : ''}
                    </p>
                  </SwipeApprovalBox>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={doApprove}
                      className="min-h-[50px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
                    >
                      {isEditReq ? 'Unlock plan' : 'Approve'}
                    </button>
                    {!isEditReq && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectKey(plan.id);
                          setRejectReason('');
                        }}
                        className="min-h-[50px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] font-semibold text-[15px]"
                      >
                        Reject
                      </button>
                    )}
                  </div>

                  {rejectKey === plan.id && (
                    <RejectBox
                      value={rejectReason}
                      onChange={setRejectReason}
                      onConfirm={() => {
                        if (rejectReason.trim().length >= 3) {
                          const r = rejectReason.trim();
                          setRejectKey(null);
                          triggerWithFeedback(plan.id, 'rejected', () =>
                            onRejectTourPlan(plan, r)
                          );
                        }
                      }}
                      onCancel={() => setRejectKey(null)}
                    />
                  )}
                </div>
              );
            })
          )}
          {pendingTourPlans.length > page * APPROVAL_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              Load more ({pendingTourPlans.length - page * APPROVAL_PAGE_SIZE} remaining)
            </button>
          )}
        </div>
      )}

      {tab === 'leave' && (
        <div className="space-y-4">
          {pendingLeaves.length === 0 ? (
            <EmptyStateCard
              title="No pending leave requests"
              subtitle="All leave applications from your direct reports have been actioned."
            />
          ) : (
            pendingLeaves.slice(0, page * APPROVAL_PAGE_SIZE).map((req) => {
              const tone = feedbackMap[req.id] ?? 'pending';
              const doApprove = () =>
                triggerWithFeedback(req.id, 'approved', () => onApproveLeave(req));

              return (
                <div key={req.id} className="space-y-3">
                  <SwipeApprovalBox
                    id={req.id}
                    tone={tone}
                    onSwipeRight={doApprove}
                    onSwipeLeft={() => {
                      setRejectKey(req.id);
                      setRejectReason('');
                    }}
                  >
                    <p
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        tone === 'approved'
                          ? 'text-[#2E7D32]'
                          : tone === 'rejected'
                            ? 'text-[#B71C1C]'
                            : 'text-[#C85A17]'
                      }`}
                    >
                      {tone === 'approved'
                        ? 'APPROVED · JUST NOW'
                        : tone === 'rejected'
                          ? 'REJECTED · JUST NOW'
                          : `LEAVE · ${req.startDate}`}
                    </p>
                    <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                      {req.leaveTypeName} · {req.daysCount} days
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {req.userName} · {req.startDate} to {req.endDate}
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {req.reason}
                    </p>
                  </SwipeApprovalBox>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={doApprove}
                      className="min-h-[50px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectKey(req.id);
                        setRejectReason('');
                      }}
                      className="min-h-[50px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] font-semibold text-[15px]"
                    >
                      Reject
                    </button>
                  </div>

                  {rejectKey === req.id && (
                    <RejectBox
                      value={rejectReason}
                      onChange={setRejectReason}
                      onConfirm={() => {
                        if (rejectReason.trim().length >= 3) {
                          const r = rejectReason.trim();
                          setRejectKey(null);
                          triggerWithFeedback(req.id, 'rejected', () =>
                            onRejectLeave(req, r)
                          );
                        }
                      }}
                      onCancel={() => setRejectKey(null)}
                    />
                  )}
                </div>
              );
            })
          )}
          {pendingLeaves.length > page * APPROVAL_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              Load more ({pendingLeaves.length - page * APPROVAL_PAGE_SIZE} remaining)
            </button>
          )}
        </div>
      )}

      {tab === 'callReports' && (
        <div className="space-y-4">
          {pendingCallReports.length === 0 ? (
            <EmptyStateCard
              title="No pending call report edit requests"
              subtitle="Unlock requests appear here when an MR asks to correct a locked report."
            />
          ) : (
            pendingCallReports.slice(0, page * APPROVAL_PAGE_SIZE).map((rep) => {
              const tone = feedbackMap[rep.id] ?? 'pending';
              const doApprove = () =>
                triggerWithFeedback(rep.id, 'approved', () => onApproveReportEdit(rep));
              return (
                <div key={rep.id} className="space-y-3">
                  <SwipeApprovalBox id={rep.id} tone={tone} onSwipeRight={doApprove}>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
                      EDIT UNLOCK REQUEST
                    </p>
                    <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                      {rep.providerName}
                    </p>
                    <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
                      {rep.mrName} · {rep.editReason || 'Requested correction'}
                    </p>
                  </SwipeApprovalBox>
                  <button
                    type="button"
                    onClick={doApprove}
                    className="w-full min-h-[50px] rounded-full bg-[#0B5D5E] text-white font-semibold text-[15px]"
                  >
                    Approve edit unlock
                  </button>
                </div>
              );
            })
          )}
          {pendingCallReports.length > page * APPROVAL_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              Load more ({pendingCallReports.length - page * APPROVAL_PAGE_SIZE} remaining)
            </button>
          )}
        </div>
      )}

      <div className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center text-center">
        <span className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300">
          Approve or Reject · tap or drag the action
        </span>
      </div>
    </div>
  );
}

function RejectBox({
  value,
  onChange,
  onConfirm,
  onCancel,
}: {
  value: string;
  onChange: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="figma-card p-4 space-y-2.5">
      <input
        type="text"
        aria-label="Rejection reason"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Short rejection reason..."
        className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] dark:border-slate-700 bg-[#F6F9F8] dark:bg-slate-900 px-3.5 text-sm"
      />
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className="min-h-[44px] rounded-full bg-[#B71C1C] text-white text-sm font-semibold"
        >
          Confirm reject
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-sm font-semibold"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
