import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  advanceOrderStatus,
  approveExpenseClaim,
  approveExpenseEdit,
  approveLeaveRequest,
  approveReportEdit,
  approveTourPlan,
  calculateTravelExpenseFromTourPlan,
  computeAnnualSampleUsage,
  computeIncentiveFromSlabs,
  computeInclusiveDays,
  computeLeaveBalances,
  computePartyOutstandingDue,
  computeTargetProgress,
  computeDailyCoverageMetrics,
  computeMonthlySalesGaugeMetrics,
  computeWeeklyPulseMetrics,
  upsertOfflineQueueItem,
  computeSampleCapCompliance,
  computeLast6DaysCallSeries,
  computeNormalizedRoutePins,
  countTodayCallsByKind,
  deactivateDirectoryEntry,
  deductSampleStockForCallReport,
  DEFAULT_ROLE_PERMISSIONS,
  deriveMrLiveStatus,
  deriveTodaysPlanFromTourPlans,
  filterVisibleDirectory,
  filterVisibleReports,
  filterVisibleUsers,
  findDoctorsNotVisitedInDays,
  getSampleWarnings,
  handoverResignedMrData,
  hasRolePermission,
  issueOrAdjustSampleStock,
  markExpenseClaimPaid,
  markNoticeAsRead,
  rejectExpenseClaim,
  rejectTourPlan,
  requestExpenseEdit,
  requestReportEdit,
  resolveHierarchyIds,
} from './domainRules';
import { extractCsvFromExcelBuffer, parseDirectoryCsv } from './csvImport';
import { estimateDataUrlBytes } from './imageCompression';
import type {
  CallReport,
  CollectionRecord,
  DayLog,
  DirectoryEntry,
  ExpenseClaim,
  IncentiveSlab,
  LeaveRequest,
  LeaveTypeConfig,
  MonthlyTarget,
  NoticeItem,
  OrderRecord,
  SampleStockBalance,
  TourPlan,
  UserProfile,
} from '../types/fieldForce';

const mrPatna: UserProfile = {
  uid: 'mr-patna-1',
  name: 'Rajesh Kumar',
  phone: '+919835011223',
  role: 'MR',
  teamId: 'team-br-1',
  region: 'Bihar',
  hq: 'Patna',
  managerId: 'asm-patna-1',
  dailyDoctorTarget: 10,
  dailyChemistTarget: 6,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  createdBy: 'admin-1',
  updatedBy: 'admin-1',
};

const asmPatna: UserProfile = {
  ...mrPatna,
  uid: 'asm-patna-1',
  name: 'Rakesh Verma',
  role: 'ASM',
  managerId: 'rm-bihar-1',
};

const rmBihar: UserProfile = {
  ...mrPatna,
  uid: 'rm-bihar-1',
  name: 'Dr. Sanjay Mishra',
  role: 'RM',
  managerId: undefined,
};

const mrKolkata: UserProfile = {
  ...mrPatna,
  uid: 'mr-kol-1',
  name: 'Subhajit Sen',
  teamId: 'team-wb-1',
  region: 'West Bengal',
  hq: 'Kolkata',
  managerId: 'asm-kol-1',
};

const adminUser: UserProfile = {
  ...mrPatna,
  uid: 'admin-1',
  name: 'Ankit Raj',
  role: 'ADMIN',
  teamId: 'team-hq',
  region: 'All',
  managerId: undefined,
};

const allUsers = [mrPatna, asmPatna, rmBihar, mrKolkata, adminUser];

