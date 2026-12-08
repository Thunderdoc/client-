import type {
  AppNotification,
  AppSettings,
  AuditAction,
  AuditEntityType,
  AuditLogEntry,
  CallReport,
  CollectionRecord,
  DayLog,
  DirectoryEntry,
  ExpenseClaim,
  HolidayItem,
  IncentiveSlab,
  LeaveRequest,
  LeaveTypeConfig,
  MonthlyTarget,
  NoticeItem,
  OfflineQueueItem,
  OrderRecord,
  OrderStatus,
  PermissionKey,
  PlannedVisit,
  RolePermissionConfig,
  SampleGiven,
  SampleLedgerEntry,
  SampleStockBalance,
  SampleUnit,
  TourPlan,
  UserProfile,
  UserRole,
  VaultDocument,
} from '../types/fieldForce';

export const ANNUAL_SAMPLE_LIMIT_PER_DRUG = 12;

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionConfig = {
  MR: [
    'CREATE_CALL_REPORT',
    'REQUEST_EDIT',
    'CREATE_ORDERS_COLLECTIONS',
    'EXPORT_REPORTS',
  ],
  ASM: [
    'CREATE_CALL_REPORT',
    'APPROVE_TEAM_ITEMS',
    'VIEW_VISIT_MAP',
    'MANAGE_SAMPLE_STOCK',
    'CREATE_ORDERS_COLLECTIONS',
    'EXPORT_REPORTS',
  ],
  RM: [
    'APPROVE_TEAM_ITEMS',
    'VIEW_VISIT_MAP',
    'MANAGE_SAMPLE_STOCK',
    'EXPORT_REPORTS',
  ],
  ADMIN: [
    'CREATE_CALL_REPORT',
    'REQUEST_EDIT',
    'APPROVE_TEAM_ITEMS',
    'VIEW_VISIT_MAP',
    'MANAGE_SAMPLE_STOCK',
    'CREATE_ORDERS_COLLECTIONS',
    'EXPORT_REPORTS',
    'ADMIN_TOOLS',
  ],
};

export function hasRolePermission(
  settings: Pick<AppSettings, 'rolePermissions'>,
  role: UserRole,
  permission: PermissionKey
): boolean {
  if (role === 'ADMIN') return true;
  const list = settings.rolePermissions?.[role] ?? DEFAULT_ROLE_PERMISSIONS[role] ?? [];
  return list.includes(permission);
}

export interface SampleComplianceWarning {
  drugId: string;
  drugName: string;
  existingQty: number;
  addedQty: number;
  totalQty: number;
  limit: number;
  reachedLimit: boolean;
  exceeded: boolean;
}

