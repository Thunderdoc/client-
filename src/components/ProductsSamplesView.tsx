import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, Plus, X } from 'lucide-react';
import { ANNUAL_SAMPLE_LIMIT_PER_DRUG, computeSampleCapCompliance } from '../utils/domainRules';
import type {
  CallReport,
  ProductCatalogItem,
  SampleLedgerEntry,
  SampleStockBalance,
  SampleUnit,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

interface ProductsSamplesViewProps {
  user: UserProfile;
  visibleUsers: UserProfile[];
  products: ProductCatalogItem[];
  sampleBalances: SampleStockBalance[];
  sampleLedger: SampleLedgerEntry[];
  callReports?: CallReport[];
  canManageStock: boolean;
  initialSubTab?: 'catalog' | 'stock';
  onAddProduct: (payload: {
    name: string;
    category: string;
    defaultUnit: SampleUnit;
    composition: string;
    packing: string;
    mrp: number;
    pts: number;
    ptr: number;
    brochureSummary: string;
  }) => void;
  onAdjustSampleStock: (payload: {
    mr: UserProfile;
    product: ProductCatalogItem;
    txType: 'ISSUE' | 'RETURN' | 'RECONCILE';
    quantityDelta: number;
    notes: string;
  }) => void;
}

export function ProductsSamplesView({
  user,
  visibleUsers,
  products,
  sampleBalances,
  sampleLedger,
  callReports = [],
  canManageStock,
  initialSubTab = 'catalog',
  onAddProduct,
  onAdjustSampleStock,
}: ProductsSamplesViewProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'stock'>(initialSubTab);
  const [catFilter, setCatFilter] = useState<'all' | 'visual' | 'policies'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ProductCatalogItem | null>(null);
  const [addProdOpen, setAddProdOpen] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [catalogLimit, setCatalogLimit] = useState(8);
  const [balanceLimit, setBalanceLimit] = useState(8);

  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Antibiotic');
  const [prodComposition, setProdComposition] = useState('');
  const [prodPacking, setProdPacking] = useState('10x10 Strips');
  const [prodMrp, setProdMrp] = useState('140');
  const [prodUnit, setProdUnit] = useState<SampleUnit>('STRIP');
  const [prodSummary, setProdSummary] = useState('');

  const mrs = useMemo(
    () => visibleUsers.filter((u) => u.isActive && !u.blocked && u.role === 'MR'),
    [visibleUsers]
  );

  const [stockFormOpen, setStockFormOpen] = useState(false);
  const [stockMrId, setStockMrId] = useState(mrs[0]?.uid ?? user.uid);
  const [stockDrugId, setStockDrugId] = useState(products[0]?.id ?? '');
  const effectiveStockMrId = mrs.some((m) => m.uid === stockMrId)
    ? stockMrId
    : (mrs[0]?.uid ?? user.uid);
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const effectiveStockDrugId = activeProducts.some((p) => p.id === stockDrugId)
    ? stockDrugId
    : (activeProducts[0]?.id ?? '');

  const [stockTxType, setStockTxType] = useState<'ISSUE' | 'RETURN' | 'RECONCILE'>('ISSUE');
  const [stockQty, setStockQty] = useState('20');
  const [stockNotes, setStockNotes] = useState('Monthly field depot allocation');

  const query = searchTerm.trim().toLowerCase();
  const filteredProducts = activeProducts.filter((p) => {
    if (catFilter === 'visual' && p.visualAidHighlights.length === 0) return false;
    if (!query) return true;
    return (
      p.name.toLowerCase().includes(query) ||
      p.composition.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query)
    );
  });

  const policyCards = useMemo(() => {
    const items = [
      {
        id: 'pol-sample-cap',
        title: `Physician Sample Annual Cap · ${ANNUAL_SAMPLE_LIMIT_PER_DRUG} packs/drug/yr`,
        subtitle: 'Auto-checked on every Call Report submission per doctor and molecule.',
      },
      {
        id: 'pol-tada',
        title: 'Field Expense & TA/DA Policy · ₹8/km',
        subtitle: 'Bills above ₹150 require compressed receipt photo (<200 KB).',
      },
      {
        id: 'pol-sync',
        title: 'Offline Data Integrity & Soft-Deactivation Policy',
        subtitle: 'Submitted reports lock automatically; only managers approve edit unlocks.',
      },
    ];
    if (!query) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        item.subtitle.toLowerCase().includes(query)
    );
  }, [query]);

  const capCompliance = useMemo(
    () => computeSampleCapCompliance(callReports, new Date().getFullYear()),
    [callReports]
  );

  const visibleProducts = filteredProducts.slice(0, catalogLimit);
  const visibleBalances = sampleBalances.slice(0, balanceLimit);

  const totalPacksAvailable = useMemo(
    () => sampleBalances.reduce((sum, b) => sum + b.availableQty, 0),
    [sampleBalances]
  );

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (prodName.trim().length < 2 || prodComposition.trim().length < 2) return;
    const mrpVal = Math.max(10, Number(prodMrp) || 120);
    onAddProduct({
      name: prodName.trim(),
      category: prodCategory.trim(),
      defaultUnit: prodUnit,
      composition: prodComposition.trim(),
      packing: prodPacking.trim(),
      mrp: mrpVal,
      pts: Math.round(mrpVal * 0.66),
      ptr: Math.round(mrpVal * 0.74),
      brochureSummary: prodSummary.trim() || 'Offline product clinical detailing brief.',
    });
    setProdName('');
    setProdComposition('');
    setProdSummary('');
    setAddProdOpen(false);
  };

  const handleSubmitStock = (e: React.FormEvent) => {
    e.preventDefault();
    const mr = mrs.find((m) => m.uid === effectiveStockMrId) ?? mrs[0];
    const prod = activeProducts.find((p) => p.id === effectiveStockDrugId) ?? activeProducts[0];
    if (!mr || !prod) return;
    const rawQty = Math.max(1, Number(stockQty) || 0);
    const delta = stockTxType === 'RETURN' ? -rawQty : rawQty;
    onAdjustSampleStock({
      mr,
      product: prod,
      txType: stockTxType,
      quantityDelta: delta,
      notes: stockNotes.trim() || `${stockTxType} entry`,
    });
    setStockFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: 'catalog', label: 'Product catalogue' },
          { id: 'stock', label: 'Sample stock' },
        ]}
      />

      {subTab === 'catalog' && (
        <div className="space-y-3.5">
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="prod-doc-search"
              className="block text-[13px] font-medium text-[#5F706F] dark:text-slate-400"
            >
              Find a document
            </label>
            <input
              id="prod-doc-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Product name or document title"
              className="w-full min-h-[34px] bg-transparent text-[15px] font-semibold text-[#0D2626] dark:text-white focus:outline-none placeholder:font-normal placeholder:text-[#5F706F]/70"
            />
          </div>

          <SegmentedPill
            value={catFilter}
            onChange={setCatFilter}
            options={[
              { id: 'all', label: 'All' },
              { id: 'visual', label: 'Visual aids' },
              { id: 'policies', label: 'Policies' },
            ]}
          />

          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setAddProdOpen((v) => !v)}
              className="w-full min-h-[48px] rounded-full bg-[#0B5D5E] text-white text-[14px] font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{addProdOpen ? 'Close product form' : 'Add product'}</span>
            </button>
          )}

          {addProdOpen && user.role === 'ADMIN' && (
            <form onSubmit={handleSaveProduct} className="figma-card p-4 space-y-3">
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                Add Product to Catalogue
              </p>
              <input
                type="text"
                aria-label="Product Name"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Brand Name"
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                required
              />
              <input
                type="text"
                aria-label="Composition"
                value={prodComposition}
                onChange={(e) => setProdComposition(e.target.value)}
                placeholder="Salt Composition"
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Packing"
                  value={prodPacking}
                  onChange={(e) => setProdPacking(e.target.value)}
                  placeholder="Packing"
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                />
                <input
                  type="number"
                  aria-label="MRP"
                  value={prodMrp}
                  onChange={(e) => setProdMrp(e.target.value)}
                  placeholder="MRP ₹"
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Category"
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                />
                <select
                  aria-label="Default Unit"
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value as SampleUnit)}
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                >
                  <option value="STRIP">Strip</option>
                  <option value="BOTTLE">Bottle</option>
                </select>
              </div>
              <input
                type="text"
                aria-label="Visual aid summary"
                value={prodSummary}
                onChange={(e) => setProdSummary(e.target.value)}
                placeholder="Brochure & detailing highlights..."
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-[#0B5D5E] text-white text-sm font-semibold"
              >
                Save product
              </button>
            </form>
          )}

          {catFilter === 'policies' ? (
            policyCards.length === 0 ? (
              <EmptyStateCard
                title="No matching policy circulars"
                subtitle="Try clearing your search term to view all field compliance policies."
                actionLabel="Clear search"
                onAction={() => setSearchTerm('')}
              />
            ) : (
              policyCards.map((pol) => (
                <div key={pol.id} className="figma-card p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                    FIELD COMPLIANCE POLICY
                  </p>
                  <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                    {pol.title}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                    {pol.subtitle}
                  </p>
                </div>
              ))
            )
          ) : filteredProducts.length === 0 ? (
            <EmptyStateCard
              title="No matching products found"
              subtitle="Check spelling or switch back to All products."
              actionLabel={searchTerm ? 'Clear search' : undefined}
              onAction={searchTerm ? () => setSearchTerm('') : undefined}
            />
          ) : (
            <>
              {visibleProducts[0] && (
                <button
                  type="button"
                  onClick={() => setSelectedProduct(visibleProducts[0])}
                  className="w-full figma-card p-5 space-y-1.5 text-left hover:border-[#0B5D5E]/40 transition-colors"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                    PRODUCT VISUAL AID · PDF · {visibleProducts[0].packing.toUpperCase()}
                  </p>
                  <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
                    {visibleProducts[0].name}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                    Approved prescribing information ·{' '}
                    {visibleProducts[0].offlineCached ? 'Available offline' : 'Cached'}
                  </p>
                </button>
              )}

              {visibleProducts.slice(1).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedProduct(prod)}
                  className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                      {prod.name} · Product brief
                    </p>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate tabular-nums">
                      MRP ₹{prod.mrp} · {prod.offlineCached ? 'Available offline' : 'Tap to view'}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
                </button>
              ))}

              {filteredProducts.length > catalogLimit && (
                <button
                  type="button"
                  onClick={() => setCatalogLimit((c) => c + 8)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Load more products ({filteredProducts.length - catalogLimit} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'stock' && (
        <div className="space-y-3.5">
          <div className="figma-card p-5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
              AVAILABLE SAMPLE STOCK
            </p>
            <p className="text-[26px] font-bold text-[#0D2626] dark:text-white tabular-nums">
              {totalPacksAvailable} packs
            </p>
            <p className="text-[13px] font-medium text-[#0B5D5E] dark:text-teal-300">
              Live MR inventory · Low-stock threshold monitored
            </p>
          </div>

          {canManageStock && (
            <button
              type="button"
              onClick={() => setStockFormOpen((v) => !v)}
              className="w-full min-h-[48px] rounded-full bg-[#0B5D5E] text-white font-semibold text-[14px]"
            >
              {stockFormOpen ? 'Close stock adjustment' : 'Issue / Reconcile stock'}
            </button>
          )}

          {stockFormOpen && canManageStock && (
            <form onSubmit={handleSubmitStock} className="figma-card p-4 space-y-2.5">
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                Issue, Return or Reconcile Stock
              </p>
              <select
                aria-label="Select MR"
                value={effectiveStockMrId}
                onChange={(e) => setStockMrId(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
              >
                {mrs.map((mr) => (
                  <option key={mr.uid} value={mr.uid}>
                    {mr.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Select Product"
                  value={effectiveStockDrugId}
                  onChange={(e) => setStockDrugId(e.target.value)}
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Stock transaction type"
                  value={stockTxType}
                  onChange={(e) =>
                    setStockTxType(e.target.value as 'ISSUE' | 'RETURN' | 'RECONCILE')
                  }
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                >
                  <option value="ISSUE">Issue (+)</option>
                  <option value="RETURN">Return (-)</option>
                  <option value="RECONCILE">Reconcile (+)</option>
                </select>
              </div>
              <input
                type="number"
                aria-label="Quantity"
                min={1}
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm tabular-nums"
                required
              />
              <input
                type="text"
                aria-label="Stock ledger notes"
                value={stockNotes}
                onChange={(e) => setStockNotes(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-[#0B5D5E] text-white text-sm font-semibold"
              >
                Update sample balance
              </button>
            </form>
          )}

          {visibleBalances.length === 0 ? (
            <EmptyStateCard
              title="No sample stock balances assigned"
              subtitle="Sample stock balances appear once your manager dispatches inventory."
            />
          ) : (
            <>
              {visibleBalances.map((bal) => {
                const isLow = bal.availableQty <= bal.lowStockThreshold;
                return (
                  <button
                    key={bal.id}
                    type="button"
                    onClick={() => setShowLedger((v) => !v)}
                    className={`w-full text-left figma-card p-4 flex items-center justify-between gap-3 hover:border-[#0B5D5E]/40 transition-colors ${
                      isLow ? 'border-[1.5px] border-[#C85A17]' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate tabular-nums">
                        {bal.drugName} · {bal.availableQty} {bal.unit.toLowerCase()}s
                      </p>
                      <p className="text-[13px] text-[#5F706F] dark:text-slate-400 truncate">
                        {bal.mrName} · {isLow ? `Low stock (≤ ${bal.lowStockThreshold})` : 'Healthy balance'}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
                  </button>
                );
              })}

              {sampleBalances.length > balanceLimit && (
                <button
                  type="button"
                  onClick={() => setBalanceLimit((b) => b + 8)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Load more balances ({sampleBalances.length - balanceLimit} remaining)
                </button>
              )}
            </>
          )}

          <div className="figma-card p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                Annual cap compliance · {ANNUAL_SAMPLE_LIMIT_PER_DRUG} packs / doctor
              </p>
              <span className="text-[13px] font-bold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
                {capCompliance.compliancePct}% compliant
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#E8F1F0] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  capCompliance.cappedDoctorsCount > 0 || capCompliance.nearLimitCount > 0
                    ? 'bg-[#C85A17]'
                    : 'bg-[#0B5D5E]'
                }`}
                style={{ width: `${Math.max(8, capCompliance.avgUtilizationPct)}%` }}
              />
            </div>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
              {capCompliance.nearLimitCount} near limit · {capCompliance.cappedDoctorsCount} at annual cap ({capCompliance.trackedPairsCount} doctor-drug pairs)
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="w-full min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px]"
          >
            {showLedger ? 'Hide stock movement' : 'View stock movement'}
          </button>

          {showLedger && (
            <div className="figma-card p-4 space-y-2.5">
              <h4 className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                Sample Issue &amp; Deduction Ledger
              </h4>
              <div className="divide-y divide-[#E5ECEA] dark:divide-slate-800 max-h-60 overflow-y-auto">
                {sampleLedger.slice(0, 15).map((entry) => (
                  <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0D2626] dark:text-white truncate">
                        {entry.drugName} ({entry.txType})
                      </p>
                      <p className="text-[12px] text-[#5F706F] truncate">{entry.notes}</p>
                    </div>
                    <span className="font-bold tabular-nums text-[#0B5D5E] shrink-0">
                      {entry.quantityDelta >= 0 ? `+${entry.quantityDelta}` : entry.quantityDelta} (Bal {entry.balanceAfter})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/35 backdrop-blur-xs flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-aid-title"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-white dark:bg-[#111A1C] border-t border-[#E5ECEA] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E]">
                  {selectedProduct.category} · OFFLINE VISUAL AID
                </p>
                <h3 id="product-aid-title" className="text-[20px] font-bold text-[#0D2626] dark:text-white mt-0.5">
                  {selectedProduct.name}
                </h3>
                <p className="text-[13px] text-[#5F706F]">{selectedProduct.composition}</p>
              </div>
              <button
                type="button"
                aria-label="Close visual aid"
                onClick={() => setSelectedProduct(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F] hover:bg-[#E8F1F0]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center rounded-[18px] bg-[#F6F9F8] dark:bg-slate-900 p-3 tabular-nums">
              <div>
                <p className="text-[11px] text-[#5F706F]">PTS</p>
                <p className="text-[15px] font-bold">₹{selectedProduct.pts}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5F706F]">PTR</p>
                <p className="text-[15px] font-bold">₹{selectedProduct.ptr}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5F706F]">MRP</p>
                <p className="text-[15px] font-bold text-[#0B5D5E]">₹{selectedProduct.mrp}</p>
              </div>
            </div>

            <p className="text-[13px] text-[#5F706F] dark:text-slate-300 leading-relaxed">
              {selectedProduct.brochureSummary}
            </p>

            <div className="space-y-2">
              {selectedProduct.visualAidHighlights.map((pt, idx) => (
                <div key={idx} className="flex items-start gap-2 text-[13px]">
                  <CheckCircle2 className="w-4 h-4 text-[#0B5D5E] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
