import { useState } from 'react';
import { Archive, ChevronRight, Plus } from 'lucide-react';
import { t } from '../i18n/translations';
import { computeAnnualSampleUsage, computePartyOutstandingDue } from '../utils/domainRules';
import type {
  AppLanguage,
  CallReport,
  CollectionRecord,
  DirectoryEntry,
  DistributorParty,
  OrderRecord,
  PlannedVisit,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

const DIRECTORY_PAGE_SIZE = 8;

interface DirectoryViewProps {
  user: UserProfile;
  language: AppLanguage;
  entries: DirectoryEntry[];
  distributors?: DistributorParty[];
  todaysPlan?: PlannedVisit[];
  reports: CallReport[];
  orders?: OrderRecord[];
  collections?: CollectionRecord[];
  mode?: 'all' | 'doctors' | 'chemists';
  onLogVisit: (providerId: string) => void;
  onCreateOrder?: (partyId?: string) => void;
  onDeactivateEntry: (entry: DirectoryEntry) => void;
}

export function DirectoryView({
  user,
  language,
  entries,
  distributors = [],
  todaysPlan = [],
  reports,
  orders = [],
  collections = [],
  mode = 'all',
  onLogVisit,
  onCreateOrder,
  onDeactivateEntry,
}: DirectoryViewProps) {
  const [doctorFilter, setDoctorFilter] = useState<'all' | 'planned' | 'nearby'>('all');
  const [partnerFilter, setPartnerFilter] = useState<'chemists' | 'stockists'>('chemists');
  const [searchTerm, setSearchTerm] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<DirectoryEntry | null>(null);
  const [page, setPage] = useState(1);

  const query = searchTerm.trim().toLowerCase();
  const canManage = user.role === 'ADMIN' || user.role === 'ASM' || user.role === 'RM';
  const currentYear = new Date().getFullYear();

  const plannedIds = new Set(todaysPlan.map((p) => p.providerId));

  const doctorEntries = entries.filter((entry) => {
    if (entry.kind !== 'DOCTOR') return false;
    if (!showInactive && !entry.isActive) return false;
    if (doctorFilter === 'planned' && !plannedIds.has(entry.id)) return false;
    if (doctorFilter === 'nearby' && !entry.area.toLowerCase().includes(user.hq.toLowerCase().split(' ')[0])) {
      return false;
    }
    if (!query) return true;
    return (
      entry.name.toLowerCase().includes(query) ||
      entry.specialty.toLowerCase().includes(query) ||
      entry.area.toLowerCase().includes(query)
    );
  });

  const chemistEntries = entries.filter((entry) => {
    if (entry.kind !== 'CHEMIST') return false;
    if (!showInactive && !entry.isActive) return false;
    if (!query) return true;
    return (
      entry.name.toLowerCase().includes(query) ||
      entry.specialty.toLowerCase().includes(query) ||
      entry.area.toLowerCase().includes(query)
    );
  });

  const scopedDistributors = distributors.filter((d) => {
    if (!d.isActive) return false;
    if (user.region !== 'All' && d.region !== user.region) return false;
    if (!query) return true;
    return d.name.toLowerCase().includes(query) || d.area.toLowerCase().includes(query);
  });

  // Profile View (Doctor profile@2x.png)
  if (selectedEntry) {
    const usageMap = computeAnnualSampleUsage(reports, selectedEntry.id, currentYear);
    const totalUsedPacks = Object.values(usageMap).reduce((sum, item) => sum + item.quantity, 0);
    const primaryDrugUsage = Object.values(usageMap)[0];
    const barCount = primaryDrugUsage ? primaryDrugUsage.quantity : totalUsedPacks;
    const cappedPct = Math.min(100, Math.round((barCount / 12) * 100));
    const availablePacks = Math.max(0, 12 - barCount);

    const entryReports = reports
      .filter((r) => r.isActive && r.providerId === selectedEntry.id)
      .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime))
      .slice(0, 5);

    const chemistDue =
      selectedEntry.kind === 'CHEMIST'
        ? computePartyOutstandingDue(
            selectedEntry.id,
            selectedEntry.outstandingDue ?? 0,
            orders,
            collections
          )
        : null;

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedEntry(null)}
          className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 hover:underline min-h-[36px]"
        >
          ← Back to list
        </button>

        <div className="figma-card p-5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            {selectedEntry.kind === 'DOCTOR' ? 'DOCTOR' : 'CHEMIST'} {selectedEntry.id.toUpperCase()} · {selectedEntry.region.toUpperCase()}
          </p>
          <h3 className="text-[22px] font-bold text-[#0D2626] dark:text-white leading-tight">
            {selectedEntry.name}
          </h3>
          <p className="text-[14px] text-[#5F706F] dark:text-slate-400">
            {selectedEntry.specialty} · {selectedEntry.area}
          </p>
          {selectedEntry.phone && (
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {selectedEntry.phone}
            </p>
          )}
          {chemistDue && (
            <p className="text-[13px] font-semibold text-[#C85A17] pt-1 tabular-nums">
              Outstanding due: ₹{chemistDue.outstandingDue.toLocaleString()} · Stockist:{' '}
              {selectedEntry.distributorName || 'Unassigned'}
            </p>
          )}
        </div>

        {/* 10 of 12 packs used card */}
        <div className="figma-card p-5 space-y-2.5">
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white tabular-nums">
            {barCount} of 12 packs used
          </p>
          <div className="h-2.5 w-full rounded-full bg-[#E8F1F0] dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#C85A17] transition-all duration-500"
              style={{ width: `${cappedPct}%` }}
            />
          </div>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
            {availablePacks} packs available this year ({currentYear})
          </p>
        </div>

        {/* Visit timeline card */}
        <div className="figma-card p-5 space-y-3.5">
          <h4 className="text-[19px] font-bold text-[#0D2626] dark:text-white">
            Visit timeline
          </h4>

          {entryReports.length === 0 ? (
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              {selectedEntry.lastVisitDate
                ? `Last visited ${selectedEntry.lastVisitDate} · ${selectedEntry.notes || 'Notes logged'}`
                : 'No visit reports recorded yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {entryReports.map((rep) => {
                const dateFmt = new Date(rep.visitDateTime).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                });
                const packsCount = rep.samplesGiven.reduce((sum, s) => sum + s.quantity, 0);
                return (
                  <div key={rep.id} className="flex items-start gap-3">
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-[#5F706F] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5 text-[14px]">
                      <p className="font-medium text-[#0D2626] dark:text-slate-100">
                        {dateFmt} · {rep.notes || 'Product detailing completed'}
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                        {rep.productsDetailed.join(', ')} · {packsCount}{' '}
                        {packsCount === 1 ? 'sample pack' : 'sample packs'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2.5 pt-1">
          {selectedEntry.isActive && (
            <button
              type="button"
              onClick={() => {
                const id = selectedEntry.id;
                setSelectedEntry(null);
                onLogVisit(id);
              }}
              className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
            >
              Add visit report
            </button>
          )}

          {selectedEntry.kind === 'CHEMIST' && onCreateOrder && selectedEntry.isActive && (
            <button
              type="button"
              onClick={() => {
                const id = selectedEntry.id;
                setSelectedEntry(null);
                onCreateOrder(id);
              }}
              className="w-full min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px]"
            >
              Create an order
            </button>
          )}

          {canManage && selectedEntry.isActive && (
            <button
              type="button"
              onClick={() => {
                onDeactivateEntry(selectedEntry);
                setSelectedEntry(null);
              }}
              className="w-full min-h-[48px] rounded-full border border-[#E5ECEA] dark:border-slate-700 text-[#5F706F] dark:text-slate-300 font-semibold text-[14px] flex items-center justify-center gap-2"
            >
              <Archive className="w-4 h-4" />
              <span>Mark inactive</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isChemistsMode = mode === 'chemists';
  const totalDoctors = entries.filter((e) => e.isActive && e.kind === 'DOCTOR').length;
  const plannedDoctors = entries.filter(
    (e) => e.isActive && e.kind === 'DOCTOR' && plannedIds.has(e.id)
  ).length;

  return (
    <div className="space-y-4">
      {/* Search Card */}
      <div className="figma-card p-4 space-y-1">
        <label
          htmlFor="directory-search"
          className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
        >
          {isChemistsMode ? 'Search partners' : 'Search doctors'}
        </label>
        <input
          id="directory-search"
          type="search"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder={
            isChemistsMode
              ? 'Name, area or partner code'
              : 'Search name, clinic or area'
          }
          className="w-full min-h-[36px] bg-transparent text-[15px] font-semibold text-[#0D2626] dark:text-white focus:outline-none placeholder:text-[#5F706F]/70 placeholder:font-normal"
        />
      </div>

      {/* Mode Segmented Pill */}
      {isChemistsMode ? (
        <SegmentedPill
          value={partnerFilter}
          onChange={(next) => {
            setPartnerFilter(next);
            setPage(1);
          }}
          options={[
            { id: 'chemists', label: 'Chemists', count: chemistEntries.length },
            { id: 'stockists', label: 'Stockists', count: scopedDistributors.length },
          ]}
        />
      ) : (
        <SegmentedPill
          value={doctorFilter}
          onChange={(next) => {
            setDoctorFilter(next);
            setPage(1);
          }}
          options={[
            { id: 'all', label: t(language, 'all'), count: totalDoctors },
            { id: 'planned', label: 'Planned', count: plannedDoctors },
            { id: 'nearby', label: 'Nearby' },
          ]}
        />
      )}

      {canManage && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowInactive((p) => !p)}
            className="text-[12px] font-semibold text-[#0B5D5E] dark:text-teal-300 hover:underline min-h-[32px]"
          >
            {showInactive ? 'Hide inactive' : 'Show inactive'}
          </button>
        </div>
      )}

      {/* List Cards */}
      {isChemistsMode && partnerFilter === 'stockists' ? (
        <div className="space-y-3">
          {scopedDistributors.length === 0 ? (
            <EmptyStateCard
              title="No stockists found"
              subtitle="Try clearing your search filter or switch back to Chemists."
            />
          ) : (
            <>
              {scopedDistributors.slice(0, page * DIRECTORY_PAGE_SIZE).map((dist) => (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => onCreateOrder?.(dist.id)}
                  className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                      {dist.name}
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                      {dist.area} · Stockist · Due ₹{dist.outstandingDue.toLocaleString()}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                </button>
              ))}
              {scopedDistributors.length > page * DIRECTORY_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold"
                >
                  Load more ({scopedDistributors.length - page * DIRECTORY_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>
      ) : isChemistsMode ? (
        <div className="space-y-3">
          {chemistEntries.length === 0 ? (
            <EmptyStateCard
              title="No chemists match your search"
              subtitle="Adjust your search term or check stockists assigned to this region."
            />
          ) : (
            <>
              {chemistEntries.slice(0, page * DIRECTORY_PAGE_SIZE).map((entry) => {
                const due = computePartyOutstandingDue(
                  entry.id,
                  entry.outstandingDue ?? 0,
                  orders,
                  collections
                );
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedEntry(entry)}
                    className={`w-full figma-card p-4 flex items-center justify-between gap-3 text-left ${
                      !entry.isActive ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                        {entry.name}
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                        {entry.area} · Outstanding ₹{due.outstandingDue.toLocaleString()}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                  </button>
                );
              })}
              {chemistEntries.length > page * DIRECTORY_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold"
                >
                  Load more ({chemistEntries.length - page * DIRECTORY_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {doctorEntries.length === 0 ? (
            <EmptyStateCard
              title="No doctors match your filter"
              subtitle="Clear the search box or switch to All doctors in this territory."
            />
          ) : (
            <>
              {doctorEntries.slice(0, page * DIRECTORY_PAGE_SIZE).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className={`w-full figma-card p-4 flex items-center justify-between gap-3 text-left ${
                    !entry.isActive ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                      {entry.name} {!entry.isActive && '(Inactive)'}
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate">
                      {entry.specialty} · {entry.area}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                </button>
              ))}
              {doctorEntries.length > page * DIRECTORY_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold"
                >
                  Load more ({doctorEntries.length - page * DIRECTORY_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {isChemistsMode && onCreateOrder && (
        <button
          type="button"
          onClick={() => onCreateOrder()}
          className="w-full min-h-[52px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create an order</span>
        </button>
      )}
    </div>
  );
}
