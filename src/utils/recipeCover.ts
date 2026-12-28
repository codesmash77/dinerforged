import type { SyntheticEvent } from 'react';

const offlineCover = '/recipe-cover-fallback.svg';

export function recipeCover(image?: string) {
  const value=image?.trim()||'';
  if(value.length<=3_000_000&&/^data:image\/(jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value))return value;
  if(/^\/reference-covers\/[a-zA-Z0-9_-]+\.svg$/.test(value)||value===offlineCover)return value;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)return offlineCover;
    if(url.hostname==='images.unsplash.com'&&/^\/photo-[a-z0-9-]+$/i.test(url.pathname)){
      // Remove untrusted query parameters from imported legacy cover URLs.
      return url.origin+url.pathname+'?auto=format&fit=crop&w=800&q=80';
    }
    if(['www.themealdb.com','themealdb.com'].includes(url.hostname)&&/^\/images\/media\/meals\/[A-Za-z0-9_-]+\.jpg$/i.test(url.pathname))return url.origin+url.pathname;
  }catch{/* Local fallback; original cover reference remains in the model/backup. */}
  return offlineCover;
}

// Only original built-in recipe/URL pairs receive our offline illustrations.
const seedIllustrations: Record<string, string> = {
  'recipe-1': 'https://images.unsplash.com/photo-1604382355076-af4b0eb60143?auto=format&fit=crop&w=800&q=80',
  'recipe-2': 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
  'recipe-3': 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?auto=format&fit=crop&w=800&q=80',
  'recipe-4': 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
  'recipe-5': 'https://images.unsplash.com/photo-1534939561126-855b8675edd7?auto=format&fit=crop&w=800&q=80',
  'recipe-6': 'https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?auto=format&fit=crop&w=800&q=80',
  'recipe-7': 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
};
const illustrationPaths = new Set(Object.keys(seedIllustrations).map(id=>'/seed-illustrations/'+id+'.svg'));
export function recipeOfflineCover(id: string, image?: string, custom = false) {
  return !custom && Object.prototype.hasOwnProperty.call(seedIllustrations,id) && recipeCover(image)===seedIllustrations[id] ? '/seed-illustrations/'+id+'.svg' : offlineCover;
}

export function fallbackRecipeCover(event: SyntheticEvent<HTMLImageElement>) {
  const img = event.currentTarget;
  const candidate=img.dataset.offlineCover;
  if(candidate && illustrationPaths.has(candidate) && img.getAttribute('src')!==candidate && img.getAttribute('src')!==offlineCover){
    img.src=candidate;
    img.dataset.fallbackRendered='true';
  }else if(img.getAttribute('src')!==offlineCover){
    img.src=offlineCover;
    delete img.dataset.fallbackRendered;
  }
}
