import { useState } from 'react';
import { Check, ChevronRight, Lock, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { canApproveEdit, canEditReport, canRequestEdit } from '../utils/domainRules';
import type {
  AppLanguage,
  CallReport,
  ReportStatus,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

const PAGE_SIZE = 8;

interface VisitsViewProps {
  user: UserProfile;
  language: AppLanguage;
  reports: CallReport[];
  onNewVisit: () => void;
  onEditDraft: (report: CallReport) => void;
  onRequestEdit: (report: CallReport, reason: string) => void;
  onApproveEdit: (report: CallReport) => void;
}

export function VisitsView({
  user,
  reports,
  onNewVisit,
  onEditDraft,
  onRequestEdit,
  onApproveEdit,
}: VisitsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('ALL');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [requestMode, setRequestMode] = useState(false);
  const [reasonInput, setReasonInput] = useState('');
  const [page, setPage] = useState(1);

  const filtered = reports
    .filter((r) => r.isActive)
    .filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter))
    .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime));

  const visibleReports = filtered.slice(0, page * PAGE_SIZE);

  const selectedReport = selectedReportId
    ? reports.find((r) => r.id === selectedReportId) ?? null
    : null;

  const formatReportDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.replace('T', ' · ');
    const datePart = d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${datePart} · ${timePart}`;
  };

  if (selectedReport) {
    const editable = canEditReport(user, selectedReport);
    const requestable = canRequestEdit(user, selectedReport);
    const approvable = canApproveEdit(user, selectedReport);
    const totalSamplesText =
      selectedReport.samplesGiven.length > 0
        ? selectedReport.samplesGiven
            .map((s) => `${s.drugName} · ${s.quantity} ${s.unit === 'STRIP' ? 'packs' : 'bottles'}`)
            .join(' · ')
        : 'No samples distributed';

    const statusBadgeText =
      selectedReport.status === 'SUBMITTED'
        ? 'SUBMITTED · LOCKED'
        : selectedReport.status === 'DRAFT'
          ? 'DRAFT · AUTO-SAVED'
          : selectedReport.status === 'EDIT_REQUESTED'
            ? 'EDIT REQUESTED · PENDING ASM'
            : 'EDIT APPROVED · UNLOCKED';

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setSelectedReportId(null);
              setRequestMode(false);
            }}
            className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 hover:underline min-h-[36px]"
          >
            ← All call reports
          </button>
        </div>

        <div
          className={`w-full min-h-[46px] rounded-full px-5 flex items-center justify-center ${
            selectedReport.status === 'SUBMITTED'
              ? 'bg-white dark:bg-[#111A1C] border border-[#2E7D32]/30 text-[#2E7D32] dark:text-emerald-400'
              : 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300'
          }`}
        >
          <span className="text-[12px] font-bold uppercase tracking-wider">
            {statusBadgeText}
          </span>
        </div>

        <div className="figma-card p-5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            REPORT {selectedReport.id.toUpperCase()}
          </p>
          <h3 className="text-[20px] font-bold text-[#0D2626] dark:text-white">
            {selectedReport.providerName}
          </h3>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
            {formatReportDate(selectedReport.visitDateTime)}
          </p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
            {selectedReport.locationLabel || selectedReport.region}
          </p>
        </div>

        <div className="figma-card p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              Products discussed
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              {selectedReport.productsDetailed.join(' · ') || 'None'}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
        </div>

        <div className="figma-card p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              Samples given
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {totalSamplesText}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
        </div>

        <div className="figma-card p-5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            VISIT NOTES
          </p>
          <p className="text-[17px] font-bold text-[#0D2626] dark:text-white">
            {selectedReport.notes ? 'Clinical discussion logged' : 'Visit completed'}
          </p>
          <p className="text-[14px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
            {selectedReport.notes || 'No additional remarks added during this round.'}
          </p>
          {selectedReport.editReason && (
            <p className="text-[12px] text-[#C85A17] pt-1">
              Edit reason: {selectedReport.editReason}
            </p>
          )}
        </div>

        {selectedReport.locked && (
          <div className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] text-white px-5 flex items-center justify-center gap-2 font-semibold text-[14px]">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Report submitted. Editing is locked.</span>
          </div>
        )}

        <div className="space-y-2.5">
          {editable && (
            <button
              type="button"
              onClick={() => onEditDraft(selectedReport)}
              className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
            >
              {selectedReport.status === 'EDIT_APPROVED' ? 'Edit & Resubmit' : 'Open Draft'}
            </button>
          )}

          {requestable && !requestMode && (
            <button
              type="button"
              onClick={() => {
                setRequestMode(true);
                setReasonInput('');
              }}
              className="w-full min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px] flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Request edit unlock from ASM</span>
            </button>
          )}

          {approvable && (
            <button
              type="button"
              onClick={() => onApproveEdit(selectedReport)}
              className="w-full min-h-[52px] rounded-full bg-[#E5A03B] text-[#0D2626] font-bold text-[15px]"
            >
              Approve Edit Unlock
            </button>
          )}

          {requestMode && (
            <div className="figma-card p-4 space-y-3">
              <input
                type="text"
                aria-label="Reason for ASM Edit Approval"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Reason for ASM edit approval..."
                className="w-full min-h-[46px] rounded-2xl border border-[#E5ECEA] dark:border-slate-700 bg-[#F6F9F8] dark:bg-slate-900 px-3.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (reasonInput.trim().length >= 4) {
                      onRequestEdit(selectedReport, reasonInput.trim());
                      setRequestMode(false);
                    }
                  }}
                  className="min-h-[48px] rounded-full bg-[#0B5D5E] text-white text-sm font-semibold"
                >
                  Send to ASM
                </button>
                <button
                  type="button"
                  onClick={() => setRequestMode(false)}
                  className="min-h-[48px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-sm font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={statusFilter}
        onChange={(next) => {
          setStatusFilter(next);
          setPage(1);
        }}
        options={[
          { id: 'ALL', label: 'All' },
          { id: 'DRAFT', label: 'Drafts' },
          { id: 'SUBMITTED', label: 'Locked' },
          { id: 'EDIT_REQUESTED', label: 'Pending' },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyStateCard
          title="No call reports in this filter"
          subtitle="Log a doctor or chemist visit, or switch filters to review submitted reports."
          actionLabel="New call report"
          onAction={onNewVisit}
        />
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const totalSamples = report.samplesGiven.reduce((acc, s) => acc + s.quantity, 0);
            const isLocked = report.status === 'SUBMITTED';
            return (
              <motion.button
                key={report.id}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setSelectedReportId(report.id)}
                className={`w-full figma-card p-4 flex items-center justify-between gap-3 text-left transition-colors ${
                  report.status === 'EDIT_REQUESTED' ? 'border-[#C85A17]' : ''
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                    {isLocked
                      ? 'SUBMITTED · LOCKED'
                      : report.status === 'DRAFT'
                        ? 'DRAFT'
                        : report.status === 'EDIT_REQUESTED'
                          ? 'PENDING ASM UNLOCK'
                          : 'EDIT APPROVED'}
                  </p>
                  <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                    {report.providerName}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums truncate">
                    {formatReportDate(report.visitDateTime)} · {totalSamples} samples
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
              </motion.button>
            );
          })}
          {filtered.length > visibleReports.length && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold"
            >
              Load more ({filtered.length - visibleReports.length} remaining)
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onNewVisit}
        className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>New call report</span>
      </button>
    </div>
  );
}
