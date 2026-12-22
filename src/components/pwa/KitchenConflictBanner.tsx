import { useSyncExternalStore } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { kitchenConflict, kitchenBackupRequested, markKitchenBackup, subscribeKitchenConflict } from '../../utils/kitchenWriteGuard';
export function downloadKitchenBackup(){
  const snapshot=JSON.stringify({state:useAppStore.getState(),version:5},null,2);
  const blob=new Blob([snapshot],{type:'application/json'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='dinerforged-kitchen-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);markKitchenBackup();
}
export function KitchenConflictBanner(){
  const message=useSyncExternalStore(subscribeKitchenConflict,kitchenConflict,kitchenConflict);
  const backed=useSyncExternalStore(subscribeKitchenConflict,kitchenBackupRequested,kitchenBackupRequested);
  return message?<aside role="alert" className="mx-auto max-w-7xl px-4 py-3 text-sm bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-50"><strong>Kitchen storage protected.</strong> {message} <button type="button" className="underline ml-2" onClick={downloadKitchenBackup}>Download this tab’s kitchen backup</button>{backed?' · Backup download requested.':''}</aside>:null;
}
