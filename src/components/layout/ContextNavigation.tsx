import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { chooseCompactNavigationSide, type NavigationSide } from '../../utils/contextNavigation';
import './context-navigation.css';

const primary:Record<string,string>={'/':'Recipes','/planner':'Planner','/shopping':'Shopping','/explore':'Explore'};
const secondary=new Set(['/favorites','/techniques','/ai-chef','/help','/legal']);

// Primary tabs already have a persistent dock/header. Back is for secondary sections;
// recipe/cooking dialogs retain their own actual Close/Back and are never covered.
export function ContextNavigation(){
 const {pathname}=useLocation();
 const navigate=useNavigate();
 const lastPrimary=useRef('/');
 const backRequested=useRef(false);
 const controls=useRef<HTMLElement>(null);
 const leftProbe=useRef<HTMLSpanElement>(null),rightProbe=useRef<HTMLSpanElement>(null);
 const [scrolled,setScrolled]=useState(false);
 const [side,setSide]=useState<NavigationSide>('left');
 const back=secondary.has(pathname);
 useLayoutEffect(()=>{
  if(primary[pathname])lastPrimary.current=pathname;
  if(backRequested.current){
   backRequested.current=false;
   window.scrollTo({top:0,left:0,behavior:'auto'});
   document.querySelector<HTMLElement>('main.df-route-main')?.focus({preventScroll:true});
  }
 },[pathname]);
 useEffect(()=>{
  let frame=0;
  const check=()=>{frame=0;setScrolled(window.scrollY>220);};
  const onScroll=()=>{if(!frame)frame=requestAnimationFrame(check)};
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  check();
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',onScroll);window.removeEventListener('resize',onScroll)};
 },[pathname]);
 useLayoutEffect(()=>{
  if(!scrolled)return;
  const n=controls.current,l=leftProbe.current,r=rightProbe.current;
  if(!n||!l||!r)return;
  const timer=document.querySelector<HTMLElement>('.df-timer-widget');
  let frame=0;
  const measure=()=>{
   frame=0;
   const nav=n.getBoundingClientRect(),left=l.getBoundingClientRect(),right=r.getBoundingClientRect();
   const candidate=(x:number)=>({left:x,right:x+nav.width,top:nav.top,bottom:nav.bottom});
   const rightCandidate=candidate(right.right-nav.width),cluster=candidate(right.right-nav.width-54);
   setSide(chooseCompactNavigationSide(candidate(left.left),rightCandidate,cluster,timer?.getBoundingClientRect(),window.matchMedia('(max-width:767px)').matches));
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  resize?.observe(n);if(timer)resize?.observe(timer);
  const mutations=timer?new MutationObserver(schedule):null;
  mutations?.observe(timer!,{attributes:true,attributeFilter:['style','class'],childList:true});
  window.addEventListener('resize',schedule,{passive:true});window.visualViewport?.addEventListener('resize',schedule);
  measure();
  return()=>{cancelAnimationFrame(frame);resize?.disconnect();mutations?.disconnect();window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule)};
 },[scrolled,back]);
 if(!scrolled)return null;
 const goTop=()=>{
  document.querySelector<HTMLElement>('main.df-route-main')?.focus({preventScroll:true});
  window.scrollTo({top:0,left:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 };
 const goBack=()=>{
  backRequested.current=true;
  navigate(lastPrimary.current);
 };
 return <>
  <span ref={leftProbe} className="df-context-probe df-context-probe-left" aria-hidden="true"/>
  <span ref={rightProbe} className="df-context-probe df-context-probe-right" aria-hidden="true"/>
  <nav className="df-context-navigation" ref={controls} data-side={side} aria-label="Page position">
    {back&&<button type="button" className="df-context-action" onClick={goBack} aria-label={'Back to '+primary[lastPrimary.current]}><ArrowLeft size={18} strokeWidth={1.7} aria-hidden="true"/><span>Back</span></button>}
    <button type="button" className="df-context-action" onClick={goTop} aria-label="Back to top"><ArrowUp size={18} strokeWidth={1.8} aria-hidden="true"/><span>Top</span></button>
  </nav>
 </>;
}
