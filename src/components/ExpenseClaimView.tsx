import React, { useMemo, useState } from 'react';
import { ChevronRight, FileText, Lock } from 'lucide-react';
import { compressImageToUnder200Kb } from '../utils/imageCompression';
import {
  calculateTravelExpenseFromTourPlan,
  canEditExpense,
  canRequestExpenseEdit,
} from '../utils/domainRules';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';
import type {
  ExpenseCategory,
  ExpenseClaim,
  TourPlan,
  UserProfile,
} from '../types/fieldForce';

interface ExpenseClaimViewProps {
  user: UserProfile;
  claims: ExpenseClaim[];
  tourPlans: TourPlan[];
  perKmRate: number;
  onSaveClaim: (
    payload: {
      id?: string;
      category: ExpenseCategory;
      dateKey: string;
      amount: number;
      distanceKm?: number;
      ratePerKm?: number;
      autoCalculatedTravel?: boolean;
      billPhotoDataUrl?: string;
      billPhotoKb?: number;
      notes: string;
    },
    submit: boolean
  ) => void;
  onRequestExpenseEdit: (claim: ExpenseClaim, reason: string) => void;
  onMarkPaid: (claim: ExpenseClaim) => void;
}

const PAGE_SIZE = 6;

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  TRAVEL: 'Travel · Local conveyance',
  FOOD: 'Food · Daily allowance',
  OTHER: 'Other · Miscellaneous',
};

