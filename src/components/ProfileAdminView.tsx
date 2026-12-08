import React, { useMemo, useState } from 'react';
import { Check, ChevronRight, FileText, User } from 'lucide-react';
import { computeLast6DaysCallSeries } from '../utils/domainRules';
import { extractCsvFromExcelBuffer } from '../utils/csvImport';
import { SecurityHubView } from './SecurityHubView';
import { EmptyStateCard, ErrorStateCard, SegmentedPill, WeeklyBarChart } from './FigmaChrome';
import type {
  AppLanguage,
  AppSettings,
  AuditLogEntry,
  CallReport,
  LeaveTypeConfig,
  MonthlyTarget,
  OfflineQueueItem,
  PermissionKey,
  UserProfile,
  UserRole,
} from '../types/fieldForce';

export type ProfileSubView =
  | 'menu'
  | 'language'
  | 'offline_sync'
  | 'help_privacy'
  | 'admin_dashboard'
  | 'users'
  | 'territory'
  | 'import'
  | 'rules'
  | 'audit'
  | 'backup';

interface ProfileAdminViewProps {
  user: UserProfile;
  language: AppLanguage;
  darkMode: boolean;
  simulatedOffline: boolean;
  pendingSyncCount: number;
  offlineQueue?: OfflineQueueItem[];
  unreadNotificationCount: number;
  fcmEnabled: boolean;
  settings: AppSettings;
  leaveTypes: LeaveTypeConfig[];
  users: UserProfile[];
  auditLogs: AuditLogEntry[];
  crashLogs: Array<{ timestamp: string; message: string }>;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleDarkMode: () => void;
  onToggleOfflineSimulation: () => void;
  onSyncNow: () => void;
  onOpenNotifications: () => void;
  onEnableFcm: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>, summary: string) => void;
  onUpsertLeaveType: (payload: {
    id?: string;
    name: string;
    code: string;
    annualQuota: number;
  }) => void;
  onCreateUser: (payload: {
    name: string;
    phone: string;
    role: UserRole;
    region: 'Bihar' | 'West Bengal';
    teamId: string;
    hq: string;
    managerId?: string;
    dailyDoctorTarget: number;
    dailyChemistTarget: number;
  }) => void;
  onUpdateUserManager: (targetUser: UserProfile, managerId: string) => void;
  onToggleUserActive: (targetUser: UserProfile) => void;
  onToggleUserBlocked: (targetUser: UserProfile) => void;
  onHandoverResignedMr: (resignedUid: string, successorUid: string) => number;
  onImportCsv: (csvText: string) => { imported: number; errors: string[] };
  onUpdateConsent: (patch: { gpsConsent?: boolean; photoConsent?: boolean }) => void;
  onExportLocalBackup: () => void;
  onTriggerDriveBackup: () => Promise<{ fileName: string; uploadedAt: string }>;
  onClearCrashLogs: () => void;
  onSignOut: () => void;
  subView?: ProfileSubView;
  onChangeSubView?: (next: ProfileSubView) => void;
  onOpenNoticeBoard?: () => void;
  onOpenTargetSetting?: () => void;
  directoryCount?: number;
  targets?: MonthlyTarget[];
  callReports?: CallReport[];
  syncError?: string | null;
  onResetMockData?: () => void;
}

const SAMPLE_CSV = `kind,name,specialty,area,region,teamId,assignedMrId,phone,notes
DOCTOR,Dr. Manoj Kumar Jha,Orthopedics,Boring Canal Road Patna,Bihar,team-br-1,mr-patna-1,+919835112200,Morning OPD 10 AM
CHEMIST,Patliputra Pharma,Retail Chemist,Rajendra Nagar Patna,Bihar,team-br-1,mr-patna-1,+919835112201,High Cefixime demand
DOCTOR,Dr. Debashish Roy,Diabetology,Ballygunge Kolkata,West Bengal,team-wb-1,mr-kol-1,+919830112202,Prefers afternoon visits`;

const PERMISSION_LABELS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'CREATE_CALL_REPORT', label: 'Create Call Reports' },
  { key: 'REQUEST_EDIT', label: 'Request Edit Unlock' },
  { key: 'APPROVE_TEAM_ITEMS', label: 'Approve Team Requests' },
  { key: 'VIEW_VISIT_MAP', label: 'View GPS Visit Map' },
  { key: 'MANAGE_SAMPLE_STOCK', label: 'Issue/Reconcile Samples' },
  { key: 'CREATE_ORDERS_COLLECTIONS', label: 'Orders & Collections' },
  { key: 'EXPORT_REPORTS', label: 'Export PDF/Excel' },
];

const AUDIT_PAGE_SIZE = 12;
const USER_PAGE_SIZE = 10;

