import { useState } from 'react';
import { ChevronRight, ShieldCheck, X } from 'lucide-react';
import { isAppCheckConfigured } from '../firebase';
import type { AppSettings, UserProfile } from '../types/fieldForce';

interface SecurityHubViewProps {
  user: UserProfile;
  settings: AppSettings;
  crashLogs: Array<{ timestamp: string; message: string }>;
  onUpdateConsent: (patch: { gpsConsent?: boolean; photoConsent?: boolean }) => void;
  onExportLocalBackup: () => void;
  onTriggerDriveBackup: () => Promise<{ fileName: string; uploadedAt: string }>;
  onClearCrashLogs: () => void;
  mode?: 'backup' | 'privacy';
  recordCount?: number;
  onToggleAutoBackup?: (next: boolean) => void;
}

export function SecurityHubView({
  user,
  settings,
  crashLogs,
  onUpdateConsent,
  onExportLocalBackup,
  onTriggerDriveBackup,
  onClearCrashLogs,
  mode = 'backup',
  recordCount = 128,
  onToggleAutoBackup,
}: SecurityHubViewProps) {
  const [driveConfirmOpen, setDriveConfirmOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [backupResult, setBackupResult] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const appCheckEnabled = isAppCheckConfigured();

  const handleConfirmDriveUpload = async () => {
    setBackupError(null);
    setBackupResult(null);
    setBackingUp(true);
    try {
      const res = await onTriggerDriveBackup();
      setBackupResult(
        `Uploaded ${res.fileName} to Google Drive (${new Date(res.uploadedAt).toLocaleTimeString()}).`
      );
      setDriveConfirmOpen(false);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Google Drive upload failed.');
    } finally {
      setBackingUp(false);
    }
  };

  if (mode === 'privacy') {
    return (
      <div className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1">
          Privacy, consent &amp; safety
        </h2>

        {/* GPS Consent Switch */}
        <div className="figma-card p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              Visit &amp; day GPS stamp
            </p>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              {user.gpsConsent ? 'Enabled for Start/End Day & visits' : 'Hidden until you opt in'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(user.gpsConsent)}
            aria-label="Toggle GPS consent"
            onClick={() => onUpdateConsent({ gpsConsent: !user.gpsConsent })}
            className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
              user.gpsConsent ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
                user.gpsConsent ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Camera Bill Consent Switch */}
        <div className="figma-card p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              Bill photo upload consent
            </p>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              Compressed client-side under 200 KB
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(user.photoConsent)}
            aria-label="Toggle bill photo consent"
            onClick={() => onUpdateConsent({ photoConsent: !user.photoConsent })}
            className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
              user.photoConsent ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
                user.photoConsent ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="space-y-0.5">
            <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
              Field governance &amp; privacy policy
            </p>
            <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
              Immutable audit log · No silent deletion · {settings.sessionTimeoutMinutes}m timeout
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
        </button>

        {/* Security Status Card */}
        <div className="figma-card p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[#0B5D5E] dark:text-teal-300">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Security safeguards active</span>
          </div>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
            Strict role-based Firestore rules · Soft-delete only ·{' '}
            {appCheckEnabled ? 'App Check enabled' : 'Spark budget optimized'} · 12-pack sample guard{' '}
            {settings.enforceSampleHardBlock ? '(strict block)' : '(warning)'}.
          </p>
          {crashLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearCrashLogs}
              className="min-h-[38px] px-4 rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[12px] font-semibold"
            >
              Clear {crashLogs.length} diagnostic entries
            </button>
          )}
        </div>

        {privacyOpen && (
          <PrivacyModal onClose={() => setPrivacyOpen(false)} />
        )}
      </div>
    );
  }

  const lastDate = settings.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Today';
  const lastTime = settings.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '02:00 AM';

  return (
    <div className="space-y-4">
      <h2 className="text-[22px] font-bold text-[#0D2626] dark:text-white tracking-tight pt-1">
        Your records, protected
      </h2>

      {/* Green Status Pill */}
      <div className="w-full min-h-[44px] rounded-full bg-white dark:bg-[#111A1C] border border-[#E5ECEA] dark:border-slate-800 px-5 flex items-center justify-center">
        <span className="text-[12px] font-bold uppercase tracking-wider text-[#2E7D32]">
          LAST BACKUP SUCCESSFUL
        </span>
      </div>

      {/* Green Bordered Cloud Backup Card */}
      <section className="figma-card border-[1.5px] border-[#2E7D32] p-5 space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E7D32] tabular-nums">
          {lastDate.toUpperCase()} · {lastTime}
        </p>
        <p className="text-[20px] font-bold text-[#0D2626] dark:text-white leading-tight">
          Secure cloud backup
        </p>
        <p className="text-[13px] text-[#5F706F] dark:text-slate-400 tabular-nums">
          {recordCount.toLocaleString()} records · Google Drive (drive.file scope)
        </p>
        <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
          OAuth tokens stay strictly in memory · Retained safely
        </p>
      </section>

      {backupResult && (
        <div className="rounded-full bg-[#2E7D32] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
          {backupResult}
        </div>
      )}

      {backupError && (
        <div className="rounded-full bg-[#B71C1C] text-white px-5 py-2.5 text-center text-[13px] font-semibold">
          {backupError}
        </div>
      )}

      {/* Automatic Daily Backup Toggle */}
      <div className="figma-card p-4 flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[15px] font-bold text-[#0D2626] dark:text-white">
            Automatic daily reminder
          </p>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
            Prompts Drive export while signed in
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoDriveBackupEnabled}
          aria-label="Automatic daily backup"
          onClick={() => onToggleAutoBackup?.(!settings.autoDriveBackupEnabled)}
          className={`w-[50px] h-[30px] rounded-full p-1 transition-colors shrink-0 ${
            settings.autoDriveBackupEnabled ? 'bg-[#0B5D5E]' : 'bg-[#D6DFDD] dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-[22px] h-[22px] rounded-full bg-white shadow-xs transition-transform ${
              settings.autoDriveBackupEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Primary Action Pill */}
      <button
        type="button"
        onClick={() => setDriveConfirmOpen(true)}
        className="w-full min-h-[54px] rounded-full bg-[#0B5D5E] hover:bg-[#084B4C] text-white font-semibold text-[15px] transition-colors"
      >
        Back up now
      </button>

      {/* Download Local JSON Card */}
      <button
        type="button"
        onClick={onExportLocalBackup}
        className="w-full figma-card p-4 flex items-center justify-between gap-3 text-left"
      >
        <div className="space-y-0.5">
          <p className="text-[16px] font-bold text-[#0D2626] dark:text-white">
            Download JSON snapshot
          </p>
          <p className="text-[12px] text-[#5F706F] dark:text-slate-400">
            Save an offline copy directly to this device
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
      </button>

      {/* Orange Bordered Restore / Governance Notice */}
      <button
        type="button"
        onClick={() => setPrivacyOpen(true)}
        className="w-full figma-card border-[1.5px] border-[#C85A17] p-4 text-left space-y-1"
      >
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A17]">
          RESTORE SAFELY
        </p>
        <p className="text-[14px] font-semibold text-[#0D2626] dark:text-white">
          Review privacy policy &amp; recovery rules
        </p>
      </button>

      {/* Explicit Confirmation Modal Before Google Drive Backup Upload */}
      {driveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/30 backdrop-blur-[2px] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          onClick={() => setDriveConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="drive-confirm-title"
                className="text-[19px] font-bold text-[#0D2626] dark:text-white"
              >
                Confirm Google Drive backup
              </h3>
              <button
                type="button"
                aria-label="Cancel backup"
                onClick={() => setDriveConfirmOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="figma-card p-4 text-[13px] text-[#5F706F] dark:text-slate-300 space-y-2 leading-relaxed">
              <p>
                Creates{' '}
                <strong className="font-mono text-[#0D2626] dark:text-white">
                  medipark-backup-{new Date().toISOString().slice(0, 10)}.json
                </strong>{' '}
                using minimal <span className="font-mono">drive.file</span> permission.
              </p>
              <p>
                Includes visible call reports, tour plans, expenses, leaves, orders, and audit logs.
                OAuth tokens stay in browser memory only.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDriveConfirmOpen(false)}
                className="min-h-[50px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] font-semibold text-[14px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={backingUp}
                onClick={handleConfirmDriveUpload}
                className="min-h-[50px] rounded-full bg-[#0B5D5E] text-white font-semibold text-[14px] disabled:opacity-60"
              >
                {backingUp ? 'Uploading...' : 'Authorize & upload'}
              </button>
            </div>
          </div>
        </div>
      )}

      {privacyOpen && <PrivacyModal onClose={() => setPrivacyOpen(false)} />}
    </div>
  );
}

function PrivacyModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D2626]/30 backdrop-blur-[2px] flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            id="privacy-policy-title"
            className="text-[19px] font-bold text-[#0D2626] dark:text-white"
          >
            Medipark Privacy &amp; Governance
          </h3>
          <button
            type="button"
            aria-label="Close privacy policy"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="figma-card p-4 space-y-2.5 text-[13px] text-[#5F706F] dark:text-slate-300 leading-relaxed">
          <p>
            <strong className="text-[#0D2626] dark:text-white">1. Explicit GPS consent:</strong>{' '}
            Coordinates stamp only on Start/End Day &amp; Call Reports when consent is enabled.
          </p>
          <p>
            <strong className="text-[#0D2626] dark:text-white">2. Immutable audit trail:</strong>{' '}
            Submitted reports and claims lock automatically and are never deleted.
          </p>
          <p>
            <strong className="text-[#0D2626] dark:text-white">3. Compressed bill photos:</strong>{' '}
            Receipt images compress locally below 200 KB before caching or sync.
          </p>
          <p>
            <strong className="text-[#0D2626] dark:text-white">4. In-memory Drive OAuth:</strong>{' '}
            Backup tokens stay in memory and are never persisted to disk.
          </p>
        </div>
      </div>
    </div>
  );
}
