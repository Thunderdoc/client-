import React, { useMemo, useState } from 'react';
import { ChevronRight, IndianRupee } from 'lucide-react';
import { computePartyOutstandingDue } from '../utils/domainRules';
import type {
  CollectionRecord,
  DirectoryEntry,
  DistributorParty,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  ProductCatalogItem,
  UserProfile,
} from '../types/fieldForce';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

interface OrdersCollectionsViewProps {
  user: UserProfile;
  chemists: DirectoryEntry[];
  distributors: DistributorParty[];
  products: ProductCatalogItem[];
  orders: OrderRecord[];
  collections: CollectionRecord[];
  canCreateOrders: boolean;
  initialTab?: 'entry' | 'orders' | 'collections';
  presetPartyId?: string;
  onCreateOrder: (payload: {
    partyId: string;
    partyName: string;
    partyKind: 'CHEMIST' | 'DISTRIBUTOR';
    distributorId?: string;
    distributorName?: string;
    items: OrderLineItem[];
    totalAmount: number;
    remarks: string;
  }) => void;
  onAdvanceOrderStatus: (order: OrderRecord, nextStatus: OrderStatus) => void;
  onRecordCollection: (payload: {
    partyId: string;
    partyName: string;
    partyKind: 'CHEMIST' | 'DISTRIBUTOR';
    amount: number;
    paymentMode: 'CASH' | 'UPI' | 'CHEQUE' | 'NEFT';
    referenceNo: string;
    notes: string;
  }) => void;
}

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'DISPATCHED',
  DISPATCHED: 'DELIVERED',
};

