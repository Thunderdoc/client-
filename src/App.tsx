import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  registerForegroundFcmListener,
  requestNotificationPermissionSafe,
  signOutFirebase,
  syncQueueToFirestore,
  testFirestoreConnection,
} from './firebase';
import { t } from './i18n/translations';
import {
  loadLocalStore,
  resetLocalStoreWithMockData,
  saveLocalStore,
  type LocalStoreState,
} from './services/offlineStore';
import { uploadJsonBackupToGoogleDrive } from './services/driveBackup';
import { parseDirectoryCsv } from './utils/csvImport';
import {
  advanceOrderStatus,
  approveExpenseClaim,
  approveExpenseEdit,
  approveLeaveRequest,
  approveReportEdit,
  approveTourPlan,
  approveTourPlanEdit,
  canApproveEdit,
  canReviewExpense,
  canReviewLeave,
  canReviewTourPlan,
  countTodayCallsByKind,
  createAuditEntry,
  deactivateDirectoryEntry,
  deductSampleStockForCallReport,
  deriveTodaysPlanFromTourPlans,
  filterVisibleAuditLogs,
  filterVisibleCollections,
  filterVisibleDirectory,
  filterVisibleDocuments,
  filterVisibleExpenses,
  filterVisibleHolidays,
  filterVisibleLeaves,
  filterVisibleNotices,
  filterVisibleNotifications,
  filterVisibleOrders,
  filterVisibleReports,
  filterVisibleSampleBalances,
  filterVisibleTargets,
  filterVisibleTourPlans,
  filterVisibleUsers,
  handoverResignedMrData,
  hasRolePermission,
  issueOrAdjustSampleStock,
  markExpenseClaimPaid,
  markNoticeAsRead,
  rejectExpenseClaim,
  rejectLeaveRequest,
  rejectTourPlan,
  requestExpenseEdit,
  requestReportEdit,
  requestTourPlanEdit,
  resolveHierarchyIds,
  upsertOfflineQueueItems,
} from './utils/domainRules';
import type {
  AppLanguage,
  AppNotification,
  AppSettings,
  AuditEntityType,
  CallReport,
  CollectionRecord,
  DayLog,
  DirectoryEntry,
  ExpenseCategory,
  ExpenseClaim,
  HolidayItem,
  LeaveRequest,
  LeaveTypeConfig,
  MonthlyTarget,
  NoticeItem,
  NotificationKind,
  OfflineQueueItem,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  ProductCatalogItem,
  RegionName,
  SampleGiven,
  SampleUnit,
  SyncState,
  TourPlan,
  TourPlanDay,
  UserProfile,
  UserRole,
  VaultDocument,
} from './types/fieldForce';
import { AuthScreen } from './components/AuthScreen';
import { HomeView } from './components/HomeView';
import { DirectoryView } from './components/DirectoryView';
import { VisitsView } from './components/VisitsView';
import { TargetsView } from './components/TargetsView';
import { TourPlanView } from './components/TourPlanView';
import { ExpenseClaimView } from './components/ExpenseClaimView';
import { LeaveView } from './components/LeaveView';
import { ApprovalsView } from './components/ApprovalsView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { ProfileAdminView, type ProfileSubView } from './components/ProfileAdminView';
import { CallReportModal } from './components/CallReportModal';
import { DashboardsView } from './components/DashboardsView';
import { ReportsView } from './components/ReportsView';
import { ProductsSamplesView } from './components/ProductsSamplesView';
import { OrdersCollectionsView } from './components/OrdersCollectionsView';
import { DocumentVaultView } from './components/DocumentVaultView';
import {
  ActionRowCard,
  BottomNav4,
  EmptyStateCard,
  QuickActionsSheet,
  SavedConfirmationSheet,
  TopAppBar,
  type BottomNavTabId,
} from './components/FigmaChrome';
import {
  clearSanitizedCrashLogs,
  ErrorBoundary,
  getSanitizedCrashLogs,
} from './components/ErrorBoundary';

type VisitsSubView =
  | 'menu'
  | 'reports'
  | 'tour'
  | 'doctors'
  | 'chemists'
  | 'orders'
  | 'catalog'
  | 'samples'
  | 'approvals';

type TargetsSubView =
  | 'menu'
  | 'overview'
  | 'setting'
  | 'dashboard'
  | 'reports'
  | 'expenses'
  | 'leave';

type ProfileNavSubView = ProfileSubView | 'notices' | 'vault';

