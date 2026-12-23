import { useEffect, useRef } from 'react';

/** Run decorative CSS motion only where it can be seen, without rerendering
 * recipe data, timers, or navigation on intersection or visibility changes. */
export function useDecorativeVisibility<T extends HTMLElement>() {
  const ref=useRef<T>(null);
  useEffect(() => {
    const node=ref.current;
    if(!node)return;
    let visible=true;
    const update=()=>{node.dataset.motionVisible=String(visible&&!document.hidden);};
    const observer=typeof IntersectionObserver==='function'
      ?new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();})
      :undefined;
    observer?.observe(node);
    document.addEventListener('visibilitychange',update);
    update();
    return()=>{observer?.disconnect();document.removeEventListener('visibilitychange',update);};
  },[]);
  return ref;
}