export interface LeaveBalanceSummary {
  leaveTypeId: string;
  name: string;
  code: string;
  annualQuota: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export function resolveHierarchyIds(
  userId: string,
  users: UserProfile[]
): { asmId: string; rmId: string } {
  const user = users.find((u) => u.uid === userId);
  if (!user) return { asmId: '', rmId: '' };

  if (user.role === 'MR') {
    const asm =
      users.find((u) => u.uid === user.managerId) ??
      users.find((u) => u.role === 'ASM' && u.teamId === user.teamId && u.isActive);
    const rm =
      users.find((u) => u.uid === asm?.managerId) ??
      users.find((u) => u.role === 'RM' && u.region === user.region && u.isActive);
    return { asmId: asm?.uid ?? '', rmId: rm?.uid ?? '' };
  }

  if (user.role === 'ASM') {
    const rm =
      users.find((u) => u.uid === user.managerId) ??
      users.find((u) => u.role === 'RM' && u.region === user.region && u.isActive);
    return { asmId: user.uid, rmId: rm?.uid ?? '' };
  }

  if (user.role === 'RM') {
    return { asmId: '', rmId: user.uid };
  }

  return { asmId: '', rmId: '' };
}

export function getVisibleUserIds(viewer: UserProfile, users: UserProfile[]): Set<string> {
  if (!viewer.isActive || viewer.blocked) return new Set();
  if (viewer.role === 'ADMIN') {
    return new Set(users.map((u) => u.uid));
  }
  if (viewer.role === 'MR') {
    return new Set([viewer.uid]);
  }
  if (viewer.role === 'ASM') {
    const ids = new Set<string>([viewer.uid]);
    for (const u of users) {
      if (u.role === 'MR' && (u.managerId === viewer.uid || (!u.managerId && u.teamId === viewer.teamId))) {
        ids.add(u.uid);
      }
    }
    return ids;
  }
  const ids = new Set<string>([viewer.uid]);
  const asmIds = new Set<string>();
  for (const u of users) {
    if (
      u.role === 'ASM' &&
      (u.managerId === viewer.uid || (!u.managerId && u.region === viewer.region))
    ) {
      asmIds.add(u.uid);
      ids.add(u.uid);
    }
  }
  for (const u of users) {
    if (u.role === 'MR' && u.managerId && asmIds.has(u.managerId)) {
      ids.add(u.uid);
    }
  }
  return ids;
}

export function canUserViewTeamRecord(
  viewer: UserProfile,
  recordTeamId: string,
  recordRegion?: string
): boolean {
  if (!viewer.isActive || viewer.blocked) return false;
  if (viewer.role === 'ADMIN') return true;
  if (viewer.role === 'RM') {
    return (
      viewer.region === 'All' ||
      (recordRegion
        ? recordRegion === viewer.region
        : recordTeamId.startsWith(viewer.region === 'Bihar' ? 'team-br' : 'team-wb'))
    );
  }
  return viewer.teamId === recordTeamId;
}

export function canViewerAccessHierarchyRecord(
  viewer: UserProfile,
  ownerId: string,
  asmId: string | undefined,
  rmId: string | undefined,
  teamId: string,
  users?: UserProfile[],
  region?: string
): boolean {
  if (!viewer.isActive || viewer.blocked) return false;
  if (viewer.role === 'ADMIN') return true;
  if (ownerId === viewer.uid) return true;
  if (viewer.role === 'ASM') {
    if (asmId) return asmId === viewer.uid;
    return users ? getVisibleUserIds(viewer, users).has(ownerId) : viewer.teamId === teamId;
  }
  if (viewer.role === 'RM') {
    if (rmId) return rmId === viewer.uid;
    return users
      ? getVisibleUserIds(viewer, users).has(ownerId)
      : canUserViewTeamRecord(viewer, teamId, region);
  }
  return false;
}

export function filterVisibleUsers(viewer: UserProfile, users: UserProfile[]): UserProfile[] {
  if (!viewer.isActive || viewer.blocked) return [];
  if (viewer.role === 'ADMIN') return users;
  const visibleIds = getVisibleUserIds(viewer, users);
  return users.filter((u) => visibleIds.has(u.uid));
}

export function filterVisibleDirectory(
  viewer: UserProfile,
  entries: DirectoryEntry[],
  users?: UserProfile[]
): DirectoryEntry[] {
  if (!viewer.isActive || viewer.blocked) return [];
  if (viewer.role === 'ADMIN') return entries;
  if (viewer.role === 'MR') {
    return entries.filter((e) => e.teamId === viewer.teamId && (!e.assignedMrId || e.assignedMrId === viewer.uid));
  }
  if (users) {
    const visibleIds = getVisibleUserIds(viewer, users);
    return entries.filter((e) => visibleIds.has(e.assignedMrId) || canUserViewTeamRecord(viewer, e.teamId, e.region));
  }
  return entries.filter((e) => canUserViewTeamRecord(viewer, e.teamId, e.region));
}

export function filterVisibleReports(
  viewer: UserProfile,
  reports: CallReport[],
  users?: UserProfile[]
): CallReport[] {
  return reports.filter((r) => {
    if (!canUserViewTeamRecord(viewer, r.teamId, r.region)) return false;
    if (viewer.role === 'MR') return r.mrId === viewer.uid;
    if (users) {
      return canViewerAccessHierarchyRecord(viewer, r.mrId, r.asmId, r.rmId, r.teamId, users, r.region);
    }
    return true;
  });
}

export function filterVisibleTourPlans(
  viewer: UserProfile,
  plans: TourPlan[],
  users: UserProfile[]
): TourPlan[] {
  return plans.filter((p) =>
    canViewerAccessHierarchyRecord(viewer, p.mrId, p.asmId, p.rmId, p.teamId, users, p.region)
  );
}

export function filterVisibleExpenses(
  viewer: UserProfile,
  claims: ExpenseClaim[],
  users: UserProfile[]
): ExpenseClaim[] {
  return claims.filter((c) =>
    canViewerAccessHierarchyRecord(viewer, c.mrId, c.asmId, c.rmId, c.teamId, users, c.region)
  );
}

export function filterVisibleLeaves(
  viewer: UserProfile,
  requests: LeaveRequest[],
  users: UserProfile[]
): LeaveRequest[] {
  return requests.filter((l) =>
    canViewerAccessHierarchyRecord(viewer, l.userId, l.asmId, l.rmId, l.teamId, users, l.region)
  );
}

export function filterVisibleTargets(
  viewer: UserProfile,
  targets: MonthlyTarget[],
  users: UserProfile[]
): MonthlyTarget[] {
  return targets.filter((t) =>
    t.isActive && canViewerAccessHierarchyRecord(viewer, t.mrId, t.asmId, t.rmId, t.teamId, users, t.region)
  );
}

export function filterVisibleOrders(
  viewer: UserProfile,
  orders: OrderRecord[],
  users: UserProfile[]
): OrderRecord[] {
  return orders.filter((o) =>
    canViewerAccessHierarchyRecord(viewer, o.mrId, o.asmId, o.rmId, o.teamId, users, o.region)
  );
}

export function filterVisibleCollections(
  viewer: UserProfile,
  collections: CollectionRecord[],
  users: UserProfile[]
): CollectionRecord[] {
  return collections.filter((c) =>
    canViewerAccessHierarchyRecord(viewer, c.mrId, c.asmId, c.rmId, c.teamId, users, c.region)
  );
}

export function filterVisibleSampleBalances(
  viewer: UserProfile,
  balances: SampleStockBalance[],
  users: UserProfile[]
): SampleStockBalance[] {
  const visibleIds = getVisibleUserIds(viewer, users);
  return balances.filter((b) => b.isActive && (viewer.role === 'ADMIN' || visibleIds.has(b.mrId)));
}

export function filterVisibleDocuments(
  viewer: UserProfile,
  documents: VaultDocument[]
): VaultDocument[] {
  if (!viewer.isActive || viewer.blocked) return [];
  return documents.filter(
    (d) => d.isActive && (viewer.role === 'ADMIN' || viewer.region === 'All' || d.region === 'All' || d.region === viewer.region)
  );
}

export function filterVisibleNotices(viewer: UserProfile, notices: NoticeItem[]): NoticeItem[] {
  if (!viewer.isActive || viewer.blocked) return [];
  return notices.filter(
    (n) => n.isActive && (viewer.role === 'ADMIN' || viewer.region === 'All' || n.region === 'All' || n.region === viewer.region)
  );
}

export function filterVisibleHolidays(viewer: UserProfile, holidays: HolidayItem[]): HolidayItem[] {
  if (!viewer.isActive || viewer.blocked) return [];
  return holidays.filter(
    (h) => h.isActive && (viewer.role === 'ADMIN' || viewer.region === 'All' || h.region === 'All' || h.region === viewer.region)
  );
}

export function filterVisibleAuditLogs(
  viewer: UserProfile,
  logs: AuditLogEntry[]
): AuditLogEntry[] {
  return logs.filter((l) => {
    if (!viewer.isActive || viewer.blocked) return false;
    if (viewer.role === 'ADMIN') return true;
    if (viewer.role === 'MR') return l.actorId === viewer.uid;
    return canUserViewTeamRecord(viewer, l.teamId);
  });
}

export function filterVisibleNotifications(
  viewer: UserProfile,
  notifications: AppNotification[]
): AppNotification[] {
  if (!viewer.isActive || viewer.blocked) return [];
  return notifications.filter((n) => n.recipientId === viewer.uid);
}

export function computeAnnualSampleUsage(
  reports: CallReport[],
  providerId: string,
  visitYear: number,
  excludeReportId?: string
): Record<string, { drugName: string; quantity: number }> {
  const usage: Record<string, { drugName: string; quantity: number }> = {};
  for (const report of reports) {
    if (!report.isActive) continue;
    if (report.id === excludeReportId) continue;
    if (report.providerId !== providerId || report.visitYear !== visitYear) continue;
    if (report.status === 'DRAFT') continue;
    for (const s of report.samplesGiven) {
      if (!usage[s.drugId]) {
        usage[s.drugId] = { drugName: s.drugName, quantity: 0 };
      }
      usage[s.drugId].quantity += s.quantity;
    }
  }
  return usage;
}

export function getSampleWarnings(
  reports: CallReport[],
  providerId: string,
  visitYear: number,
  proposedSamples: SampleGiven[],
  excludeReportId?: string
): SampleComplianceWarning[] {
  const existingUsage = computeAnnualSampleUsage(reports, providerId, visitYear, excludeReportId);
  const warnings: SampleComplianceWarning[] = [];

  for (const sample of proposedSamples) {
    if (sample.quantity <= 0) continue;
    const prev = existingUsage[sample.drugId]?.quantity ?? 0;
    const total = prev + sample.quantity;
    if (total >= ANNUAL_SAMPLE_LIMIT_PER_DRUG) {
      warnings.push({
        drugId: sample.drugId,
        drugName: sample.drugName,
        existingQty: prev,
        addedQty: sample.quantity,
        totalQty: total,
        limit: ANNUAL_SAMPLE_LIMIT_PER_DRUG,
        reachedLimit: total >= ANNUAL_SAMPLE_LIMIT_PER_DRUG,
        exceeded: total > ANNUAL_SAMPLE_LIMIT_PER_DRUG,
      });
    }
  }

  return warnings;
}

export function canEditReport(user: UserProfile, report: CallReport): boolean {
  if (!user.isActive || user.blocked || !report.isActive) return false;
  if (user.role === 'ADMIN') return true;
  if (report.mrId !== user.uid) return false;
  return !report.locked && (report.status === 'DRAFT' || report.status === 'EDIT_APPROVED');
}

export function canRequestEdit(user: UserProfile, report: CallReport): boolean {
  if (!user.isActive || user.blocked || !report.isActive) return false;
  return report.mrId === user.uid && report.locked && report.status === 'SUBMITTED';
}

export function canApproveEdit(user: UserProfile, report: CallReport): boolean {
  if (!user.isActive || user.blocked || !report.isActive) return false;
  if (report.status !== 'EDIT_REQUESTED') return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'ASM') return report.asmId ? report.asmId === user.uid : user.teamId === report.teamId;
  if (user.role === 'RM') return report.rmId ? report.rmId === user.uid : canUserViewTeamRecord(user, report.teamId, report.region);
  return false;
}