export function ExpenseClaimView({
  user,
  claims,
  tourPlans,
  perKmRate,
  onSaveClaim,
  onRequestExpenseEdit,
  onMarkPaid,
}: ExpenseClaimViewProps) {
  const activeClaims = useMemo(
    () => claims.filter((c) => c.isActive).sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [claims]
  );

  const [tab, setTab] = useState<'new' | 'claims'>('new');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [category, setCategory] = useState<ExpenseCategory>('TRAVEL');
  const [dateKey, setDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualAmount, setManualAmount] = useState<string>(() => {
    const calc = calculateTravelExpenseFromTourPlan(
      user.uid,
      new Date().toISOString().slice(0, 10),
      tourPlans,
      perKmRate
    );
    return calc.amount > 0 ? String(calc.amount) : '1250';
  });
  const [billPhotoDataUrl, setBillPhotoDataUrl] = useState<string | undefined>(undefined);
  const [billPhotoKb, setBillPhotoKb] = useState<number | undefined>(undefined);
  const [compressing, setCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notes, setNotes] = useState(`${user.hq} field travel`);
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);

  const [editReqTargetId, setEditReqTargetId] = useState<string | null>(null);
  const [editReqReason, setEditReqReason] = useState('');

  const travelCalc = useMemo(
    () =>
      category === 'TRAVEL'
        ? calculateTravelExpenseFromTourPlan(user.uid, dateKey, tourPlans, perKmRate)
        : { distanceKm: 0, ratePerKm: 0, amount: 0 },
    [category, user.uid, dateKey, tourPlans, perKmRate]
  );

  const effectiveAmount = Number(manualAmount) || (category === 'TRAVEL' ? travelCalc.amount : 0);

  const cycleCategory = () => {
    const order: ExpenseCategory[] = ['TRAVEL', 'FOOD', 'OTHER'];
    const next = order[(order.indexOf(category) + 1) % order.length];
    setCategory(next);
    if (next === 'TRAVEL') {
      const calc = calculateTravelExpenseFromTourPlan(user.uid, dateKey, tourPlans, perKmRate);
      if (calc.amount > 0) setManualAmount(String(calc.amount));
    }
  };

  const openEditClaim = (c: ExpenseClaim) => {
    setEditingId(c.id);
    setCategory(c.category);
    setDateKey(c.dateKey);
    setManualAmount(String(c.amount));
    setBillPhotoDataUrl(c.billPhotoDataUrl);
    setBillPhotoKb(c.billPhotoKb);
    setUploadError(null);
    setNotes(c.notes);
    setTab('new');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setUploadError(null);
    try {
      const compressed = await compressImageToUnder200Kb(file);
      setBillPhotoDataUrl(compressed.dataUrl);
      setBillPhotoKb(compressed.kb);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to compress image under 200 KB.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitClaim = (submit: boolean) => {
    if (effectiveAmount <= 0) {
      setUploadError('Enter a valid amount greater than ₹0.');
      return;
    }
    const isAutoTravel = category === 'TRAVEL' && travelCalc.distanceKm > 0 && perKmRate > 0;
    onSaveClaim(
      {
        id: editingId,
        category,
        dateKey,
        amount: effectiveAmount,
        distanceKm: isAutoTravel ? travelCalc.distanceKm : undefined,
        ratePerKm: isAutoTravel ? perKmRate : undefined,
        autoCalculatedTravel: isAutoTravel,
        billPhotoDataUrl,
        billPhotoKb,
        notes: notes.trim() || `${category} claim`,
      },
      submit
    );
    setEditingId(undefined);
    setToast(submit ? 'Expense claim submitted & locked.' : 'Saved draft.');
    setTimeout(() => setToast(null), 2400);
    if (submit) setTab('claims');
  };

  const visibleClaims = activeClaims.slice(0, page * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={tab}
        onChange={setTab}
        options={[
          { id: 'new', label: 'New claim' },
          { id: 'claims', label: `My claims (${activeClaims.length})` },
        ]}
      />

      {toast && (
        <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
          {toast}
        </div>
      )}

      {tab === 'new' ? (
        <div className="space-y-3.5">
          {/* Expense Category Card */}
          <button
            type="button"
            onClick={cycleCategory}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="space-y-0.5">
              <p className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400">
                Expense category
              </p>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                {CATEGORY_LABELS[category]}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
          </button>

          {/* Amount Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="exp-amount"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              Amount
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[18px] font-bold text-[#0D2626] dark:text-white">₹</span>
              <input
                id="exp-amount"
                type="number"
                min={1}
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="w-full bg-transparent text-[18px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
              />
            </div>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              {category === 'TRAVEL' && travelCalc.distanceKm > 0 && perKmRate > 0
                ? `Tour plan: ${travelCalc.distanceKm} km × ₹${perKmRate}/km = ₹${travelCalc.amount}`
                : 'Enter the amount shown on your attached bill.'}
            </p>
          </div>

          {/* Date & Route Card */}
          <div className="figma-card p-4 space-y-2">
            <label
              htmlFor="exp-date"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              Date &amp; route
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                id="exp-date"
                type="date"
                value={dateKey}
                onChange={(e) => {
                  const next = e.target.value;
                  setDateKey(next);
                  if (category === 'TRAVEL') {
                    const calc = calculateTravelExpenseFromTourPlan(
                      user.uid,
                      next,
                      tourPlans,
                      perKmRate
                    );
                    if (calc.amount > 0) setManualAmount(String(calc.amount));
                  }
                }}
                className="bg-transparent text-[14px] font-bold text-[#0D2626] dark:text-white tabular-nums focus:outline-none"
              />
              <input
                type="text"
                aria-label="Route or expense notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Route or receipt note..."
                className="bg-transparent text-[14px] font-semibold text-[#0D2626] dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {/* Attach Bill Photo Card */}
          <label className="block figma-card p-4 cursor-pointer space-y-2">
            <FileText className="w-6 h-6 text-[#0B5D5E] dark:text-teal-300" aria-hidden="true" />
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">Attach bill photo</p>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              {compressing
                ? 'Compressing image under 200 KB...'
                : billPhotoKb
                  ? `Attached (${billPhotoKb} KB / 200 KB max)`
                  : 'Camera or gallery · JPG, PNG · Auto-compressed < 200 KB'}
            </p>
            <input
              type="file"
              accept="image/*"
              aria-label="Upload bill photo"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
            {billPhotoDataUrl && (
              <img
                src={billPhotoDataUrl}
                alt="Compressed receipt"
                className="w-16 h-16 rounded-xl object-cover border border-[#E5ECEA] mt-1"
              />
            )}
          </label>

          {uploadError && (
            <p className="text-[12px] font-medium text-[#B71C1C] px-1">{uploadError}</p>
          )}

          {/* Status Draft / Save Draft Pill */}
          <button
            type="button"
            onClick={() => handleSubmitClaim(false)}
            className="w-full min-h-[48px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[12px] font-bold uppercase tracking-wider"
          >
            STATUS · DRAFT (TAP TO SAVE)
          </button>

          {/* Submit Claim Pill */}
          <button
            type="button"
            onClick={() => handleSubmitClaim(true)}
            className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
          >
            Submit expense claim
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleClaims.length === 0 ? (
            <EmptyStateCard
              title="No expense claims yet"
              subtitle="Submit your daily TA/DA or travel claim with a compressed receipt."
              actionLabel="New claim"
              onAction={() => setTab('new')}
            />
          ) : (
            visibleClaims.map((claim) => {
              const editable = canEditExpense(user, claim);
              const requestable = canRequestExpenseEdit(user, claim);
              const canPay =
                claim.status === 'APPROVED' &&
                (user.role === 'ADMIN' || user.role === 'RM' || user.role === 'ASM');

              return (
                <article key={claim.id} className="figma-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                        {claim.category} · {claim.status}
                      </p>
                      <p className="text-[17px] font-bold text-[#0D2626] dark:text-white tabular-nums">
                        ₹{claim.amount.toLocaleString()}
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                        {claim.dateKey} · {claim.notes}
                      </p>
                    </div>
                    {claim.locked && (
                      <Lock className="w-4 h-4 text-[#0B5D5E] dark:text-teal-300 shrink-0 mt-1" />
                    )}
                  </div>

                  {claim.rejectionReason && (
                    <p className="text-[12px] text-[#B71C1C]">Reason: {claim.rejectionReason}</p>
                  )}

                  {(editable || requestable || canPay) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {editable && (
                        <button
                          type="button"
                          onClick={() => openEditClaim(claim)}
                          className="min-h-[42px] px-4 rounded-full bg-[#0B5D5E] text-white text-[12px] font-semibold"
                        >
                          {claim.status === 'EDIT_APPROVED' ? 'Edit & Submit' : 'Edit Claim'}
                        </button>
                      )}
                      {requestable && editReqTargetId !== claim.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditReqTargetId(claim.id);
                            setEditReqReason('');
                          }}
                          className="min-h-[42px] px-4 rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[12px] font-semibold"
                        >
                          Request edit
                        </button>
                      )}
                      {canPay && (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(claim)}
                          className="min-h-[42px] px-4 rounded-full bg-[#E5A03B] text-[#0D2626] text-[12px] font-semibold"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  )}

                  {editReqTargetId === claim.id && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        aria-label="Edit request reason"
                        value={editReqReason}
                        onChange={(e) => setEditReqReason(e.target.value)}
                        placeholder="Reason for edit approval..."
                        className="flex-1 min-h-[42px] rounded-full border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (editReqReason.trim().length >= 4) {
                            onRequestExpenseEdit(claim, editReqReason.trim());
                            setEditReqTargetId(null);
                          }
                        }}
                        className="min-h-[42px] px-4 rounded-full bg-[#0B5D5E] text-white text-[12px] font-semibold"
                      >
                        Send
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}

          {activeClaims.length > visibleClaims.length && (
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
            >
              Load more ({activeClaims.length - visibleClaims.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
