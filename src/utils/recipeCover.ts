import type { SyntheticEvent } from 'react';

const offlineCover = '/recipe-cover-fallback.svg';

export function recipeCover(image?: string) {
  return image?.trim() || offlineCover;
}

export function fallbackRecipeCover(event: SyntheticEvent<HTMLImageElement>) {
  const img = event.currentTarget;
  if (img.getAttribute('src') !== offlineCover) img.src = offlineCover;
}
