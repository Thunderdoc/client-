export type UserRole = 'MR' | 'ASM' | 'RM' | 'ADMIN';
export type RegionName = 'Bihar' | 'West Bengal' | 'All';
export type ProviderKind = 'DOCTOR' | 'CHEMIST';
export type SampleUnit = 'STRIP' | 'BOTTLE';
export type ReportStatus = 'DRAFT' | 'SUBMITTED' | 'EDIT_REQUESTED' | 'EDIT_APPROVED';
export type TourPlanStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'EDIT_REQUESTED'
  | 'EDIT_APPROVED';
export type ExpenseCategory = 'TRAVEL' | 'FOOD' | 'OTHER';
export type ExpenseStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'PAID'
  | 'EDIT_REQUESTED'
  | 'EDIT_APPROVED';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type OrderStatus = 'PLACED' | 'CONFIRMED' | 'DISPATCHED' | 'DELIVERED';
export type NotificationKind = 'APPROVAL' | 'REJECTION' | 'REMINDER' | 'SYSTEM';
export type AppLanguage = 'en' | 'hi' | 'bn';
export type SyncState = 'SYNCED' | 'PENDING' | 'OFFLINE' | 'SYNCING' | 'ERROR';

export type PermissionKey =
  | 'CREATE_CALL_REPORT'
  | 'REQUEST_EDIT'
  | 'APPROVE_TEAM_ITEMS'
  | 'VIEW_VISIT_MAP'
  | 'MANAGE_SAMPLE_STOCK'
  | 'CREATE_ORDERS_COLLECTIONS'
  | 'EXPORT_REPORTS'
  | 'ADMIN_TOOLS';

export type RolePermissionConfig = Record<UserRole, PermissionKey[]>;

