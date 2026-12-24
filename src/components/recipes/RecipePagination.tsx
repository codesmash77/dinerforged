import React from 'react';
type Props={page:number,count:number,total:number,start:number,end:number,onPage:(page:number)=>void,label?:string};
export function RecipePagination({page,count,total,start,end,onPage,label='Recipe pages'}:Props){
 if(count<=1)return null;
 return <nav aria-label={label} className="df-recipe-pagination">
  <button type="button" disabled={page===0} onClick={()=>onPage(page-1)} aria-label="Previous recipe page">Previous</button>
  <span role="status">Page {page+1} of {count} · {start}–{end} of {total}</span>
  <button type="button" disabled={page===count-1} onClick={()=>onPage(page+1)} aria-label="Next recipe page">Next</button>
 </nav>;
}
