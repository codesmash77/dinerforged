// Geometry helpers keep the floating shortcut out of the movable kitchen timer.
type Rect = {left:number;right:number;top:number;bottom:number};
export type NavigationSide = 'left' | 'right' | 'cluster-right' | 'hidden';
export function intersects(a:Rect,b:Rect,gap=8):boolean {
 return a.left < b.right+gap && a.right>b.left-gap && a.top<b.bottom+gap && a.bottom>b.top-gap;
}
export function chooseNavigationSide(left:Rect,right:Rect,obstacles:readonly Rect[],preferred:'left'|'right'='left'):NavigationSide {
 const free=(rect:Rect)=>!obstacles.some(o=>intersects(rect,o));
 if(preferred==='left'){if(free(left))return 'left';if(free(right))return 'right';}
 else {if(free(right))return 'right';if(free(left))return 'left';}
 return 'hidden';
}

// A collapsed timer in its default bottom-right corner and a mobile page shortcut
// share one compact lane. Dragged/expanded timers retain the original safe fallback.
export function chooseCompactNavigationSide(left:Rect,right:Rect,cluster:Rect,timer:Rect|undefined,mobile:boolean):NavigationSide {
 const near=!!timer&&Math.abs(timer.right-right.right)<=3&&Math.abs(timer.bottom-right.bottom)<=3&&timer.right-timer.left<=48&&timer.bottom-timer.top<=48;
 if(mobile&&near&&cluster.left>=left.left&&!intersects(cluster,timer!))return 'cluster-right';
 return chooseNavigationSide(left,right,timer?[timer]:[]);
}
