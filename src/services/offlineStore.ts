import {
  PRODUCT_CATALOG,
  SEED_AUDIT_LOGS,
  SEED_CALL_REPORTS,
  SEED_COLLECTIONS,
  SEED_DAY_LOGS,
  SEED_DIRECTORY,
  SEED_DISTRIBUTORS,
  SEED_DOCUMENTS,
  SEED_EXPENSE_CLAIMS,
  SEED_HOLIDAYS,
  SEED_LEAVE_REQUESTS,
  SEED_LEAVE_TYPES,
  SEED_NOTICES,
  SEED_NOTIFICATIONS,
  SEED_ORDERS,
  SEED_PLAN,
  SEED_SAMPLE_BALANCES,
  SEED_SAMPLE_LEDGER,
  SEED_SETTINGS,
  SEED_TARGETS,
  SEED_TOUR_PLANS,
  SEED_USERS,
} from '../data/seedData';
import type {
  AppLanguage,
  AppNotification,
  AppSettings,
  AuditLogEntry,
  CallReport,
  CollectionRecord,
  DayLog,
  DirectoryEntry,
  DistributorParty,
  ExpenseClaim,
  HolidayItem,
  LeaveRequest,
  LeaveTypeConfig,
  MonthlyTarget,
  NoticeItem,
  OfflineQueueItem,
  OrderRecord,
  PlannedVisit,
  ProductCatalogItem,
  SampleLedgerEntry,
  SampleStockBalance,
  TourPlan,
  UserProfile,
  VaultDocument,
} from '../types/fieldForce';

export interface LocalStoreState {
  users: UserProfile[];
  directory: DirectoryEntry[];
  distributors: DistributorParty[];
  products: ProductCatalogItem[];
  dayLogs: DayLog[];
  callReports: CallReport[];
  plan: PlannedVisit[];
  tourPlans: TourPlan[];
  expenseClaims: ExpenseClaim[];
  leaveTypes: LeaveTypeConfig[];
  holidays: HolidayItem[];
  leaveRequests: LeaveRequest[];
  targets: MonthlyTarget[];
  sampleBalances: SampleStockBalance[];
  sampleLedger: SampleLedgerEntry[];
  orders: OrderRecord[];
  collections: CollectionRecord[];
  documents: VaultDocument[];
  notices: NoticeItem[];
  settings: AppSettings;
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  offlineQueue: OfflineQueueItem[];
  language: AppLanguage;
  darkMode: boolean;
  simulatedOffline: boolean;
  fcmEnabled: boolean;
  activeUserId: string | null;
}

const STORAGE_KEY = 'vaidyaforce_stage6_store_v1';

export function getDefaultStoreState(): LocalStoreState {
  return {
    users: SEED_USERS,
    directory: SEED_DIRECTORY,
    distributors: SEED_DISTRIBUTORS,
    products: PRODUCT_CATALOG,
    dayLogs: SEED_DAY_LOGS,
    callReports: SEED_CALL_REPORTS,
    plan: SEED_PLAN,
    tourPlans: SEED_TOUR_PLANS,
    expenseClaims: SEED_EXPENSE_CLAIMS,
    leaveTypes: SEED_LEAVE_TYPES,
    holidays: SEED_HOLIDAYS,
    leaveRequests: SEED_LEAVE_REQUESTS,
    targets: SEED_TARGETS,
    sampleBalances: SEED_SAMPLE_BALANCES,
    sampleLedger: SEED_SAMPLE_LEDGER,
    orders: SEED_ORDERS,
    collections: SEED_COLLECTIONS,
    documents: SEED_DOCUMENTS,
    notices: SEED_NOTICES,
    settings: SEED_SETTINGS,
    notifications: SEED_NOTIFICATIONS,
    auditLogs: SEED_AUDIT_LOGS,
    offlineQueue: [],
    language: 'en',
    darkMode: false,
    simulatedOffline: false,
    fcmEnabled: false,
    activeUserId: null,
  };
}

