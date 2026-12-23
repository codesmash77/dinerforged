import type { KeyboardEvent } from 'react';

/** Native modal dialogs make the background inert. Also cycle keyboard focus
 * at the dialog's first/last controls so Tab never exits into browser chrome. */
export function wrapDialogTab(event:KeyboardEvent<HTMLDialogElement>) {
  if(event.key!=='Tab'||!event.currentTarget.open)return;
  const dialog=event.currentTarget;
  const controls=[...dialog.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')]
    .filter(control=>control.tabIndex>=0&&control.getClientRects().length>0&&!control.closest('[inert]'));
  const first=controls[0],last=controls.at(-1),active=document.activeElement;
  if(!first||!last)return;
  if(event.shiftKey&&(active===first||!dialog.contains(active))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(active===last||!dialog.contains(active))){event.preventDefault();first.focus();}
}
