import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Mic,
  MicOff,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { getSampleWarnings } from '../utils/domainRules';
import type {
  AppLanguage,
  CallReport,
  DirectoryEntry,
  ProductCatalogItem,
  SampleGiven,
  SampleStockBalance,
  SampleUnit,
} from '../types/fieldForce';
import { TopAppBar } from './FigmaChrome';

interface CallReportModalProps {
  language: AppLanguage;
  directory: DirectoryEntry[];
  products: ProductCatalogItem[];
  sampleBalances: SampleStockBalance[];
  enforceHardBlock: boolean;
  userGpsConsent?: boolean;
  existingReports: CallReport[];
  editingReport?: CallReport | null;
  presetProviderId?: string;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onClose: () => void;
  onSaveDraft: (payload: {
    id?: string;
    provider: DirectoryEntry;
    visitDateTime: string;
    visitLat?: number;
    visitLng?: number;
    locationLabel?: string;
    productsDetailed: string[];
    samplesGiven: SampleGiven[];
    notes: string;
  }) => void;
  onSubmitReport: (payload: {
    id?: string;
    provider: DirectoryEntry;
    visitDateTime: string;
    visitLat?: number;
    visitLng?: number;
    locationLabel?: string;
    productsDetailed: string[];
    samplesGiven: SampleGiven[];
    notes: string;
  }) => void;
}

