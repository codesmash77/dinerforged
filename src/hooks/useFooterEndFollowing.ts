import { useEffect, type RefObject } from 'react';
import {atScrollableEnd,sameFooterViewport} from '../utils/footerResize';

// Keep the true document end in view only when the reader was already there
// before a pane/window resize. Other scroll positions and active modals retain
// native behavior; intentional wheel/keyboard gestures win over the resize.
export function useFooterEndFollowing(footer:RefObject<HTMLElement>,route:string){
 useEffect(()=>{
  const root=document.documentElement;
  const metrics=()=>({width:window.innerWidth,height:window.innerHeight,containerWidth:Math.round(footer.current?.getBoundingClientRect().width||0)});
  const ended=()=>atScrollableEnd(window.scrollY,root.scrollHeight,root.clientHeight);
  let previous=metrics(),pinned=ended(),following=false,frame=0,settle=0;
  const cancel=()=>{cancelAnimationFrame(frame);cancelAnimationFrame(settle);frame=settle=0;following=false;};
  const blocked=()=>!!document.querySelector('dialog[open],[data-diner-context-modal],[data-diner-install-prompt],[data-diner-update-blocker]');
  const manual=()=>{cancel();pinned=false;};
  const onScroll=()=>{if(!following&&sameFooterViewport(previous,metrics()))pinned=ended();};
  const resize=()=>{
   const next=metrics();if(sameFooterViewport(previous,next))return;previous=next;
   if(!pinned||blocked()){cancel();pinned=ended();return;}
   cancel();following=true;
   frame=requestAnimationFrame(()=>{
    frame=0;if(blocked()){following=false;pinned=ended();return;}
    window.scrollTo({top:root.scrollHeight,behavior:'auto'});
    settle=requestAnimationFrame(()=>{settle=0;following=false;pinned=ended();});
   });
  };
  const key=(event:KeyboardEvent)=>{if(!event.defaultPrevented&&['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)&&!((event.target as Element|null)?.closest?.('input,textarea,select,[contenteditable=true]')))manual();};
  const action=(event:PointerEvent)=>{if((event.target as Element|null)?.closest?.('.df-context-navigation'))manual();};
  window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',resize,{passive:true});
  // Native layout follows a resizing host even if the outer viewport is unchanged.
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;if(footer.current)observer?.observe(footer.current);
  window.addEventListener('wheel',manual,{passive:true});window.addEventListener('touchmove',manual,{passive:true});window.addEventListener('keydown',key);window.addEventListener('pointerdown',action,{passive:true});
  return()=>{cancel();observer?.disconnect();window.removeEventListener('scroll',onScroll);window.removeEventListener('resize',resize);window.removeEventListener('wheel',manual);window.removeEventListener('touchmove',manual);window.removeEventListener('keydown',key);window.removeEventListener('pointerdown',action);};
 },[footer,route]);
}
