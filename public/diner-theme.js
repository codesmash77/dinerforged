try {
  const storage = JSON.parse(localStorage.getItem('dinerforged-v2-storage') || '{}');
  if (storage?.state?.darkMode === true) document.documentElement.classList.add('dark');
} catch {
  // A blocked or outdated store should not block startup.
}