export function CallReportModal({
  language,
  directory,
  products,
  sampleBalances,
  enforceHardBlock,
  userGpsConsent,
  existingReports,
  editingReport,
  presetProviderId,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  onClose,
  onSaveDraft,
  onSubmitReport,
}: CallReportModalProps) {
  const activeProviders = useMemo(
    () => directory.filter((d) => d.isActive),
    [directory]
  );
  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive),
    [products]
  );

  const initialProviderId =
    editingReport?.providerId || presetProviderId || activeProviders[0]?.id || '';

  const [providerId, setProviderId] = useState(initialProviderId);
  const [visitDateTime, setVisitDateTime] = useState(
    editingReport?.visitDateTime || new Date().toISOString().slice(0, 16)
  );
  const [productsDetailed, setProductsDetailed] = useState<string[]>(
    editingReport?.productsDetailed || (activeProducts[0] ? [activeProducts[0].name] : [])
  );
  const [samplesGiven, setSamplesGiven] = useState<SampleGiven[]>(
    editingReport?.samplesGiven || []
  );
  const [notes, setNotes] = useState(editingReport?.notes || '');
  const [listening, setListening] = useState(false);
  const [speechInfo, setSpeechInfo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedPayload, setSubmittedPayload] = useState<ReturnType<typeof validateAndBuild>>(null);

  const selectedProvider = activeProviders.find((p) => p.id === providerId);
  const visitYear = Number(visitDateTime.slice(0, 4)) || new Date().getFullYear();

  const sampleWarnings = useMemo(() => {
    if (!providerId) return [];
    return getSampleWarnings(
      existingReports,
      providerId,
      visitYear,
      samplesGiven,
      editingReport?.id
    );
  }, [existingReports, providerId, visitYear, samplesGiven, editingReport?.id]);

  // Existing annual packs given for primary product/doctor summary
  const existingYearTotalForDoctor = useMemo(() => {
    if (!providerId) return 0;
    return existingReports
      .filter(
        (r) =>
          r.isActive &&
          r.providerId === providerId &&
          r.visitYear === visitYear &&
          r.id !== editingReport?.id
      )
      .reduce(
        (sum, r) => sum + r.samplesGiven.reduce((acc, s) => acc + s.quantity, 0),
        0
      );
  }, [existingReports, providerId, visitYear, editingReport?.id]);

  const remainingBeforeCap = Math.max(0, 12 - existingYearTotalForDoctor);

  const toggleProduct = (name: string) => {
    setProductsDetailed((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const addSampleRow = () => {
    const firstDrug = activeProducts[0];
    if (!firstDrug) return;
    setSamplesGiven((prev) => [
      ...prev,
      {
        drugId: firstDrug.id,
        drugName: firstDrug.name,
        unit: firstDrug.defaultUnit,
        quantity: 1,
      },
    ]);
  };

  const updateSampleRow = (idx: number, patch: Partial<SampleGiven>) => {
    setSamplesGiven((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const removeSampleRow = (idx: number) => {
    setSamplesGiven((prev) => prev.filter((_, i) => i !== idx));
  };

  const startVoiceDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechInfo(
        'Voice dictation uses device speech recognition (unavailable in headless browser). Type notes above.'
      );
      return;
    }

    try {
      const rec = new Recognition();
      rec.lang = language === 'hi' ? 'hi-IN' : language === 'bn' ? 'bn-IN' : 'en-IN';
      rec.interimResults = false;
      setListening(true);
      setSpeechInfo(null);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setNotes((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setSpeechInfo('Microphone unavailable or cancelled.');
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
      setSpeechInfo('Unable to start microphone dictation.');
    }
  };

  const validateAndBuild = () => {
    if (!selectedProvider) {
      setFormError('Please select a Doctor or Chemist.');
      return null;
    }
    if (productsDetailed.length === 0) {
      setFormError('Select at least one product detailed during this visit.');
      return null;
    }
    if (enforceHardBlock && sampleWarnings.some((w) => w.exceeded)) {
      setFormError(
        'Annual 12-pack cap hard-block is enabled by Admin. Reduce sample quantity or save as draft.'
      );
      return null;
    }
    setFormError(null);
    return {
      id: editingReport?.id,
      provider: selectedProvider,
      visitDateTime,
      visitLat: userGpsConsent ? (editingReport?.visitLat ?? selectedProvider.lat) : undefined,
      visitLng: userGpsConsent ? (editingReport?.visitLng ?? selectedProvider.lng) : undefined,
      locationLabel: userGpsConsent ? (editingReport?.locationLabel ?? selectedProvider.area) : undefined,
      productsDetailed,
      samplesGiven: samplesGiven.filter((s) => s.quantity > 0),
      notes: notes.trim(),
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = validateAndBuild();
    if (!payload) return;
    setSubmittedPayload(payload);
    setTimeout(() => {
      onSubmitReport(payload);
    }, 800);
  };

  const handleDraft = () => {
    if (!selectedProvider) {
      setFormError('Please select a Doctor or Chemist.');
      return;
    }
    setFormError(null);
    onSaveDraft({
      id: editingReport?.id,
      provider: selectedProvider,
      visitDateTime,
      productsDetailed,
      samplesGiven: samplesGiven.filter((s) => s.quantity > 0),
      notes: notes.trim(),
    });
  };

  const isSubmitted = Boolean(submittedPayload);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#EEF3F2] dark:bg-[#070D0E] flex justify-center overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="call-report-title"
    >
      <div className="w-full max-w-[430px] min-h-screen bg-[#F6F9F8] dark:bg-[#0B1215] flex flex-col">
        <TopAppBar
          title="New call report"
          onBack={onClose}
          backLabel="Close call report"
          unreadCount={unreadNotificationsCount}
          onOpenNotifications={onOpenNotifications ?? onClose}
        />

        <form onSubmit={handleSubmit} className="flex-1 px-5 pt-4 pb-10 space-y-3.5">
          {/* Status Mint/Green Pill */}
          <div
            className={`w-full min-h-[46px] rounded-full px-5 flex items-center justify-center ${
              isSubmitted
                ? 'bg-white dark:bg-[#111A1C] border border-[#2E7D32]/30 text-[#2E7D32] dark:text-emerald-400'
                : 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300'
            }`}
          >
            <span className="text-[12px] font-bold uppercase tracking-wider">
              {isSubmitted ? 'SUBMITTED · SAVED SECURELY' : 'DRAFT · AUTO-SAVED ON DEVICE'}
            </span>
          </div>

          {/* Doctor / Chemist Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="cr-provider"
              className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
            >
              Doctor
            </label>
            <div className="flex items-center gap-2">
              <select
                id="cr-provider"
                value={providerId}
                onChange={(e) => setProviderId(e.target.value)}
                disabled={isSubmitted}
                className="w-full min-h-[38px] bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white focus:outline-none appearance-none"
              >
                {activeProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.kind === 'DOCTOR' ? 'Dr' : 'Chemist'} · {p.area})
                  </option>
                ))}
              </select>
              <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0 pointer-events-none" />
            </div>
          </div>

          {/* Visit Date & Time Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="cr-datetime"
              className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
            >
              {t(language, 'visitDateTime')}
            </label>
            <input
              id="cr-datetime"
              type="datetime-local"
              value={visitDateTime}
              onChange={(e) => setVisitDateTime(e.target.value)}
              disabled={isSubmitted}
              className="w-full min-h-[38px] bg-transparent text-[15px] font-semibold tabular-nums text-[#0D2626] dark:text-white focus:outline-none"
              required
            />
          </div>

          {/* Products Discussed Card */}
          <div className="figma-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#5F706F] dark:text-slate-400">
                Products discussed
              </span>
              <ChevronRight className="w-4 h-4 text-[#0B5D5E] dark:text-teal-300" />
            </div>
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              {productsDetailed.length > 0 ? productsDetailed.join(', ') : 'Select products below'}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeProducts.map((prod) => {
                const active = productsDetailed.includes(prod.name);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => toggleProduct(prod.name)}
                    className={`min-h-[38px] px-3 rounded-full text-[12px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#0B5D5E] text-white'
                        : 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300'
                    }`}
                  >
                    {prod.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Samples Given Card */}
          <div className="figma-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#5F706F] dark:text-slate-400">
                Samples given
              </span>
              <button
                type="button"
                disabled={isSubmitted}
                onClick={addSampleRow}
                className="min-h-[36px] px-3 rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[12px] font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add sample</span>
              </button>
            </div>

            {samplesGiven.length === 0 ? (
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                None recorded yet
              </p>
            ) : (
              <div className="space-y-2.5">
                {samplesGiven.map((row, idx) => {
                  const stock = sampleBalances.find((b) => b.drugId === row.drugId);
                  return (
                    <div
                      key={`${row.drugId}-${idx}`}
                      className="rounded-[16px] bg-[#F6F9F8] dark:bg-slate-800/60 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          aria-label="Sample drug"
                          value={row.drugId}
                          disabled={isSubmitted}
                          onChange={(e) => {
                            const found = activeProducts.find((p) => p.id === e.target.value);
                            if (found) {
                              updateSampleRow(idx, {
                                drugId: found.id,
                                drugName: found.name,
                                unit: found.defaultUnit,
                              });
                            }
                          }}
                          className="flex-1 min-h-[38px] bg-white dark:bg-slate-900 rounded-xl px-2.5 text-[13px] font-semibold border border-[#E5ECEA] dark:border-slate-700"
                        >
                          {activeProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Sample unit"
                          value={row.unit}
                          disabled={isSubmitted}
                          onChange={(e) =>
                            updateSampleRow(idx, { unit: e.target.value as SampleUnit })
                          }
                          className="min-h-[38px] bg-white dark:bg-slate-900 rounded-xl px-2.5 text-[12px] font-semibold border border-[#E5ECEA] dark:border-slate-700"
                        >
                          <option value="STRIP">Strips</option>
                          <option value="BOTTLE">Bottles</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                          {stock
                            ? `Stock: ${stock.availableQty} ${stock.unit.toLowerCase()}s`
                            : 'Stock tracked'}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSubmitted}
                            aria-label={`Decrease ${row.drugName} quantity`}
                            onClick={() =>
                              updateSampleRow(idx, { quantity: Math.max(1, row.quantity - 1) })
                            }
                            className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-[#E5ECEA] dark:border-slate-700 flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[14px] font-bold tabular-nums px-2">
                            {row.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isSubmitted}
                            aria-label={`Increase ${row.drugName} quantity`}
                            onClick={() =>
                              updateSampleRow(idx, { quantity: row.quantity + 1 })
                            }
                            className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-[#E5ECEA] dark:border-slate-700 flex items-center justify-center"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitted}
                            aria-label={`Remove ${row.drugName} sample`}
                            onClick={() => removeSampleRow(idx)}
                            className="w-9 h-9 rounded-full text-[#5F706F] hover:text-red-600 flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {remainingBeforeCap} packs available within annual 12-pack cap for this doctor.
            </p>
          </div>

          {/* Annual 12-Pack Warning */}
          {sampleWarnings.length > 0 && (
            <div
              role="alert"
              className="figma-card border-[1.5px] border-[#C85A17] p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-[#C85A17] font-bold text-[12px] uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(language, 'sampleWarningTitle')}</span>
              </div>
              {sampleWarnings.map((w) => (
                <p key={w.drugId} className="text-[13px] text-[#0D2626] dark:text-slate-200 tabular-nums">
                  <strong>{w.drugName}:</strong> {selectedProvider?.name} received {w.existingQty} earlier in {visitYear}. Adding {w.addedQty} reaches <strong>{w.totalQty}/12 packs</strong>
                  {w.exceeded ? ' (exceeds annual cap).' : ' (annual limit reached).'}
                </p>
              ))}
            </div>
          )}

          {/* Notes + Voice Input Card */}
          <div className="figma-card p-4 space-y-2">
            <label
              htmlFor="cr-notes"
              className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
            >
              Notes · Voice input available
            </label>
            <textarea
              id="cr-notes"
              rows={2}
              value={notes}
              disabled={isSubmitted}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Discussed dosage guidance and follow-up."
              className="w-full bg-transparent text-[15px] font-semibold text-[#0D2626] dark:text-white focus:outline-none placeholder:font-normal placeholder:text-[#5F706F]/70"
            />
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              Include outcomes and the next follow-up.
            </p>
            {speechInfo && (
              <p className="text-[12px] text-[#0B5D5E] dark:text-teal-300">{speechInfo}</p>
            )}
          </div>

          {/* Record voice note link */}
          <div className="text-center">
            <button
              type="button"
              disabled={isSubmitted}
              onClick={startVoiceDictation}
              className="min-h-[44px] px-4 rounded-full text-[14px] font-semibold text-[#0B5D5E] dark:text-teal-300 inline-flex items-center justify-center gap-2 hover:bg-[#E8F1F0]/60 transition-colors"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{listening ? t(language, 'listening') : 'Record voice note'}</span>
            </button>
          </div>

          {formError && (
            <div className="figma-card border-[1.5px] border-[#C85A17] p-3.5 text-[13px] font-medium text-[#C85A17]">
              {formError}
            </div>
          )}

          {/* Action Pills */}
          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={isSubmitted}
              onClick={handleDraft}
              className="w-full min-h-[52px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 hover:bg-[#dce9e7] text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px] transition-colors disabled:opacity-60"
            >
              Save draft
            </button>

            <button
              type="submit"
              disabled={isSubmitted}
              className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors flex items-center justify-center gap-2"
            >
              {isSubmitted ? (
                <>
                  <Check className="w-5 h-5 animate-check-pop" aria-hidden="true" />
                  <span>Report submitted · Done</span>
                </>
              ) : (
                <span>Submit report</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