export interface UserProfile {
  uid: string;
  name: string;
  phone: string;
  role: UserRole;
  teamId: string;
  region: RegionName;
  hq: string;
  managerId?: string;
  fcmToken?: string;
  dailyDoctorTarget: number;
  dailyChemistTarget: number;
  baseSalary?: number;
  gpsConsent?: boolean;
  gpsConsentAt?: string;
  photoConsent?: boolean;
  photoConsentAt?: string;
  blocked?: boolean;
  resignedAt?: string;
  handedOverToUid?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface DirectoryEntry {
  id: string;
  kind: ProviderKind;
  name: string;
  specialty: string;
  area: string;
  region: 'Bihar' | 'West Bengal';
  teamId: string;
  assignedMrId: string;
  distributorId?: string;
  distributorName?: string;
  outstandingDue?: number;
  lat?: number;
  lng?: number;
  phone?: string;
  lastVisitDate?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface DistributorParty {
  id: string;
  name: string;
  area: string;
  region: 'Bihar' | 'West Bengal';
  teamId: string;
  phone: string;
  outstandingDue: number;
  isActive: boolean;
}

export interface DayLog {
  id: string;
  userId: string;
  teamId: string;
  dateKey: string;
  startTime: string;
  startLat: number;
  startLng: number;
  startLocationLabel?: string;
  endTime?: string;
  endLat?: number;
  endLng?: number;
  endLocationLabel?: string;
  status: 'STARTED' | 'ENDED';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SampleGiven {
  drugId: string;
  drugName: string;
  unit: SampleUnit;
  quantity: number;
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  category: string;
  defaultUnit: SampleUnit;
  composition: string;
  packing: string;
  mrp: number;
  pts: number;
  ptr: number;
  brochureSummary: string;
  visualAidHighlights: string[];
  offlineCached: boolean;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface SampleStockBalance {
  id: string;
  mrId: string;
  mrName: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  drugId: string;
  drugName: string;
  unit: SampleUnit;
  availableQty: number;
  lowStockThreshold: number;
  lastReconciledAt?: string;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface SampleLedgerEntry {
  id: string;
  mrId: string;
  mrName: string;
  teamId: string;
  drugId: string;
  drugName: string;
  unit: SampleUnit;
  txType: 'ISSUE' | 'CALL_DEDUCT' | 'RETURN' | 'RECONCILE';
  quantityDelta: number;
  balanceAfter: number;
  referenceId?: string;
  notes: string;
  createdAt: string;
  createdBy: string;
}

export interface CallReport {
  id: string;
  mrId: string;
  mrName: string;
  asmId?: string;
  rmId?: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  providerId: string;
  providerName: string;
  providerKind: ProviderKind;
  visitDateTime: string;
  visitYear: number;
  visitLat?: number;
  visitLng?: number;
  locationLabel?: string;
  productsDetailed: string[];
  samplesGiven: SampleGiven[];
  samplesDeducted?: boolean;
  notes: string;
  status: ReportStatus;
  locked: boolean;
  editReason?: string;
  editApprovedBy?: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface PlannedVisit {
  id: string;
  providerId: string;
  providerName: string;
  providerKind: ProviderKind;
  specialty: string;
  area: string;
  scheduledTime: string;
  mrId: string;
  teamId: string;
  completed: boolean;
}

export interface TourPlanStop {
  providerId: string;
  providerName: string;
  providerKind: ProviderKind;
  specialty: string;
  area: string;
  scheduledTime: string;
}

export interface TourPlanDay {
  dateKey: string;
  area: string;
  distanceKm: number;
  stops: TourPlanStop[];
}

export interface TourPlan {
  id: string;
  mrId: string;
  mrName: string;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  monthKey: string;
  status: TourPlanStatus;
  locked: boolean;
  days: TourPlanDay[];
  rejectionReason?: string;
  approvedBy?: string;
  editReason?: string;
  editApprovedBy?: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface ExpenseClaim {
  id: string;
  mrId: string;
  mrName: string;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  category: ExpenseCategory;
  dateKey: string;
  amount: number;
  distanceKm?: number;
  ratePerKm?: number;
  autoCalculatedTravel?: boolean;
  billPhotoDataUrl?: string;
  billPhotoKb?: number;
  notes: string;
  status: ExpenseStatus;
  locked: boolean;
  rejectionReason?: string;
  approvedBy?: string;
  paidBy?: string;
  editReason?: string;
  editApprovedBy?: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface LeaveTypeConfig {
  id: string;
  name: string;
  code: string;
  annualQuota: number;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface HolidayItem {
  id: string;
  dateKey: string;
  name: string;
  region: RegionName;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: LeaveStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface ProductMonthlyTarget {
  drugId: string;
  drugName: string;
  targetUnits: number;
  achievedUnits: number;
}

export interface MonthlyTarget {
  id: string;
  mrId: string;
  mrName: string;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  monthKey: string;
  salesTarget: number;
  salesAchieved: number;
  doctorCallsTarget: number;
  chemistCallsTarget: number;
  productTargets: ProductMonthlyTarget[];
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface IncentiveSlab {
  id: string;
  label: string;
  minAchievementPct: number;
  maxAchievementPct: number;
  bonusAmount: number;
  isActive: boolean;
}

export interface OrderLineItem {
  drugId: string;
  drugName: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface OrderRecord {
  id: string;
  mrId: string;
  mrName: string;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  partyId: string;
  partyName: string;
  partyKind: 'CHEMIST' | 'DISTRIBUTOR';
  distributorId?: string;
  distributorName?: string;
  orderDate: string;
  items: OrderLineItem[];
  totalAmount: number;
  status: OrderStatus;
  remarks: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface CollectionRecord {
  id: string;
  mrId: string;
  mrName: string;
  asmId: string;
  rmId: string;
  teamId: string;
  region: 'Bihar' | 'West Bengal';
  partyId: string;
  partyName: string;
  partyKind: 'CHEMIST' | 'DISTRIBUTOR';
  amount: number;
  paymentMode: 'CASH' | 'UPI' | 'CHEQUE' | 'NEFT';
  referenceNo: string;
  collectedDate: string;
  notes: string;
  isActive: boolean;
  syncPending?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  category: 'POLICY' | 'PRICE_LIST' | 'VISUAL_AID' | 'BROCHURE';
  version: string;
  summary: string;
  contentPreview: string;
  sizeKb: number;
  region: RegionName;
  offlineCached: boolean;
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  body: string;
  priority: 'NORMAL' | 'URGENT';
  region: RegionName;
  readBy: string[];
  isActive: boolean;
  createdAt: string;
  createdBy: string;
}

export interface AppSettings {
  perKmRate: number;
  dailyFoodAllowance: number;
  enforceSampleHardBlock: boolean;
  sessionTimeoutMinutes: number;
  autoDriveBackupEnabled: boolean;
  lastBackupAt?: string;
  incentiveSlabs: IncentiveSlab[];
  rolePermissions: RolePermissionConfig;
  updatedAt: string;
  updatedBy: string;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  teamId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  entityType?: AuditEntityType;
  entityId?: string;
  read: boolean;
  createdAt: string;
}

export type AuditEntityType =
  | 'USER'
  | 'DIRECTORY'
  | 'CALL_REPORT'
  | 'DAY_LOG'
  | 'CSV_IMPORT'
  | 'TOUR_PLAN'
  | 'EXPENSE_CLAIM'
  | 'LEAVE_REQUEST'
  | 'SETTINGS'
  | 'TARGET'
  | 'PRODUCT'
  | 'SAMPLE_STOCK'
  | 'ORDER'
  | 'COLLECTION'
  | 'DOCUMENT'
  | 'NOTICE'
  | 'HOLIDAY'
  | 'BACKUP';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'MARK_PAID'
  | 'DEACTIVATE'
  | 'REQUEST_EDIT'
  | 'APPROVE_EDIT'
  | 'START_DAY'
  | 'END_DAY'
  | 'IMPORT'
  | 'ISSUE_STOCK'
  | 'RECONCILE'
  | 'HANDOVER'
  | 'BLOCK_USER'
  | 'EXPORT'
  | 'CONSENT';

export interface AuditLogEntry {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  action: AuditAction;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  teamId: string;
  summary: string;
  createdAt: string;
}

export interface OfflineQueueItem {
  id: string;
  collection:
    | 'callReports'
    | 'dayLogs'
    | 'directory'
    | 'users'
    | 'auditLogs'
    | 'tourPlans'
    | 'expenseClaims'
    | 'leaveRequests'
    | 'leaveTypes'
    | 'appConfig'
    | 'notifications'
    | 'targets'
    | 'products'
    | 'sampleBalances'
    | 'sampleLedger'
    | 'orders'
    | 'collections'
    | 'documents'
    | 'notices'
    | 'holidays';
  docId: string;
  operation: 'CREATE' | 'UPDATE';
  payload: Record<string, unknown>;
  queuedAt: string;
}
