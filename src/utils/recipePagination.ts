/** Bound expensive recipe-card mounting without truncating the actual filtered
 * collection. Page navigation does not change search, bookmarks or the store. */
export const RECIPE_PAGE_SIZE=36;
export const isRecipePageIndex=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=100000;
export function recipePage<T>(items:readonly T[],requested:unknown){
 const total=items.length,count=Math.max(1,Math.ceil(total/RECIPE_PAGE_SIZE));
 const page=Math.min(count-1,isRecipePageIndex(requested)?requested:0);
 const offset=page*RECIPE_PAGE_SIZE;
 return {items:items.slice(offset,offset+RECIPE_PAGE_SIZE),page,count,total,start:total?offset+1:0,end:Math.min(total,offset+RECIPE_PAGE_SIZE)};
}