const baseReports: CallReport[] = [
  {
    id: 'rep-1',
    mrId: 'mr-patna-1',
    mrName: 'Rajesh Kumar',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    providerId: 'doc-1',
    providerName: 'Dr. Arvind Kumar Singh',
    providerKind: 'DOCTOR',
    visitDateTime: '2026-12-07T10:15',
    visitYear: 2026,
    productsDetailed: ['Cefixime-200'],
    samplesGiven: [{ drugId: 'drug-cefixime', drugName: 'Cefixime-200', unit: 'STRIP', quantity: 9 }],
    notes: 'Discussed pediatric respiratory cases.',
    status: 'SUBMITTED',
    locked: true,
    isActive: true,
    createdAt: '2026-12-07T10:15:00Z',
    updatedAt: '2026-12-07T10:15:00Z',
    createdBy: 'mr-patna-1',
    updatedBy: 'mr-patna-1',
  },
  {
    id: 'rep-2',
    mrId: 'mr-kol-1',
    mrName: 'Subhajit Sen',
    asmId: 'asm-kol-1',
    rmId: 'rm-wb-1',
    teamId: 'team-wb-1',
    region: 'West Bengal',
    providerId: 'doc-kol-1',
    providerName: 'Dr. Ananya Chatterjee',
    providerKind: 'DOCTOR',
    visitDateTime: '2026-12-07T11:00',
    visitYear: 2026,
    productsDetailed: ['Pantoprazole-D'],
    samplesGiven: [{ drugId: 'drug-panto', drugName: 'Pantoprazole-D', unit: 'STRIP', quantity: 2 }],
    notes: 'Salt Lake clinic visit.',
    status: 'SUBMITTED',
    locked: true,
    isActive: true,
    createdAt: '2026-12-07T11:00:00Z',
    updatedAt: '2026-12-07T11:00:00Z',
    createdBy: 'mr-kol-1',
    updatedBy: 'mr-kol-1',
  },
];

test('team scoping isolates Bihar MR from West Bengal reports and enforces MR->ASM->RM hierarchy', () => {
  const patnaVisible = filterVisibleReports(mrPatna, baseReports, allUsers);
  assert.equal(patnaVisible.length, 1);
  assert.equal(patnaVisible[0].id, 'rep-1');

  const rmVisibleUsers = filterVisibleUsers(rmBihar, allUsers);
  assert.deepEqual(
    rmVisibleUsers.map((u) => u.uid).sort(),
    ['asm-patna-1', 'mr-patna-1', 'rm-bihar-1']
  );

  const hierarchy = resolveHierarchyIds('mr-patna-1', allUsers);
  assert.equal(hierarchy.asmId, 'asm-patna-1');
  assert.equal(hierarchy.rmId, 'rm-bihar-1');

  const adminVisible = filterVisibleReports(adminUser, baseReports, allUsers);
  assert.equal(adminVisible.length, 2);
});

test('12 packs per drug per year compliance warning triggers at >= 12', () => {
  const usage = computeAnnualSampleUsage(baseReports, 'doc-1', 2026);
  assert.equal(usage['drug-cefixime'].quantity, 9);

  const noWarn = getSampleWarnings(baseReports, 'doc-1', 2026, [
    { drugId: 'drug-cefixime', drugName: 'Cefixime-200', unit: 'STRIP', quantity: 2 },
  ]);
  assert.equal(noWarn.length, 0);

  const warnAt12 = getSampleWarnings(baseReports, 'doc-1', 2026, [
    { drugId: 'drug-cefixime', drugName: 'Cefixime-200', unit: 'STRIP', quantity: 3 },
  ]);
  assert.equal(warnAt12.length, 1);
  assert.equal(warnAt12[0].totalQty, 12);
  assert.equal(warnAt12[0].reachedLimit, true);
  assert.equal(warnAt12[0].exceeded, false);
});

test('locked submitted report requires ASM approval to unlock', () => {
  const requested = requestReportEdit(mrPatna, baseReports[0], 'Wrong strip quantity logged', '2026-12-07T12:00:00Z');
  assert.equal(requested.status, 'EDIT_REQUESTED');
  assert.equal(requested.locked, true);

  assert.throws(() => approveReportEdit(mrPatna, requested, '2026-12-07T12:05:00Z'));

  const approved = approveReportEdit(asmPatna, requested, '2026-12-07T12:05:00Z');
  assert.equal(approved.status, 'EDIT_APPROVED');
  assert.equal(approved.locked, false);
  assert.equal(approved.editApprovedBy, 'asm-patna-1');
});