export function resetLocalStoreWithMockData(preserve?: {
  activeUserId?: string | null;
  language?: AppLanguage;
  darkMode?: boolean;
}): LocalStoreState {
  const fresh: LocalStoreState = {
    ...getDefaultStoreState(),
    activeUserId: preserve?.activeUserId ?? null,
    language: preserve?.language ?? 'en',
    darkMode: preserve?.darkMode ?? false,
  };
  saveLocalStore(fresh);
  return fresh;
}

export function loadLocalStore(): LocalStoreState {
  try {
    const v6Raw = localStorage.getItem(STORAGE_KEY);
    if (v6Raw) {
      const parsed = JSON.parse(v6Raw) as Partial<LocalStoreState>;
      const def = getDefaultStoreState();
      return {
        users: parsed.users?.length ? parsed.users : def.users,
        directory: parsed.directory?.length ? parsed.directory : def.directory,
        distributors: parsed.distributors?.length ? parsed.distributors : def.distributors,
        products: parsed.products?.length ? parsed.products : def.products,
        dayLogs: parsed.dayLogs?.length ? parsed.dayLogs : def.dayLogs,
        callReports: parsed.callReports?.length ? parsed.callReports : def.callReports,
        plan: parsed.plan?.length ? parsed.plan : def.plan,
        tourPlans: parsed.tourPlans?.length ? parsed.tourPlans : def.tourPlans,
        expenseClaims: parsed.expenseClaims?.length ? parsed.expenseClaims : def.expenseClaims,
        leaveTypes: parsed.leaveTypes?.length ? parsed.leaveTypes : def.leaveTypes,
        holidays: parsed.holidays?.length ? parsed.holidays : def.holidays,
        leaveRequests: parsed.leaveRequests?.length ? parsed.leaveRequests : def.leaveRequests,
        targets: parsed.targets?.length ? parsed.targets : def.targets,
        sampleBalances: parsed.sampleBalances?.length ? parsed.sampleBalances : def.sampleBalances,
        sampleLedger: parsed.sampleLedger?.length ? parsed.sampleLedger : def.sampleLedger,
        orders: parsed.orders?.length ? parsed.orders : def.orders,
        collections: parsed.collections?.length ? parsed.collections : def.collections,
        documents: parsed.documents?.length ? parsed.documents : def.documents,
        notices: parsed.notices?.length ? parsed.notices : def.notices,
        settings: parsed.settings
          ? {
              ...def.settings,
              ...parsed.settings,
              incentiveSlabs: parsed.settings.incentiveSlabs?.length
                ? parsed.settings.incentiveSlabs
                : def.settings.incentiveSlabs,
              rolePermissions: parsed.settings.rolePermissions ?? def.settings.rolePermissions,
            }
          : def.settings,
        notifications: parsed.notifications?.length ? parsed.notifications : def.notifications,
        auditLogs: parsed.auditLogs?.length ? parsed.auditLogs : def.auditLogs,
        offlineQueue: parsed.offlineQueue ?? [],
        language: parsed.language ?? 'en',
        darkMode: Boolean(parsed.darkMode),
        simulatedOffline: Boolean(parsed.simulatedOffline),
        fcmEnabled: Boolean(parsed.fcmEnabled),
        activeUserId: parsed.activeUserId ?? null,
      };
    }

    const legacyRaw =
      localStorage.getItem('vaidyaforce_stage5_store_v1') ||
      localStorage.getItem('vaidyaforce_stage2_store_v1') ||
      localStorage.getItem('vaidyaforce_stage1_store_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<LocalStoreState>;
      // Preserve user preferences and any unsynced offline changes while upgrading seed datasets
      const upgraded = resetLocalStoreWithMockData({
        activeUserId: legacy.activeUserId ?? null,
        language: legacy.language ?? 'en',
        darkMode: Boolean(legacy.darkMode),
      });
      if (legacy.offlineQueue && legacy.offlineQueue.length > 0) {
        return {
          ...upgraded,
          offlineQueue: legacy.offlineQueue,
          simulatedOffline: Boolean(legacy.simulatedOffline),
        };
      }
      return upgraded;
    }

    return getDefaultStoreState();
  } catch {
    return getDefaultStoreState();
  }
}

export function saveLocalStore(state: LocalStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error(
      'Failed to persist local offline store:',
      err instanceof Error ? err.message : 'storage quota error'
    );
  }
}