export function OrdersCollectionsView({
  user,
  chemists,
  distributors,
  products,
  orders,
  collections,
  canCreateOrders,
  initialTab = 'entry',
  presetPartyId,
  onCreateOrder,
  onAdvanceOrderStatus,
  onRecordCollection,
}: OrdersCollectionsViewProps) {
  const [tab, setTab] = useState<'entry' | 'orders' | 'collections'>(initialTab);
  const [partyKindTab, setPartyKindTab] = useState<'CHEMIST' | 'DISTRIBUTOR'>('CHEMIST');
  const [colFormOpen, setColFormOpen] = useState(false);
  const [ordersLimit, setOrdersLimit] = useState(8);
  const [partiesLimit, setPartiesLimit] = useState(8);

  const parties = useMemo(() => {
    const chemOptions = chemists
      .filter((c) => c.isActive && c.kind === 'CHEMIST')
      .map((c) => ({
        id: c.id,
        name: c.name,
        kind: 'CHEMIST' as const,
        distributorId: c.distributorId,
        distributorName: c.distributorName,
        openingDue: c.outstandingDue ?? 0,
      }));
    const distOptions = distributors
      .filter((d) => d.isActive && (user.region === 'All' || d.region === user.region))
      .map((d) => ({
        id: d.id,
        name: d.name,
        kind: 'DISTRIBUTOR' as const,
        distributorId: d.id,
        distributorName: d.name,
        openingDue: d.outstandingDue,
      }));
    return [...chemOptions, ...distOptions];
  }, [chemists, distributors, user.region]);

  const scopedEntryParties = useMemo(
    () => parties.filter((p) => p.kind === partyKindTab),
    [parties, partyKindTab]
  );

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const [partyId, setPartyId] = useState(presetPartyId ?? scopedEntryParties[0]?.id ?? '');
  const [drugId, setDrugId] = useState(activeProducts[0]?.id ?? '');
  const [qty, setQty] = useState('20');
  const [remarks, setRemarks] = useState('');

  const [colPartyId, setColPartyId] = useState(parties[0]?.id ?? '');
  const [colAmount, setColAmount] = useState('5000');
  const [colMode, setColMode] = useState<'CASH' | 'UPI' | 'CHEQUE' | 'NEFT'>('UPI');
  const [colRef, setColRef] = useState('');
  const [colNotes, setColNotes] = useState('');

  const effectiveParty =
    scopedEntryParties.find((p) => p.id === partyId) ?? scopedEntryParties[0] ?? parties[0];
  const effectiveColPartyId = parties.some((p) => p.id === colPartyId)
    ? colPartyId
    : (parties[0]?.id ?? '');
  const effectiveProduct =
    activeProducts.find((p) => p.id === drugId) ?? activeProducts[0];

  const quantityNum = Math.max(1, Number(qty) || 1);
  const unitRate = effectiveProduct
    ? partyKindTab === 'DISTRIBUTOR'
      ? effectiveProduct.pts
      : effectiveProduct.ptr
    : 0;
  const orderTotal = quantityNum * unitRate;

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveParty || !effectiveProduct || !canCreateOrders) return;
    onCreateOrder({
      partyId: effectiveParty.id,
      partyName: effectiveParty.name,
      partyKind: effectiveParty.kind,
      distributorId: effectiveParty.distributorId,
      distributorName: effectiveParty.distributorName,
      items: [
        {
          drugId: effectiveProduct.id,
          drugName: effectiveProduct.name,
          quantity: quantityNum,
          rate: unitRate,
          amount: orderTotal,
        },
      ],
      totalAmount: orderTotal,
      remarks: remarks.trim() || 'Standard field order',
    });
    setRemarks('');
    setTab('orders');
  };

  const handleSubmitCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const party = parties.find((p) => p.id === effectiveColPartyId) ?? parties[0];
    const amt = Math.max(1, Number(colAmount) || 0);
    if (!party || amt <= 0) return;
    onRecordCollection({
      partyId: party.id,
      partyName: party.name,
      partyKind: party.kind,
      amount: amt,
      paymentMode: colMode,
      referenceNo: colRef.trim() || `RCPT-${Date.now().toString().slice(-5)}`,
      notes: colNotes.trim() || 'Payment collection recorded in field.',
    });
    setColRef('');
    setColNotes('');
    setColFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={tab}
        onChange={setTab}
        options={[
          { id: 'entry', label: 'Order entry' },
          { id: 'orders', label: 'Orders', count: orders.length },
          { id: 'collections', label: 'Dues' },
        ]}
      />

      {tab === 'entry' && (
        <form onSubmit={handleSubmitOrder} className="space-y-3.5">
          <SegmentedPill
            value={partyKindTab}
            onChange={(next) => {
              setPartyKindTab(next);
              const firstMatch = parties.find((p) => p.kind === next);
              setPartyId(firstMatch?.id ?? '');
            }}
            options={[
              { id: 'CHEMIST', label: 'Chemist' },
              { id: 'DISTRIBUTOR', label: 'Distributor' },
            ]}
          />

          <div className="figma-card p-4 space-y-1">
            <label htmlFor="ord-customer" className="text-[13px] font-medium text-[#5F706F]">
              Customer
            </label>
            <div className="flex items-center gap-2">
              <select
                id="ord-customer"
                value={effectiveParty?.id ?? ''}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full min-h-[36px] bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white focus:outline-none appearance-none"
              >
                {scopedEntryParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0 pointer-events-none" />
            </div>
          </div>

          <div className="figma-card p-4 space-y-1">
            <label htmlFor="ord-product" className="text-[13px] font-medium text-[#5F706F]">
              Product
            </label>
            <div className="flex items-center gap-2">
              <select
                id="ord-product"
                value={effectiveProduct?.id ?? ''}
                onChange={(e) => setDrugId(e.target.value)}
                className="w-full min-h-[36px] bg-transparent text-[16px] font-bold text-[#0D2626] dark:text-white focus:outline-none appearance-none"
              >
                {activeProducts.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} · {prod.packing}
                  </option>
                ))}
              </select>
              <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0 pointer-events-none" />
            </div>
          </div>

          <div className="figma-card p-4 space-y-1">
            <label htmlFor="ord-qty" className="text-[13px] font-medium text-[#5F706F]">
              Quantity
            </label>
            <div className="flex items-center gap-2">
              <input
                id="ord-qty"
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-24 min-h-[36px] bg-transparent text-[17px] font-bold text-[#0D2626] dark:text-white focus:outline-none tabular-nums"
                required
              />
              <span className="text-[15px] font-semibold text-[#5F706F] tabular-nums">
                boxes × ₹{unitRate}
              </span>
            </div>
            <p className="text-[12px] text-[#5F706F]">
              Use whole boxes. The total updates from quantity.
            </p>
          </div>

          <div className="figma-card p-5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F]">
              ORDER TOTAL
            </p>
            <p className="text-[28px] font-bold text-[#0D2626] dark:text-white tabular-nums">
              ₹{orderTotal.toLocaleString()}
            </p>
            <p className="text-[13px] font-medium text-[#0B5D5E]">
              Taxes as per company invoice
            </p>
          </div>

          <div className="figma-card p-4 space-y-1">
            <label htmlFor="ord-notes" className="text-[13px] font-medium text-[#5F706F]">
              Order notes
            </label>
            <input
              id="ord-notes"
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Deliver by Friday, 20 June"
              className="w-full min-h-[36px] bg-transparent text-[15px] font-semibold text-[#0D2626] dark:text-white focus:outline-none placeholder:font-normal placeholder:text-[#5F706F]/70"
            />
          </div>

          <button
            type="submit"
            disabled={!canCreateOrders || !effectiveParty || !effectiveProduct}
            className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors disabled:opacity-60"
          >
            Submit order
          </button>
        </form>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <EmptyStateCard
              title="No orders placed yet"
              subtitle="Book chemist or distributor orders from Order entry."
              actionLabel={canCreateOrders ? 'Create order' : undefined}
              onAction={canCreateOrders ? () => setTab('entry') : undefined}
            />
          ) : (
            <>
              {orders.slice(0, ordersLimit).map((ord) => {
                const nextStatus = NEXT_STATUS[ord.status];
                return (
                  <div key={ord.id} className="figma-card p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E]">
                          {ord.status} · {ord.partyKind}
                        </p>
                        <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                          {ord.partyName}
                        </p>
                        <p className="text-[13px] text-[#5F706F] truncate">
                          {ord.items.map((i) => `${i.drugName} × ${i.quantity}`).join(', ')}
                        </p>
                      </div>
                      <p className="text-[17px] font-bold text-[#0D2626] dark:text-white tabular-nums shrink-0">
                        ₹{ord.totalAmount.toLocaleString()}
                      </p>
                    </div>
                    {nextStatus && user.role !== 'MR' && (
                      <button
                        type="button"
                        onClick={() => onAdvanceOrderStatus(ord, nextStatus)}
                        className="w-full min-h-[42px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                      >
                        Mark {nextStatus}
                      </button>
                    )}
                  </div>
                );
              })}
              {orders.length > ordersLimit && (
                <button
                  type="button"
                  onClick={() => setOrdersLimit((l) => l + 8)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Load more orders ({orders.length - ordersLimit} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'collections' && (
        <div className="space-y-3.5">
          {canCreateOrders && (
            <button
              type="button"
              onClick={() => setColFormOpen((v) => !v)}
              className="w-full min-h-[50px] rounded-full bg-[#E5A03B] text-[#0D2626] font-bold text-[15px]"
            >
              {colFormOpen ? 'Close collection form' : 'Record payment collection'}
            </button>
          )}

          {colFormOpen && (
            <form onSubmit={handleSubmitCollection} className="figma-card p-4 space-y-3">
              <select
                aria-label="Collection party"
                value={effectiveColPartyId}
                onChange={(e) => setColPartyId(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
              >
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Collection amount INR"
                  min={1}
                  value={colAmount}
                  onChange={(e) => setColAmount(e.target.value)}
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm tabular-nums"
                  required
                />
                <select
                  aria-label="Payment mode"
                  value={colMode}
                  onChange={(e) =>
                    setColMode(e.target.value as 'CASH' | 'UPI' | 'CHEQUE' | 'NEFT')
                  }
                  className="min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
                >
                  <option value="UPI">UPI</option>
                  <option value="NEFT">NEFT / RTGS</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>
              <input
                type="text"
                aria-label="Reference number"
                value={colRef}
                onChange={(e) => setColRef(e.target.value)}
                placeholder="UTR / Cheque / Receipt #"
                className="w-full min-h-[44px] rounded-2xl border border-[#E5ECEA] px-3 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-[#0B5D5E] text-white text-sm font-semibold"
              >
                Save collection
              </button>
            </form>
          )}

          {parties.length === 0 ? (
            <EmptyStateCard
              title="No parties with dues"
              subtitle="Chemist and distributor balances in your region appear here."
            />
          ) : (
            <>
              {parties.slice(0, partiesLimit).map((p) => {
                const due = computePartyOutstandingDue(p.id, p.openingDue, orders, collections);
                return (
                  <div key={p.id} className="figma-card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-[#0D2626] dark:text-white truncate">
                        {p.name}
                      </p>
                      <p className="text-[12px] text-[#5F706F] tabular-nums">
                        Collected: ₹{due.collectedTotal.toLocaleString()}
                      </p>
                    </div>
                    <p className="text-[16px] font-bold text-[#C85A17] flex items-center gap-0.5 tabular-nums shrink-0">
                      <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{due.outstandingDue.toLocaleString()}</span>
                    </p>
                  </div>
                );
              })}
              {parties.length > partiesLimit && (
                <button
                  type="button"
                  onClick={() => setPartiesLimit((l) => l + 8)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
                >
                  Load more parties ({parties.length - partiesLimit} remaining)
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