test('tour plan approval locks plan, rejection captures reason, and approved plan drives Today Plan on Home', () => {
  const draftPlan: TourPlan = {
    id: 'tp-mr-patna-1-2026-12',
    mrId: 'mr-patna-1',
    mrName: 'Rajesh Kumar',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    monthKey: '2026-12',
    status: 'SUBMITTED',
    locked: false,
    days: [
      {
        dateKey: '2026-12-07',
        area: 'Kankarbagh, Patna',
        distanceKm: 18,
        stops: [
          {
            providerId: 'doc-1',
            providerName: 'Dr. Arvind Kumar Singh',
            providerKind: 'DOCTOR',
            specialty: 'General Physician',
            area: 'Kankarbagh, Patna',
            scheduledTime: '10:30 AM',
          },
          {
            providerId: 'chem-1',
            providerName: 'Magadh Medicos',
            providerKind: 'CHEMIST',
            specialty: 'Retail Chemist',
            area: 'PMCH Gate',
            scheduledTime: '12:00 PM',
          },
        ],
      },
    ],
    isActive: true,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'mr-patna-1',
    updatedBy: 'mr-patna-1',
  };

  // Unapproved plan does not populate Today's Plan
  assert.equal(deriveTodaysPlanFromTourPlans('mr-patna-1', '2026-12-07', [draftPlan], baseReports).length, 0);

  // Rejection requires short reason
  assert.throws(() => rejectTourPlan(asmPatna, draftPlan, 'no', '2026-12-02T09:00:00Z'));
  const rejected = rejectTourPlan(asmPatna, draftPlan, 'Add Darbhanga clinic on 10th', '2026-12-02T09:00:00Z');
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.locked, false);

  // Approved plan locks and drives Home Today's Plan completion status
  const approved = approveTourPlan(asmPatna, draftPlan, '2026-12-02T09:05:00Z');
  assert.equal(approved.status, 'APPROVED');
  assert.equal(approved.locked, true);

  const todays = deriveTodaysPlanFromTourPlans('mr-patna-1', '2026-12-07', [approved], baseReports);
  assert.equal(todays.length, 2);
  assert.equal(todays[0].completed, true); // rep-1 submitted for doc-1 on 2026-12-07
  assert.equal(todays[1].completed, false);

  // Auto-distance travel calculation from approved tour plan
  const travel = calculateTravelExpenseFromTourPlan('mr-patna-1', '2026-12-07', [approved], 8);
  assert.equal(travel.distanceKm, 18);
  assert.equal(travel.amount, 144);
});

test('expense claim status flow, locked edit approval, and bill byte sizing', () => {
  const claim: ExpenseClaim = {
    id: 'exp-1',
    mrId: 'mr-patna-1',
    mrName: 'Rajesh Kumar',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    category: 'TRAVEL',
    dateKey: '2026-12-07',
    amount: 144,
    distanceKm: 18,
    ratePerKm: 8,
    autoCalculatedTravel: true,
    notes: 'Patna round',
    status: 'SUBMITTED',
    locked: true,
    isActive: true,
    createdAt: '2026-12-07T18:00:00Z',
    updatedAt: '2026-12-07T18:00:00Z',
    createdBy: 'mr-patna-1',
    updatedBy: 'mr-patna-1',
  };

  const editReq = requestExpenseEdit(mrPatna, claim, 'Attach toll receipt', '2026-12-07T18:10:00Z');
  assert.equal(editReq.status, 'EDIT_REQUESTED');
  assert.equal(editReq.locked, true);

  const unlocked = approveExpenseEdit(asmPatna, editReq, '2026-12-07T18:15:00Z');
  assert.equal(unlocked.status, 'EDIT_APPROVED');
  assert.equal(unlocked.locked, false);

  const approved = approveExpenseClaim(asmPatna, claim, '2026-12-07T18:20:00Z');
  assert.equal(approved.status, 'APPROVED');
  const paid = markExpenseClaimPaid(rmBihar, approved, '2026-12-07T19:00:00Z');
  assert.equal(paid.status, 'PAID');

  const rejected = rejectExpenseClaim(asmPatna, claim, 'Missing odometer reading', '2026-12-07T18:25:00Z');
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.locked, false);

  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
});

