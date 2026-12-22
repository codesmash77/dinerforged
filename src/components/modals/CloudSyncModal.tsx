import React, { useState, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { Cloud, Upload, Download, CheckCircle2, AlertCircle, X, ShieldCheck } from 'lucide-react';
import { initGoogleTokenClient, loadGoogleIdentity, uploadBackupToDrive, downloadBackupFromDrive } from '../../services/googleDriveSync';
import { LegalModal } from './LegalModal';
import { useAppStore } from '../../store/useAppStore';
import { makeCloudSnapshot, replaceCloudWorkspace } from '../../utils/cloudBackup';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, [isOpen]);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [tokenClient, setTokenClient] = useState<any>(null);
  const [activeLegalModal, setActiveLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const [identityState, setIdentityState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [identityAttempt, setIdentityAttempt] = useState(0);
  const [driveOpen, setDriveOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || !driveOpen || accessToken || !clientId) return;
    let active = true;
    setTokenClient(null);
    setIdentityState('loading');
    void loadGoogleIdentity().then(() => {
      if (!active) return;
      const client = initGoogleTokenClient(clientId, token => {
        if (!active) return;
        setAccessToken(token);
        setStatusMessage({ text: 'Connected to Google Drive successfully!', type: 'success' });
      });
      setTokenClient(client);
      setIdentityState('ready');
    }).catch(() => {
      if (active) setIdentityState('failed');
    });
    return () => { active = false; };
  }, [isOpen, driveOpen, accessToken, clientId, identityAttempt]);

  if (!isOpen) return null;

  const dismiss = () => {
    setActiveLegalModal(null);
    setIsLoading(false);
    setDriveOpen(false);
    setStatusMessage(null);
    dialogRef.current?.close();
    onClose();
  };

  const handleAuthenticate = () => {
    if (tokenClient) {
      try { tokenClient.requestAccessToken(); }
      catch { setStatusMessage({ text: 'Could not open Google Drive. Check your browser settings and try again.', type: 'error' }); }
    } else {
      setStatusMessage({ text: 'Google API script still loading. Please try again in a moment.', type: 'error' });
    }
  };

  const handleBackup = async () => {
    const openDialog = dialogRef.current;
    if (!accessToken || !openDialog?.open) return;
    const active = () => openDialog.open && dialogRef.current === openDialog;
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const snapshot = makeCloudSnapshot(useAppStore.getState());
      await uploadBackupToDrive(snapshot, accessToken);
      if (active()) setStatusMessage({ text: 'Your current workspace was backed up to Google Drive.', type: 'success' });
    } catch {
      if (active()) setStatusMessage({ text: 'Backup failed. Check your workspace and Drive connection, then try again.', type: 'error' });
    } finally {
      if (active()) setIsLoading(false);
    }
  };

  const handleRestore = async () => {
    const openDialog = dialogRef.current;
    if (!accessToken || !openDialog?.open) return;
    const active = () => openDialog.open && dialogRef.current === openDialog;
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const backup = await downloadBackupFromDrive(accessToken);
      if (!active()) return;
      if (backup === null) {
        setStatusMessage({ text: 'No DinerForged backup was found in your Google Drive.', type: 'error' });
        return;
      }
      await restoreInput(backup, active);
    } catch (error) {
      if (active()) setStatusMessage({
        text: error instanceof Error && /^(This file|The backup contains|Local storage)/.test(error.message)
          ? error.message : 'Restore failed. Check your Drive connection and local storage, then try again.',
        type: 'error',
      });
    } finally {
      if (active()) setIsLoading(false);
    }
  };

  const restoreInput = async (input: unknown, active: () => boolean) => {
      const applied = await replaceCloudWorkspace(
        input,
        workspace => active() && window.confirm(
          `Replace this browser’s current recipes, bookmarks, meal plan, grocery checks, techniques and utensils with this backup (${workspace.customRecipes.length} custom recipes)? Your current appearance setting will stay the same. Older backups without manual groceries leave those groceries as-is. This cannot be undone.`
        ),
        async workspace => {
          if (!active()) return;
          const options = useAppStore.persist.getOptions();
          if (!options.storage || !options.name) throw new Error('Local storage is unavailable. No workspace data was changed.');
          const previous = await options.storage.getItem(options.name);
          if (!active()) throw new Error('Restore canceled.');
          const next = { ...useAppStore.getState(), ...workspace };
          // Save one complete record before hydration. An atomic storage write
          // failure (such as quota) leaves the previous record and store intact.
          await options.storage.setItem(options.name, { state: options.partialize?.(next) ?? next, version: options.version });
          try {
            await useAppStore.persist.rehydrate();
            if (!useAppStore.persist.hasHydrated()) throw new Error('Could not reload local data.');
          } catch (error) {
            if (previous) await options.storage.setItem(options.name, previous);
            else await options.storage.removeItem(options.name);
            throw error;
          }
        },
      );
      if (active()) setStatusMessage({
        text: applied ? 'Workspace restored. Your current appearance setting was kept.' : 'Restore canceled. No local data was changed.',
        type: applied ? 'success' : 'info',
      });
  };

  const downloadFile = () => {
    try {
      const snapshot = makeCloudSnapshot(useAppStore.getState());
      const blob = new Blob([JSON.stringify(snapshot)], { type: 'application/json;charset=utf-8' });
      if (blob.size > 5_000_000) throw new Error('This backup exceeds the 5 MB file limit.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dinerforged-workspace-' + snapshot.savedAt.slice(0, 10) + '.json';
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage({ text: 'Backup file prepared for download. Keep it somewhere safe.', type: 'success' });
    } catch (error) {
      setStatusMessage({ text: error instanceof Error ? error.message : 'Could not prepare a local backup.', type: 'error' });
    }
  };

  const restoreFile = async (file: File) => {
    const dialog = dialogRef.current;
    if (isLoading || !dialog?.open) return;
    const active = () => dialog.open && dialogRef.current === dialog;
    setStatusMessage(null);
    setIsLoading(true);
    try {
      if (file.size < 1 || file.size > 5_000_000) throw new Error('Choose a DinerForged backup file no larger than 5 MB.');
      let input: unknown;
      try { input = JSON.parse(await file.text()); }
      catch { throw new Error('Could not read this JSON backup. No local data was changed.'); }
      if (active()) await restoreInput(input, active);
    } catch (error) {
      if (active()) setStatusMessage({
        text: error instanceof Error ? error.message : 'Could not restore this backup.',
        type: 'error',
      });
    } finally {
      if (active()) setIsLoading(false);
    }
  };

  return (
    <>
      <dialog
        ref={dialogRef}
        className="df-legal-dialog"
        aria-labelledby={titleId}
        onCancel={(event) => { event.preventDefault(); dismiss(); }}
        onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      >
        <div className="df-legal-sheet">

          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2.5 text-culinary-600 dark:text-culinary-400 font-bold text-base">
              <Cloud className="h-6 w-6" />
              <h2 id={titleId}>Workspace backup</h2>
            </div>
            <button ref={closeRef} type="button" aria-label="Close workspace backup" onClick={dismiss} className="rounded-lg p-1.5 transition-colors">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content Body */}
          <div className="mt-5 space-y-4">
            <section aria-labelledby={titleId + '-file'} className="space-y-2 rounded-lg border border-slate-300 dark:border-slate-700 p-3">
              <h3 id={titleId + '-file'} className="text-sm font-semibold">Backup file on this device</h3>
              <p className="text-xs">Save recipes, favourites, the weekly plan, manual groceries, grocery checks, techniques and utensils as a JSON file. Restore it on another device without signing in. The file is not encrypted; keep it private. Appearance and active timers are not included.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={isLoading} onClick={downloadFile} className="inline-flex gap-2 items-center rounded-lg border border-slate-400 px-3 py-2.5 text-xs font-semibold"><Download className="h-4 w-4" aria-hidden="true" />Download backup</button>
                <button type="button" disabled={isLoading} onClick={() => fileInput.current?.click()} className="inline-flex gap-2 items-center rounded-lg border border-slate-400 px-3 py-2.5 text-xs font-semibold"><Upload className="h-4 w-4" aria-hidden="true" />Restore backup file</button>
                <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void restoreFile(file);
                }} />
              </div>
            </section>

            {statusMessage && (
              <div role={statusMessage.type === 'error' ? 'alert' : 'status'} className={`flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${
                statusMessage.type === 'success' ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30' :
                statusMessage.type === 'error' ? 'bg-red-500/10 text-red-800 dark:text-red-300 border border-red-500/30' :
                'bg-sky-500/10 text-sky-800 dark:text-sky-300 border border-sky-500/30'
              }`}>
                {statusMessage.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <section aria-label="Optional Google Drive backup" className="space-y-2">
            {!clientId ? (
              <p role="status" className="text-sm">Google Drive backup is not configured for this deployment. Your workspace remains in this browser.</p>
            ) : !driveOpen ? (
              <button type="button" onClick={() => setDriveOpen(true)} className="rounded-lg border border-slate-400 px-3 py-2.5 text-xs font-semibold">Load optional Google Drive controls</button>
            ) : !accessToken ? (
              <button
                type="button"
                disabled={identityState === 'loading'}
                onClick={identityState === 'failed' ? () => setIdentityAttempt(value => value + 1) : handleAuthenticate}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-culinary-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-culinary-400 transition-colors shadow-lg"
              >
                <Cloud className="h-4 w-4" />
                <span>{identityState === 'loading' ? 'Loading Google Drive…' : identityState === 'failed' ? 'Retry Google Drive connection' : 'Connect Google Drive'}</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleBackup}
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2 rounded-xl bg-culinary-500 px-4 py-3 text-xs font-bold text-slate-950 hover:bg-culinary-400 transition-colors disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>{isLoading ? 'Syncing...' : 'Backup Now'}</span>
                </button>

                <button
                  onClick={handleRestore}
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-xs font-bold text-white hover:bg-slate-700 transition-colors border border-slate-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>{isLoading ? 'Restoring...' : 'Restore Data'}</span>
                </button>
              </div>
            )}

            {driveOpen && clientId && <p className="flex items-center gap-2 text-xs"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />Drive access is restricted to the <code>drive.file</code> scope. Your browser backup remains separate.</p>}
            </section>

            {/* Legal Links Footer for Google Cloud OAuth Consent Screen requirements */}
            <div className="pt-2 border-t border-slate-800 flex items-center justify-center gap-3 text-[11px] text-slate-400">
              <button onClick={() => setActiveLegalModal('privacy')} className="hover:text-culinary-400 underline transition-colors">
                Privacy Policy
              </button>
              <span>•</span>
              <button onClick={() => setActiveLegalModal('terms')} className="hover:text-culinary-400 underline transition-colors">
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      </dialog>

      {/* Render Legal Modals if requested */}
      {activeLegalModal && (
        <LegalModal type={activeLegalModal} onClose={() => setActiveLegalModal(null)} />
      )}
    </>
  );
};
