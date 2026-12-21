import React, { useState, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { Cloud, Upload, Download, CheckCircle2, AlertCircle, X, ShieldCheck } from 'lucide-react';
import { initGoogleTokenClient, loadGoogleIdentity, uploadBackupToDrive, downloadBackupFromDrive } from '../../services/googleDriveSync';
import { LegalModal } from './LegalModal';
import { useAppStore } from '../../store/useAppStore';
import { makeCloudSnapshot, replaceCloudWorkspace } from '../../utils/cloudBackup';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Legacy caller prop; restores now apply to the running store without a reload. */
  onRestoreState?: (state: unknown) => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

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

  useEffect(() => {
    if (!isOpen || accessToken || !clientId) return;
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
  }, [isOpen, accessToken, clientId, identityAttempt]);

  if (!isOpen) return null;

  const dismiss = () => {
    setActiveLegalModal(null);
    setIsLoading(false);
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
      const applied = await replaceCloudWorkspace(
        backup,
        workspace => active() && window.confirm(
          `Replace this browser’s current recipes, bookmarks, meal plan, grocery checks, techniques and utensils with this backup (${workspace.customRecipes.length} custom recipes)? Your current appearance setting will stay the same. This cannot be undone.`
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
            <div className="flex items-center gap-2.5 text-culinary-400 font-bold text-base">
              <Cloud className="h-6 w-6" />
              <h2 id={titleId}>Google Drive Cloud Sync</h2>
            </div>
            <button ref={closeRef} type="button" aria-label="Close cloud backup" onClick={dismiss} className="rounded-lg p-1.5 transition-colors">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content Body */}
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed">
              Protect your custom recipes, meal plans, and bookmarks across devices. Data is stored privately in a dedicated backup file inside <strong >your own Google Drive</strong>.
            </p>

            <div className="flex items-center gap-2 rounded-xl bg-slate-800/60 p-3 border border-slate-700/50 text-xs">
              <ShieldCheck className="h-5 w-5 text-culinary-400 shrink-0" />
              <span>Uses restricted <code className="text-culinary-400 font-mono">drive.file</code> scope—Dinerforged may access files it creates or that you explicitly authorize it to use.</span>
            </div>

            {statusMessage && (
              <div role={statusMessage.type === 'error' ? 'alert' : 'status'} className={`flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${
                statusMessage.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                statusMessage.type === 'error' ? 'bg-red-500/10 text-red-400 border border-red-500/30' :
                'bg-sky-500/10 text-sky-400 border border-sky-500/30'
              }`}>
                {statusMessage.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                <span>{statusMessage.text}</span>
              </div>
            )}

            {!clientId ? (
              <p role="status" className="text-sm">Google Drive backup is not configured for this deployment. Your workspace remains in this browser.</p>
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