export function ProfileAdminView({
  user,
  language,
  darkMode,
  simulatedOffline,
  pendingSyncCount,
  offlineQueue = [],
  fcmEnabled,
  settings,
  leaveTypes,
  users,
  auditLogs,
  crashLogs,
  onChangeLanguage,
  onToggleDarkMode,
  onToggleOfflineSimulation,
  onSyncNow,
  onEnableFcm,
  onUpdateSettings,
  onUpsertLeaveType,
  onCreateUser,
  onUpdateUserManager,
  onToggleUserActive,
  onToggleUserBlocked,
  onHandoverResignedMr,
  onImportCsv,
  onUpdateConsent,
  onExportLocalBackup,
  onTriggerDriveBackup,
  onClearCrashLogs,
  onSignOut,
  subView,
  onChangeSubView,
  onOpenNoticeBoard,
  onOpenTargetSetting,
  directoryCount = 12,
  targets = [],
  callReports = [],
  syncError = null,
  onResetMockData,
}: ProfileAdminViewProps) {
  const [internalSub, setInternalSub] = useState<ProfileSubView>('menu');
  const activeSub = subView ?? internalSub;
  const setSub = (next: ProfileSubView) => {
    if (onChangeSubView) onChangeSubView(next);
    else setInternalSub(next);
  };

  // Users & roles state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [userPage, setUserPage] = useState(1);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('+91');
  const [newRole, setNewRole] = useState<UserRole>('MR');
  const [newRegion, setNewRegion] = useState<'Bihar' | 'West Bengal'>('Bihar');
  const [newTeamId, setNewTeamId] = useState('team-br-1');
  const [newHq, setNewHq] = useState('Patna');
  const [newManagerId, setNewManagerId] = useState('asm-patna-1');
  const [docTarget, setDocTarget] = useState(10);
  const [chemTarget, setChemTarget] = useState(6);
  const [userCreatedMsg, setUserCreatedMsg] = useState<string | null>(null);

  // Territory & handover state
  const mrsAll = useMemo(() => users.filter((u) => u.role === 'MR'), [users]);
  const activeMrs = useMemo(() => mrsAll.filter((u) => u.isActive && !u.blocked), [mrsAll]);
  const activeAsms = useMemo(
    () => users.filter((u) => u.isActive && !u.blocked && u.role === 'ASM'),
    [users]
  );
  const activeRms = useMemo(
    () => users.filter((u) => u.isActive && !u.blocked && u.role === 'RM'),
    [users]
  );

  const [terRegion, setTerRegion] = useState<'Bihar' | 'West Bengal'>('Bihar');
  const [terRepId, setTerRepId] = useState(activeMrs[0]?.uid ?? '');
  const [terAsmId, setTerAsmId] = useState(activeAsms[0]?.uid ?? '');
  const [terSavedMsg, setTerSavedMsg] = useState<string | null>(null);
  const [handoverFromUid, setHandoverFromUid] = useState(mrsAll[0]?.uid ?? '');
  const [handoverToUid, setHandoverToUid] = useState(activeMrs[1]?.uid ?? activeMrs[0]?.uid ?? '');
  const [handoverMsg, setHandoverMsg] = useState<string | null>(null);

  // Rules & permissions state
  const [rateInput, setRateInput] = useState(String(settings.perKmRate));
  const [foodInput, setFoodInput] = useState(String(settings.dailyFoodAllowance));
  const [timeoutInput, setTimeoutInput] = useState(String(settings.sessionTimeoutMinutes));
  const [hardBlockInput, setHardBlockInput] = useState(settings.enforceSampleHardBlock);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [leaveName, setLeaveName] = useState('');
  const [leaveCode, setLeaveCode] = useState('');
  const [leaveQuota, setLeaveQuota] = useState(6);

  // Import state
  const [importKind, setImportKind] = useState<'doctors' | 'products'>('doctors');
  const [importFileName, setImportFileName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvSummary, setCsvSummary] = useState<{ imported: number; errors: string[] } | null>(null);

  // Audit log state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  // Sync & test data banner
  const [syncDoneBanner, setSyncDoneBanner] = useState(false);
  const [mockResetMsg, setMockResetMsg] = useState<string | null>(null);

  const myManager = users.find((u) => u.uid === user.managerId);
  const roleLabelMap: Record<UserRole, string> = {
    MR: 'Medical representative',
    ASM: 'Assistant manager',
    RM: 'Regional manager',
    ADMIN: 'Administrator',
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.hq.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, userSearch]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const visibleAuditSlice = filteredAudit.slice(0, auditPage * AUDIT_PAGE_SIZE);

  const handleCreateUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2 || newPhone.trim().length < 8) return;
    const managerChoices = newRole === 'MR' ? activeAsms : newRole === 'ASM' ? activeRms : [];
    onCreateUser({
      name: newName.trim(),
      phone: newPhone.replace(/\s+/g, ''),
      role: newRole,
      region: newRegion,
      teamId: newTeamId.trim() || (newRegion === 'Bihar' ? 'team-br-1' : 'team-wb-1'),
      hq: newHq.trim() || (newRegion === 'Bihar' ? 'Patna' : 'Kolkata'),
      managerId: managerChoices.length > 0 ? newManagerId || managerChoices[0]?.uid : undefined,
      dailyDoctorTarget: Number(docTarget) || 10,
      dailyChemistTarget: Number(chemTarget) || 6,
    });
    setUserCreatedMsg(`Added ${newName.trim()} (${newRole})`);
    setNewName('');
    setNewPhone('+91');
    setAddUserOpen(false);
    setTimeout(() => setUserCreatedMsg(null), 2400);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const isExcel = file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls');
    const reader = new FileReader();
    reader.onload = () => {
      if (isExcel && reader.result instanceof ArrayBuffer) {
        setCsvText(extractCsvFromExcelBuffer(reader.result));
      } else if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    if (isExcel) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  };

  const toggleRolePermission = (role: UserRole, perm: PermissionKey) => {
    const current = settings.rolePermissions[role] ?? [];
    const nextList = current.includes(perm)
      ? current.filter((p) => p !== perm)
      : [...current, perm];
    onUpdateSettings(
      { rolePermissions: { ...settings.rolePermissions, [role]: nextList } },
      `Toggled ${perm} for ${role}`
    );
  };

  // --- SUB-VIEW: LANGUAGE SELECT ---
  if (activeSub === 'language') {
    const langs: Array<{ id: AppLanguage; label: string }> = [
      { id: 'en', label: 'English' },
      { id: 'hi', label: 'Hindi · हिन्दी' },
      { id: 'bn', label: 'Bengali · বাংলা' },
    ];
    return (
      <div className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1">
          Choose your language
        </h2>

        <div className="figma-card p-5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            MAKE IT YOURS
          </p>
          <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
            Work in your language
          </p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
            You can change this anytime in Profile &amp; settings.
          </p>
        </div>

        <div className="space-y-3">
          {langs.map((item) => {
            const selected = language === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeLanguage(item.id)}
                className={`w-full min-h-[54px] rounded-full font-semibold text-[15px] transition-colors ${
                  selected
                    ? 'bg-[#0B5D5E] text-white'
                    : 'bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300'
                }`}
              >
                {selected ? `${item.label} · Selected` : item.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSub('menu')}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
        >
          Save language
        </button>
      </div>
    );
  }

  // --- SUB-VIEW: OFFLINE & SYNC ---
  if (activeSub === 'offline_sync') {
    const isOffline = simulatedOffline;
    const isSynced = !isOffline && pendingSyncCount === 0 && !syncError;
    return (
      <div className="space-y-4">
        <div className="w-full min-h-[44px] rounded-full bg-white dark:bg-[#111A1C] border border-[#E5ECEA] dark:border-slate-800 px-5 flex items-center justify-center">
          <span
            className={`text-[12px] font-bold uppercase tracking-wider ${
              isOffline || syncError ? 'text-[#C85A17]' : 'text-[#2E7D32]'
            }`}
          >
            {isOffline
              ? 'OFFLINE · YOUR WORK IS SAFE'
              : syncError
                ? 'SYNC ATTENTION NEEDED'
                : 'ONLINE · ALL DATA SYNCED'}
          </span>
        </div>

        {syncError && (
          <ErrorStateCard
            title="Cloud sync delayed"
            message={syncError}
            retryLabel="Retry sync now"
            onRetry={() => {
              if (isOffline) onToggleOfflineSimulation();
              onSyncNow();
            }}
          />
        )}

        <section className="figma-card p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
            {isOffline ? 'WAITING TO SYNC' : 'SYNC STATUS'}
          </p>
          <p className="text-[28px] font-bold text-[#0D2626] dark:text-white tabular-nums">
            {pendingSyncCount} {pendingSyncCount === 1 ? 'item' : 'pending'}
          </p>
          <p className="text-[13px] text-[#0B5D5E] dark:text-teal-300">
            {isSynced ? 'Last synced just now' : 'Saved securely on this device'}
          </p>
        </section>

        {isSynced ? (
          <section className="figma-card border-[1.5px] border-[#2E7D32] p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E7D32]">
              SYNC COMPLETE · JUST NOW
            </p>
            <p className="text-[19px] font-bold text-[#0D2626] dark:text-white">
              All records are up to date
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
              Reports uploaded securely. New work will sync automatically when a connection is
              available.
            </p>
          </section>
        ) : (
          <section className="figma-card p-5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
              READY WHEN YOU RECONNECT
            </p>
            <p className="text-[19px] font-bold text-[#0D2626] dark:text-white">
              Queued safely on device
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
              Reports upload automatically when a connection is available. Keep the app open during
              sync.
            </p>
          </section>
        )}

        {offlineQueue.slice(0, 6).map((q) => (
          <div key={q.id} className="figma-card p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white truncate">
                {q.collection} · {q.operation}
              </p>
              <p className="text-[12px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                Queued {new Date(q.queuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Waiting for sync
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </div>
        ))}

        <button
          type="button"
          onClick={() => {
            if (isOffline) onToggleOfflineSimulation();
            onSyncNow();
            setSyncDoneBanner(true);
            setTimeout(() => setSyncDoneBanner(false), 2400);
          }}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
        >
          {isOffline ? 'Go online & retry sync' : isSynced ? 'Sync complete' : 'Retry sync'}
        </button>

        {onResetMockData && (
          <div className="figma-card p-4 space-y-2.5">
            <div>
              <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
                Mock test dataset
              </p>
              <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
                Reload full 7-day Bihar &amp; West Bengal sample records for testing all flows.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onResetMockData();
                setMockResetMsg('Mock test data loaded across Bihar & West Bengal');
                setTimeout(() => setMockResetMsg(null), 2600);
              }}
              className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 text-[13px] font-semibold"
            >
              Load / Reset mock test data
            </button>
            {mockResetMsg && (
              <p className="text-[12px] font-semibold text-[#2E7D32] text-center">{mockResetMsg}</p>
            )}
          </div>
        )}

        {syncDoneBanner && (
          <div className="w-full min-h-[50px] rounded-full bg-[#0B5D5E] text-white px-5 flex items-center gap-2.5 font-medium text-[14px]">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>All reports uploaded securely</span>
          </div>
        )}
      </div>
    );
  }

  // --- SUB-VIEW: HELP & PRIVACY ---
  if (activeSub === 'help_privacy') {
    return (
      <SecurityHubView
        user={user}
        settings={settings}
        crashLogs={crashLogs}
        onUpdateConsent={onUpdateConsent}
        onExportLocalBackup={onExportLocalBackup}
        onTriggerDriveBackup={onTriggerDriveBackup}
        onClearCrashLogs={onClearCrashLogs}
        mode="privacy"
      />
    );
  }

  // --- SUB-VIEW: BACKUP ---
  if (activeSub === 'backup') {
    return (
      <SecurityHubView
        user={user}
        settings={settings}
        crashLogs={crashLogs}
        onUpdateConsent={onUpdateConsent}
        onExportLocalBackup={onExportLocalBackup}
        onTriggerDriveBackup={onTriggerDriveBackup}
        onClearCrashLogs={onClearCrashLogs}
        mode="backup"
        recordCount={users.length + directoryCount + auditLogs.length}
        onToggleAutoBackup={(next) =>
          onUpdateSettings(
            { autoDriveBackupEnabled: next },
            `Automatic daily backup reminder ${next ? 'enabled' : 'paused'}`
          )
        }
      />
    );
  }

  // --- GUARD ADMIN-ONLY SUBVIEWS ---
  const adminOnlyViews: ProfileSubView[] = [
    'admin_dashboard',
    'users',
    'territory',
    'import',
    'rules',
  ];
  if (adminOnlyViews.includes(activeSub) && user.role !== 'ADMIN') {
    return (
      <EmptyStateCard
        title="Admin access required"
        subtitle="Only Administrators can access workspace configuration, user roles, or territory tools."
        actionLabel="Back to profile"
        onAction={() => setSub('menu')}
      />
    );
  }

  // --- SUB-VIEW: ADMIN DASHBOARD ---
  if (activeSub === 'admin_dashboard' && user.role === 'ADMIN') {
    const activeMrCount = users.filter((u) => u.isActive && u.role === 'MR').length;
    const activeAsmCount = users.filter((u) => u.isActive && u.role === 'ASM').length;
    const activeRmCount = users.filter((u) => u.isActive && u.role === 'RM').length;
    const monthLabel = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const currentMonthKey = new Date().toISOString().slice(0, 7);
    const todayKey = new Date().toISOString().slice(0, 10);

    const activeTargets = targets.filter((t) => t.isActive && t.monthKey === currentMonthKey);
    const scopedTargets = activeTargets.length > 0 ? activeTargets : targets.filter((t) => t.isActive);
    const totalAchieved = scopedTargets.reduce((sum, t) => sum + Math.max(0, t.salesAchieved), 0);
    const totalSalesTarget = scopedTargets.reduce((sum, t) => sum + Math.max(0, t.salesTarget), 0);
    const attainmentPct =
      totalSalesTarget > 0 ? Math.round((totalAchieved / totalSalesTarget) * 100) : 0;

    const dailyTeamGoal = users
      .filter((u) => u.isActive && u.role === 'MR')
      .reduce((sum, u) => sum + u.dailyDoctorTarget + u.dailyChemistTarget, 0);
    const sixDaySeries = computeLast6DaysCallSeries(
      callReports,
      todayKey,
      Math.max(1, dailyTeamGoal)
    );

    const formatLakhs = (val: number) =>
      val >= 100000 ? `₹${(val / 100000).toFixed(1)}L` : `₹${val.toLocaleString()}`;

    return (
      <div className="space-y-4">
        <div className="w-full min-h-[44px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center">
          <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
            ADMIN WORKSPACE · {monthLabel.toUpperCase()}
          </span>
        </div>

        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight">
          A clear view of your field force
        </h2>

        <section className="figma-card p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F706F] dark:text-slate-400">
            ACTIVE FIELD TEAM
          </p>
          <p className="text-[28px] font-bold text-[#0D2626] dark:text-white tabular-nums">
            {activeMrCount} representatives
          </p>
          <p className="text-[13px] text-[#0B5D5E] dark:text-teal-300 tabular-nums">
            {activeAsmCount} ASMs · {activeRmCount} RMs · Bihar &amp; West Bengal
          </p>
        </section>

        <WeeklyBarChart
          title="Business performance"
          subtitle={
            totalSalesTarget > 0
              ? `${formatLakhs(totalAchieved)} achieved / ${formatLakhs(totalSalesTarget)} target`
              : 'Configure monthly targets to track sales attainment'
          }
          footer={`Cumulative attainment · ${attainmentPct}% of monthly goal`}
          bars={sixDaySeries.map((pt) => ({
            label: pt.label,
            pct: pt.pct,
            isHighlight: pt.isHighlight,
          }))}
        />

        <div className="space-y-3 pt-1">
          <h3 className="text-[19px] font-bold text-[#0D2626] dark:text-white">
            Manage your organisation
          </h3>

          <button
            type="button"
            onClick={() => setSub('users')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Users and roles</p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                {activeMrCount} MRs · {activeAsmCount} ASMs · {activeRmCount} RMs
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSub('territory')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                Territory assignment
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Bihar &amp; West Bengal routes &amp; handover
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          {onOpenTargetSetting && (
            <button
              type="button"
              onClick={onOpenTargetSetting}
              className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
            >
              <div>
                <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                  Target setting
                </p>
                <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                  Monthly sales &amp; call quotas
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSub('import')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Excel import</p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Doctors, chemists &amp; master CSV/XLSX
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSub('rules')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
                Rules &amp; permissions
              </p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                TA/DA rates, leave types &amp; role matrix
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSub('audit')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Audit log</p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Every change, accounted for
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSub('backup')}
            className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Backup</p>
              <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                Google Drive &amp; offline snapshot
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
          </button>

          {onResetMockData && (
            <button
              type="button"
              onClick={() => {
                onResetMockData();
                setMockResetMsg('Loaded 7-day Bihar & West Bengal mock test dataset');
                setTimeout(() => setMockResetMsg(null), 2600);
              }}
              className="w-full min-h-[48px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
            >
              Load / Reset mock test data
            </button>
          )}
          {mockResetMsg && (
            <p className="text-[12px] font-semibold text-[#2E7D32] text-center">{mockResetMsg}</p>
          )}
        </div>
      </div>
    );
  }

  // --- SUB-VIEW: USERS AND ROLES ---
  if (activeSub === 'users' && user.role === 'ADMIN') {
    const managerChoices = newRole === 'MR' ? activeAsms : newRole === 'ASM' ? activeRms : [];
    return (
      <div className="space-y-4">
        <div className="figma-card p-4 space-y-1">
          <label htmlFor="usr-search" className="text-[12px] font-medium text-[#5F706F] block">
            Find a colleague
          </label>
          <input
            id="usr-search"
            type="search"
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              setUserPage(1);
            }}
            placeholder="Search by name or phone"
            className="w-full bg-transparent text-[15px] font-medium text-[#0D2626] dark:text-white focus:outline-none"
          />
        </div>

        <SegmentedPill
          value={roleFilter}
          onChange={(next) => {
            setRoleFilter(next);
            setUserPage(1);
          }}
          options={[
            { id: 'ALL', label: 'All' },
            { id: 'MR', label: 'MR' },
            { id: 'ASM', label: 'ASM' },
            { id: 'RM', label: 'RM' },
            { id: 'ADMIN', label: 'Admin' },
          ]}
        />

        {userCreatedMsg && (
          <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
            {userCreatedMsg}
          </div>
        )}

        {addUserOpen && (
          <form onSubmit={handleCreateUserSubmit} className="figma-card p-4 space-y-3">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">Create new user</p>
            <input
              type="text"
              aria-label="Full Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full Name"
              className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
              required
            />
            <input
              type="tel"
              aria-label="Phone Number"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="+919835099887"
              className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
              >
                <option value="MR">MR</option>
                <option value="ASM">ASM</option>
                <option value="RM">RM</option>
                <option value="ADMIN">Admin</option>
              </select>
              <select
                aria-label="Region"
                value={newRegion}
                onChange={(e) => {
                  const reg = e.target.value as 'Bihar' | 'West Bengal';
                  setNewRegion(reg);
                  setNewTeamId(reg === 'Bihar' ? 'team-br-1' : 'team-wb-1');
                  setNewHq(reg === 'Bihar' ? 'Patna' : 'Kolkata');
                }}
                className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
              >
                <option value="Bihar">Bihar</option>
                <option value="West Bengal">West Bengal</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                aria-label="Headquarters City"
                value={newHq}
                onChange={(e) => setNewHq(e.target.value)}
                placeholder="HQ City"
                className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[12px]"
              />
              {managerChoices.length > 0 && (
                <select
                  aria-label="Assigned Manager"
                  value={newManagerId}
                  onChange={(e) => setNewManagerId(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
                >
                  {managerChoices.map((mgr) => (
                    <option key={mgr.uid} value={mgr.uid}>
                      Mgr: {mgr.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                aria-label="Daily Doctor Target"
                value={docTarget}
                onChange={(e) => setDocTarget(Number(e.target.value))}
                className="min-h-[40px] rounded-xl border border-[#E5ECEA] px-3 text-[12px]"
              />
              <input
                type="number"
                aria-label="Daily Chemist Target"
                value={chemTarget}
                onChange={(e) => setChemTarget(Number(e.target.value))}
                className="min-h-[40px] rounded-xl border border-[#E5ECEA] px-3 text-[12px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAddUserOpen(false)}
                className="min-h-[44px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
              >
                Save user
              </button>
            </div>
          </form>
        )}

        <h2 className="text-[20px] font-bold text-[#0D2626] dark:text-white pt-1">
          People &amp; permissions
        </h2>

        <div className="space-y-3">
          {filteredUsers.length === 0 ? (
            <EmptyStateCard
              title="No matching team members"
              subtitle="Adjust your search or role filter, or add a new team profile below."
            />
          ) : (
            <>
              {filteredUsers.slice(0, userPage * USER_PAGE_SIZE).map((u) => {
                const expanded = expandedUid === u.uid;
                const mgrChoices = u.role === 'MR' ? activeAsms : u.role === 'ASM' ? activeRms : [];
                const statusText = u.blocked ? 'Blocked' : u.isActive ? 'Active' : 'Inactive';
                return (
                  <div key={u.uid} className="figma-card p-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => setExpandedUid(expanded ? null : u.uid)}
                      className="w-full flex items-center justify-between gap-3 text-left"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                          {u.name}
                        </p>
                        <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                          {u.role} · {u.hq} · {statusText}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
                    </button>

                    {expanded && u.uid !== user.uid && (
                      <div className="pt-2 border-t border-[#E5ECEA] dark:border-slate-800 space-y-2.5">
                        {mgrChoices.length > 0 && (
                          <select
                            aria-label={`Manager for ${u.name}`}
                            value={u.managerId ?? ''}
                            onChange={(e) => onUpdateUserManager(u, e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12px]"
                          >
                            <option value="">Unassigned Manager</option>
                            {mgrChoices.map((mgr) => (
                              <option key={mgr.uid} value={mgr.uid}>
                                Reports to: {mgr.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => onToggleUserBlocked(u)}
                            className="flex-1 min-h-[40px] rounded-full border border-[#E5ECEA] text-[12px] font-semibold"
                          >
                            {u.blocked ? 'Unblock' : 'Block'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleUserActive(u)}
                            className="flex-1 min-h-[40px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[12px] font-semibold"
                          >
                            {u.isActive ? 'Mark inactive' : 'Reactivate'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredUsers.length > userPage * USER_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setUserPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({filteredUsers.length - userPage * USER_PAGE_SIZE} remaining)
                </button>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setAddUserOpen((v) => !v)}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
        >
          Add user
        </button>
      </div>
    );
  }

  // --- SUB-VIEW: TERRITORY ASSIGNMENT & HANDOVER ---
  if (activeSub === 'territory' && user.role === 'ADMIN') {
    const selectedRep = users.find((u) => u.uid === terRepId) ?? activeMrs[0];
    const selectedAsm = users.find((u) => u.uid === terAsmId) ?? activeAsms[0];

    return (
      <div className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white pt-1">
          Connect people to places
        </h2>

        <div className="figma-card p-4 space-y-1">
          <p className="text-[12px] font-medium text-[#5F706F]">State</p>
          <select
            aria-label="Territory State"
            value={terRegion}
            onChange={(e) => setTerRegion(e.target.value as 'Bihar' | 'West Bengal')}
            className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
          >
            <option value="Bihar" className="bg-white dark:bg-slate-900">
              Bihar
            </option>
            <option value="West Bengal" className="bg-white dark:bg-slate-900">
              West Bengal
            </option>
          </select>
        </div>

        <div className="figma-card p-4 space-y-1">
          <p className="text-[12px] font-medium text-[#5F706F]">Assigned representative</p>
          <select
            aria-label="Territory Representative"
            value={selectedRep?.uid ?? ''}
            onChange={(e) => setTerRepId(e.target.value)}
            className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
          >
            {activeMrs.map((mr) => (
              <option key={mr.uid} value={mr.uid} className="bg-white dark:bg-slate-900">
                {mr.name} · {mr.hq}
              </option>
            ))}
          </select>
        </div>

        <div className="figma-card p-4 space-y-1">
          <p className="text-[12px] font-medium text-[#5F706F]">Supervising ASM</p>
          <select
            aria-label="Territory ASM"
            value={selectedAsm?.uid ?? ''}
            onChange={(e) => setTerAsmId(e.target.value)}
            className="w-full bg-transparent text-[15px] font-bold text-[#0D2626] dark:text-white focus:outline-none"
          >
            {activeAsms.map((asm) => (
              <option key={asm.uid} value={asm.uid} className="bg-white dark:bg-slate-900">
                {asm.name} · {asm.hq}
              </option>
            ))}
          </select>
        </div>

        {selectedRep && (
          <section className="figma-card p-5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
              TERRITORY COVERAGE
            </p>
            <p className="text-[20px] font-bold text-[#0D2626] dark:text-white">
              {selectedRep.hq}
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              {terRegion} · ASM: {selectedAsm?.name ?? 'Assigned'}
            </p>
          </section>
        )}

        {terSavedMsg && (
          <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
            {terSavedMsg}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (selectedRep && selectedAsm) {
              onUpdateUserManager(selectedRep, selectedAsm.uid);
              setTerSavedMsg(`Saved assignment for ${selectedRep.name}`);
              setTimeout(() => setTerSavedMsg(null), 2400);
            }
          }}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px]"
        >
          Save assignment
        </button>

        {/* Resigned MR Territory Handover */}
        {mrsAll.length >= 2 && (
          <div className="figma-card border-[1.5px] border-[#C85A17] p-4 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
              RESIGNED-MR HANDOVER &amp; ACCOUNT BLOCK
            </p>
            <select
              aria-label="Resigned MR"
              value={handoverFromUid}
              onChange={(e) => setHandoverFromUid(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] bg-white dark:bg-slate-900 px-3 text-[12px]"
            >
              {mrsAll.map((m) => (
                <option key={m.uid} value={m.uid}>
                  From: {m.name} ({m.hq})
                </option>
              ))}
            </select>
            <select
              aria-label="Successor MR"
              value={handoverToUid}
              onChange={(e) => setHandoverToUid(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] bg-white dark:bg-slate-900 px-3 text-[12px]"
            >
              {activeMrs.map((m) => (
                <option key={m.uid} value={m.uid}>
                  To: {m.name} ({m.hq})
                </option>
              ))}
            </select>
            {handoverMsg && (
              <p className="text-[12px] font-semibold text-[#0B5D5E]">{handoverMsg}</p>
            )}
            <button
              type="button"
              onClick={() => {
                if (handoverFromUid && handoverToUid && handoverFromUid !== handoverToUid) {
                  const count = onHandoverResignedMr(handoverFromUid, handoverToUid);
                  setHandoverMsg(`Transferred ${count} records & locked resigned account.`);
                }
              }}
              className="w-full min-h-[44px] rounded-full bg-[#E5A03B] text-[#0D2626] font-semibold text-[13px]"
            >
              Transfer territory &amp; lock
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- SUB-VIEW: EXCEL IMPORT ---
  if (activeSub === 'import' && user.role === 'ADMIN') {
    const previewLines = csvText
      .trim()
      .split('\n')
      .filter(Boolean);
    const rowCount = Math.max(0, previewLines.length - 1);

    return (
      <div className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white pt-1">
          Import your master data
        </h2>

        <SegmentedPill
          value={importKind}
          onChange={setImportKind}
          options={[
            { id: 'doctors', label: 'Doctors' },
            { id: 'products', label: 'Products' },
          ]}
        />

        <label className="block figma-card p-4 cursor-pointer space-y-1.5">
          <FileText className="w-6 h-6 text-[#0B5D5E] dark:text-teal-300" aria-hidden="true" />
          <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
            Choose Excel or CSV file
          </p>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
            {importFileName ? `Selected: ${importFileName}` : 'XLSX or CSV · Up to 10 MB'}
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv,.txt"
            aria-label="Upload Excel or CSV file"
            onChange={handleFileUpload}
            className="sr-only"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            setCsvText(SAMPLE_CSV);
            setImportFileName('doctors_patna_sample.csv');
          }}
          className="w-full min-h-[48px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[14px]"
        >
          Load sample Excel/CSV template
        </button>

        {rowCount > 0 && (
          <div className="figma-card border-[1.5px] border-[#C85A17] p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
              VALIDATION COMPLETE
            </p>
            <p className="text-[20px] font-bold text-[#0D2626] dark:text-white tabular-nums">
              {rowCount} rows ready to import
            </p>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              File: {importFileName || 'pasted_data.csv'}
            </p>
          </div>
        )}

        <div className="figma-card p-4 space-y-1">
          <label htmlFor="csv-raw" className="text-[11px] font-bold uppercase text-[#5F706F] block">
            CSV / spreadsheet data
          </label>
          <textarea
            id="csv-raw"
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="kind,name,specialty,area,region,teamId,assignedMrId,phone,notes"
            className="w-full bg-transparent text-[12px] font-mono focus:outline-none"
          />
        </div>

        {csvSummary && (
          <div className="figma-card border-[1.5px] border-[#2E7D32] p-4 text-[13px] space-y-1">
            <p className="font-bold text-[#2E7D32]">
              Imported {csvSummary.imported} records into Directory.
            </p>
            {csvSummary.errors.map((err, i) => (
              <p key={i} className="text-[12px] text-[#B71C1C]">
                {err}
              </p>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (!csvText.trim()) return;
            setCsvSummary(onImportCsv(csvText));
          }}
          className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] tabular-nums"
        >
          Review &amp; import {rowCount > 0 ? `${rowCount} rows` : 'records'}
        </button>
      </div>
    );
  }

  // --- SUB-VIEW: RULES & PERMISSIONS ---
  if (activeSub === 'rules' && user.role === 'ADMIN') {
    return (
      <div className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white pt-1">
          Rates, leave &amp; permissions
        </h2>

        <div className="figma-card p-4 space-y-3">
          <p className="text-[14px] font-bold text-[#0D2626] dark:text-white">
            Expense &amp; compliance rules
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="set-rate" className="text-[11px] text-[#5F706F] block">
                ₹/km
              </label>
              <input
                id="set-rate"
                type="number"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] px-2.5 text-[13px] font-bold"
              />
            </div>
            <div>
              <label htmlFor="set-food" className="text-[11px] text-[#5F706F] block">
                Food ₹
              </label>
              <input
                id="set-food"
                type="number"
                value={foodInput}
                onChange={(e) => setFoodInput(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] px-2.5 text-[13px] font-bold"
              />
            </div>
            <div>
              <label htmlFor="set-timeout" className="text-[11px] text-[#5F706F] block">
                Timeout (m)
              </label>
              <input
                id="set-timeout"
                type="number"
                value={timeoutInput}
                onChange={(e) => setTimeoutInput(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#E5ECEA] px-2.5 text-[13px] font-bold"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-[12px] text-[#0D2626] dark:text-slate-200">
            <input
              type="checkbox"
              checked={hardBlockInput}
              onChange={(e) => setHardBlockInput(e.target.checked)}
              className="rounded border-[#E5ECEA] text-[#0B5D5E]"
            />
            <span>Hard-block 12+ sample packs/drug/doctor/year</span>
          </label>

          {settingsSavedMsg && (
            <p className="text-[12px] font-semibold text-[#2E7D32]">{settingsSavedMsg}</p>
          )}

          <button
            type="button"
            onClick={() => {
              onUpdateSettings(
                {
                  perKmRate: Math.max(0, Number(rateInput) || 0),
                  dailyFoodAllowance: Math.max(0, Number(foodInput) || 0),
                  sessionTimeoutMinutes: Math.max(5, Number(timeoutInput) || 15),
                  enforceSampleHardBlock: hardBlockInput,
                },
                `Updated rules (₹${Math.max(0, Number(rateInput) || 0)}/km)`
              );
              setSettingsSavedMsg('Saved company rules');
              setTimeout(() => setSettingsSavedMsg(null), 2200);
            }}
            className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
          >
            Save company rules
          </button>
        </div>

        <div className="figma-card p-4 space-y-2.5 overflow-x-auto">
          <p className="text-[14px] font-bold text-[#0D2626] dark:text-white">
            Editable role permissions
          </p>
          <table className="w-full text-[12px] text-left">
            <thead>
              <tr className="text-[#5F706F] border-b border-[#E5ECEA]">
                <th className="py-1.5 pr-2">Capability</th>
                <th className="py-1.5 px-2 text-center">MR</th>
                <th className="py-1.5 px-2 text-center">ASM</th>
                <th className="py-1.5 px-2 text-center">RM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECEA]">
              {PERMISSION_LABELS.map((item) => (
                <tr key={item.key}>
                  <td className="py-2 pr-2 font-medium">{item.label}</td>
                  {(['MR', 'ASM', 'RM'] as const).map((r) => (
                    <td key={r} className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${r} ${item.label}`}
                        checked={(settings.rolePermissions[r] ?? []).includes(item.key)}
                        onChange={() => toggleRolePermission(r, item.key)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="figma-card p-4 space-y-2.5">
          <p className="text-[14px] font-bold text-[#0D2626] dark:text-white">Leave types</p>
          {leaveTypes.map((lt) => (
            <div key={lt.id} className="flex items-center justify-between text-[13px]">
              <span>
                {lt.name} ({lt.code}) · {lt.annualQuota}d/yr
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpsertLeaveType({
                    id: lt.id,
                    name: lt.name,
                    code: lt.code,
                    annualQuota: lt.annualQuota + 1,
                  })
                }
                className="px-3 py-1 rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[11px] font-semibold"
              >
                +1d
              </button>
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!leaveName.trim() || !leaveCode.trim()) return;
              onUpsertLeaveType({
                name: leaveName.trim(),
                code: leaveCode.trim().toUpperCase().slice(0, 5),
                annualQuota: Math.max(1, Number(leaveQuota) || 5),
              });
              setLeaveName('');
              setLeaveCode('');
            }}
            className="grid grid-cols-3 gap-2 pt-1"
          >
            <input
              type="text"
              aria-label="Leave type name"
              value={leaveName}
              onChange={(e) => setLeaveName(e.target.value)}
              placeholder="Name"
              className="min-h-[38px] rounded-xl border border-[#E5ECEA] px-2.5 text-[12px]"
              required
            />
            <input
              type="text"
              aria-label="Leave code"
              value={leaveCode}
              onChange={(e) => setLeaveCode(e.target.value)}
              placeholder="Code"
              className="min-h-[38px] rounded-xl border border-[#E5ECEA] px-2.5 text-[12px]"
              required
            />
            <button
              type="submit"
              className="min-h-[38px] rounded-full bg-[#0B5D5E] text-white text-[12px] font-semibold"
            >
              Add type
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- SUB-VIEW: AUDIT LOG ---
  if (activeSub === 'audit') {
    if (user.role === 'MR') {
      return (
        <EmptyStateCard
          title="Manager access required"
          subtitle="Audit history is visible to Area Sales Managers, Regional Managers, and Administrators."
          actionLabel="Back to profile"
          onAction={() => setSub('menu')}
        />
      );
    }
    return (
      <div className="space-y-4">
        <div className="figma-card p-4 space-y-1">
          <label htmlFor="audit-search" className="text-[12px] font-medium text-[#5F706F] block">
            Search audit history
          </label>
          <input
            id="audit-search"
            type="search"
            value={auditSearch}
            onChange={(e) => {
              setAuditSearch(e.target.value);
              setAuditPage(1);
            }}
            placeholder="Search user, action or record"
            className="w-full bg-transparent text-[15px] font-medium text-[#0D2626] dark:text-white focus:outline-none"
          />
        </div>

        <div className="w-full min-h-[44px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center">
          <span className="text-[13px] font-semibold text-[#0B5D5E] dark:text-teal-300 tabular-nums">
            All activity · {filteredAudit.length} records
          </span>
        </div>

        <h2 className="text-[20px] font-bold text-[#0D2626] dark:text-white">
          Every change, accounted for
        </h2>

        {visibleAuditSlice.length === 0 ? (
          <EmptyStateCard
            title="No matching audit entries"
            subtitle="Clear your search filter or check back after team activity."
          />
        ) : (
          <div className="space-y-3">
            {visibleAuditSlice.map((log) => {
              const dt = new Date(log.createdAt);
              const dateStr = dt
                .toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                .toUpperCase();
              const timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              return (
                <article key={log.id} className="figma-card p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300 tabular-nums">
                    {dateStr} · {timeStr}
                  </p>
                  <p className="text-[17px] font-bold text-[#0D2626] dark:text-white">
                    {log.action.replace('_', ' ')} · {log.entityType.replace('_', ' ')}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
                    {log.actorName} · {log.actorRole}
                  </p>
                  <p className="text-[13px] text-[#5F706F] dark:text-slate-400">{log.summary}</p>
                </article>
              );
            })}
          </div>
        )}

        {filteredAudit.length > visibleAuditSlice.length && (
          <button
            type="button"
            onClick={() => setAuditPage((p) => p + 1)}
            className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
          >
            Load more ({filteredAudit.length - visibleAuditSlice.length} remaining)
          </button>
        )}
      </div>
    );
  }

  // --- DEFAULT VIEW: PROFILE & SETTINGS ---
  return (
    <div className="space-y-4">
      {/* Top User Identity Pill */}
      <div className="w-full min-h-[46px] rounded-full bg-white dark:bg-[#111A1C] border border-[#E5ECEA] dark:border-slate-800 px-5 flex items-center justify-center gap-2">
        <User className="w-4 h-4 text-[#0B5D5E] dark:text-teal-300 shrink-0" aria-hidden="true" />
        <span className="text-[13px] font-bold text-[#0D2626] dark:text-white truncate">
          {user.name} · {roleLabelMap[user.role]}
        </span>
      </div>

      {/* Employee Card */}
      <section className="figma-card p-5 space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
          EMPLOYEE {user.uid.toUpperCase()}
        </p>
        <p className="text-[22px] font-bold text-[#0D2626] dark:text-white">{user.hq}</p>
        <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
          {myManager ? `Reporting to ${myManager.name} · ${myManager.role}` : `${user.region} region`}
        </p>
        <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">{user.phone}</p>
      </section>

      {/* Language Row */}
      <button
        type="button"
        onClick={() => setSub('language')}
        className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
      >
        <div className="space-y-0.5">
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Language</p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
            English · Hindi · Bengali
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
      </button>

      {/* Push Notifications Switch */}
      <div className="figma-card p-4 flex items-center justify-between gap-3">
        <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Push notifications</p>
        <button
          type="button"
          role="switch"
          aria-checked={fcmEnabled}
          aria-label="Push notifications"
          onClick={onEnableFcm}
          className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
            fcmEnabled ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
              fcmEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Sync on Mobile / Offline Simulation Switch */}
      <div className="figma-card p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
            Sync on mobile data
          </p>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
            {simulatedOffline ? 'Offline mode active' : 'Auto-sync enabled'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!simulatedOffline}
          aria-label="Sync on mobile data"
          onClick={onToggleOfflineSimulation}
          className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
            !simulatedOffline ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
              !simulatedOffline ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Dark Mode Switch */}
      <div className="figma-card p-4 flex items-center justify-between gap-3">
        <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Dark mode</p>
        <button
          type="button"
          role="switch"
          aria-checked={darkMode}
          aria-label="Dark mode"
          onClick={onToggleDarkMode}
          className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
            darkMode ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
              darkMode ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Offline & Sync Row */}
      <button
        type="button"
        onClick={() => setSub('offline_sync')}
        className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
      >
        <div className="space-y-0.5">
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Offline &amp; sync</p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
            {pendingSyncCount > 0 ? `${pendingSyncCount} items waiting to sync` : 'All up to date'}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
      </button>

      {/* Notice Board Row */}
      {onOpenNoticeBoard && (
        <button
          type="button"
          onClick={onOpenNoticeBoard}
          className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Notice board</p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              Company updates &amp; policy circulars
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
        </button>
      )}

      {/* Help & Privacy Row */}
      <button
        type="button"
        onClick={() => setSub('help_privacy')}
        className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
      >
        <div className="space-y-0.5">
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Help &amp; privacy</p>
          <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
            Consent · Terms · App version 1.0.0
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
      </button>

      {/* Audit Log for Managers & Admin */}
      {user.role !== 'MR' && (
        <button
          type="button"
          onClick={() => setSub('audit')}
          className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">Audit log</p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              Team change history &amp; approvals
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
        </button>
      )}

      {/* Admin Workspace Shortcuts */}
      {user.role === 'ADMIN' && (
        <button
          type="button"
          onClick={() => setSub('admin_dashboard')}
          className="w-full figma-card border-[1.5px] border-[#0B5D5E] p-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
              ADMIN WORKSPACE
            </p>
            <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
              Admin dashboard &amp; tools
            </p>
            <p className="text-[13px] text-[#5F706F] dark:text-slate-400">
              Users, territories, Excel import &amp; Drive backup
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] shrink-0" />
        </button>
      )}

      {/* Sign Out Pill */}
      <button
        type="button"
        onClick={onSignOut}
        className="w-full min-h-[50px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 text-[#0B5D5E] dark:text-teal-300 font-semibold text-[15px]"
      >
        Sign out
      </button>
    </div>
  );
}