export function requestReportEdit(
  user: UserProfile,
  report: CallReport,
  reason: string,
  nowIso: string
): CallReport {
  if (!canRequestEdit(user, report)) {
    throw new Error('Only the submitting MR can request an edit on a locked submitted report.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 4) {
    throw new Error('Please provide a clear reason (at least 4 characters) for manager approval.');
  }
  return {
    ...report,
    status: 'EDIT_REQUESTED',
    locked: true,
    editReason: trimmed,
    updatedAt: nowIso,
    updatedBy: user.uid,
  };
}

export function approveReportEdit(
  approver: UserProfile,
  report: CallReport,
  nowIso: string
): CallReport {
  if (!canApproveEdit(approver, report)) {
    throw new Error('Only the assigned ASM/RM or Admin can approve an edit request.');
  }
  return {
    ...report,
    status: 'EDIT_APPROVED',
    locked: false,
    editApprovedBy: approver.uid,
    updatedAt: nowIso,
    updatedBy: approver.uid,
  };
}

// --- Tour Plan Rules ---

export function canReviewTourPlan(reviewer: UserProfile, plan: TourPlan): boolean {
  if (!reviewer.isActive || reviewer.blocked || !plan.isActive) return false;
  if (reviewer.role === 'ADMIN') return true;
  if (reviewer.role === 'ASM') return plan.asmId === reviewer.uid || (!plan.asmId && plan.teamId === reviewer.teamId);
  if (reviewer.role === 'RM') return plan.rmId === reviewer.uid;
  return false;
}

export function approveTourPlan(
  reviewer: UserProfile,
  plan: TourPlan,
  nowIso: string
): TourPlan {
  if (!canReviewTourPlan(reviewer, plan)) {
    throw new Error('Only the assigned ASM/RM or Admin can approve this tour plan.');
  }
  if (plan.status !== 'SUBMITTED') {
    throw new Error('Only submitted tour plans can be approved.');
  }
  return {
    ...plan,
    status: 'APPROVED',
    locked: true,
    approvedBy: reviewer.uid,
    rejectionReason: undefined,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function rejectTourPlan(
  reviewer: UserProfile,
  plan: TourPlan,
  reason: string,
  nowIso: string
): TourPlan {
  if (!canReviewTourPlan(reviewer, plan)) {
    throw new Error('Only the assigned ASM/RM or Admin can reject this tour plan.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new Error('Please enter a short rejection reason (at least 3 characters).');
  }
  return {
    ...plan,
    status: 'REJECTED',
    locked: false,
    rejectionReason: trimmed,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function requestTourPlanEdit(
  user: UserProfile,
  plan: TourPlan,
  reason: string,
  nowIso: string
): TourPlan {
  if (!user.isActive || plan.mrId !== user.uid || !plan.locked) {
    throw new Error('Only the MR owning a locked tour plan can request an edit.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 4) {
    throw new Error('Please provide a clear reason (at least 4 characters).');
  }
  return {
    ...plan,
    status: 'EDIT_REQUESTED',
    locked: true,
    editReason: trimmed,
    updatedAt: nowIso,
    updatedBy: user.uid,
  };
}

export function approveTourPlanEdit(
  reviewer: UserProfile,
  plan: TourPlan,
  nowIso: string
): TourPlan {
  if (!canReviewTourPlan(reviewer, plan) || plan.status !== 'EDIT_REQUESTED') {
    throw new Error('Only the assigned manager can unlock an edit-requested tour plan.');
  }
  return {
    ...plan,
    status: 'EDIT_APPROVED',
    locked: false,
    editApprovedBy: reviewer.uid,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function deriveTodaysPlanFromTourPlans(
  mrId: string,
  dateKey: string,
  tourPlans: TourPlan[],
  callReports: CallReport[]
): PlannedVisit[] {
  const monthKey = dateKey.slice(0, 7);
  const approvedPlan = tourPlans.find(
    (tp) =>
      tp.isActive &&
      tp.mrId === mrId &&
      tp.monthKey === monthKey &&
      (tp.status === 'APPROVED' || tp.status === 'EDIT_REQUESTED')
  );
  if (!approvedPlan) return [];

  const todayEntry = approvedPlan.days.find((d) => d.dateKey === dateKey);
  if (!todayEntry) return [];

  const submittedTodayProviders = new Set(
    callReports
      .filter(
        (r) =>
          r.isActive &&
          r.mrId === mrId &&
          r.status !== 'DRAFT' &&
          r.visitDateTime.slice(0, 10) === dateKey
      )
      .map((r) => r.providerId)
  );

  return todayEntry.stops.map((stop, idx) => ({
    id: `${approvedPlan.id}-${dateKey}-${idx}`,
    providerId: stop.providerId,
    providerName: stop.providerName,
    providerKind: stop.providerKind,
    specialty: stop.specialty,
    area: stop.area || todayEntry.area,
    scheduledTime: stop.scheduledTime,
    mrId: approvedPlan.mrId,
    teamId: approvedPlan.teamId,
    completed: submittedTodayProviders.has(stop.providerId),
  }));
}

// --- Expense Claim Rules ---

export function calculateTravelExpenseFromTourPlan(
  mrId: string,
  dateKey: string,
  tourPlans: TourPlan[],
  perKmRate: number
): { distanceKm: number; ratePerKm: number; amount: number } {
  const monthKey = dateKey.slice(0, 7);
  const plan = tourPlans.find(
    (tp) =>
      tp.isActive &&
      tp.mrId === mrId &&
      tp.monthKey === monthKey &&
      (tp.status === 'APPROVED' || tp.status === 'EDIT_REQUESTED')
  );
  const day = plan?.days.find((d) => d.dateKey === dateKey);
  const distanceKm = day?.distanceKm ?? 0;
  const safeRate = Math.max(0, perKmRate);
  return {
    distanceKm,
    ratePerKm: safeRate,
    amount: Math.round(distanceKm * safeRate),
  };
}

export function canEditExpense(user: UserProfile, claim: ExpenseClaim): boolean {
  if (!user.isActive || user.blocked || !claim.isActive) return false;
  if (user.role === 'ADMIN') return true;
  if (claim.mrId !== user.uid) return false;
  return !claim.locked && (claim.status === 'DRAFT' || claim.status === 'REJECTED' || claim.status === 'EDIT_APPROVED');
}

export function canRequestExpenseEdit(user: UserProfile, claim: ExpenseClaim): boolean {
  if (!user.isActive || user.blocked || !claim.isActive) return false;
  return claim.mrId === user.uid && claim.locked && (claim.status === 'SUBMITTED' || claim.status === 'APPROVED');
}

export function canReviewExpense(reviewer: UserProfile, claim: ExpenseClaim): boolean {
  if (!reviewer.isActive || reviewer.blocked || !claim.isActive) return false;
  if (reviewer.role === 'ADMIN') return true;
  if (claim.mrId === reviewer.uid) return false;
  if (reviewer.role === 'ASM') return claim.asmId === reviewer.uid || (!claim.asmId && claim.teamId === reviewer.teamId);
  if (reviewer.role === 'RM') return claim.rmId === reviewer.uid;
  return false;
}

export function approveExpenseClaim(
  reviewer: UserProfile,
  claim: ExpenseClaim,
  nowIso: string
): ExpenseClaim {
  if (!canReviewExpense(reviewer, claim)) {
    throw new Error('Only the assigned ASM/RM or Admin can approve this expense claim.');
  }
  if (claim.status !== 'SUBMITTED') {
    throw new Error('Only submitted expense claims can be approved.');
  }
  return {
    ...claim,
    status: 'APPROVED',
    locked: true,
    approvedBy: reviewer.uid,
    rejectionReason: undefined,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function rejectExpenseClaim(
  reviewer: UserProfile,
  claim: ExpenseClaim,
  reason: string,
  nowIso: string
): ExpenseClaim {
  if (!canReviewExpense(reviewer, claim)) {
    throw new Error('Only the assigned ASM/RM or Admin can reject this expense claim.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new Error('Please provide a short rejection reason (at least 3 characters).');
  }
  return {
    ...claim,
    status: 'REJECTED',
    locked: false,
    rejectionReason: trimmed,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function markExpenseClaimPaid(
  actor: UserProfile,
  claim: ExpenseClaim,
  nowIso: string
): ExpenseClaim {
  if (!actor.isActive || (actor.role !== 'ADMIN' && actor.role !== 'RM' && !canReviewExpense(actor, claim))) {
    throw new Error('Insufficient permissions to mark claim as paid.');
  }
  if (claim.status !== 'APPROVED') {
    throw new Error('Only approved expense claims can be marked paid.');
  }
  return {
    ...claim,
    status: 'PAID',
    locked: true,
    paidBy: actor.uid,
    updatedAt: nowIso,
    updatedBy: actor.uid,
  };
}

export function requestExpenseEdit(
  user: UserProfile,
  claim: ExpenseClaim,
  reason: string,
  nowIso: string
): ExpenseClaim {
  if (!canRequestExpenseEdit(user, claim)) {
    throw new Error('Only the claimant can request an edit on a locked claim.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 4) {
    throw new Error('Please enter a reason (at least 4 characters).');
  }
  return {
    ...claim,
    status: 'EDIT_REQUESTED',
    locked: true,
    editReason: trimmed,
    updatedAt: nowIso,
    updatedBy: user.uid,
  };
}

export function approveExpenseEdit(
  reviewer: UserProfile,
  claim: ExpenseClaim,
  nowIso: string
): ExpenseClaim {
  if (!canReviewExpense(reviewer, claim) || claim.status !== 'EDIT_REQUESTED') {
    throw new Error('Only the assigned manager or Admin can approve an expense edit request.');
  }
  return {
    ...claim,
    status: 'EDIT_APPROVED',
    locked: false,
    editApprovedBy: reviewer.uid,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

// --- Leave Rules ---

export function computeInclusiveDays(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Invalid start or end date.');
  }
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  if (diff < 1) {
    throw new Error('End date must be on or after start date.');
  }
  return diff;
}

export function computeLeaveBalances(
  userId: string,
  leaveTypes: LeaveTypeConfig[],
  requests: LeaveRequest[]
): LeaveBalanceSummary[] {
  return leaveTypes
    .filter((lt) => lt.isActive)
    .map((lt) => {
      let usedDays = 0;
      let pendingDays = 0;
      for (const req of requests) {
        if (!req.isActive || req.userId !== userId || req.leaveTypeId !== lt.id) continue;
        if (req.status === 'APPROVED') usedDays += req.daysCount;
        if (req.status === 'PENDING') pendingDays += req.daysCount;
      }
      return {
        leaveTypeId: lt.id,
        name: lt.name,
        code: lt.code,
        annualQuota: lt.annualQuota,
        usedDays,
        pendingDays,
        remainingDays: Math.max(0, lt.annualQuota - usedDays),
      };
    });
}

export function canReviewLeave(reviewer: UserProfile, req: LeaveRequest): boolean {
  if (!reviewer.isActive || reviewer.blocked || !req.isActive) return false;
  if (reviewer.role === 'ADMIN') return true;
  if (req.userId === reviewer.uid) return false;
  if (reviewer.role === 'ASM') return req.asmId === reviewer.uid || (!req.asmId && req.teamId === reviewer.teamId);
  if (reviewer.role === 'RM') return req.rmId === reviewer.uid;
  return false;
}

export function approveLeaveRequest(
  reviewer: UserProfile,
  req: LeaveRequest,
  nowIso: string
): LeaveRequest {
  if (!canReviewLeave(reviewer, req) || req.status !== 'PENDING') {
    throw new Error('Only the assigned manager or Admin can approve a pending leave request.');
  }
  return {
    ...req,
    status: 'APPROVED',
    reviewedBy: reviewer.uid,
    rejectionReason: undefined,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function rejectLeaveRequest(
  reviewer: UserProfile,
  req: LeaveRequest,
  reason: string,
  nowIso: string
): LeaveRequest {
  if (!canReviewLeave(reviewer, req) || req.status !== 'PENDING') {
    throw new Error('Only the assigned manager or Admin can reject a pending leave request.');
  }
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new Error('Please provide a short rejection reason (at least 3 characters).');
  }
  return {
    ...req,
    status: 'REJECTED',
    reviewedBy: reviewer.uid,
    rejectionReason: trimmed,
    updatedAt: nowIso,
    updatedBy: reviewer.uid,
  };
}

export function deactivateDirectoryEntry(
  actor: UserProfile,
  entry: DirectoryEntry,
  nowIso: string
): DirectoryEntry {
  if (
    actor.role !== 'ADMIN' &&
    !(actor.role === 'ASM' && actor.teamId === entry.teamId) &&
    !(actor.role === 'RM' && actor.region === entry.region)
  ) {
    throw new Error('Insufficient permissions to mark this record inactive.');
  }
  return {
    ...entry,
    isActive: false,
    updatedAt: nowIso,
    updatedBy: actor.uid,
  };
}

export function createAuditEntry(params: {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  action: AuditAction;
  actor: UserProfile;
  teamId: string;
  summary: string;
  nowIso: string;
}): AuditLogEntry {
  return {
    id: params.id,
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    actorId: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    teamId: params.teamId,
    summary: params.summary.slice(0, 300),
    createdAt: params.nowIso,
  };
}

export function countTodayCallsByKind(
  reports: CallReport[],
  mrId: string,
  dateKey: string
): { doctorCalls: number; chemistCalls: number } {
  let doctorCalls = 0;
  let chemistCalls = 0;
  for (const r of reports) {
    if (!r.isActive || r.mrId !== mrId || r.status === 'DRAFT') continue;
    if (r.visitDateTime.slice(0, 10) !== dateKey) continue;
    if (r.providerKind === 'DOCTOR') doctorCalls += 1;
    if (r.providerKind === 'CHEMIST') chemistCalls += 1;
  }
  return { doctorCalls, chemistCalls };
}

// --- Stage 3: Targets, Incentive Slabs, Team Dashboard & 30-Day Unvisited Doctors ---

export function getRemainingDaysInMonth(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || Number.isNaN(parts[0]) || Number.isNaN(parts[1]) || Number.isNaN(parts[2])) {
    return 0;
  }
  const [year, month, day] = parts;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.max(0, lastDay - day);
}

export function computeIncentiveFromSlabs(
  achievementPct: number,
  slabs: IncentiveSlab[]
): { slabLabel: string; bonusAmount: number } {
  const active = slabs.filter((s) => s.isActive);
  const matched = active
    .filter((s) => achievementPct >= s.minAchievementPct && achievementPct <= s.maxAchievementPct)
    .sort((a, b) => b.bonusAmount - a.bonusAmount)[0];
  if (!matched) {
    return { slabLabel: 'Below Threshold', bonusAmount: 0 };
  }
  return { slabLabel: matched.label, bonusAmount: matched.bonusAmount };
}

export function computeTargetProgress(
  target: MonthlyTarget,
  reports: CallReport[],
  slabs: IncentiveSlab[],
  todayDateKey: string
): {
  salesPct: number;
  doctorCallsDone: number;
  chemistCallsDone: number;
  callsPct: number;
  overallPct: number;
  daysLeft: number;
  slabLabel: string;
  estimatedIncentive: number;
} {
  const monthReports = reports.filter(
    (r) =>
      r.isActive &&
      r.mrId === target.mrId &&
      r.status !== 'DRAFT' &&
      r.visitDateTime.slice(0, 7) === target.monthKey
  );
  const doctorCallsDone = monthReports.filter((r) => r.providerKind === 'DOCTOR').length;
  const chemistCallsDone = monthReports.filter((r) => r.providerKind === 'CHEMIST').length;

  const salesPct = Math.round((target.salesAchieved / Math.max(target.salesTarget, 1)) * 100);
  const totalCallTarget = Math.max(target.doctorCallsTarget + target.chemistCallsTarget, 1);
  const callsPct = Math.round(((doctorCallsDone + chemistCallsDone) / totalCallTarget) * 100);
  const overallPct = Math.round(salesPct * 0.7 + callsPct * 0.3);
  const incentive = computeIncentiveFromSlabs(salesPct, slabs);

  return {
    salesPct,
    doctorCallsDone,
    chemistCallsDone,
    callsPct,
    overallPct,
    daysLeft: getRemainingDaysInMonth(todayDateKey),
    slabLabel: incentive.slabLabel,
    estimatedIncentive: incentive.bonusAmount,
  };
}

export function findDoctorsNotVisitedInDays(
  directory: DirectoryEntry[],
  reports: CallReport[],
  todayDateKey: string,
  thresholdDays = 30
): Array<{ entry: DirectoryEntry; daysSinceVisit: number }> {
  const todayMs = new Date(`${todayDateKey}T00:00:00Z`).getTime();
  const latestVisitByProvider: Record<string, string> = {};

  for (const r of reports) {
    if (!r.isActive || r.status === 'DRAFT') continue;
    const d = r.visitDateTime.slice(0, 10);
    if (!latestVisitByProvider[r.providerId] || d > latestVisitByProvider[r.providerId]) {
      latestVisitByProvider[r.providerId] = d;
    }
  }

  const overdue: Array<{ entry: DirectoryEntry; daysSinceVisit: number }> = [];
  for (const entry of directory) {
    if (!entry.isActive || entry.kind !== 'DOCTOR') continue;
    const lastDate =
      latestVisitByProvider[entry.id] && (!entry.lastVisitDate || latestVisitByProvider[entry.id] > entry.lastVisitDate)
        ? latestVisitByProvider[entry.id]
        : entry.lastVisitDate;

    if (!lastDate) {
      overdue.push({ entry, daysSinceVisit: 999 });
      continue;
    }
    const lastMs = new Date(`${lastDate}T00:00:00Z`).getTime();
    if (Number.isNaN(lastMs)) continue;
    const diffDays = Math.floor((todayMs - lastMs) / (1000 * 60 * 60 * 24));
    if (diffDays >= thresholdDays) {
      overdue.push({ entry, daysSinceVisit: diffDays });
    }
  }

  return overdue.sort((a, b) => b.daysSinceVisit - a.daysSinceVisit);
}

export type MrLiveStatus = 'ACTIVE' | 'NOT_STARTED' | 'ON_LEAVE';

export function deriveMrLiveStatus(
  mr: UserProfile,
  dayLogs: DayLog[],
  leaves: LeaveRequest[],
  todayDateKey: string
): MrLiveStatus {
  const onLeave = leaves.some(
    (l) =>
      l.isActive &&
      l.userId === mr.uid &&
      l.status === 'APPROVED' &&
      todayDateKey >= l.startDate &&
      todayDateKey <= l.endDate
  );
  if (onLeave) return 'ON_LEAVE';
  const started = dayLogs.some(
    (d) => d.isActive && d.userId === mr.uid && d.dateKey === todayDateKey
  );
  return started ? 'ACTIVE' : 'NOT_STARTED';
}

// --- Stage 4: Sample Stock Management & Order/Collection Dues ---

export function issueOrAdjustSampleStock(params: {
  mr: UserProfile;
  drugId: string;
  drugName: string;
  unit: SampleUnit;
  txType: 'ISSUE' | 'RETURN' | 'RECONCILE';
  quantityDelta: number;
  notes: string;
  actor: UserProfile;
  balances: SampleStockBalance[];
  nowIso: string;
  referenceId?: string;
}): { updatedBalances: SampleStockBalance[]; ledgerEntry: SampleLedgerEntry; touchedBalance: SampleStockBalance } {
  const balanceId = `sb-${params.mr.uid}-${params.drugId}`;
  const existing = params.balances.find((b) => b.id === balanceId);
  const currentQty = existing?.availableQty ?? 0;
  const nextQty =
    params.txType === 'RECONCILE'
      ? Math.max(0, currentQty + params.quantityDelta)
      : Math.max(0, currentQty + params.quantityDelta);

  const region: 'Bihar' | 'West Bengal' = params.mr.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
  const touchedBalance: SampleStockBalance = existing
    ? {
        ...existing,
        availableQty: nextQty,
        lastReconciledAt: params.txType === 'RECONCILE' ? params.nowIso : existing.lastReconciledAt,
        updatedAt: params.nowIso,
        updatedBy: params.actor.uid,
      }
    : {
        id: balanceId,
        mrId: params.mr.uid,
        mrName: params.mr.name,
        teamId: params.mr.teamId,
        region,
        drugId: params.drugId,
        drugName: params.drugName,
        unit: params.unit,
        availableQty: nextQty,
        lowStockThreshold: 10,
        lastReconciledAt: params.txType === 'RECONCILE' ? params.nowIso : undefined,
        isActive: true,
        updatedAt: params.nowIso,
        updatedBy: params.actor.uid,
      };

  const updatedBalances = existing
    ? params.balances.map((b) => (b.id === balanceId ? touchedBalance : b))
    : [touchedBalance, ...params.balances];

  const ledgerEntry: SampleLedgerEntry = {
    id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mrId: params.mr.uid,
    mrName: params.mr.name,
    teamId: params.mr.teamId,
    drugId: params.drugId,
    drugName: params.drugName,
    unit: params.unit,
    txType: params.txType,
    quantityDelta: nextQty - currentQty,
    balanceAfter: nextQty,
    referenceId: params.referenceId,
    notes: params.notes,
    createdAt: params.nowIso,
    createdBy: params.actor.uid,
  };

  return { updatedBalances, ledgerEntry, touchedBalance };
}

export function deductSampleStockForCallReport(params: {
  mr: UserProfile;
  reportId: string;
  samples: SampleGiven[];
  balances: SampleStockBalance[];
  nowIso: string;
}): { updatedBalances: SampleStockBalance[]; ledgerEntries: SampleLedgerEntry[]; touchedBalances: SampleStockBalance[] } {
  let currentBalances = [...params.balances];
  const ledgerEntries: SampleLedgerEntry[] = [];
  const touchedBalances: SampleStockBalance[] = [];

  for (const s of params.samples) {
    if (s.quantity <= 0) continue;
    const balanceId = `sb-${params.mr.uid}-${s.drugId}`;
    const existing = currentBalances.find((b) => b.id === balanceId);
    const prevQty = existing?.availableQty ?? 0;
    const nextQty = Math.max(0, prevQty - s.quantity);
    const region: 'Bihar' | 'West Bengal' = params.mr.region === 'West Bengal' ? 'West Bengal' : 'Bihar';

    const touched: SampleStockBalance = existing
      ? {
          ...existing,
          availableQty: nextQty,
          updatedAt: params.nowIso,
          updatedBy: params.mr.uid,
        }
      : {
          id: balanceId,
          mrId: params.mr.uid,
          mrName: params.mr.name,
          teamId: params.mr.teamId,
          region,
          drugId: s.drugId,
          drugName: s.drugName,
          unit: s.unit,
          availableQty: 0,
          lowStockThreshold: 10,
          isActive: true,
          updatedAt: params.nowIso,
          updatedBy: params.mr.uid,
        };

    currentBalances = existing
      ? currentBalances.map((b) => (b.id === balanceId ? touched : b))
      : [touched, ...currentBalances];

    touchedBalances.push(touched);
    ledgerEntries.push({
      id: `sl-${Date.now()}-${s.drugId}-${Math.random().toString(36).slice(2, 5)}`,
      mrId: params.mr.uid,
      mrName: params.mr.name,
      teamId: params.mr.teamId,
      drugId: s.drugId,
      drugName: s.drugName,
      unit: s.unit,
      txType: 'CALL_DEDUCT',
      quantityDelta: -(prevQty - nextQty),
      balanceAfter: nextQty,
      referenceId: params.reportId,
      notes: `Auto-deducted from Call Report ${params.reportId}`,
      createdAt: params.nowIso,
      createdBy: params.mr.uid,
    });
  }

  return { updatedBalances: currentBalances, ledgerEntries, touchedBalances };
}

export function advanceOrderStatus(
  actor: UserProfile,
  order: OrderRecord,
  nextStatus: OrderStatus,
  nowIso: string
): OrderRecord {
  const flow: OrderStatus[] = ['PLACED', 'CONFIRMED', 'DISPATCHED', 'DELIVERED'];
  const currentIdx = flow.indexOf(order.status);
  const nextIdx = flow.indexOf(nextStatus);
  if (nextIdx < currentIdx) {
    throw new Error('Order status cannot move backwards.');
  }
  return {
    ...order,
    status: nextStatus,
    updatedAt: nowIso,
    updatedBy: actor.uid,
  };
}

export function computePartyOutstandingDue(
  partyId: string,
  openingDue: number,
  orders: OrderRecord[],
  collections: CollectionRecord[]
): { billedOrdersTotal: number; collectedTotal: number; outstandingDue: number } {
  const billedOrdersTotal = orders
    .filter((o) => o.isActive && o.partyId === partyId)
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const collectedTotal = collections
    .filter((c) => c.isActive && c.partyId === partyId)
    .reduce((acc, c) => acc + c.amount, 0);
  return {
    billedOrdersTotal,
    collectedTotal,
    outstandingDue: Math.max(0, openingDue + billedOrdersTotal - collectedTotal),
  };
}

export function markNoticeAsRead(notice: NoticeItem, uid: string): NoticeItem {
  if (notice.readBy.includes(uid)) return notice;
  return {
    ...notice,
    readBy: [...notice.readBy, uid],
  };
}

// --- Stage 5: Resigned-MR Territory Handover & Blocking ---

export function handoverResignedMrData(params: {
  admin: UserProfile;
  resignedMr: UserProfile;
  successorMr: UserProfile;
  directory: DirectoryEntry[];
  tourPlans: TourPlan[];
  targets: MonthlyTarget[];
  nowIso: string;
}): {
  updatedUsers: { resigned: UserProfile };
  updatedDirectory: DirectoryEntry[];
  updatedTourPlans: TourPlan[];
  updatedTargets: MonthlyTarget[];
  reassignedCount: number;
} {
  if (params.admin.role !== 'ADMIN') {
    throw new Error('Only Admin can execute resigned-MR handover.');
  }
  if (params.resignedMr.uid === params.successorMr.uid) {
    throw new Error('Successor MR must be a different active MR.');
  }
  if (!params.successorMr.isActive || params.successorMr.blocked) {
    throw new Error('Successor MR must be active and unblocked.');
  }

  let reassignedCount = 0;

  const updatedDirectory = params.directory.map((entry) => {
    if (entry.isActive && entry.assignedMrId === params.resignedMr.uid) {
      reassignedCount += 1;
      return {
        ...entry,
        assignedMrId: params.successorMr.uid,
        teamId: params.successorMr.teamId,
        updatedAt: params.nowIso,
        updatedBy: params.admin.uid,
      };
    }
    return entry;
  });

  const updatedTourPlans = params.tourPlans.map((tp) => {
    if (tp.isActive && tp.mrId === params.resignedMr.uid && tp.status !== 'APPROVED') {
      reassignedCount += 1;
      return {
        ...tp,
        mrId: params.successorMr.uid,
        mrName: params.successorMr.name,
        teamId: params.successorMr.teamId,
        updatedAt: params.nowIso,
        updatedBy: params.admin.uid,
      };
    }
    return tp;
  });

  const updatedTargets = params.targets.map((tgt) => {
    if (tgt.isActive && tgt.mrId === params.resignedMr.uid) {
      return {
        ...tgt,
        mrId: params.successorMr.uid,
        mrName: params.successorMr.name,
        teamId: params.successorMr.teamId,
        updatedAt: params.nowIso,
        updatedBy: params.admin.uid,
      };
    }
    return tgt;
  });

  const resigned: UserProfile = {
    ...params.resignedMr,
    isActive: false,
    blocked: true,
    resignedAt: params.nowIso,
    handedOverToUid: params.successorMr.uid,
    updatedAt: params.nowIso,
    updatedBy: params.admin.uid,
  };

  return {
    updatedUsers: { resigned },
    updatedDirectory,
    updatedTourPlans,
    updatedTargets,
    reassignedCount,
  };
}

export interface DailyPaceBar {
  dateKey: string;
  label: string;
  calls: number;
  pct: number;
  isToday: boolean;
}

export interface DailyCoverageMetrics {
  doctorPct: number;
  chemistPct: number;
  totalDone: number;
  totalTarget: number;
  overallPct: number;
  planCompleted: number;
  planTotal: number;
  planPct: number;
  paceBars: DailyPaceBar[];
}

export function computeDailyCoverageMetrics(params: {
  user: UserProfile;
  doctorCallsToday: number;
  chemistCallsToday: number;
  todaysPlan: PlannedVisit[];
  reports: CallReport[];
  todayDateKey: string;
}): DailyCoverageMetrics {
  const { user, doctorCallsToday, chemistCallsToday, todaysPlan, reports, todayDateKey } = params;
  const docTarget = Math.max(0, user.dailyDoctorTarget);
  const chemTarget = Math.max(0, user.dailyChemistTarget);
  const totalTarget = docTarget + chemTarget;
  const totalDone = doctorCallsToday + chemistCallsToday;

  const doctorPct = docTarget > 0 ? Math.min(100, Math.round((doctorCallsToday / docTarget) * 100)) : 0;
  const chemistPct = chemTarget > 0 ? Math.min(100, Math.round((chemistCallsToday / chemTarget) * 100)) : 0;
  const overallPct =
    totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) : 0;

  const planTotal = todaysPlan.length;
  const planCompleted = todaysPlan.filter((p) => p.completed).length;
  const planPct = planTotal > 0 ? Math.min(100, Math.round((planCompleted / planTotal) * 100)) : 0;

  const baseDate = new Date(`${todayDateKey}T00:00:00Z`);
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const scopedReports = reports.filter(
    (r) =>
      r.isActive &&
      r.status !== 'DRAFT' &&
      (user.role === 'MR' ? r.mrId === user.uid : true)
  );
  const dailyReferenceTarget = Math.max(totalTarget, 1);

  const countsByDate: Record<string, number> = {};
  for (const r of scopedReports) {
    const dk = r.visitDateTime.slice(0, 10);
    countsByDate[dk] = (countsByDate[dk] ?? 0) + 1;
  }
  if (totalTarget > 0) {
    countsByDate[todayDateKey] = Math.max(countsByDate[todayDateKey] ?? 0, totalDone);
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const rawBars: Array<{ dateKey: string; label: string; calls: number; isToday: boolean }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(safeBase);
    d.setUTCDate(safeBase.getUTCDate() - offset);
    const dk = d.toISOString().slice(0, 10);
    const isToday = offset === 0;
    const calls = countsByDate[dk] ?? 0;
    rawBars.push({
      dateKey: dk,
      label: isToday ? 'Today' : dayNames[d.getUTCDay()],
      calls,
      isToday,
    });
  }

  const maxObserved = Math.max(dailyReferenceTarget, ...rawBars.map((b) => b.calls), 1);
  const paceBars: DailyPaceBar[] = rawBars.map((b) => ({
    ...b,
    pct:
      totalTarget > 0
        ? Math.min(100, Math.round((b.calls / dailyReferenceTarget) * 100))
        : Math.min(100, Math.round((b.calls / maxObserved) * 100)),
  }));

  return {
    doctorPct,
    chemistPct,
    totalDone,
    totalTarget,
    overallPct,
    planCompleted,
    planTotal,
    planPct,
    paceBars,
  };
}

export interface MonthlySalesGaugeMetrics {
  salesAchieved: number;
  salesTarget: number;
  achievementPct: number;
  clampedPct: number;
  remainingSales: number;
  hasTarget: boolean;
  scopeLabel: string;
  monthKey: string;
}

export function computeMonthlySalesGaugeMetrics(params: {
  user: UserProfile;
  targets: MonthlyTarget[];
  currentMonthKey: string;
}): MonthlySalesGaugeMetrics {
  const { user, targets, currentMonthKey } = params;
  const activeScoped = targets.filter(
    (t) => t.isActive && (user.role === 'MR' ? t.mrId === user.uid : true)
  );
  const currentMonthTargets = activeScoped.filter((t) => t.monthKey === currentMonthKey);
  const effectiveTargets = currentMonthTargets.length > 0 ? currentMonthTargets : activeScoped;

  const salesAchieved = effectiveTargets.reduce((sum, t) => sum + Math.max(0, t.salesAchieved), 0);
  const salesTarget = effectiveTargets.reduce((sum, t) => sum + Math.max(0, t.salesTarget), 0);
  const hasTarget = salesTarget > 0;
  const achievementPct = hasTarget ? Math.round((salesAchieved / salesTarget) * 100) : 0;
  const clampedPct = Math.min(100, Math.max(0, achievementPct));
  const remainingSales = Math.max(0, salesTarget - salesAchieved);

  const scopeLabel =
    user.role === 'MR'
      ? 'Personal target'
      : user.role === 'ADMIN'
        ? 'All territories'
        : 'Team cumulative';

  return {
    salesAchieved,
    salesTarget,
    achievementPct,
    clampedPct,
    remainingSales,
    hasTarget,
    scopeLabel,
    monthKey: effectiveTargets[0]?.monthKey ?? currentMonthKey,
  };
}

export interface WeeklyPulseDay {
  dateKey: string;
  label: string;
  doctorCalls: number;
  chemistCalls: number;
  totalCalls: number;
  goal: number;
  isToday: boolean;
}

export interface WeeklyPulseMetrics {
  days: WeeklyPulseDay[];
  dailyAverageGoal: number;
  weeklyTotalCalls: number;
  weeklyAvgCalls: number;
}

export function computeWeeklyPulseMetrics(params: {
  user: UserProfile;
  doctorCallsToday: number;
  chemistCallsToday: number;
  reports: CallReport[];
  todayDateKey: string;
}): WeeklyPulseMetrics {
  const { user, doctorCallsToday, chemistCallsToday, reports, todayDateKey } = params;
  const personalGoal = Math.max(0, user.dailyDoctorTarget) + Math.max(0, user.dailyChemistTarget);
  const dailyAverageGoal = personalGoal > 0 ? personalGoal : 16;

  const baseDate = new Date(`${todayDateKey}T00:00:00Z`);
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const scopedReports = reports.filter(
    (r) =>
      r.isActive &&
      r.status !== 'DRAFT' &&
      (user.role === 'MR' ? r.mrId === user.uid : true)
  );

  const docByDate: Record<string, number> = {};
  const chemByDate: Record<string, number> = {};
  for (const r of scopedReports) {
    const dk = r.visitDateTime.slice(0, 10);
    if (r.providerKind === 'CHEMIST') {
      chemByDate[dk] = (chemByDate[dk] ?? 0) + 1;
    } else {
      docByDate[dk] = (docByDate[dk] ?? 0) + 1;
    }
  }

  docByDate[todayDateKey] = Math.max(docByDate[todayDateKey] ?? 0, Math.max(0, doctorCallsToday));
  chemByDate[todayDateKey] = Math.max(
    chemByDate[todayDateKey] ?? 0,
    Math.max(0, chemistCallsToday)
  );

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days: WeeklyPulseDay[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(safeBase);
    d.setUTCDate(safeBase.getUTCDate() - offset);
    const dk = d.toISOString().slice(0, 10);
    const isToday = offset === 0;
    const doctorCalls = docByDate[dk] ?? 0;
    const chemistCalls = chemByDate[dk] ?? 0;
    days.push({
      dateKey: dk,
      label: isToday ? 'Today' : dayNames[d.getUTCDay()],
      doctorCalls,
      chemistCalls,
      totalCalls: doctorCalls + chemistCalls,
      goal: dailyAverageGoal,
      isToday,
    });
  }

  const weeklyTotalCalls = days.reduce((sum, day) => sum + day.totalCalls, 0);
  const weeklyAvgCalls = Number((weeklyTotalCalls / 7).toFixed(1));

  return {
    days,
    dailyAverageGoal,
    weeklyTotalCalls,
    weeklyAvgCalls,
  };
}

export function upsertOfflineQueueItem(
  queue: OfflineQueueItem[],
  nextItem: OfflineQueueItem
): OfflineQueueItem[] {
  const existingIdx = queue.findIndex(
    (item) => item.collection === nextItem.collection && item.docId === nextItem.docId
  );
  if (existingIdx === -1) {
    return [...queue, nextItem];
  }
  const existing = queue[existingIdx];
  const merged: OfflineQueueItem = {
    ...nextItem,
    id: existing.id,
    operation: existing.operation === 'CREATE' ? 'CREATE' : nextItem.operation,
    payload: {
      ...existing.payload,
      ...nextItem.payload,
    },
    queuedAt: nextItem.queuedAt,
  };
  const next = [...queue];
  next[existingIdx] = merged;
  return next;
}

export function upsertOfflineQueueItems(
  queue: OfflineQueueItem[],
  items: OfflineQueueItem[]
): OfflineQueueItem[] {
  let acc = queue;
  for (const item of items) {
    acc = upsertOfflineQueueItem(acc, item);
  }
  return acc;
}

export interface SampleCapComplianceMetrics {
  cappedDoctorsCount: number;
  nearLimitCount: number;
  trackedPairsCount: number;
  avgUtilizationPct: number;
  compliancePct: number;
}

export function computeSampleCapCompliance(
  reports: CallReport[],
  year: number
): SampleCapComplianceMetrics {
  const totalsByPair = new Map<string, number>();
  for (const r of reports) {
    if (!r.isActive || r.visitYear !== year || r.providerKind !== 'DOCTOR') continue;
    for (const s of r.samplesGiven) {
      const key = `${r.providerId}::${s.drugId}`;
      totalsByPair.set(key, (totalsByPair.get(key) ?? 0) + Math.max(0, s.quantity));
    }
  }
  if (totalsByPair.size === 0) {
    return {
      cappedDoctorsCount: 0,
      nearLimitCount: 0,
      trackedPairsCount: 0,
      avgUtilizationPct: 0,
      compliancePct: 100,
    };
  }

  let cappedDoctorsCount = 0;
  let nearLimitCount = 0;
  let utilSum = 0;
  let withinCapCount = 0;
  for (const qty of totalsByPair.values()) {
    if (qty >= ANNUAL_SAMPLE_LIMIT_PER_DRUG) {
      cappedDoctorsCount += 1;
    } else if (qty >= ANNUAL_SAMPLE_LIMIT_PER_DRUG - 3) {
      nearLimitCount += 1;
    }
    if (qty <= ANNUAL_SAMPLE_LIMIT_PER_DRUG) {
      withinCapCount += 1;
    }
    utilSum += Math.min(100, Math.round((qty / ANNUAL_SAMPLE_LIMIT_PER_DRUG) * 100));
  }

  return {
    cappedDoctorsCount,
    nearLimitCount,
    trackedPairsCount: totalsByPair.size,
    avgUtilizationPct: Math.round(utilSum / totalsByPair.size),
    compliancePct: Math.round((withinCapCount / totalsByPair.size) * 100),
  };
}

export interface SixDayCallSeriesPoint {
  dateKey: string;
  label: string;
  calls: number;
  pct: number;
  isHighlight: boolean;
}

export function computeLast6DaysCallSeries(
  reports: CallReport[],
  todayDateKey: string,
  dailyTarget: number
): SixDayCallSeriesPoint[] {
  const baseDate = new Date(`${todayDateKey}T00:00:00Z`);
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const countsByDate: Record<string, number> = {};
  for (const r of reports) {
    if (!r.isActive || r.status === 'DRAFT') continue;
    const dk = r.visitDateTime.slice(0, 10);
    countsByDate[dk] = (countsByDate[dk] ?? 0) + 1;
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const raw: Array<{ dateKey: string; label: string; calls: number; isHighlight: boolean }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(safeBase);
    d.setUTCDate(safeBase.getUTCDate() - offset);
    const dk = d.toISOString().slice(0, 10);
    raw.push({
      dateKey: dk,
      label: offset === 0 ? 'Today' : dayNames[d.getUTCDay()],
      calls: countsByDate[dk] ?? 0,
      isHighlight: offset === 0,
    });
  }

  const maxObserved = Math.max(dailyTarget, ...raw.map((b) => b.calls), 1);
  return raw.map((item) => ({
    ...item,
    pct:
      dailyTarget > 0
        ? Math.min(100, Math.round((item.calls / dailyTarget) * 100))
        : Math.min(100, Math.round((item.calls / maxObserved) * 100)),
  }));
}

export interface NormalizedRoutePin {
  x: number;
  y: number;
  label: string;
  kind: 'START' | 'VISIT' | 'END';
  order: number;
}

export function computeNormalizedRoutePins(
  dayLog: DayLog | undefined,
  reports: CallReport[]
): { pins: NormalizedRoutePin[]; points: string } {
  const raw: Array<{ lat: number; lng: number; label: string; kind: 'START' | 'VISIT' | 'END' }> = [];
  if (dayLog && Number.isFinite(dayLog.startLat) && Number.isFinite(dayLog.startLng)) {
    raw.push({
      lat: dayLog.startLat,
      lng: dayLog.startLng,
      label: dayLog.startLocationLabel || 'Day Start',
      kind: 'START',
    });
  }

  const sortedVisits = [...reports]
    .filter((r) => r.isActive && typeof r.visitLat === 'number' && typeof r.visitLng === 'number')
    .sort((a, b) => a.visitDateTime.localeCompare(b.visitDateTime));

  for (const r of sortedVisits) {
    raw.push({
      lat: r.visitLat as number,
      lng: r.visitLng as number,
      label: r.providerName,
      kind: 'VISIT',
    });
  }

  if (
    dayLog &&
    dayLog.status === 'ENDED' &&
    typeof dayLog.endLat === 'number' &&
    typeof dayLog.endLng === 'number'
  ) {
    raw.push({
      lat: dayLog.endLat,
      lng: dayLog.endLng,
      label: dayLog.endLocationLabel || 'Day End',
      kind: 'END',
    });
  }

  if (raw.length === 0) {
    return { pins: [], points: '' };
  }

  const lats = raw.map((p) => p.lat);
  const lngs = raw.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;

  const pins: NormalizedRoutePin[] = raw.map((p, idx) => {
    const nx =
      lngSpan > 0.0001
        ? 28 + ((p.lng - minLng) / lngSpan) * 264
        : raw.length === 1
          ? 160
          : 44 + (idx / Math.max(1, raw.length - 1)) * 232;
    const ny =
      latSpan > 0.0001
        ? 92 - ((p.lat - minLat) / latSpan) * 68
        : 58 + (idx % 2 === 0 ? -10 : 10);
    return {
      x: Math.round(nx),
      y: Math.round(ny),
      label: p.label,
      kind: p.kind,
      order: idx + 1,
    };
  });

  const points = pins.map((p) => `${p.x},${p.y}`).join(' ');
  return { pins, points };
}