test('leave day count, balances, and ASM approval calculate accurately', () => {
  assert.equal(computeInclusiveDays('2026-12-10', '2026-12-12'), 3);
  assert.throws(() => computeInclusiveDays('2026-12-12', '2026-12-10'));

  const types: LeaveTypeConfig[] = [
    { id: 'lt-cl', name: 'Casual Leave', code: 'CL', annualQuota: 12, isActive: true, updatedAt: '2026-01-01T00:00:00Z', updatedBy: 'admin-1' },
  ];
  const req: LeaveRequest = {
    id: 'lv-1',
    userId: 'mr-patna-1',
    userName: 'Rajesh Kumar',
    userRole: 'MR',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    leaveTypeId: 'lt-cl',
    leaveTypeName: 'Casual Leave',
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    daysCount: 2,
    reason: 'Personal work',
    status: 'PENDING',
    isActive: true,
    createdAt: '2026-12-07T08:00:00Z',
    updatedAt: '2026-12-07T08:00:00Z',
    createdBy: 'mr-patna-1',
    updatedBy: 'mr-patna-1',
  };

  const approved = approveLeaveRequest(asmPatna, req, '2026-12-07T09:00:00Z');
  assert.equal(approved.status, 'APPROVED');

  const balances = computeLeaveBalances('mr-patna-1', types, [approved]);
  assert.equal(balances[0].usedDays, 2);
  assert.equal(balances[0].remainingDays, 10);
});

test('deactivation marks record inactive instead of deleting', () => {
  const doc: DirectoryEntry = {
    id: 'doc-1',
    kind: 'DOCTOR',
    name: 'Dr. Arvind Kumar Singh',
    specialty: 'Cardiology',
    area: 'Kankarbagh, Patna',
    region: 'Bihar',
    teamId: 'team-br-1',
    assignedMrId: 'mr-patna-1',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
  };
  const deactivated = deactivateDirectoryEntry(asmPatna, doc, '2026-12-07T13:00:00Z');
  assert.equal(deactivated.isActive, false);
  assert.equal(deactivated.updatedBy, 'asm-patna-1');
});

test('today call counters and CSV import work accurately', () => {
  const counts = countTodayCallsByKind(baseReports, 'mr-patna-1', '2026-12-07');
  assert.equal(counts.doctorCalls, 1);
  assert.equal(counts.chemistCalls, 0);

  const csv = [
    'kind,name,specialty,area,region,teamId,assignedMrId,phone,notes',
    'DOCTOR,Dr. Manoj Jha,Orthopedics,Boring Road Patna,Bihar,team-br-1,mr-patna-1,+919800001111,Morning OPD',
    'CHEMIST,Bengal Medical Hall,Retail Pharmacy,Park Street Kolkata,West Bengal,team-wb-1,mr-kol-1,+919800002222,Fast stockist',
    'DOCTOR,Invalid Region Doc,ENT,Ranchi,Jharkhand,team-jh-1,mr-1,,',
  ].join('\n');

  const res = parseDirectoryCsv(csv, adminUser, '2026-12-07T14:00:00Z');
  assert.equal(res.entries.length, 2);
  assert.equal(res.errors.length, 1);
});

