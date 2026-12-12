import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardDriveDownload,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createStaffAccount,
  downloadAuthenticatedFile,
  fetchAuthenticatedText,
  restoreBackupPayload,
} from '../lib/api.ts';
import { HOTEL_NAME, PREFERRED_DRIVE_EMAIL } from '../lib/branding.ts';
import {
  connectGoogleDrive,
  deleteDriveBackupFile,
  disconnectGoogleDrive,
  downloadDriveBackupJson,
  getCurrentGoogleUser,
  getGoogleDriveAccessToken,
  initGoogleDriveAuth,
  listDriveBackups,
  uploadFileToDrive,
  type DriveBackupFile,
} from '../lib/googleDrive.ts';
import { formatDateTime } from '../lib/reportUtils.ts';
import type { AuthUser, Product, WeeklyReport } from '../types.ts';

interface BackupSecurityViewProps {
  currentUser: AuthUser;
  users: Array<AuthUser & { createdAt: string }>;
  products: Product[];
  reports: WeeklyReport[];
  onRefresh: () => Promise<void>;
}

function formatFileSize(bytesStr?: string): string {
  const bytes = Number(bytesStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupSecurityView({
  currentUser,
  users,
  products,
  reports,
  onRefresh,
}: BackupSecurityViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Google Drive Backup State
  const [driveUser, setDriveUser] = useState<User | null>(() => getCurrentGoogleUser());
  const [driveToken, setDriveToken] = useState<string | null>(() =>
    getGoogleDriveAccessToken(),
  );
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveLoadingList, setDriveLoadingList] = useState(false);
  const [driveUploading, setDriveUploading] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [confirmRestoreDrive, setConfirmRestoreDrive] = useState<DriveBackupFile | null>(
    null,
  );
  const [confirmDeleteDrive, setConfirmDeleteDrive] = useState<DriveBackupFile | null>(
    null,
  );
  const [driveActionBusy, setDriveActionBusy] = useState(false);

  // Staff Account State
  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'storekeeper' | 'admin'>('storekeeper');
  const [addingStaff, setAddingStaff] = useState(false);

  const latestReport = reports[0] ?? null;

  const refreshDriveFiles = async (tokenToUse: string) => {
    setDriveLoadingList(true);
    try {
      const files = await listDriveBackups(tokenToUse);
      setDriveFiles(files);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to list Google Drive backups.',
      );
      if (!getGoogleDriveAccessToken()) {
        setDriveToken(null);
      }
    } finally {
      setDriveLoadingList(false);
    }
  };

  useEffect(() => {
    const unsubscribe = initGoogleDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveToken(token);
        void refreshDriveFiles(token);
      },
      () => {
        setDriveToken(null);
        setDriveFiles([]);
      },
    );
    return unsubscribe;
  }, []);

  const handleConnectDrive = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setDriveConnecting(true);
    try {
      const { user, accessToken } = await connectGoogleDrive();
      setDriveUser(user);
      setDriveToken(accessToken);
      setStatusMessage(`Connected Google Drive (${user.email || PREFERRED_DRIVE_EMAIL}).`);
      await refreshDriveFiles(accessToken);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not sign in to Google Drive.',
      );
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleDisconnectDrive = async () => {
    await disconnectGoogleDrive();
    setDriveUser(null);
    setDriveToken(null);
    setDriveFiles([]);
    setStatusMessage('Disconnected Google Drive.');
  };

  const handleBackupToDrive = async () => {
    if (!driveToken) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDriveUploading(true);
    try {
      const jsonText = await fetchAuthenticatedText('/api/backup');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
      const uploaded = await uploadFileToDrive({
        accessToken: driveToken,
        filename: `alharithia-housekeeping-backup-${stamp}.json`,
        mimeType: 'application/json',
        content: jsonText,
      });
      setStatusMessage(`Saved "${uploaded.name}" to your Google Drive backup folder.`);
      await refreshDriveFiles(driveToken);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload backup to Google Drive.',
      );
    } finally {
      setDriveUploading(false);
    }
  };

  const handleSaveCsvToDrive = async () => {
    if (!driveToken) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDriveUploading(true);
    try {
      const csvText = await fetchAuthenticatedText('/api/export/inventory.csv');
      const stamp = new Date().toISOString().slice(0, 10);
      const uploaded = await uploadFileToDrive({
        accessToken: driveToken,
        filename: `alharithia-master-inventory-${stamp}.csv`,
        mimeType: 'text/csv',
        content: csvText,
      });
      setStatusMessage(`Saved "${uploaded.name}" to Google Drive.`);
      await refreshDriveFiles(driveToken);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload CSV to Google Drive.',
      );
    } finally {
      setDriveUploading(false);
    }
  };

  const handleConfirmRestoreFromDrive = async () => {
    if (!driveToken || !confirmRestoreDrive) return;
    setDriveActionBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const payload = await downloadDriveBackupJson(driveToken, confirmRestoreDrive.id);
      const res = await restoreBackupPayload(payload);
      await onRefresh();
      setStatusMessage(
        `Restored "${confirmRestoreDrive.name}" from Google Drive: ${res.productCount} products synced and ${res.reportCount} weekly records verified.`,
      );
      setConfirmRestoreDrive(null);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to restore backup from Google Drive.',
      );
    } finally {
      setDriveActionBusy(false);
    }
  };

  const handleConfirmDeleteFromDrive = async () => {
    if (!driveToken || !confirmDeleteDrive) return;
    setDriveActionBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteDriveBackupFile(driveToken, confirmDeleteDrive.id);
      setStatusMessage(`Deleted "${confirmDeleteDrive.name}" from Google Drive.`);
      setConfirmDeleteDrive(null);
      await refreshDriveFiles(driveToken);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to delete file from Google Drive.',
      );
    } finally {
      setDriveActionBusy(false);
    }
  };

  const handleExportMasterCsv = async () => {
    setErrorMessage(null);
    try {
      await downloadAuthenticatedFile(
        '/api/export/inventory.csv',
        `alharithia-master-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      setStatusMessage('Master inventory CSV exported for Excel.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleExportLatestReportCsv = async () => {
    if (!latestReport) return;
    setErrorMessage(null);
    try {
      await downloadAuthenticatedFile(
        `/api/export/reports/${encodeURIComponent(latestReport.id)}.csv`,
        `alharithia-week-${latestReport.weekNumber}.csv`,
      );
      setStatusMessage(`Week #${latestReport.weekNumber} report CSV exported.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDownloadBackup = async () => {
    setErrorMessage(null);
    try {
      await downloadAuthenticatedFile(
        '/api/backup',
        `alharithia-housekeeping-backup-${new Date().toISOString().slice(0, 10)}.json`,
      );
      setStatusMessage('Full system backup downloaded.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Backup download failed.');
    }
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await restoreBackupPayload(parsed);
      await onRefresh();
      setStatusMessage(
        `Backup restored: ${res.productCount} products synced and ${res.reportCount} weekly records verified.`,
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not restore backup file.',
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setAddingStaff(true);
    try {
      const res = await createStaffAccount({
        displayName: staffName,
        username: staffUsername,
        password: staffPassword,
        role: staffRole,
      });
      setStaffName('');
      setStaffUsername('');
      setStaffPassword('');
      await onRefresh();
      setStatusMessage(`Added staff account for ${res.user.displayName}.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create staff login.');
    } finally {
      setAddingStaff(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          {HOTEL_NAME} · Google Drive Cloud Backups · Excel Exports
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1F3A]">
          Export, Backup & Security
        </h1>
      </div>

      {statusMessage && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-900">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800">
          {errorMessage}
        </div>
      )}

      {/* Google Drive Cloud Backup Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <Cloud className="w-5 h-5 text-[#0B1F3A] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Google Drive Cloud Backup
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Back up all {products.length} items and {reports.length} weekly history
                reports directly to Google Drive ({PREFERRED_DRIVE_EMAIL}).
              </p>
            </div>
          </div>

          {driveToken && driveUser ? (
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <span className="text-xs font-medium text-slate-700">
                {driveUser.email || PREFERRED_DRIVE_EMAIL}
              </span>
              <button
                type="button"
                onClick={handleDisconnectDrive}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConnectDrive}
              disabled={driveConnecting}
              className="gsi-material-button self-start sm:self-auto"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {driveConnecting ? 'Connecting...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          )}
        </div>

        {driveToken ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={driveUploading}
                onClick={handleBackupToDrive}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {driveUploading ? 'Uploading...' : 'Back Up Full Store to Google Drive'}
                </span>
              </button>

              <button
                type="button"
                disabled={driveUploading}
                onClick={handleSaveCsvToDrive}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Save Inventory CSV to Drive</span>
              </button>

              <button
                type="button"
                disabled={driveLoadingList}
                onClick={() => refreshDriveFiles(driveToken)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#0B1F3A] border border-slate-200 rounded-lg cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${driveLoadingList ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Saved Backups in Google Drive</span>
                <span className="font-mono tabular-nums">{driveFiles.length} files</span>
              </div>

              {driveLoadingList ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Loading Drive backups...
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No backups saved in your hotel Drive folder yet. Click “Back Up Full
                  Store to Google Drive” above to save your first cloud snapshot.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {driveFiles.map((file) => {
                    const isJson = file.name.toLowerCase().endsWith('.json');
                    return (
                      <div
                        key={file.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {file.name}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatDateTime(file.createdTime)} · {formatFileSize(file.size)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open</span>
                            </a>
                          )}

                          {isJson && (
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreDrive(file)}
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDrive(file)}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            Click <strong>Sign in with Google</strong> above to connect your Google Drive
            account ({PREFERRED_DRIVE_EMAIL}) and save or restore backups directly in the
            cloud.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CSV / Excel Export Card */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#0B1F3A]" />
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              CSV / Excel Spreadsheets
            </h2>
          </div>
          <p className="text-sm text-slate-600">
            Export UTF-8 Excel-compatible spreadsheets with all {products.length} master
            items, current quantities, minimum thresholds, and stock statuses.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleExportMasterCsv}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Master Inventory CSV</span>
            </button>

            {latestReport && (
              <button
                type="button"
                onClick={handleExportLatestReportCsv}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Latest Week #{latestReport.weekNumber} CSV</span>
              </button>
            )}
          </div>
        </section>

        {/* Local JSON Backup & Restore */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <HardDriveDownload className="w-5 h-5 text-[#0B1F3A]" />
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Local Device Backup & Restore
            </h2>
          </div>
          <p className="text-sm text-slate-600">
            Download a JSON snapshot to your phone or computer, or restore from a saved
            backup file. Historical reports are safely merged and never deleted.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Backup File</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{busy ? 'Restoring...' : 'Restore from File'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Staff Accounts & Access Control */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#0B1F3A]" />
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Storekeeper Access Accounts
              </h2>
              <p className="text-xs text-slate-500">
                Signed in as {currentUser.displayName} ({currentUser.role})
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {users.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                Authenticated via shared store access passcode.
              </p>
            ) : (
              users.map((u) => (
                <div key={u.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{u.displayName}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      @{u.username} · {u.role}
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {formatDateTime(u.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>

          {currentUser.role === 'admin' && (
            <form onSubmit={handleAddStaff} className="lg:col-span-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserPlus className="w-4 h-4 text-[#0B1F3A]" />
                <span>Add Staff Login</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Full Name"
                  className="min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
                <input
                  type="text"
                  required
                  value={staffUsername}
                  onChange={(e) => setStaffUsername(e.target.value)}
                  placeholder="Username"
                  className="min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  minLength={4}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Password (min 4 chars)"
                  className="min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
                <select
                  value={staffRole}
                  onChange={(e) =>
                    setStaffRole(e.target.value === 'admin' ? 'admin' : 'storekeeper')
                  }
                  className="min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                >
                  <option value="storekeeper">Storekeeper</option>
                  <option value="admin">Admin / Executive Housekeeper</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={addingStaff}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {addingStaff ? 'Creating...' : 'Create Staff Account'}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Confirmation Dialog: Restore Backup from Google Drive */}
      {confirmRestoreDrive && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                Restore Backup from Google Drive?
              </h2>
              <button
                type="button"
                onClick={() => setConfirmRestoreDrive(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Restore inventory data from <strong>{confirmRestoreDrive.name}</strong>? This
              will update your active product catalog to match the backup while preserving
              all historical weekly reports.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRestoreDrive(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={driveActionBusy}
                onClick={handleConfirmRestoreFromDrive}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13315C] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {driveActionBusy ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Delete File from Google Drive */}
      {confirmDeleteDrive && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                Delete File from Google Drive?
              </h2>
              <button
                type="button"
                onClick={() => setConfirmDeleteDrive(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Are you sure you want to permanently delete{' '}
              <strong>{confirmDeleteDrive.name}</strong> from your Google Drive backup
              folder? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteDrive(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={driveActionBusy}
                onClick={handleConfirmDeleteFromDrive}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {driveActionBusy ? 'Deleting...' : 'Delete from Drive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
