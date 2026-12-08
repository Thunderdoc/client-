import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { computeInclusiveDays, computeLeaveBalances } from '../utils/domainRules';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

const LEAVE_PAGE_SIZE = 8;
import type {
  HolidayItem,
  LeaveRequest,
  LeaveTypeConfig,
  RegionName,
  UserProfile,
} from '../types/fieldForce';

interface LeaveViewProps {
  user: UserProfile;
  leaveTypes: LeaveTypeConfig[];
  leaveRequests: LeaveRequest[];
  holidays: HolidayItem[];
  onSubmitLeave: (payload: {
    leaveType: LeaveTypeConfig;
    startDate: string;
    endDate: string;
    daysCount: number;
    reason: string;
  }) => void;
  onAddHoliday?: (payload: { dateKey: string; name: string; region: RegionName }) => void;
  approverName?: string;
}

export function LeaveView({
  user,
  leaveTypes,
  leaveRequests,
  holidays,
  onSubmitLeave,
  onAddHoliday,
  approverName,
}: LeaveViewProps) {
  const activeTypes = useMemo(() => leaveTypes.filter((lt) => lt.isActive), [leaveTypes]);
  const [subTab, setSubTab] = useState<'request' | 'history' | 'holidays'>('request');
  const [leaveTypeId, setLeaveTypeId] = useState(activeTypes[0]?.id ?? 'lt-cl');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [holidayFormOpen, setHolidayFormOpen] = useState(false);
  const [holDate, setHolDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [holName, setHolName] = useState('');
  const [holRegion, setHolRegion] = useState<RegionName>('All');
  const [historyPage, setHistoryPage] = useState(1);
  const [holidaysPage, setHolidaysPage] = useState(1);

  const balances = useMemo(
    () => computeLeaveBalances(user.uid, activeTypes, leaveRequests),
    [user.uid, activeTypes, leaveRequests]
  );

  const totalRemainingDays = useMemo(
    () => balances.reduce((s, b) => s + b.remainingDays, 0),
    [balances]
  );

  const myRequests = useMemo(
    () =>
      leaveRequests
        .filter((r) => r.isActive && r.userId === user.uid)
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [leaveRequests, user.uid]
  );

  const sortedHolidays = useMemo(
    () => [...holidays].filter((h) => h.isActive).sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [holidays]
  );

  const calculatedDays = useMemo(() => {
    try {
      return computeInclusiveDays(startDate, endDate);
    } catch {
      return 0;
    }
  }, [startDate, endDate]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const lt = activeTypes.find((t) => t.id === leaveTypeId) ?? activeTypes[0];
    if (!lt) return;
    if (calculatedDays < 1) {
      setFormError('End date must be on or after start date.');
      return;
    }
    if (reason.trim().length < 3) {
      setFormError('Please enter a short reason.');
      return;
    }
    setFormError(null);
    onSubmitLeave({
      leaveType: lt,
      startDate,
      endDate,
      daysCount: calculatedDays,
      reason: reason.trim(),
    });
    setReason('');
    setSuccessMsg('Leave request sent for approval.');
    setTimeout(() => setSuccessMsg(null), 2400);
  };

  const handleCreateHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddHoliday || holName.trim().length < 2) return;
    onAddHoliday({ dateKey: holDate, name: holName.trim(), region: holRegion });
    setHolName('');
    setHolidayFormOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Available Balance Pill */}
      <div className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center">
        <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300 tabular-nums">
          AVAILABLE BALANCE · {totalRemainingDays} DAYS
        </span>
      </div>

      <SegmentedPill
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: 'request', label: 'Request' },
          { id: 'history', label: `History (${myRequests.length})` },
          { id: 'holidays', label: 'Holidays' },
        ]}
      />

      {successMsg && (
        <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
          {successMsg}
        </div>
      )}

      {subTab === 'request' && (
        <form onSubmit={handleApply} className="space-y-3.5">
          {/* Leave Type Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="lv-type"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              Leave type
            </label>
            <select
              id="lv-type"
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
            >
              {activeTypes.map((lt) => {
                const bal = balances.find((b) => b.leaveTypeId === lt.id);
                return (
                  <option key={lt.id} value={lt.id} className="bg-white dark:bg-slate-900">
                    {lt.name} ({bal?.remainingDays ?? lt.annualQuota}d left)
                  </option>
                );
              })}
            </select>
          </div>

          {/* From Date Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="lv-start"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              From date
            </label>
            <input
              id="lv-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
              required
            />
          </div>

          {/* To Date Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="lv-end"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              To date
            </label>
            <input
              id="lv-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
              required
            />
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              Choose the same date or a later date.
            </p>
          </div>

          {/* Reason Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="lv-reason"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              Reason
            </label>
            <input
              id="lv-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Family commitment or personal work..."
              className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
              required
            />
          </div>

          {/* Approver Card */}
          <div className="figma-card p-4 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                Approver · {approverName || 'Regional Manager'}
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Reporting manager · {user.region} region
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </div>

          {formError && <p className="text-[12px] font-medium text-[#B71C1C] px-1">{formError}</p>}

          <button
            type="submit"
            className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors tabular-nums"
          >
            Request {Math.max(1, calculatedDays)} {calculatedDays === 1 ? 'day' : 'days'} leave
          </button>
        </form>
      )}

      {subTab === 'history' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            {balances.map((b) => (
              <div key={b.leaveTypeId} className="figma-card p-3.5 text-center space-y-0.5">
                <p className="text-[11px] font-bold uppercase text-[#5F706F] dark:text-slate-400 truncate">
                  {b.code}
                </p>
                <p className="text-[18px] font-bold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
                  {b.remainingDays}/{b.annualQuota}
                </p>
              </div>
            ))}
          </div>

          {myRequests.length === 0 ? (
            <EmptyStateCard
              title="No leave requests submitted"
              subtitle="Check your quota above or submit a new leave request for manager approval."
              actionLabel="Request leave"
              onAction={() => setSubTab('request')}
            />
          ) : (
            <>
              {myRequests.slice(0, historyPage * LEAVE_PAGE_SIZE).map((req) => (
                <article key={req.id} className="figma-card p-4 space-y-1">
                  <p
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      req.status === 'APPROVED'
                        ? 'text-[#2E7D32]'
                        : req.status === 'REJECTED'
                          ? 'text-[#B71C1C]'
                          : 'text-[#C85A17]'
                    }`}
                  >
                    {req.status} · {req.daysCount}D
                  </p>
                  <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                    {req.leaveTypeName}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                    {req.startDate} to {req.endDate} · {req.reason}
                  </p>
                  {req.rejectionReason && (
                    <p className="text-[12px] text-[#B71C1C]">Note: {req.rejectionReason}</p>
                  )}
                </article>
              ))}
              {myRequests.length > historyPage * LEAVE_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setHistoryPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({myRequests.length - historyPage * LEAVE_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'holidays' && (
        <div className="space-y-3">
          {user.role === 'ADMIN' && onAddHoliday && (
            <button
              type="button"
              onClick={() => setHolidayFormOpen((v) => !v)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              {holidayFormOpen ? 'Close holiday form' : '+ Add holiday'}
            </button>
          )}

          {holidayFormOpen && user.role === 'ADMIN' && (
            <form onSubmit={handleCreateHoliday} className="figma-card p-4 space-y-3">
              <input
                type="date"
                aria-label="Holiday date"
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
                required
              />
              <input
                type="text"
                aria-label="Holiday name"
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                placeholder="Holiday title..."
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
                required
              />
              <select
                aria-label="Holiday region"
                value={holRegion}
                onChange={(e) => setHolRegion(e.target.value as RegionName)}
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[13px]"
              >
                <option value="All">All Regions</option>
                <option value="Bihar">Bihar</option>
                <option value="West Bengal">West Bengal</option>
              </select>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
              >
                Save holiday
              </button>
            </form>
          )}

          {sortedHolidays.length === 0 ? (
            <EmptyStateCard
              title="No holidays listed"
              subtitle="Regional holidays for Bihar & West Bengal will appear here."
            />
          ) : (
            <>
              {sortedHolidays.slice(0, holidaysPage * LEAVE_PAGE_SIZE).map((hol) => (
                <div key={hol.id} className="figma-card p-4 flex items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[15px] font-bold text-[#0D2626] dark:text-white truncate">
                      {hol.name}
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                      {hol.dateKey}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[11px] font-bold shrink-0">
                    {hol.region}
                  </span>
                </div>
              ))}
              {sortedHolidays.length > holidaysPage * LEAVE_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setHolidaysPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({sortedHolidays.length - holidaysPage * LEAVE_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