test('Stage 3: dynamic role permissions, targets, incentive slabs, overdue doctors, and MR live status work accurately', () => {
  const customSettings = {
    rolePermissions: {
      ...DEFAULT_ROLE_PERMISSIONS,
      MR: ['CREATE_CALL_REPORT'] as typeof DEFAULT_ROLE_PERMISSIONS.MR,
    },
  };
  assert.equal(hasRolePermission(customSettings, 'MR', 'CREATE_CALL_REPORT'), true);
  assert.equal(hasRolePermission(customSettings, 'MR', 'EXPORT_REPORTS'), false);
  assert.equal(hasRolePermission(customSettings, 'ADMIN', 'ADMIN_TOOLS'), true);

  const slabs: IncentiveSlab[] = [
    { id: 'slab-1', label: 'Bronze 80%', minAchievementPct: 80, maxAchievementPct: 99, bonusAmount: 2500, isActive: true },
    { id: 'slab-2', label: 'Gold 100%+', minAchievementPct: 100, maxAchievementPct: 200, bonusAmount: 6000, isActive: true },
  ];
  assert.equal(computeIncentiveFromSlabs(75, slabs).bonusAmount, 0);
  assert.equal(computeIncentiveFromSlabs(105, slabs).slabLabel, 'Gold 100%+');

  const target: MonthlyTarget = {
    id: 'tgt-1',
    mrId: 'mr-patna-1',
    mrName: 'Rajesh Kumar',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    monthKey: '2026-12',
    salesTarget: 200000,
    salesAchieved: 210000,
    doctorCallsTarget: 100,
    chemistCallsTarget: 60,
    productTargets: [],
    isActive: true,
    updatedAt: '2026-12-01T00:00:00Z',
    updatedBy: 'admin-1',
  };
  const prog = computeTargetProgress(target, baseReports, slabs, '2026-12-07');
  assert.equal(prog.salesPct, 105);
  assert.equal(prog.doctorCallsDone, 1);
  assert.equal(prog.estimatedIncentive, 6000);
  assert.equal(prog.daysLeft, 24);

  const docs: DirectoryEntry[] = [
    {
      id: 'doc-overdue',
      kind: 'DOCTOR',
      name: 'Dr. Old Visit',
      specialty: 'Medicine',
      area: 'Patna City',
      region: 'Bihar',
      teamId: 'team-br-1',
      assignedMrId: 'mr-patna-1',
      lastVisitDate: '2026-10-01',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      createdBy: 'admin-1',
      updatedBy: 'admin-1',
    },
    {
      id: 'doc-1',
      kind: 'DOCTOR',
      name: 'Dr. Arvind Kumar Singh',
      specialty: 'Cardiology',
      area: 'Kankarbagh',
      region: 'Bihar',
      teamId: 'team-br-1',
      assignedMrId: 'mr-patna-1',
      lastVisitDate: '2026-12-07',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      createdBy: 'admin-1',
      updatedBy: 'admin-1',
    },
  ];
  const overdue = findDoctorsNotVisitedInDays(docs, baseReports, '2026-12-07', 30);
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].entry.id, 'doc-overdue');

  const dayLogs: DayLog[] = [
    {
      id: 'dl-1',
      userId: 'mr-patna-1',
      teamId: 'team-br-1',
      dateKey: '2026-12-07',
      startTime: '2026-12-07T09:00:00Z',
      startLat: 25.6,
      startLng: 85.1,
      status: 'STARTED',
      isActive: true,
      createdAt: '2026-12-07T09:00:00Z',
      updatedAt: '2026-12-07T09:00:00Z',
    },
  ];
  assert.equal(deriveMrLiveStatus(mrPatna, dayLogs, [], '2026-12-07'), 'ACTIVE');
  assert.equal(deriveMrLiveStatus(mrKolkata, dayLogs, [], '2026-12-07'), 'NOT_STARTED');
});

test('Stage 4: sample stock issue/deduction, order status flow, party dues, and notice read receipts work reliably', () => {
  const initialBalances: SampleStockBalance[] = [];
  const issued = issueOrAdjustSampleStock({
    mr: mrPatna,
    drugId: 'drug-cefixime',
    drugName: 'Cefixime-200',
    unit: 'STRIP',
    txType: 'ISSUE',
    quantityDelta: 20,
    notes: 'Monthly dispatch',
    actor: asmPatna,
    balances: initialBalances,
    nowIso: '2026-12-01T10:00:00Z',
  });
  assert.equal(issued.touchedBalance.availableQty, 20);
  assert.equal(issued.ledgerEntry.quantityDelta, 20);

  const deducted = deductSampleStockForCallReport({
    mr: mrPatna,
    reportId: 'rep-99',
    samples: [{ drugId: 'drug-cefixime', drugName: 'Cefixime-200', unit: 'STRIP', quantity: 4 }],
    balances: issued.updatedBalances,
    nowIso: '2026-12-07T11:00:00Z',
  });
  assert.equal(deducted.touchedBalances[0].availableQty, 16);
  assert.equal(deducted.ledgerEntries[0].txType, 'CALL_DEDUCT');
  assert.equal(deducted.ledgerEntries[0].quantityDelta, -4);

  const order: OrderRecord = {
    id: 'ord-1',
    mrId: 'mr-patna-1',
    mrName: 'Rajesh Kumar',
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    partyId: 'chem-1',
    partyName: 'Magadh Medicos',
    partyKind: 'CHEMIST',
    orderDate: '2026-12-07',
    items: [{ drugId: 'drug-cefixime', drugName: 'Cefixime-200', quantity: 10, rate: 100, amount: 1000 }],
    totalAmount: 1000,
    status: 'CONFIRMED',
    remarks: 'Urgent',
    isActive: true,
    createdAt: '2026-12-07T10:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
    createdBy: 'mr-patna-1',
    updatedBy: 'mr-patna-1',
  };
  assert.throws(() => advanceOrderStatus(asmPatna, order, 'PLACED', '2026-12-07T11:00:00Z'));
  const dispatched = advanceOrderStatus(asmPatna, order, 'DISPATCHED', '2026-12-07T11:00:00Z');
  assert.equal(dispatched.status, 'DISPATCHED');

  const collections: CollectionRecord[] = [
    {
      id: 'col-1',
      mrId: 'mr-patna-1',
      mrName: 'Rajesh Kumar',
      asmId: 'asm-patna-1',
      rmId: 'rm-bihar-1',
      teamId: 'team-br-1',
      region: 'Bihar',
      partyId: 'chem-1',
      partyName: 'Magadh Medicos',
      partyKind: 'CHEMIST',
      amount: 600,
      paymentMode: 'UPI',
      referenceNo: 'UPI-123',
      collectedDate: '2026-12-07',
      notes: 'Part payment',
      isActive: true,
      createdAt: '2026-12-07T12:00:00Z',
      updatedAt: '2026-12-07T12:00:00Z',
      createdBy: 'mr-patna-1',
      updatedBy: 'mr-patna-1',
    },
  ];
  const dues = computePartyOutstandingDue('chem-1', 500, [dispatched], collections);
  assert.equal(dues.billedOrdersTotal, 1000);
  assert.equal(dues.collectedTotal, 600);
  assert.equal(dues.outstandingDue, 900);

  const notice: NoticeItem = {
    id: 'not-1',
    title: 'Price List Q4',
    body: 'Check updated PTR rates.',
    priority: 'NORMAL',
    region: 'Bihar',
    readBy: ['admin-1'],
    isActive: true,
    createdAt: '2026-12-07T08:00:00Z',
    createdBy: 'admin-1',
  };
  const readOnce = markNoticeAsRead(notice, 'mr-patna-1');
  assert.deepEqual(readOnce.readBy, ['admin-1', 'mr-patna-1']);
  const readAgain = markNoticeAsRead(readOnce, 'mr-patna-1');
  assert.equal(readAgain, readOnce);
});

