/// <reference types="vite/client" />

export function registerServiceWorker() {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    // Never force-reload over an unsaved recipe or a running timer.
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      console.warn('DinerForged could not enable offline cache.');
    });
  }
}