export default function App() {
  const [store, setStore] = useState<LocalStoreState>(() => {
    const loaded = loadLocalStore();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const base =
        params.get('seed') === '1'
          ? resetLocalStoreWithMockData({
              activeUserId: loaded.activeUserId,
              language: loaded.language,
              darkMode: loaded.darkMode,
            })
          : loaded;
      if (params.get('autostart') === '1' && !base.activeUserId) {
        const candidate = base.users.find((u) => u.isActive && !u.blocked);
        base.activeUserId = candidate?.uid ?? null;
      }
      return base;
    }
    return loaded;
  });

  const [activeTab, setActiveTab] = useState<BottomNavTabId>('home');
  const [visitsSub, setVisitsSub] = useState<VisitsSubView>('menu');
  const [targetsSub, setTargetsSub] = useState<TargetsSubView>('menu');
  const [profileSub, setProfileSub] = useState<ProfileNavSubView>('menu');
  const [orderPresetPartyId, setOrderPresetPartyId] = useState<string | undefined>(undefined);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [savedSheetMsg, setSavedSheetMsg] = useState<string | null>(null);
  const [isHomeRefreshing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncState, setSyncState] = useState<SyncState>('SYNCED');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [firebaseSignedIn, setFirebaseSignedIn] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<CallReport | null>(null);
  const [presetProviderId, setPresetProviderId] = useState<string | undefined>(undefined);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [fcmToast, setFcmToast] = useState<{ title: string; body: string } | null>(null);
  const [inactivityWarning, setInactivityWarning] = useState(false);
  const [crashLogs, setCrashLogs] = useState(() => getSanitizedCrashLogs());

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', store.darkMode);
  }, [store.darkMode]);

  // Persist local store (Room parity)
  useEffect(() => {
    saveLocalStore(store);
  }, [store]);

  // Monitor browser connectivity and Firebase startup connection
  useEffect(() => {
    testFirestoreConnection();
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseSignedIn(Boolean(fbUser));
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsubAuth();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeUser = useMemo(
    () => store.users.find((u) => u.uid === store.activeUserId && u.isActive && !u.blocked) ?? null,
    [store.users, store.activeUserId]
  );

  // Inactivity Auto-Lock Timer
  useEffect(() => {
    if (!activeUser) {
      setInactivityWarning(false);
      return;
    }
    const timeoutMs = Math.max(5, store.settings.sessionTimeoutMinutes || 15) * 60 * 1000;
    const warnMs = Math.max(10000, timeoutMs - 60 * 1000);
    let warnTimer: ReturnType<typeof setTimeout>;
    let lockTimer: ReturnType<typeof setTimeout>;

    const resetTimers = () => {
      clearTimeout(warnTimer);
      clearTimeout(lockTimer);
      setInactivityWarning(false);
      warnTimer = setTimeout(() => setInactivityWarning(true), warnMs);
      lockTimer = setTimeout(() => {
        signOutFirebase().catch(() => {});
        setStore((prev) => ({ ...prev, activeUserId: null }));
      }, timeoutMs);
    };

    resetTimers();
    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'touchstart', 'click'];
    for (const ev of events) {
      window.addEventListener(ev, resetTimers, { passive: true });
    }
    return () => {
      clearTimeout(warnTimer);
      clearTimeout(lockTimer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimers);
      }
    };
  }, [activeUser?.uid, store.settings.sessionTimeoutMinutes]);

  // Ensure sensible default sub-views when user switches persona
  useEffect(() => {
    if (!activeUser) return;
    setVisitsSub('menu');
    setTargetsSub('menu');
    setProfileSub('menu');
  }, [activeUser?.uid, activeUser?.role]);

  // Reset scroll to top on navigation changes
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab, visitsSub, targetsSub, profileSub]);

  // Register foreground FCM listener when enabled
  useEffect(() => {
    if (!store.fcmEnabled || !activeUser) return;
    let unsub = () => {};
    let cancelled = false;
    registerForegroundFcmListener((payload) => {
      const title = payload.notification?.title ?? 'VaidyaForce Alert';
      const body = payload.notification?.body ?? 'New update in your team workspace.';
      const notif: AppNotification = {
        id: `notif-fcm-${Date.now()}`,
        recipientId: activeUser.uid,
        teamId: activeUser.teamId,
        kind: 'SYSTEM',
        title,
        body,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setFcmToast({ title, body });
      setTimeout(() => setFcmToast(null), 4000);
      setStore((prev) => ({
        ...prev,
        notifications: [notif, ...prev.notifications],
      }));
    }).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [store.fcmEnabled, activeUser?.uid]);

  const effectiveOnline = isOnline && !store.simulatedOffline;

  // Derive visible sync status
  useEffect(() => {
    if (!effectiveOnline) {
      setSyncState('OFFLINE');
    } else if (store.offlineQueue.length > 0) {
      setSyncState(syncError ? 'ERROR' : 'PENDING');
    } else {
      setSyncError(null);
      setSyncState('SYNCED');
    }
  }, [effectiveOnline, store.offlineQueue.length, syncError]);

  const flushSyncQueue = async () => {
    if (!effectiveOnline || store.offlineQueue.length === 0) return;
    setSyncState('SYNCING');
    setSyncError(null);
    if (firebaseSignedIn) {
      const { syncedIds, failedCount } = await syncQueueToFirestore(store.offlineQueue);
      setStore((prev) => {
        const remainingQueue = prev.offlineQueue.filter((q) => !syncedIds.includes(q.id));
        const pendingDocIds = new Set(remainingQueue.map((q) => q.docId));
        return {
          ...prev,
          offlineQueue: remainingQueue,
          callReports: prev.callReports.map((r) => ({ ...r, syncPending: pendingDocIds.has(r.id) })),
          tourPlans: prev.tourPlans.map((tp) => ({ ...tp, syncPending: pendingDocIds.has(tp.id) })),
          expenseClaims: prev.expenseClaims.map((c) => ({ ...c, syncPending: pendingDocIds.has(c.id) })),
          leaveRequests: prev.leaveRequests.map((l) => ({ ...l, syncPending: pendingDocIds.has(l.id) })),
          orders: prev.orders.map((o) => ({ ...o, syncPending: pendingDocIds.has(o.id) })),
          collections: prev.collections.map((col) => ({ ...col, syncPending: pendingDocIds.has(col.id) })),
        };
      });
      if (failedCount > 0) {
        setSyncError(`${failedCount} item(s) could not sync to cloud yet. Check connection or permissions and retry.`);
        setSyncState('ERROR');
        return;
      }
      setSyncState('SYNCED');
      return;
    } else {
      await new Promise((res) => setTimeout(res, 350));
      setStore((prev) => ({
        ...prev,
        offlineQueue: [],
        callReports: prev.callReports.map((r) => ({ ...r, syncPending: false })),
        tourPlans: prev.tourPlans.map((tp) => ({ ...tp, syncPending: false })),
        expenseClaims: prev.expenseClaims.map((c) => ({ ...c, syncPending: false })),
        leaveRequests: prev.leaveRequests.map((l) => ({ ...l, syncPending: false })),
        orders: prev.orders.map((o) => ({ ...o, syncPending: false })),
        collections: prev.collections.map((col) => ({ ...col, syncPending: false })),
      }));
      setSyncError(null);
    }
    setSyncState('SYNCED');
  };

  // Auto-flush queue whenever online and queue has pending items
  useEffect(() => {
    if (effectiveOnline && store.offlineQueue.length > 0 && syncState !== 'SYNCING' && syncState !== 'ERROR') {
      flushSyncQueue();
    }
  }, [effectiveOnline, store.offlineQueue.length]);

  const handleResetMockData = () => {
    const next = resetLocalStoreWithMockData({
      activeUserId: store.activeUserId,
      language: store.language,
      darkMode: store.darkMode,
    });
    setStore(next);
    setSyncError(null);
    setSavedSheetMsg('Mock test data loaded · Bihar & West Bengal');
  };

  const visibleUsers = useMemo(
    () => (activeUser ? filterVisibleUsers(activeUser, store.users) : []),
    [activeUser, store.users]
  );
  const visibleDirectory = useMemo(
    () => (activeUser ? filterVisibleDirectory(activeUser, store.directory, store.users) : []),
    [activeUser, store.directory, store.users]
  );
  const visibleReports = useMemo(
    () => (activeUser ? filterVisibleReports(activeUser, store.callReports, store.users) : []),
    [activeUser, store.callReports, store.users]
  );
  const visibleTourPlans = useMemo(
    () => (activeUser ? filterVisibleTourPlans(activeUser, store.tourPlans, store.users) : []),
    [activeUser, store.tourPlans, store.users]
  );
  const visibleExpenses = useMemo(
    () => (activeUser ? filterVisibleExpenses(activeUser, store.expenseClaims, store.users) : []),
    [activeUser, store.expenseClaims, store.users]
  );
  const visibleLeaves = useMemo(
    () => (activeUser ? filterVisibleLeaves(activeUser, store.leaveRequests, store.users) : []),
    [activeUser, store.leaveRequests, store.users]
  );
  const visibleTargets = useMemo(
    () => (activeUser ? filterVisibleTargets(activeUser, store.targets, store.users) : []),
    [activeUser, store.targets, store.users]
  );
  const visibleSampleBalances = useMemo(
    () => (activeUser ? filterVisibleSampleBalances(activeUser, store.sampleBalances, store.users) : []),
    [activeUser, store.sampleBalances, store.users]
  );
  const visibleOrders = useMemo(
    () => (activeUser ? filterVisibleOrders(activeUser, store.orders, store.users) : []),
    [activeUser, store.orders, store.users]
  );
  const visibleCollections = useMemo(
    () => (activeUser ? filterVisibleCollections(activeUser, store.collections, store.users) : []),
    [activeUser, store.collections, store.users]
  );
  const visibleDocuments = useMemo(
    () => (activeUser ? filterVisibleDocuments(activeUser, store.documents) : []),
    [activeUser, store.documents]
  );
  const visibleNotices = useMemo(
    () => (activeUser ? filterVisibleNotices(activeUser, store.notices) : []),
    [activeUser, store.notices]
  );
  const visibleHolidays = useMemo(
    () => (activeUser ? filterVisibleHolidays(activeUser, store.holidays) : []),
    [activeUser, store.holidays]
  );
  const visibleAuditLogs = useMemo(
    () => (activeUser ? filterVisibleAuditLogs(activeUser, store.auditLogs) : []),
    [activeUser, store.auditLogs]
  );
  const visibleNotifications = useMemo(
    () => (activeUser ? filterVisibleNotifications(activeUser, store.notifications) : []),
    [activeUser, store.notifications]
  );
  const visibleDayLogs = useMemo(() => {
    if (!activeUser) return [];
    const ids = new Set(visibleUsers.map((u) => u.uid));
    return store.dayLogs.filter((d) => ids.has(d.userId));
  }, [activeUser, visibleUsers, store.dayLogs]);
  const visibleSampleLedger = useMemo(() => {
    if (!activeUser) return [];
    const ids = new Set(visibleUsers.map((u) => u.uid));
    return store.sampleLedger.filter((l) => activeUser.role === 'ADMIN' || ids.has(l.mrId));
  }, [activeUser, visibleUsers, store.sampleLedger]);

  const unreadNotificationCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications]
  );

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayDayLog = useMemo(
    () =>
      activeUser
        ? store.dayLogs.find((d) => d.userId === activeUser.uid && d.dateKey === todayKey)
        : undefined,
    [activeUser, store.dayLogs, todayKey]
  );

  const todaysPlan = useMemo(() => {
    if (!activeUser) return [];
    if (activeUser.role === 'MR') {
      return deriveTodaysPlanFromTourPlans(activeUser.uid, todayKey, store.tourPlans, store.callReports);
    }
    const mrs = visibleUsers.filter((u) => u.isActive && u.role === 'MR');
    return mrs.flatMap((mr) =>
      deriveTodaysPlanFromTourPlans(mr.uid, todayKey, store.tourPlans, store.callReports)
    );
  }, [activeUser, visibleUsers, todayKey, store.tourPlans, store.callReports]);

  const { doctorCalls, chemistCalls } = useMemo(
    () =>
      activeUser
        ? countTodayCallsByKind(visibleReports, activeUser.uid, todayKey)
        : { doctorCalls: 0, chemistCalls: 0 },
    [activeUser, visibleReports, todayKey]
  );

  const pendingApprovalCount = useMemo(() => {
    if (!activeUser || activeUser.role === 'MR') return 0;
    const expCount = visibleExpenses.filter(
      (c) =>
        c.isActive &&
        canReviewExpense(activeUser, c) &&
        (c.status === 'SUBMITTED' || c.status === 'EDIT_REQUESTED')
    ).length;
    const tpCount = visibleTourPlans.filter(
      (p) =>
        p.isActive &&
        canReviewTourPlan(activeUser, p) &&
        (p.status === 'SUBMITTED' || p.status === 'EDIT_REQUESTED')
    ).length;
    const lvCount = visibleLeaves.filter(
      (l) => l.isActive && canReviewLeave(activeUser, l) && l.status === 'PENDING'
    ).length;
    const repCount = visibleReports.filter(
      (r) => r.isActive && canApproveEdit(activeUser, r) && r.status === 'EDIT_REQUESTED'
    ).length;
    return expCount + tpCount + lvCount + repCount;
  }, [activeUser, visibleExpenses, visibleTourPlans, visibleLeaves, visibleReports]);

  const enqueueSync = (
    collection: OfflineQueueItem['collection'],
    docId: string,
    operation: OfflineQueueItem['operation'],
    payload: Record<string, unknown>
  ): OfflineQueueItem => ({
    id: `${collection}-${docId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    collection,
    docId,
    operation,
    payload,
    queuedAt: new Date().toISOString(),
  });

  const makeNotification = (params: {
    recipientId: string;
    teamId: string;
    kind: NotificationKind;
    title: string;
    body: string;
    entityType: AuditEntityType;
    entityId: string;
    nowIso: string;
  }): { notif: AppNotification; queueItem: OfflineQueueItem } | null => {
    if (!params.recipientId) return null;
    const notif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientId: params.recipientId,
      teamId: params.teamId,
      kind: params.kind,
      title: params.title,
      body: params.body,
      entityType: params.entityType,
      entityId: params.entityId,
      read: false,
      createdAt: params.nowIso,
    };
    return {
      notif,
      queueItem: enqueueSync('notifications', notif.id, 'CREATE', { ...notif }),
    };
  };

  const handleTabSwitch = (
    tab: BottomNavTabId,
    options?: {
      visitsSub?: VisitsSubView;
      targetsSub?: TargetsSubView;
      profileSub?: ProfileNavSubView;
      orderPartyId?: string;
    }
  ) => {
    setActiveTab(tab);
    if (options?.visitsSub !== undefined) setVisitsSub(options.visitsSub);
    if (options?.targetsSub !== undefined) setTargetsSub(options.targetsSub);
    if (options?.profileSub !== undefined) setProfileSub(options.profileSub);
    if (options?.orderPartyId !== undefined) setOrderPresetPartyId(options.orderPartyId);
  };

  const handleEnableFcm = async () => {
    await requestNotificationPermissionSafe();
    setStore((prev) => ({ ...prev, fcmEnabled: true }));
    setFcmToast({
      title: 'Alerts Enabled',
      body: 'In-app & FCM notifications enabled for approvals, rejections, and reminders.',
    });
    setTimeout(() => setFcmToast(null), 3200);
  };

  const handleMarkNotificationRead = (id: string) => {
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('notifications', id, 'UPDATE', { read: true }),
      ]),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    if (!activeUser) return;
    const unreadIds = visibleNotifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        unreadIds.includes(n.id) ? { ...n, read: true } : n
      ),
      offlineQueue: upsertOfflineQueueItems(
        prev.offlineQueue,
        unreadIds.map((id) => enqueueSync('notifications', id, 'UPDATE', { read: true }))
      ),
    }));
  };

  // --- Day Log Handlers ---
  const handleStartDay = (lat: number, lng: number, label: string) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const newLog: DayLog = {
      id: `day-${activeUser.uid}-${todayKey}`,
      userId: activeUser.uid,
      teamId: activeUser.teamId,
      dateKey: todayKey,
      startTime: nowIso,
      startLat: lat,
      startLng: lng,
      startLocationLabel: label,
      status: 'STARTED',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'DAY_LOG',
      entityId: newLog.id,
      action: 'START_DAY',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Started field day at ${lat.toFixed(4)}, ${lng.toFixed(4)} (${label}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      dayLogs: [...prev.dayLogs, newLog],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('dayLogs', newLog.id, 'CREATE', { ...newLog }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleEndDay = (lat: number, lng: number, label: string) => {
    if (!activeUser || !todayDayLog) return;
    const nowIso = new Date().toISOString();
    const updated: DayLog = {
      ...todayDayLog,
      endTime: nowIso,
      endLat: lat,
      endLng: lng,
      endLocationLabel: label,
      status: 'ENDED',
      updatedAt: nowIso,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'DAY_LOG',
      entityId: updated.id,
      action: 'END_DAY',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Ended field day at ${lat.toFixed(4)}, ${lng.toFixed(4)} (${label}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      dayLogs: prev.dayLogs.map((d) => (d.id === updated.id ? updated : d)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('dayLogs', updated.id, 'UPDATE', {
          endTime: updated.endTime,
          endLat: updated.endLat,
          endLng: updated.endLng,
          endLocationLabel: updated.endLocationLabel,
          status: updated.status,
          updatedAt: updated.updatedAt,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  // --- Call Report Handlers (with live Sample Stock deduction + GPS consent) ---
  const upsertCallReport = (
    payload: {
      id?: string;
      provider: DirectoryEntry;
      visitDateTime: string;
      visitLat?: number;
      visitLng?: number;
      locationLabel?: string;
      productsDetailed: string[];
      samplesGiven: SampleGiven[];
      notes: string;
    },
    submit: boolean
  ) => {
    if (!activeUser || !hasRolePermission(store.settings, activeUser.role, 'CREATE_CALL_REPORT')) {
      return;
    }
    const nowIso = new Date().toISOString();
    const reportId = payload.id || `rep-${Date.now()}`;
    const existing = store.callReports.find((r) => r.id === reportId);
    const visitYear = Number(payload.visitDateTime.slice(0, 4)) || new Date().getFullYear();
    const mrId = existing?.mrId || activeUser.uid;
    const mrProfile = store.users.find((u) => u.uid === mrId) ?? activeUser;
    const hierarchy = resolveHierarchyIds(mrId, store.users);

    const shouldDeductSamples =
      submit && !existing?.samplesDeducted && payload.samplesGiven.length > 0;

    const record: CallReport = {
      id: reportId,
      mrId,
      mrName: existing?.mrName || activeUser.name,
      asmId: existing?.asmId || hierarchy.asmId,
      rmId: existing?.rmId || hierarchy.rmId,
      teamId: existing?.teamId || payload.provider.teamId,
      region: payload.provider.region,
      providerId: payload.provider.id,
      providerName: payload.provider.name,
      providerKind: payload.provider.kind,
      visitDateTime: payload.visitDateTime,
      visitYear,
      visitLat: activeUser.gpsConsent ? payload.visitLat : undefined,
      visitLng: activeUser.gpsConsent ? payload.visitLng : undefined,
      locationLabel: activeUser.gpsConsent ? payload.locationLabel : undefined,
      productsDetailed: payload.productsDetailed,
      samplesGiven: payload.samplesGiven,
      samplesDeducted: existing?.samplesDeducted || shouldDeductSamples,
      notes: payload.notes,
      status: submit ? 'SUBMITTED' : 'DRAFT',
      locked: submit,
      editReason: existing?.editReason,
      editApprovedBy: existing?.editApprovedBy,
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      createdBy: existing?.createdBy || activeUser.uid,
      updatedBy: activeUser.uid,
    };

    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'CALL_REPORT',
      entityId: record.id,
      action: submit ? 'SUBMIT' : existing ? 'UPDATE' : 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `${submit ? 'Submitted & locked' : 'Saved draft'} call report for ${record.providerName} (${record.samplesGiven.reduce((acc, s) => acc + s.quantity, 0)} sample packs).`,
      nowIso,
    });

    setStore((prev) => {
      const existsInList = prev.callReports.some((r) => r.id === record.id);
      const nextReports = existsInList
        ? prev.callReports.map((r) => (r.id === record.id ? record : r))
        : [record, ...prev.callReports];

      const nextDirectory = submit
        ? prev.directory.map((d) =>
            d.id === payload.provider.id
              ? {
                  ...d,
                  lastVisitDate: payload.visitDateTime.slice(0, 10),
                  updatedAt: nowIso,
                  updatedBy: activeUser.uid,
                }
              : d
          )
        : prev.directory;

      let nextBalances = prev.sampleBalances;
      let nextLedger = prev.sampleLedger;
      const sampleQueueItems: OfflineQueueItem[] = [];

      if (shouldDeductSamples) {
        const deducted = deductSampleStockForCallReport({
          mr: mrProfile,
          reportId: record.id,
          samples: payload.samplesGiven,
          balances: prev.sampleBalances,
          nowIso,
        });
        nextBalances = deducted.updatedBalances;
        nextLedger = [...deducted.ledgerEntries, ...prev.sampleLedger];
        for (const tb of deducted.touchedBalances) {
          sampleQueueItems.push(enqueueSync('sampleBalances', tb.id, 'CREATE', { ...tb }));
        }
        for (const le of deducted.ledgerEntries) {
          sampleQueueItems.push(enqueueSync('sampleLedger', le.id, 'CREATE', { ...le }));
        }
      }

      return {
        ...prev,
        callReports: nextReports,
        directory: nextDirectory,
        sampleBalances: nextBalances,
        sampleLedger: nextLedger,
        auditLogs: [audit, ...prev.auditLogs],
        offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
          enqueueSync(
            'callReports',
            record.id,
            existsInList ? 'UPDATE' : 'CREATE',
            { ...record }
          ),
          ...sampleQueueItems,
          enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ]),
      };
    });

    setModalOpen(false);
    setEditingReport(null);
    setPresetProviderId(undefined);
    setSavedSheetMsg(submit ? 'Report submitted · Ready to sync' : 'Saved successfully · Ready to sync');
  };

  const handleRequestEdit = (report: CallReport, reason: string) => {
    if (!activeUser || !hasRolePermission(store.settings, activeUser.role, 'REQUEST_EDIT')) return;
    const nowIso = new Date().toISOString();
    const updated = requestReportEdit(activeUser, report, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'CALL_REPORT',
      entityId: updated.id,
      action: 'REQUEST_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Requested edit approval for ${updated.providerName}: ${reason}`,
      nowIso,
    });
    const managerId = updated.asmId || resolveHierarchyIds(updated.mrId, store.users).asmId;
    const notifPack = makeNotification({
      recipientId: managerId,
      teamId: updated.teamId,
      kind: 'REMINDER',
      title: 'Call Report Edit Request',
      body: `${updated.mrName} requested edit unlock for ${updated.providerName}.`,
      entityType: 'CALL_REPORT',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      callReports: prev.callReports.map((r) => (r.id === updated.id ? updated : r)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('callReports', updated.id, 'UPDATE', {
          status: updated.status,
          editReason: updated.editReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleApproveEdit = (report: CallReport) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveReportEdit(activeUser, report, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'CALL_REPORT',
      entityId: updated.id,
      action: 'APPROVE_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Manager approved edit unlock for ${updated.providerName} (${updated.mrName}).`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Call Report Unlocked',
      body: `${activeUser.name} approved edit access for ${updated.providerName}.`,
      entityType: 'CALL_REPORT',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      callReports: prev.callReports.map((r) => (r.id === updated.id ? updated : r)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('callReports', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          editApprovedBy: updated.editApprovedBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  // --- Tour Plan Handlers ---
  const handleSaveTourPlan = (
    targetMrId: string,
    monthKey: string,
    days: TourPlanDay[],
    submit: boolean
  ) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const targetMr = store.users.find((u) => u.uid === targetMrId) ?? activeUser;
    const hierarchy = resolveHierarchyIds(targetMr.uid, store.users);
    const existing = store.tourPlans.find(
      (tp) => tp.isActive && tp.mrId === targetMr.uid && tp.monthKey === monthKey
    );
    const planId = existing?.id ?? `tp-${targetMr.uid}-${monthKey}`;
    const region = targetMr.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
    const nextStatus = submit ? 'SUBMITTED' : 'DRAFT';

    const record: TourPlan = {
      id: planId,
      mrId: targetMr.uid,
      mrName: targetMr.name,
      asmId: existing?.asmId || hierarchy.asmId,
      rmId: existing?.rmId || hierarchy.rmId,
      teamId: targetMr.teamId,
      region,
      monthKey,
      status: nextStatus,
      locked: false,
      days,
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      createdBy: existing?.createdBy || activeUser.uid,
      updatedBy: activeUser.uid,
    };

    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TOUR_PLAN',
      entityId: record.id,
      action: submit ? 'SUBMIT' : existing ? 'UPDATE' : 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `${submit ? 'Submitted' : 'Saved'} ${monthKey} tour plan for ${record.mrName} (${days.length} days).`,
      nowIso,
    });

    const notifPack =
      submit && activeUser.uid === record.mrId && record.asmId
        ? makeNotification({
            recipientId: record.asmId,
            teamId: record.teamId,
            kind: 'REMINDER',
            title: 'Tour Plan Submitted',
            body: `${record.mrName} submitted ${monthKey} tour plan for approval.`,
            entityType: 'TOUR_PLAN',
            entityId: record.id,
            nowIso,
          })
        : null;

    setStore((prev) => {
      const exists = prev.tourPlans.some((tp) => tp.id === record.id);
      return {
        ...prev,
        tourPlans: exists
          ? prev.tourPlans.map((tp) => (tp.id === record.id ? record : tp))
          : [record, ...prev.tourPlans],
        auditLogs: [audit, ...prev.auditLogs],
        notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
        offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
          enqueueSync('tourPlans', record.id, exists ? 'UPDATE' : 'CREATE', { ...record }),
          enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
          ...(notifPack ? [notifPack.queueItem] : []),
        ]),
      };
    });
    setSavedSheetMsg(submit ? 'Tour plan submitted · Ready to sync' : 'Saved successfully · Ready to sync');
  };

  const handleApproveTourPlan = (plan: TourPlan) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveTourPlan(activeUser, plan, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      action: 'APPROVE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Approved & locked ${updated.mrName} monthly tour plan (${updated.monthKey}).`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Tour Plan Approved',
      body: `${activeUser.name} approved your ${updated.monthKey} tour plan.`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      tourPlans: prev.tourPlans.map((tp) => (tp.id === updated.id ? updated : tp)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('tourPlans', updated.id, 'UPDATE', { ...updated }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleRejectTourPlan = (plan: TourPlan, reason: string) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = rejectTourPlan(activeUser, plan, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      action: 'REJECT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Rejected ${updated.mrName} tour plan (${updated.monthKey}): ${reason}`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'REJECTION',
      title: 'Tour Plan Returned',
      body: `${activeUser.name} rejected ${updated.monthKey} tour plan: ${reason}`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      tourPlans: prev.tourPlans.map((tp) => (tp.id === updated.id ? updated : tp)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('tourPlans', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          rejectionReason: updated.rejectionReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleRequestTourPlanEdit = (plan: TourPlan, reason: string) => {
    if (!activeUser || !hasRolePermission(store.settings, activeUser.role, 'REQUEST_EDIT')) return;
    const nowIso = new Date().toISOString();
    const updated = requestTourPlanEdit(activeUser, plan, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      action: 'REQUEST_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Requested edit unlock on ${updated.monthKey} tour plan: ${reason}`,
      nowIso,
    });
    const notifPack = updated.asmId
      ? makeNotification({
          recipientId: updated.asmId,
          teamId: updated.teamId,
          kind: 'REMINDER',
          title: 'Tour Plan Edit Request',
          body: `${updated.mrName} requested unlock for ${updated.monthKey} tour plan.`,
          entityType: 'TOUR_PLAN',
          entityId: updated.id,
          nowIso,
        })
      : null;
    setStore((prev) => ({
      ...prev,
      tourPlans: prev.tourPlans.map((tp) => (tp.id === updated.id ? updated : tp)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('tourPlans', updated.id, 'UPDATE', {
          status: updated.status,
          editReason: updated.editReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleApproveTourPlanEdit = (plan: TourPlan) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveTourPlanEdit(activeUser, plan, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      action: 'APPROVE_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Unlocked ${updated.mrName} tour plan (${updated.monthKey}) for editing.`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Tour Plan Unlocked',
      body: `${activeUser.name} approved edit access for ${updated.monthKey} tour plan.`,
      entityType: 'TOUR_PLAN',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      tourPlans: prev.tourPlans.map((tp) => (tp.id === updated.id ? updated : tp)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('tourPlans', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          editApprovedBy: updated.editApprovedBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  // --- Expense Claim Handlers ---
  const handleSaveExpenseClaim = (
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
  ) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const claimId = payload.id ?? `exp-${Date.now()}`;
    const existing = store.expenseClaims.find((c) => c.id === claimId);
    const mrId = existing?.mrId || activeUser.uid;
    const hierarchy = resolveHierarchyIds(mrId, store.users);
    const region = activeUser.region === 'West Bengal' ? 'West Bengal' : 'Bihar';

    const record: ExpenseClaim = {
      id: claimId,
      mrId,
      mrName: existing?.mrName || activeUser.name,
      asmId: existing?.asmId || hierarchy.asmId,
      rmId: existing?.rmId || hierarchy.rmId,
      teamId: existing?.teamId || activeUser.teamId,
      region: existing?.region || region,
      category: payload.category,
      dateKey: payload.dateKey,
      amount: payload.amount,
      distanceKm: payload.distanceKm,
      ratePerKm: payload.ratePerKm,
      autoCalculatedTravel: payload.autoCalculatedTravel,
      billPhotoDataUrl: payload.billPhotoDataUrl,
      billPhotoKb: payload.billPhotoKb,
      notes: payload.notes,
      status: submit ? 'SUBMITTED' : 'DRAFT',
      locked: submit,
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      createdBy: existing?.createdBy || activeUser.uid,
      updatedBy: activeUser.uid,
    };

    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: record.id,
      action: submit ? 'SUBMIT' : existing ? 'UPDATE' : 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `${submit ? 'Submitted & locked' : 'Saved draft'} ₹${record.amount} ${record.category} expense (${record.dateKey}).`,
      nowIso,
    });

    const recipientId = record.asmId || record.rmId;
    const notifPack =
      submit && recipientId && recipientId !== activeUser.uid
        ? makeNotification({
            recipientId,
            teamId: record.teamId,
            kind: 'REMINDER',
            title: 'New Expense Claim',
            body: `${record.mrName} submitted ₹${record.amount} ${record.category} claim.`,
            entityType: 'EXPENSE_CLAIM',
            entityId: record.id,
            nowIso,
          })
        : null;

    setStore((prev) => {
      const exists = prev.expenseClaims.some((c) => c.id === record.id);
      return {
        ...prev,
        expenseClaims: exists
          ? prev.expenseClaims.map((c) => (c.id === record.id ? record : c))
          : [record, ...prev.expenseClaims],
        auditLogs: [audit, ...prev.auditLogs],
        notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
        offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
          enqueueSync('expenseClaims', record.id, exists ? 'UPDATE' : 'CREATE', { ...record }),
          enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
          ...(notifPack ? [notifPack.queueItem] : []),
        ]),
      };
    });
    setSavedSheetMsg(submit ? 'Expense submitted · Ready to sync' : 'Saved successfully · Ready to sync');
  };

  const handleApproveExpense = (claim: ExpenseClaim) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveExpenseClaim(activeUser, claim, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      action: 'APPROVE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Approved ₹${updated.amount} ${updated.category} claim for ${updated.mrName}.`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Expense Claim Approved',
      body: `${activeUser.name} approved your ₹${updated.amount} ${updated.category} claim.`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('expenseClaims', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          approvedBy: updated.approvedBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleRejectExpense = (claim: ExpenseClaim, reason: string) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = rejectExpenseClaim(activeUser, claim, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      action: 'REJECT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Rejected ₹${updated.amount} claim for ${updated.mrName}: ${reason}`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'REJECTION',
      title: 'Expense Claim Rejected',
      body: `${activeUser.name} rejected ₹${updated.amount} claim: ${reason}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('expenseClaims', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          rejectionReason: updated.rejectionReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleMarkExpensePaid = (claim: ExpenseClaim) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = markExpenseClaimPaid(activeUser, claim, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      action: 'MARK_PAID',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Marked ₹${updated.amount} ${updated.category} claim as PAID for ${updated.mrName}.`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Expense Paid',
      body: `₹${updated.amount} ${updated.category} claim marked Paid by ${activeUser.name}.`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('expenseClaims', updated.id, 'UPDATE', {
          status: updated.status,
          paidBy: updated.paidBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleRequestExpenseEdit = (claim: ExpenseClaim, reason: string) => {
    if (!activeUser || !hasRolePermission(store.settings, activeUser.role, 'REQUEST_EDIT')) return;
    const nowIso = new Date().toISOString();
    const updated = requestExpenseEdit(activeUser, claim, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      action: 'REQUEST_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Requested edit unlock on ₹${updated.amount} claim: ${reason}`,
      nowIso,
    });
    const recipientId = updated.asmId || updated.rmId;
    const notifPack = recipientId
      ? makeNotification({
          recipientId,
          teamId: updated.teamId,
          kind: 'REMINDER',
          title: 'Expense Edit Request',
          body: `${updated.mrName} requested unlock for ₹${updated.amount} expense.`,
          entityType: 'EXPENSE_CLAIM',
          entityId: updated.id,
          nowIso,
        })
      : null;
    setStore((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('expenseClaims', updated.id, 'UPDATE', {
          status: updated.status,
          editReason: updated.editReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleApproveExpenseEdit = (claim: ExpenseClaim) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveExpenseEdit(activeUser, claim, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      action: 'APPROVE_EDIT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Unlocked ₹${updated.amount} expense claim for ${updated.mrName}.`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.mrId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Expense Unlocked for Edit',
      body: `${activeUser.name} unlocked your ₹${updated.amount} claim.`,
      entityType: 'EXPENSE_CLAIM',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) => (c.id === updated.id ? updated : c)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('expenseClaims', updated.id, 'UPDATE', {
          status: updated.status,
          locked: updated.locked,
          editApprovedBy: updated.editApprovedBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  // --- Leave Handlers ---
  const handleSubmitLeave = (payload: {
    leaveType: LeaveTypeConfig;
    startDate: string;
    endDate: string;
    daysCount: number;
    reason: string;
  }) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const hierarchy = resolveHierarchyIds(activeUser.uid, store.users);
    const region = activeUser.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
    const record: LeaveRequest = {
      id: `lv-${Date.now()}`,
      userId: activeUser.uid,
      userName: activeUser.name,
      userRole: activeUser.role,
      asmId: hierarchy.asmId,
      rmId: hierarchy.rmId,
      teamId: activeUser.teamId,
      region,
      leaveTypeId: payload.leaveType.id,
      leaveTypeName: payload.leaveType.name,
      startDate: payload.startDate,
      endDate: payload.endDate,
      daysCount: payload.daysCount,
      reason: payload.reason,
      status: 'PENDING',
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: activeUser.uid,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'LEAVE_REQUEST',
      entityId: record.id,
      action: 'SUBMIT',
      actor: activeUser,
      teamId: record.teamId,
      summary: `Applied for ${record.daysCount}d ${record.leaveTypeName} (${record.startDate} to ${record.endDate}).`,
      nowIso,
    });
    const managerId = activeUser.role === 'MR' ? record.asmId : record.rmId;
    const notifPack = managerId
      ? makeNotification({
          recipientId: managerId,
          teamId: record.teamId,
          kind: 'REMINDER',
          title: 'Leave Request Pending',
          body: `${record.userName} requested ${record.daysCount}d ${record.leaveTypeName}.`,
          entityType: 'LEAVE_REQUEST',
          entityId: record.id,
          nowIso,
        })
      : null;

    setStore((prev) => ({
      ...prev,
      leaveRequests: [record, ...prev.leaveRequests],
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('leaveRequests', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
    setSavedSheetMsg('Leave request submitted · Ready to sync');
  };

  const handleApproveLeave = (req: LeaveRequest) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = approveLeaveRequest(activeUser, req, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'LEAVE_REQUEST',
      entityId: updated.id,
      action: 'APPROVE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Approved ${updated.daysCount}d ${updated.leaveTypeName} for ${updated.userName}.`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.userId,
      teamId: updated.teamId,
      kind: 'APPROVAL',
      title: 'Leave Approved',
      body: `${activeUser.name} approved your ${updated.daysCount}d ${updated.leaveTypeName}.`,
      entityType: 'LEAVE_REQUEST',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      leaveRequests: prev.leaveRequests.map((l) => (l.id === updated.id ? updated : l)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('leaveRequests', updated.id, 'UPDATE', {
          status: updated.status,
          reviewedBy: updated.reviewedBy,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  const handleRejectLeave = (req: LeaveRequest, reason: string) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = rejectLeaveRequest(activeUser, req, reason, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'LEAVE_REQUEST',
      entityId: updated.id,
      action: 'REJECT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Rejected ${updated.userName}'s leave: ${reason}`,
      nowIso,
    });
    const notifPack = makeNotification({
      recipientId: updated.userId,
      teamId: updated.teamId,
      kind: 'REJECTION',
      title: 'Leave Rejected',
      body: `${activeUser.name} declined leave (${updated.startDate}): ${reason}`,
      entityType: 'LEAVE_REQUEST',
      entityId: updated.id,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      leaveRequests: prev.leaveRequests.map((l) => (l.id === updated.id ? updated : l)),
      auditLogs: [audit, ...prev.auditLogs],
      notifications: notifPack ? [notifPack.notif, ...prev.notifications] : prev.notifications,
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('leaveRequests', updated.id, 'UPDATE', {
          status: updated.status,
          reviewedBy: updated.reviewedBy,
          rejectionReason: updated.rejectionReason,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ...(notifPack ? [notifPack.queueItem] : []),
      ]),
    }));
  };

  // --- Directory & Admin Handlers ---
  const handleDeactivateEntry = (entry: DirectoryEntry) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated = deactivateDirectoryEntry(activeUser, entry, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'DIRECTORY',
      entityId: updated.id,
      action: 'DEACTIVATE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Marked ${updated.name} inactive (preserved record history).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      directory: prev.directory.map((d) => (d.id === updated.id ? updated : d)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('directory', updated.id, 'UPDATE', {
          isActive: false,
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleCreateUser = (payload: {
    name: string;
    phone: string;
    role: UserRole;
    region: 'Bihar' | 'West Bengal';
    teamId: string;
    hq: string;
    managerId?: string;
    dailyDoctorTarget: number;
    dailyChemistTarget: number;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const newUser: UserProfile = {
      uid: `user-${Date.now()}`,
      name: payload.name,
      phone: payload.phone,
      role: payload.role,
      teamId: payload.teamId,
      region: payload.region,
      hq: payload.hq,
      managerId: payload.managerId,
      dailyDoctorTarget: payload.dailyDoctorTarget,
      dailyChemistTarget: payload.dailyChemistTarget,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: activeUser.uid,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: newUser.uid,
      action: 'CREATE',
      actor: activeUser,
      teamId: newUser.teamId,
      summary: `Admin created user ${newUser.name} (${newUser.role}) in ${newUser.teamId}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', newUser.uid, 'CREATE', { ...newUser }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleUpdateUserManager = (target: UserProfile, managerId: string) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const updated: UserProfile = {
      ...target,
      managerId: managerId || undefined,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const mgrName = store.users.find((u) => u.uid === managerId)?.name ?? 'Unassigned';
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: updated.uid,
      action: 'UPDATE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Assigned ${updated.name} to manager ${mgrName}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === updated.uid ? updated : u)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', updated.uid, 'UPDATE', {
          managerId: updated.managerId ?? '',
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleToggleUserActive = (target: UserProfile) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const updated: UserProfile = {
      ...target,
      isActive: !target.isActive,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: updated.uid,
      action: updated.isActive ? 'UPDATE' : 'DEACTIVATE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `${updated.isActive ? 'Reactivated' : 'Marked inactive'} user ${updated.name}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === updated.uid ? updated : u)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', updated.uid, 'UPDATE', {
          isActive: updated.isActive,
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>, summary: string) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const nextSettings: AppSettings = {
      ...store.settings,
      ...patch,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'SETTINGS',
      entityId: 'global',
      action: 'UPDATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      settings: nextSettings,
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('appConfig', 'global', 'CREATE', { ...nextSettings }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleToggleUserBlocked = (target: UserProfile) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const nextBlocked = !target.blocked;
    const updated: UserProfile = {
      ...target,
      blocked: nextBlocked,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: updated.uid,
      action: 'BLOCK_USER',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `${nextBlocked ? 'Blocked' : 'Unblocked'} user ${updated.name}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === updated.uid ? updated : u)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', updated.uid, 'UPDATE', {
          blocked: nextBlocked,
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleHandoverResignedMr = (resignedUid: string, successorUid: string): number => {
    if (!activeUser || activeUser.role !== 'ADMIN') return 0;
    const resignedMr = store.users.find((u) => u.uid === resignedUid);
    const successorMr = store.users.find((u) => u.uid === successorUid);
    if (!resignedMr || !successorMr) return 0;
    const nowIso = new Date().toISOString();
    const res = handoverResignedMrData({
      admin: activeUser,
      resignedMr,
      successorMr,
      directory: store.directory,
      tourPlans: store.tourPlans,
      targets: store.targets,
      nowIso,
    });
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: resignedMr.uid,
      action: 'HANDOVER',
      actor: activeUser,
      teamId: successorMr.teamId,
      summary: `Handed over ${res.reassignedCount} records from ${resignedMr.name} to ${successorMr.name} & locked account.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.uid === res.updatedUsers.resigned.uid ? res.updatedUsers.resigned : u
      ),
      directory: res.updatedDirectory,
      tourPlans: res.updatedTourPlans,
      targets: res.updatedTargets,
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', res.updatedUsers.resigned.uid, 'UPDATE', {
          isActive: false,
          blocked: true,
          resignedAt: nowIso,
          handedOverToUid: successorMr.uid,
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
    return res.reassignedCount;
  };

  // --- Stage 3-5 Handlers (Targets, Holidays, Products, Samples, Orders, Collections, Vault, Notices, Consent, Backups) ---
  const handleUpsertTarget = (payload: {
    mr: UserProfile;
    monthKey: string;
    salesTarget: number;
    salesAchieved: number;
    doctorCallsTarget: number;
    chemistCallsTarget: number;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const existing = store.targets.find(
      (t) => t.mrId === payload.mr.uid && t.monthKey === payload.monthKey
    );
    const hierarchy = resolveHierarchyIds(payload.mr.uid, store.users);
    const region = payload.mr.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
    const record: MonthlyTarget = {
      id: existing?.id ?? `tgt-${payload.mr.uid}-${payload.monthKey}`,
      mrId: payload.mr.uid,
      mrName: payload.mr.name,
      asmId: existing?.asmId || hierarchy.asmId,
      rmId: existing?.rmId || hierarchy.rmId,
      teamId: payload.mr.teamId,
      region,
      monthKey: payload.monthKey,
      salesTarget: payload.salesTarget,
      salesAchieved: payload.salesAchieved,
      doctorCallsTarget: payload.doctorCallsTarget,
      chemistCallsTarget: payload.chemistCallsTarget,
      productTargets:
        existing?.productTargets ??
        store.products
          .filter((p) => p.isActive)
          .slice(0, 3)
          .map((p) => ({
            drugId: p.id,
            drugName: p.name,
            targetUnits: 100,
            achievedUnits: 0,
          })),
      isActive: true,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'TARGET',
      entityId: record.id,
      action: existing ? 'UPDATE' : 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `Set ${record.monthKey} target ₹${record.salesTarget.toLocaleString()} for ${record.mrName}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      targets: existing
        ? prev.targets.map((t) => (t.id === record.id ? record : t))
        : [record, ...prev.targets],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('targets', record.id, existing ? 'UPDATE' : 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleAddHoliday = (payload: { dateKey: string; name: string; region: RegionName }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const record: HolidayItem = {
      id: `hol-${Date.now()}`,
      dateKey: payload.dateKey,
      name: payload.name,
      region: payload.region,
      isActive: true,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'HOLIDAY',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Added holiday ${record.name} (${record.dateKey}, ${record.region}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      holidays: [...prev.holidays, record],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('holidays', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleAddProduct = (payload: {
    name: string;
    category: string;
    defaultUnit: SampleUnit;
    composition: string;
    packing: string;
    mrp: number;
    pts: number;
    ptr: number;
    brochureSummary: string;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const record: ProductCatalogItem = {
      id: `drug-${Date.now()}`,
      name: payload.name,
      category: payload.category,
      defaultUnit: payload.defaultUnit,
      composition: payload.composition,
      packing: payload.packing,
      mrp: payload.mrp,
      pts: payload.pts,
      ptr: payload.ptr,
      brochureSummary: payload.brochureSummary,
      visualAidHighlights: [payload.composition, `Packing: ${payload.packing}`],
      offlineCached: true,
      isActive: true,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'PRODUCT',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Added product ${record.name} (MRP ₹${record.mrp}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      products: [...prev.products, record],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('products', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleAdjustSampleStock = (payload: {
    mr: UserProfile;
    product: ProductCatalogItem;
    txType: 'ISSUE' | 'RETURN' | 'RECONCILE';
    quantityDelta: number;
    notes: string;
  }) => {
    if (!activeUser || !hasRolePermission(store.settings, activeUser.role, 'MANAGE_SAMPLE_STOCK')) {
      return;
    }
    const nowIso = new Date().toISOString();
    const res = issueOrAdjustSampleStock({
      mr: payload.mr,
      drugId: payload.product.id,
      drugName: payload.product.name,
      unit: payload.product.defaultUnit,
      txType: payload.txType,
      quantityDelta: payload.quantityDelta,
      notes: payload.notes,
      actor: activeUser,
      balances: store.sampleBalances,
      nowIso,
    });
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'SAMPLE_STOCK',
      entityId: res.touchedBalance.id,
      action: payload.txType === 'RECONCILE' ? 'RECONCILE' : 'ISSUE_STOCK',
      actor: activeUser,
      teamId: payload.mr.teamId,
      summary: `${payload.txType} ${payload.quantityDelta} ${payload.product.name} for ${payload.mr.name} (Bal: ${res.touchedBalance.availableQty}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      sampleBalances: res.updatedBalances,
      sampleLedger: [res.ledgerEntry, ...prev.sampleLedger],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('sampleBalances', res.touchedBalance.id, 'CREATE', { ...res.touchedBalance }),
        enqueueSync('sampleLedger', res.ledgerEntry.id, 'CREATE', { ...res.ledgerEntry }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleCreateOrder = (payload: {
    partyId: string;
    partyName: string;
    partyKind: 'CHEMIST' | 'DISTRIBUTOR';
    distributorId?: string;
    distributorName?: string;
    items: OrderLineItem[];
    totalAmount: number;
    remarks: string;
  }) => {
    if (
      !activeUser ||
      !hasRolePermission(store.settings, activeUser.role, 'CREATE_ORDERS_COLLECTIONS')
    ) {
      return;
    }
    const nowIso = new Date().toISOString();
    const hierarchy = resolveHierarchyIds(activeUser.uid, store.users);
    const region = activeUser.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
    const record: OrderRecord = {
      id: `ord-${Date.now()}`,
      mrId: activeUser.uid,
      mrName: activeUser.name,
      asmId: hierarchy.asmId,
      rmId: hierarchy.rmId,
      teamId: activeUser.teamId,
      region,
      partyId: payload.partyId,
      partyName: payload.partyName,
      partyKind: payload.partyKind,
      distributorId: payload.distributorId,
      distributorName: payload.distributorName,
      orderDate: nowIso.slice(0, 10),
      items: payload.items,
      totalAmount: payload.totalAmount,
      status: 'PLACED',
      remarks: payload.remarks,
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: activeUser.uid,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'ORDER',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `Logged ₹${record.totalAmount.toLocaleString()} order for ${record.partyName}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      orders: [record, ...prev.orders],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('orders', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
    setSavedSheetMsg('Order saved · Ready to sync');
  };

  const handleAdvanceOrderStatus = (order: OrderRecord, nextStatus: OrderStatus) => {
    if (!activeUser || activeUser.role === 'MR') return;
    const nowIso = new Date().toISOString();
    const updated = advanceOrderStatus(activeUser, order, nextStatus, nowIso);
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'ORDER',
      entityId: updated.id,
      action: 'UPDATE',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Order for ${updated.partyName} marked ${updated.status}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('orders', updated.id, 'UPDATE', {
          status: updated.status,
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleRecordCollection = (payload: {
    partyId: string;
    partyName: string;
    partyKind: 'CHEMIST' | 'DISTRIBUTOR';
    amount: number;
    paymentMode: 'CASH' | 'UPI' | 'CHEQUE' | 'NEFT';
    referenceNo: string;
    notes: string;
  }) => {
    if (
      !activeUser ||
      !hasRolePermission(store.settings, activeUser.role, 'CREATE_ORDERS_COLLECTIONS')
    ) {
      return;
    }
    const nowIso = new Date().toISOString();
    const hierarchy = resolveHierarchyIds(activeUser.uid, store.users);
    const region = activeUser.region === 'West Bengal' ? 'West Bengal' : 'Bihar';
    const record: CollectionRecord = {
      id: `col-${Date.now()}`,
      mrId: activeUser.uid,
      mrName: activeUser.name,
      asmId: hierarchy.asmId,
      rmId: hierarchy.rmId,
      teamId: activeUser.teamId,
      region,
      partyId: payload.partyId,
      partyName: payload.partyName,
      partyKind: payload.partyKind,
      amount: payload.amount,
      paymentMode: payload.paymentMode,
      referenceNo: payload.referenceNo,
      collectedDate: nowIso.slice(0, 10),
      notes: payload.notes,
      isActive: true,
      syncPending: !effectiveOnline,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: activeUser.uid,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'COLLECTION',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: record.teamId,
      summary: `Collected ₹${record.amount.toLocaleString()} (${record.paymentMode}) from ${record.partyName}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      collections: [record, ...prev.collections],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('collections', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleAddDocument = (payload: {
    title: string;
    category: VaultDocument['category'];
    version: string;
    summary: string;
    contentPreview: string;
    region: RegionName;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const record: VaultDocument = {
      id: `doc-${Date.now()}`,
      title: payload.title,
      category: payload.category,
      version: payload.version,
      summary: payload.summary,
      contentPreview: payload.contentPreview,
      sizeKb: Math.max(12, Math.round(payload.contentPreview.length / 10)),
      region: payload.region,
      offlineCached: true,
      isActive: true,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'DOCUMENT',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Published ${record.title} (${record.category}) to Document Vault.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      documents: [record, ...prev.documents],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('documents', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleToggleOfflineCache = (docItem: VaultDocument) => {
    if (!activeUser) return;
    const nextCached = !docItem.offlineCached;
    setStore((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === docItem.id ? { ...d, offlineCached: nextCached } : d
      ),
    }));
  };

  const handlePostNotice = (payload: {
    title: string;
    body: string;
    priority: 'NORMAL' | 'URGENT';
    region: RegionName;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const record: NoticeItem = {
      id: `not-${Date.now()}`,
      title: payload.title,
      body: payload.body,
      priority: payload.priority,
      region: payload.region,
      readBy: [activeUser.uid],
      isActive: true,
      createdAt: nowIso,
      createdBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'NOTICE',
      entityId: record.id,
      action: 'CREATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Posted ${record.priority} notice: ${record.title}.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      notices: [record, ...prev.notices],
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('notices', record.id, 'CREATE', { ...record }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleMarkNoticeRead = (notice: NoticeItem) => {
    if (!activeUser) return;
    const updated = markNoticeAsRead(notice, activeUser.uid);
    if (updated === notice) return;
    setStore((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === notice.id ? updated : n)),
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('notices', notice.id, 'UPDATE', { readBy: updated.readBy }),
      ]),
    }));
  };

  const handleUpdateConsent = (patch: { gpsConsent?: boolean; photoConsent?: boolean }) => {
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    const updated: UserProfile = {
      ...activeUser,
      gpsConsent: patch.gpsConsent ?? activeUser.gpsConsent,
      gpsConsentAt: patch.gpsConsent !== undefined ? nowIso : activeUser.gpsConsentAt,
      photoConsent: patch.photoConsent ?? activeUser.photoConsent,
      photoConsentAt: patch.photoConsent !== undefined ? nowIso : activeUser.photoConsentAt,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'USER',
      entityId: updated.uid,
      action: 'CONSENT',
      actor: activeUser,
      teamId: updated.teamId,
      summary: `Updated consent (GPS: ${Boolean(updated.gpsConsent)}, Photo: ${Boolean(updated.photoConsent)}).`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === updated.uid ? updated : u)),
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('users', updated.uid, 'UPDATE', {
          gpsConsent: Boolean(updated.gpsConsent),
          gpsConsentAt: updated.gpsConsentAt ?? '',
          photoConsent: Boolean(updated.photoConsent),
          photoConsentAt: updated.photoConsentAt ?? '',
          updatedAt: nowIso,
          updatedBy: activeUser.uid,
        }),
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const buildBackupJson = () => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        exportedBy: activeUser?.uid,
        role: activeUser?.role,
        region: activeUser?.region,
        callReports: visibleReports,
        tourPlans: visibleTourPlans,
        expenseClaims: visibleExpenses,
        leaveRequests: visibleLeaves,
        orders: visibleOrders,
        collections: visibleCollections,
        auditLogs: visibleAuditLogs,
      },
      null,
      2
    );
  };

  const handleExportLocalBackup = () => {
    if (!activeUser) return;
    const json = buildBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaidyaforce-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);

    const nowIso = new Date().toISOString();
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'BACKUP',
      entityId: `local-${todayKey}`,
      action: 'EXPORT',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: 'Downloaded local JSON snapshot backup.',
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
  };

  const handleTriggerDriveBackup = async () => {
    if (!activeUser) throw new Error('Sign in required.');
    const fileName = `vaidyaforce-backup-${todayKey}.json`;
    const result = await uploadJsonBackupToGoogleDrive({
      fileName,
      jsonPayload: buildBackupJson(),
    });
    const nowIso = result.uploadedAt;
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'BACKUP',
      entityId: result.fileId,
      action: 'EXPORT',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `Uploaded backup ${result.fileName} to Google Drive.`,
      nowIso,
    });
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: nowIso },
      auditLogs: [audit, ...prev.auditLogs],
      offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
        enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
      ]),
    }));
    return { fileName: result.fileName, uploadedAt: result.uploadedAt };
  };

  const handleUpsertLeaveType = (payload: {
    id?: string;
    name: string;
    code: string;
    annualQuota: number;
  }) => {
    if (!activeUser || activeUser.role !== 'ADMIN') return;
    const nowIso = new Date().toISOString();
    const typeId = payload.id ?? `lt-${Date.now()}`;
    const record: LeaveTypeConfig = {
      id: typeId,
      name: payload.name,
      code: payload.code,
      annualQuota: payload.annualQuota,
      isActive: true,
      updatedAt: nowIso,
      updatedBy: activeUser.uid,
    };
    const audit = createAuditEntry({
      id: `audit-${Date.now()}`,
      entityType: 'SETTINGS',
      entityId: record.id,
      action: payload.id ? 'UPDATE' : 'CREATE',
      actor: activeUser,
      teamId: activeUser.teamId,
      summary: `${payload.id ? 'Updated' : 'Created'} leave type ${record.name} (${record.annualQuota}d/year).`,
      nowIso,
    });
    setStore((prev) => {
      const exists = prev.leaveTypes.some((lt) => lt.id === record.id);
      return {
        ...prev,
        leaveTypes: exists
          ? prev.leaveTypes.map((lt) => (lt.id === record.id ? record : lt))
          : [...prev.leaveTypes, record],
        auditLogs: [audit, ...prev.auditLogs],
        offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
          enqueueSync('leaveTypes', record.id, exists ? 'UPDATE' : 'CREATE', { ...record }),
          enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ]),
      };
    });
  };

  const handleImportCsv = (csvText: string) => {
    if (!activeUser || activeUser.role !== 'ADMIN') {
      return { imported: 0, errors: ['Admin role required.'] };
    }
    const nowIso = new Date().toISOString();
    const { entries, errors } = parseDirectoryCsv(csvText, activeUser, nowIso);
    if (entries.length > 0) {
      const audit = createAuditEntry({
        id: `audit-${Date.now()}`,
        entityType: 'CSV_IMPORT',
        entityId: `import-${Date.now()}`,
        action: 'IMPORT',
        actor: activeUser,
        teamId: activeUser.teamId,
        summary: `Admin imported ${entries.length} doctor/chemist records via Excel/CSV.`,
        nowIso,
      });
      setStore((prev) => ({
        ...prev,
        directory: [...entries, ...prev.directory],
        auditLogs: [audit, ...prev.auditLogs],
        offlineQueue: upsertOfflineQueueItems(prev.offlineQueue, [
          ...entries.map((e) => enqueueSync('directory', e.id, 'CREATE', { ...e })),
          enqueueSync('auditLogs', audit.id, 'CREATE', { ...audit }),
        ]),
      }));
    }
    return { imported: entries.length, errors };
  };

  const isManager = Boolean(
    activeUser &&
      activeUser.role !== 'MR' &&
      hasRolePermission(store.settings, activeUser.role, 'APPROVE_TEAM_ITEMS')
  );
  const canCreateReport = Boolean(
    activeUser && hasRolePermission(store.settings, activeUser.role, 'CREATE_CALL_REPORT')
  );
  const canViewMap = Boolean(
    activeUser && hasRolePermission(store.settings, activeUser.role, 'VIEW_VISIT_MAP')
  );
  const canManageStock = Boolean(
    activeUser && hasRolePermission(store.settings, activeUser.role, 'MANAGE_SAMPLE_STOCK')
  );
  const canCreateOrders = Boolean(
    activeUser && hasRolePermission(store.settings, activeUser.role, 'CREATE_ORDERS_COLLECTIONS')
  );
  const canExport = Boolean(
    activeUser && hasRolePermission(store.settings, activeUser.role, 'EXPORT_REPORTS')
  );

  const approverName = activeUser?.managerId
    ? store.users.find((u) => u.uid === activeUser.managerId)?.name
    : undefined;

  const getHeaderMeta = (): {
    title: string;
    onBack: () => void;
    warmSurface?: boolean;
  } => {
    if (activeTab === 'visits') {
      const titles: Record<VisitsSubView, string> = {
        menu: 'Visits & field desk',
        reports: 'Call reports',
        tour: 'Tour plan calendar',
        doctors: 'Doctors',
        chemists: 'Chemists & stockists',
        orders: 'Order entry',
        catalog: 'Product catalogue',
        samples: 'Sample stock',
        approvals: 'Approvals',
      };
      return {
        title: titles[visitsSub],
        onBack: () => (visitsSub === 'menu' ? setActiveTab('home') : setVisitsSub('menu')),
        warmSurface: visitsSub === 'tour' || visitsSub === 'approvals',
      };
    }

    if (activeTab === 'targets') {
      const titles: Record<TargetsSubView, string> = {
        menu: 'Targets & performance',
        overview: 'Targets & incentives',
        setting: 'Target setting',
        dashboard: 'Team dashboard',
        reports: 'Reports and export',
        expenses: 'Expense claim',
        leave: 'Leave request',
      };
      return {
        title: titles[targetsSub],
        onBack: () => (targetsSub === 'menu' ? setActiveTab('home') : setTargetsSub('menu')),
      };
    }

    const profileTitles: Record<ProfileNavSubView, string> = {
      menu: 'Profile & settings',
      language: 'Language',
      offline_sync: 'Offline & sync',
      help_privacy: 'Privacy & safety',
      admin_dashboard: 'Dashboard',
      users: 'Users and roles',
      territory: 'Territory assignment',
      import: 'Excel import',
      rules: 'Rules & permissions',
      audit: 'Audit log',
      backup: 'Backup',
      notices: 'Notice board',
      vault: 'Documents & brochures',
    };
    const adminChildViews: ProfileNavSubView[] = [
      'users',
      'territory',
      'import',
      'rules',
      'audit',
      'backup',
    ];
    return {
      title: profileTitles[profileSub],
      onBack: () => {
        if (profileSub === 'menu') {
          setActiveTab('home');
        } else if (adminChildViews.includes(profileSub) && activeUser?.role === 'ADMIN') {
          setProfileSub('admin_dashboard');
        } else {
          setProfileSub('menu');
        }
      },
    };
  };

  const headerMeta = getHeaderMeta();

  return (
    <ErrorBoundary>
      {!activeUser ? (
        <AuthScreen
          users={store.users}
          language={store.language}
          darkMode={store.darkMode}
          onChangeLanguage={(lang: AppLanguage) =>
            setStore((prev) => ({ ...prev, language: lang }))
          }
          onToggleDarkMode={() =>
            setStore((prev) => ({ ...prev, darkMode: !prev.darkMode }))
          }
          onSelectUser={(user) => {
            if (user.blocked || !user.isActive) return;
            setActiveTab('home');
            setVisitsSub('menu');
            setTargetsSub('menu');
            setProfileSub('menu');
            setStore((prev) => ({ ...prev, activeUserId: user.uid }));
          }}
        />
      ) : (
        <div className="min-h-screen bg-[#EEF3F2] dark:bg-[#070D0E] text-[#0D2626] dark:text-slate-100 flex justify-center">
          <div className="w-full max-w-[430px] min-h-screen bg-[#F6F9F8] dark:bg-[#0B1215] border-x border-[#E5ECEA]/70 dark:border-slate-800/70 pb-32 relative flex flex-col">
            {/* Inactivity Timeout Warning Banner */}
            {inactivityWarning && (
              <div className="bg-[#E5A03B] text-[#0D2626] px-4 py-2 text-xs font-semibold text-center">
                Session locking in 60 seconds due to inactivity. Tap to stay signed in.
              </div>
            )}

            {/* Foreground FCM Toast */}
            <AnimatePresence>
              {fcmToast && (
                <motion.div
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-[398px] rounded-[20px] bg-[#0B5D5E] text-white px-4 py-3 shadow-lg border border-teal-400/30"
                >
                  <p className="text-xs font-bold">{fcmToast.title}</p>
                  <p className="text-xs text-teal-100 mt-0.5">{fcmToast.body}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Figma TopAppBar on Visits, Targets & Profile screens */}
            {activeTab !== 'home' && (
              <TopAppBar
                title={headerMeta.title}
                onBack={headerMeta.onBack}
                onOpenNotifications={() => setNotificationsOpen(true)}
                unreadCount={unreadNotificationCount}
                warmSurface={headerMeta.warmSurface}
              />
            )}

            {/* Main Mobile Workspace */}
            <main className="flex-1 px-5 pt-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeTab}-${visitsSub}-${targetsSub}-${profileSub}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeTab === 'home' && (
                    <HomeView
                      user={activeUser}
                      language={store.language}
                      syncState={syncState}
                      pendingCount={store.offlineQueue.length}
                      todayDayLog={todayDayLog}
                      doctorCallsToday={doctorCalls}
                      chemistCallsToday={chemistCalls}
                      todaysPlan={todaysPlan}
                      recentReports={visibleReports}
                      targets={visibleTargets}
                      pendingApprovalCount={pendingApprovalCount}
                      onStartDay={handleStartDay}
                      onEndDay={handleEndDay}
                      onOpenNewVisit={(providerId) => {
                        if (!canCreateReport) return;
                        setEditingReport(null);
                        setPresetProviderId(providerId);
                        setModalOpen(true);
                      }}
                      onReviewApprovals={() =>
                        handleTabSwitch('visits', { visitsSub: 'approvals' })
                      }
                      onOpenTargets={() =>
                        handleTabSwitch('targets', { targetsSub: 'overview' })
                      }
                      onOpenTourPlan={() =>
                        handleTabSwitch('visits', { visitsSub: 'tour' })
                      }
                      onOpenOfflineSync={() =>
                        handleTabSwitch('profile', { profileSub: 'offline_sync' })
                      }
                      onOpenNotifications={() => setNotificationsOpen(true)}
                      unreadNotificationCount={unreadNotificationCount}
                      isRefreshing={isHomeRefreshing}
                    />
                  )}

                  {activeTab === 'visits' && (
                    <>
                      {visitsSub === 'menu' && (
                        <div className="space-y-3">
                          <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1 pb-1">
                            Field visits &amp; orders
                          </h2>

                          {isManager && (
                            <ActionRowCard
                              eyebrow={
                                pendingApprovalCount > 0
                                  ? `PENDING APPROVALS · ${pendingApprovalCount}`
                                  : 'TEAM APPROVALS'
                              }
                              eyebrowTone={pendingApprovalCount > 0 ? 'rust' : 'teal'}
                              borderTone={pendingApprovalCount > 0 ? 'rust' : 'default'}
                              title="Approvals"
                              subtitle="Expenses, tour plans, leave & call report unlocks"
                              onClick={() => setVisitsSub('approvals')}
                            />
                          )}

                          <ActionRowCard
                            title="Call reports"
                            subtitle={`${visibleReports.filter((r) => r.isActive).length} logged visits & locked reports`}
                            onClick={() => setVisitsSub('reports')}
                          />

                          <ActionRowCard
                            title="Tour plan calendar"
                            subtitle="Monthly calendar, planned doctors & ASM approval"
                            onClick={() => setVisitsSub('tour')}
                          />

                          <ActionRowCard
                            title="Doctors"
                            subtitle={`${visibleDirectory.filter((d) => d.kind === 'DOCTOR' && d.isActive).length} doctors in territory`}
                            onClick={() => setVisitsSub('doctors')}
                          />

                          <ActionRowCard
                            title="Chemists & stockists"
                            subtitle={`${visibleDirectory.filter((d) => d.kind === 'CHEMIST' && d.isActive).length} chemists & ${store.distributors.length} distributors`}
                            onClick={() => setVisitsSub('chemists')}
                          />

                          <ActionRowCard
                            title="Order entry & collections"
                            subtitle={`${visibleOrders.length} orders · Outstanding dues`}
                            onClick={() => {
                              setOrderPresetPartyId(undefined);
                              setVisitsSub('orders');
                            }}
                          />

                          <ActionRowCard
                            title="Product catalogue"
                            subtitle={`${store.products.filter((p) => p.isActive).length} formulations & offline visual aids`}
                            onClick={() => setVisitsSub('catalog')}
                          />

                          <ActionRowCard
                            title="Sample stock"
                            subtitle="Balances, 12-pack/year guard & ledger"
                            onClick={() => setVisitsSub('samples')}
                          />
                        </div>
                      )}

                      {visitsSub === 'reports' && (
                        <VisitsView
                          user={activeUser}
                          language={store.language}
                          reports={visibleReports}
                          onNewVisit={() => {
                            if (!canCreateReport) return;
                            setEditingReport(null);
                            setPresetProviderId(undefined);
                            setModalOpen(true);
                          }}
                          onEditDraft={(rep) => {
                            setEditingReport(rep);
                            setPresetProviderId(rep.providerId);
                            setModalOpen(true);
                          }}
                          onRequestEdit={handleRequestEdit}
                          onApproveEdit={handleApproveEdit}
                        />
                      )}

                      {visitsSub === 'tour' && (
                        <TourPlanView
                          user={activeUser}
                          visibleUsers={visibleUsers}
                          directory={visibleDirectory}
                          tourPlans={visibleTourPlans}
                          onSaveTourPlan={handleSaveTourPlan}
                          onApproveTourPlan={handleApproveTourPlan}
                          onRejectTourPlan={handleRejectTourPlan}
                          onRequestTourPlanEdit={handleRequestTourPlanEdit}
                          onApproveTourPlanEdit={handleApproveTourPlanEdit}
                        />
                      )}

                      {(visitsSub === 'doctors' || visitsSub === 'chemists') && (
                        <DirectoryView
                          user={activeUser}
                          language={store.language}
                          entries={visibleDirectory}
                          distributors={store.distributors}
                          todaysPlan={todaysPlan}
                          reports={visibleReports}
                          orders={visibleOrders}
                          collections={visibleCollections}
                          mode={visitsSub === 'doctors' ? 'doctors' : 'chemists'}
                          onLogVisit={(providerId) => {
                            if (!canCreateReport) return;
                            setEditingReport(null);
                            setPresetProviderId(providerId);
                            setModalOpen(true);
                          }}
                          onCreateOrder={(partyId) => {
                            setOrderPresetPartyId(partyId);
                            setVisitsSub('orders');
                          }}
                          onDeactivateEntry={handleDeactivateEntry}
                        />
                      )}

                      {visitsSub === 'orders' && (
                        <OrdersCollectionsView
                          user={activeUser}
                          chemists={visibleDirectory}
                          distributors={store.distributors}
                          products={store.products}
                          orders={visibleOrders}
                          collections={visibleCollections}
                          canCreateOrders={canCreateOrders}
                          presetPartyId={orderPresetPartyId}
                          onCreateOrder={handleCreateOrder}
                          onAdvanceOrderStatus={handleAdvanceOrderStatus}
                          onRecordCollection={handleRecordCollection}
                        />
                      )}

                      {(visitsSub === 'catalog' || visitsSub === 'samples') && (
                        <ProductsSamplesView
                          user={activeUser}
                          visibleUsers={visibleUsers}
                          products={store.products}
                          sampleBalances={visibleSampleBalances}
                          sampleLedger={visibleSampleLedger}
                          callReports={visibleReports}
                          canManageStock={canManageStock}
                          initialSubTab={visitsSub === 'samples' ? 'stock' : 'catalog'}
                          onAddProduct={handleAddProduct}
                          onAdjustSampleStock={handleAdjustSampleStock}
                        />
                      )}

                      {visitsSub === 'approvals' &&
                        (isManager ? (
                          <ApprovalsView
                            user={activeUser}
                            expenses={visibleExpenses}
                            tourPlans={visibleTourPlans}
                            leaves={visibleLeaves}
                            callReports={visibleReports}
                            onApproveExpense={handleApproveExpense}
                            onRejectExpense={handleRejectExpense}
                            onApproveExpenseEdit={handleApproveExpenseEdit}
                            onApproveTourPlan={handleApproveTourPlan}
                            onRejectTourPlan={handleRejectTourPlan}
                            onApproveTourPlanEdit={handleApproveTourPlanEdit}
                            onApproveLeave={handleApproveLeave}
                            onRejectLeave={handleRejectLeave}
                            onApproveReportEdit={handleApproveEdit}
                          />
                        ) : (
                          <EmptyStateCard
                            title="Manager access required"
                            subtitle="Only ASM, RM, or Admin can review team approvals."
                            actionLabel="Back to Visits"
                            onAction={() => setVisitsSub('menu')}
                          />
                        ))}
                    </>
                  )}

                  {activeTab === 'targets' && (
                    <>
                      {targetsSub === 'menu' && (
                        <div className="space-y-3">
                          <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1 pb-1">
                            Targets, reports &amp; claims
                          </h2>

                          <ActionRowCard
                            title="Targets & incentive estimate"
                            subtitle="Monthly progress, product attainment & incentive slabs"
                            onClick={() => setTargetsSub('overview')}
                          />

                          {activeUser.role !== 'MR' && (
                            <ActionRowCard
                              title="Team dashboard"
                              subtitle="Bihar & West Bengal field status, GPS route & 30d overdue alerts"
                              onClick={() => setTargetsSub('dashboard')}
                            />
                          )}

                          {activeUser.role === 'ADMIN' && (
                            <ActionRowCard
                              title="Target setting"
                              subtitle="Publish monthly sales, doctor & chemist targets"
                              onClick={() => setTargetsSub('setting')}
                            />
                          )}

                          <ActionRowCard
                            title="Reports & export"
                            subtitle="Letterhead PDFs, Excel, WhatsApp & email sharing"
                            onClick={() => setTargetsSub('reports')}
                          />

                          <ActionRowCard
                            title="Expense claim"
                            subtitle={`${visibleExpenses.filter((e) => e.isActive).length} claims · Under 200 KB bill receipts`}
                            onClick={() => setTargetsSub('expenses')}
                          />

                          <ActionRowCard
                            title="Leave request"
                            subtitle="Apply for leave, view balances & Bihar/WB holidays"
                            onClick={() => setTargetsSub('leave')}
                          />
                        </div>
                      )}

                      {(targetsSub === 'overview' || targetsSub === 'setting') &&
                        (targetsSub === 'setting' && activeUser.role !== 'ADMIN' ? (
                          <EmptyStateCard
                            title="Admin access required"
                            subtitle="Only Administrators can publish territory targets."
                            actionLabel="Back to Targets"
                            onAction={() => setTargetsSub('menu')}
                          />
                        ) : (
                          <TargetsView
                            user={activeUser}
                            language={store.language}
                            visibleUsers={visibleUsers}
                            visibleReports={visibleReports}
                            targets={visibleTargets}
                            incentiveSlabs={store.settings.incentiveSlabs}
                            products={store.products}
                            initialMode={targetsSub === 'setting' ? 'setting' : 'overview'}
                            onUpsertTarget={handleUpsertTarget}
                          />
                        ))}

                      {targetsSub === 'dashboard' &&
                        (activeUser.role === 'MR' ? (
                          <EmptyStateCard
                            title="Manager access required"
                            subtitle="Team dashboard is restricted to managers and admins."
                            actionLabel="Back to Targets"
                            onAction={() => setTargetsSub('menu')}
                          />
                        ) : (
                          <DashboardsView
                            user={activeUser}
                            visibleUsers={visibleUsers}
                            directory={visibleDirectory}
                            reports={visibleReports}
                            dayLogs={visibleDayLogs}
                            leaves={visibleLeaves}
                            targets={visibleTargets}
                            incentiveSlabs={store.settings.incentiveSlabs}
                            canViewVisitMap={canViewMap}
                            onLogVisit={(providerId) => {
                              if (!canCreateReport) return;
                              setEditingReport(null);
                              setPresetProviderId(providerId);
                              setModalOpen(true);
                            }}
                            onOpenVisitReports={() =>
                              handleTabSwitch('visits', { visitsSub: 'reports' })
                            }
                          />
                        ))}

                      {targetsSub === 'reports' && (
                        <ReportsView
                          user={activeUser}
                          visibleUsers={visibleUsers}
                          reports={visibleReports}
                          expenses={visibleExpenses}
                          leaves={visibleLeaves}
                          targets={visibleTargets}
                          tourPlans={visibleTourPlans}
                          products={store.products}
                          incentiveSlabs={store.settings.incentiveSlabs}
                          canExport={canExport}
                        />
                      )}

                      {targetsSub === 'expenses' && (
                        <ExpenseClaimView
                          user={activeUser}
                          claims={visibleExpenses}
                          tourPlans={visibleTourPlans}
                          perKmRate={store.settings.perKmRate}
                          onSaveClaim={handleSaveExpenseClaim}
                          onRequestExpenseEdit={handleRequestExpenseEdit}
                          onMarkPaid={handleMarkExpensePaid}
                        />
                      )}

                      {targetsSub === 'leave' && (
                        <LeaveView
                          user={activeUser}
                          leaveTypes={store.leaveTypes}
                          leaveRequests={visibleLeaves}
                          holidays={visibleHolidays}
                          approverName={approverName}
                          onSubmitLeave={handleSubmitLeave}
                          onAddHoliday={handleAddHoliday}
                        />
                      )}
                    </>
                  )}

                  {activeTab === 'profile' && (
                    <>
                      {profileSub === 'notices' || profileSub === 'vault' ? (
                        <DocumentVaultView
                          user={activeUser}
                          visibleUsers={visibleUsers}
                          documents={visibleDocuments}
                          notices={visibleNotices}
                          initialTab={profileSub === 'vault' ? 'vault' : 'notices'}
                          onAddDocument={handleAddDocument}
                          onToggleOfflineCache={handleToggleOfflineCache}
                          onPostNotice={handlePostNotice}
                          onMarkNoticeRead={handleMarkNoticeRead}
                        />
                      ) : (
                        <ProfileAdminView
                          user={activeUser}
                          language={store.language}
                          darkMode={store.darkMode}
                          simulatedOffline={store.simulatedOffline}
                          pendingSyncCount={store.offlineQueue.length}
                          offlineQueue={store.offlineQueue}
                          unreadNotificationCount={unreadNotificationCount}
                          fcmEnabled={store.fcmEnabled}
                          settings={store.settings}
                          leaveTypes={store.leaveTypes}
                          users={store.users}
                          auditLogs={visibleAuditLogs}
                          crashLogs={crashLogs}
                          targets={visibleTargets}
                          callReports={visibleReports}
                          syncError={syncError}
                          onResetMockData={handleResetMockData}
                          subView={profileSub}
                          onChangeSubView={(next) => setProfileSub(next)}
                          onOpenNoticeBoard={() => setProfileSub('notices')}
                          onOpenTargetSetting={() =>
                            handleTabSwitch('targets', { targetsSub: 'setting' })
                          }
                          directoryCount={visibleDirectory.length}
                          onChangeLanguage={(lang) =>
                            setStore((prev) => ({ ...prev, language: lang }))
                          }
                          onToggleDarkMode={() =>
                            setStore((prev) => ({ ...prev, darkMode: !prev.darkMode }))
                          }
                          onToggleOfflineSimulation={() =>
                            setStore((prev) => ({
                              ...prev,
                              simulatedOffline: !prev.simulatedOffline,
                            }))
                          }
                          onSyncNow={flushSyncQueue}
                          onOpenNotifications={() => setNotificationsOpen(true)}
                          onEnableFcm={handleEnableFcm}
                          onUpdateSettings={handleUpdateSettings}
                          onUpsertLeaveType={handleUpsertLeaveType}
                          onCreateUser={handleCreateUser}
                          onUpdateUserManager={handleUpdateUserManager}
                          onToggleUserActive={handleToggleUserActive}
                          onToggleUserBlocked={handleToggleUserBlocked}
                          onHandoverResignedMr={handleHandoverResignedMr}
                          onImportCsv={handleImportCsv}
                          onUpdateConsent={handleUpdateConsent}
                          onExportLocalBackup={handleExportLocalBackup}
                          onTriggerDriveBackup={handleTriggerDriveBackup}
                          onClearCrashLogs={() => {
                            clearSanitizedCrashLogs();
                            setCrashLogs([]);
                          }}
                          onSignOut={async () => {
                            try {
                              await signOutFirebase();
                            } catch {
                              // ignore if demo session
                            }
                            setStore((prev) => ({ ...prev, activeUserId: null }));
                          }}
                        />
                      )}
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Floating Circular Quick Actions FAB inside 430px frame */}
            {!modalOpen && !notificationsOpen && (
              <div className="fixed bottom-[78px] left-1/2 -translate-x-1/2 w-full max-w-[430px] pointer-events-none z-30 px-5 flex justify-end">
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => setQuickActionsOpen(true)}
                  aria-label="Quick actions"
                  className="pointer-events-auto w-14 h-14 rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white shadow-[0_6px_18px_rgba(11,93,94,0.32)] flex items-center justify-center"
                >
                  <Plus className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
                </motion.button>
              </div>
            )}

            {/* Figma 4-Tab Bottom Navigation */}
            <BottomNav4
              activeTab={activeTab}
              labels={{
                home: t(store.language, 'navHome'),
                visits: t(store.language, 'navVisits'),
                targets: t(store.language, 'navTargets'),
                profile: t(store.language, 'navProfile'),
              }}
              visitsBadge={isManager ? pendingApprovalCount : 0}
              onSelectTab={(tab) => {
                if (tab === 'home') {
                  handleTabSwitch('home');
                } else if (tab === 'visits') {
                  handleTabSwitch('visits', { visitsSub: 'menu' });
                } else if (tab === 'targets') {
                  handleTabSwitch('targets', { targetsSub: 'menu' });
                } else {
                  handleTabSwitch('profile', { profileSub: 'menu' });
                }
              }}
            />

            {/* Quick Actions Slide-Up Sheet */}
            <QuickActionsSheet
              open={quickActionsOpen}
              onClose={() => setQuickActionsOpen(false)}
              onAddVisit={() => {
                if (canCreateReport) {
                  setEditingReport(null);
                  setPresetProviderId(undefined);
                  setModalOpen(true);
                } else {
                  handleTabSwitch('visits', { visitsSub: 'reports' });
                }
              }}
              onAddExpense={() => handleTabSwitch('targets', { targetsSub: 'expenses' })}
              onAddOrder={() => {
                setOrderPresetPartyId(undefined);
                handleTabSwitch('visits', { visitsSub: 'orders' });
              }}
            />

            {/* Action Saved Confirmation Sheet */}
            <SavedConfirmationSheet
              message={savedSheetMsg}
              onDismiss={() => setSavedSheetMsg(null)}
            />

            {/* Notifications Full-Screen Sheet */}
            <NotificationsDrawer
              open={notificationsOpen}
              notifications={visibleNotifications}
              fcmEnabled={store.fcmEnabled}
              onClose={() => setNotificationsOpen(false)}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onEnableFcm={handleEnableFcm}
            />

            {/* Call Report Form Modal */}
            {modalOpen && (
              <CallReportModal
                language={store.language}
                directory={visibleDirectory}
                products={store.products}
                sampleBalances={visibleSampleBalances}
                enforceHardBlock={store.settings.enforceSampleHardBlock}
                userGpsConsent={activeUser.gpsConsent}
                existingReports={visibleReports}
                editingReport={editingReport}
                presetProviderId={presetProviderId}
                unreadNotificationsCount={unreadNotificationCount}
                onOpenNotifications={() => setNotificationsOpen(true)}
                onClose={() => {
                  setModalOpen(false);
                  setEditingReport(null);
                }}
                onSaveDraft={(payload) => upsertCallReport(payload, false)}
                onSubmitReport={(payload) => upsertCallReport(payload, true)}
              />
            )}
          </div>
        </div>
      )}
    </ErrorBoundary>
  );
}