test('Stage 5: resigned-MR territory handover, blocked-user isolation, and Excel workbook parsing work properly', () => {
  const blockedMr: UserProfile = { ...mrPatna, blocked: true };
  assert.equal(filterVisibleUsers(blockedMr, allUsers).length, 0);
  assert.equal(filterVisibleReports(blockedMr, baseReports, allUsers).length, 0);
  assert.equal(filterVisibleDirectory(blockedMr, [], allUsers).length, 0);

  const successorMr: UserProfile = {
    ...mrPatna,
    uid: 'mr-patna-2',
    name: 'Vikash Tiwari',
  };
  const docEntry: DirectoryEntry = {
    id: 'doc-handover-1',
    kind: 'DOCTOR',
    name: 'Dr. R. K. Verma',
    specialty: 'Physician',
    area: 'Boring Road',
    region: 'Bihar',
    teamId: 'team-br-1',
    assignedMrId: mrPatna.uid,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
  };
  const draftTp: TourPlan = {
    id: 'tp-ho-1',
    mrId: mrPatna.uid,
    mrName: mrPatna.name,
    asmId: 'asm-patna-1',
    rmId: 'rm-bihar-1',
    teamId: 'team-br-1',
    region: 'Bihar',
    monthKey: '2026-12',
    status: 'DRAFT',
    locked: false,
    days: [],
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    createdBy: mrPatna.uid,
    updatedBy: mrPatna.uid,
  };

  assert.throws(() =>
    handoverResignedMrData({
      admin: asmPatna,
      resignedMr: mrPatna,
      successorMr,
      directory: [docEntry],
      tourPlans: [draftTp],
      targets: [],
      nowIso: '2026-12-07T15:00:00Z',
    })
  );

  const ho = handoverResignedMrData({
    admin: adminUser,
    resignedMr: mrPatna,
    successorMr,
    directory: [docEntry],
    tourPlans: [draftTp],
    targets: [],
    nowIso: '2026-12-07T15:00:00Z',
  });
  assert.equal(ho.updatedUsers.resigned.blocked, true);
  assert.equal(ho.updatedUsers.resigned.isActive, false);
  assert.equal(ho.updatedUsers.resigned.handedOverToUid, 'mr-patna-2');
  assert.equal(ho.updatedDirectory[0].assignedMrId, 'mr-patna-2');
  assert.equal(ho.updatedTourPlans[0].mrId, 'mr-patna-2');
  assert.equal(ho.reassignedCount, 2);

  // Verify Excel binary (.xlsx) parsing via extractCsvFromExcelBuffer
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['kind', 'name', 'specialty', 'area', 'region', 'teamId', 'assignedMrId', 'phone', 'notes'],
    ['DOCTOR', 'Dr. Excel Test', 'Cardiology', 'Kankarbagh', 'Bihar', 'team-br-1', 'mr-patna-1', '+919800001234', 'XLSX row'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const csvOut = extractCsvFromExcelBuffer(buf);
  const parsed = parseDirectoryCsv(csvOut, adminUser, '2026-12-07T15:10:00Z');
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].name, 'Dr. Excel Test');
});

