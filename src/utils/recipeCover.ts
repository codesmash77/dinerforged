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

export function fallbackRecipeCover(event: SyntheticEvent<HTMLImageElement>) {
  const img = event.currentTarget;
  if (img.getAttribute('src') !== offlineCover) img.src = offlineCover;
}
