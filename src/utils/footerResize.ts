export type FooterViewport={width:number;height:number;containerWidth:number};
export function sameFooterViewport(a:FooterViewport,b:FooterViewport){return a.width===b.width&&a.height===b.height&&a.containerWidth===b.containerWidth;}
export function atScrollableEnd(scrollTop:number,scrollHeight:number,viewportHeight:number){
 const max=scrollHeight-viewportHeight;
 return Number.isFinite(scrollTop)&&Number.isFinite(max)&&max>6&&max-scrollTop<=6;
}