test('computeDailyCoverageMetrics calculates daily targets, plan progress, and 6-day pace bars', () => {
  const metrics = computeDailyCoverageMetrics({
    user: mrPatna,
    doctorCallsToday: 5,
    chemistCallsToday: 3,
    todaysPlan: [
      { id: 'p1', providerId: 'd1', providerName: 'Dr. A', providerKind: 'DOCTOR', specialty: 'General Medicine', scheduledTime: '10:00 AM', area: 'Kankarbagh', mrId: mrPatna.uid, teamId: mrPatna.teamId, completed: true },
      { id: 'p2', providerId: 'c1', providerName: 'Chemist B', providerKind: 'CHEMIST', specialty: 'Retail Chemist', scheduledTime: '12:00 PM', area: 'PMCH', mrId: mrPatna.uid, teamId: mrPatna.teamId, completed: false },
    ],
    reports: baseReports,
    todayDateKey: '2026-12-08',
  });

  assert.equal(metrics.doctorPct, 50);
  assert.equal(metrics.chemistPct, 50);
  assert.equal(metrics.totalDone, 8);
  assert.equal(metrics.totalTarget, 16);
  assert.equal(metrics.overallPct, 50);
  assert.equal(metrics.planCompleted, 1);
  assert.equal(metrics.planTotal, 2);
  assert.equal(metrics.planPct, 50);
  assert.equal(metrics.paceBars.length, 6);
  assert.equal(metrics.paceBars[5].isToday, true);
  assert.equal(metrics.paceBars[5].label, 'Today');
  assert.equal(metrics.paceBars[5].calls, 8);
  assert.equal(metrics.paceBars[4].dateKey, '2026-12-07');
  assert.equal(metrics.paceBars[4].calls, 1);
});

test('computeMonthlySalesGaugeMetrics aggregates personal and team sales targets accurately', () => {
  const sampleTargets = [
    {
      id: 't1',
      mrId: mrPatna.uid,
      mrName: mrPatna.name,
      asmId: 'asm-patna-1',
      rmId: 'rm-bihar-1',
      teamId: mrPatna.teamId,
      region: 'Bihar' as const,
      monthKey: '2026-12',
      salesTarget: 350000,
      salesAchieved: 318000,
      doctorCallsTarget: 220,
      chemistCallsTarget: 130,
      productTargets: [],
      isActive: true,
      updatedAt: '2026-12-08T09:00:00Z',
      updatedBy: 'admin-1',
    },
    {
      id: 't2',
      mrId: 'mr-kol-1',
      mrName: 'Subhajit Sen',
      asmId: 'asm-kol-1',
      rmId: 'rm-wb-1',
      teamId: 'team-wb-1',
      region: 'West Bengal' as const,
      monthKey: '2026-12',
      salesTarget: 400000,
      salesAchieved: 440000,
      doctorCallsTarget: 220,
      chemistCallsTarget: 130,
      productTargets: [],
      isActive: true,
      updatedAt: '2026-12-08T09:00:00Z',
      updatedBy: 'admin-1',
    },
  ];

  const mrGauge = computeMonthlySalesGaugeMetrics({
    user: mrPatna,
    targets: sampleTargets,
    currentMonthKey: '2026-12',
  });
  assert.equal(mrGauge.salesAchieved, 318000);
  assert.equal(mrGauge.salesTarget, 350000);
  assert.equal(mrGauge.achievementPct, 91);
  assert.equal(mrGauge.clampedPct, 91);
  assert.equal(mrGauge.remainingSales, 32000);
  assert.equal(mrGauge.scopeLabel, 'Personal target');

  const adminGauge = computeMonthlySalesGaugeMetrics({
    user: adminUser,
    targets: sampleTargets,
    currentMonthKey: '2026-12',
  });
  assert.equal(adminGauge.salesAchieved, 758000);
  assert.equal(adminGauge.salesTarget, 750000);
  assert.equal(adminGauge.achievementPct, 101);
  assert.equal(adminGauge.clampedPct, 100);
  assert.equal(adminGauge.remainingSales, 0);
  assert.equal(adminGauge.scopeLabel, 'All territories');
});

