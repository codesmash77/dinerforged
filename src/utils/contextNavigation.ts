// Geometry helpers keep the floating shortcut out of the movable kitchen timer.
type Rect = {left:number;right:number;top:number;bottom:number};
export type NavigationSide = 'left' | 'right' | 'hidden';
export function intersects(a:Rect,b:Rect,gap=8):boolean {
 return a.left < b.right+gap && a.right>b.left-gap && a.top<b.bottom+gap && a.bottom>b.top-gap;
}
export function chooseNavigationSide(left:Rect,right:Rect,obstacles:readonly Rect[],preferred:'left'|'right'='left'):NavigationSide {
 const free=(rect:Rect)=>!obstacles.some(o=>intersects(rect,o));
 if(preferred==='left'){if(free(left))return 'left';if(free(right))return 'right';}
 else {if(free(right))return 'right';if(free(left))return 'left';}
 return 'hidden';
}