test('computeWeeklyPulseMetrics computes 7-day doctor/chemist breakdown and daily average goal', () => {
  const pulse = computeWeeklyPulseMetrics({
    user: mrPatna,
    doctorCallsToday: 3,
    chemistCallsToday: 2,
    reports: baseReports,
    todayDateKey: '2026-12-08',
  });

  assert.equal(pulse.days.length, 7);
  assert.equal(pulse.dailyAverageGoal, 16);
  assert.equal(pulse.days[6].isToday, true);
  assert.equal(pulse.days[6].label, 'Today');
  assert.equal(pulse.days[6].doctorCalls, 3);
  assert.equal(pulse.days[6].chemistCalls, 2);
  assert.equal(pulse.days[6].totalCalls, 5);
  assert.equal(pulse.days[5].dateKey, '2026-12-07');
  assert.equal(pulse.days[5].doctorCalls, 1);
  assert.equal(pulse.days[5].chemistCalls, 0);
  assert.equal(pulse.weeklyTotalCalls, 6);
  assert.equal(pulse.weeklyAvgCalls, 0.9);
});

test('upsertOfflineQueueItem coalesces repeated edits to the same document without losing CREATE op', () => {
  const q1 = upsertOfflineQueueItem([], {
    id: 'oq-1',
    collection: 'callReports',
    docId: 'rep-1',
    operation: 'CREATE',
    payload: { id: 'rep-1', notes: 'Initial draft', status: 'DRAFT' },
    queuedAt: '2026-12-08T09:00:00Z',
  });
  const q2 = upsertOfflineQueueItem(q1, {
    id: 'oq-2',
    collection: 'callReports',
    docId: 'rep-1',
    operation: 'UPDATE',
    payload: { notes: 'Final submitted', status: 'SUBMITTED' },
    queuedAt: '2026-12-08T09:05:00Z',
  });

  assert.equal(q2.length, 1);
  assert.equal(q2[0].id, 'oq-1');
  assert.equal(q2[0].operation, 'CREATE');
  assert.equal(q2[0].payload.notes, 'Final submitted');
  assert.equal(q2[0].payload.status, 'SUBMITTED');
});

test('computeSampleCapCompliance, computeLast6DaysCallSeries, and computeNormalizedRoutePins compute real chart/map values', () => {
  const compliance = computeSampleCapCompliance(baseReports, 2026);
  assert.equal(compliance.trackedPairsCount >= 0, true);
  assert.equal(compliance.compliancePct <= 100 && compliance.compliancePct >= 0, true);

  const series = computeLast6DaysCallSeries(baseReports, '2026-12-08', 16);
  assert.equal(series.length, 6);
  assert.equal(series[5].isHighlight, true);
  assert.equal(series[4].calls, 2);

  const route = computeNormalizedRoutePins(
    {
      id: 'd1',
      userId: mrPatna.uid,
      teamId: mrPatna.teamId,
      dateKey: '2026-12-08',
      startTime: '2026-12-08T09:00:00Z',
      startLat: 25.5941,
      startLng: 85.1376,
      startLocationLabel: 'Patna HQ',
      status: 'STARTED',
      isActive: true,
      createdAt: '2026-12-08T09:00:00Z',
      updatedAt: '2026-12-08T09:00:00Z',
    },
    baseReports.map((r) => ({ ...r, visitLat: 25.605, visitLng: 85.152 }))
  );
  assert.equal(route.pins.length, baseReports.length + 1);
  assert.equal(route.pins[0].kind, 'START');
  assert.ok(route.points.includes(','));
});




