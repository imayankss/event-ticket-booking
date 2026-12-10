import { useEffect, useState } from 'react';

const prefersDark = () =>
  localStorage.getItem('theme') === 'dark' ||
  (!localStorage.getItem('theme') && matchMedia('(prefers-color-scheme: dark)').matches);

// Apply the saved theme before React renders, so there's no flash on logged-out pages too.
document.documentElement.classList.toggle('dark', prefersDark());

/** Light/dark mode, remembered in localStorage and defaulting to the OS setting. */
export function useTheme() {
  const [dark, setDark] = useState(prefersDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  return { dark, toggle: () => setDark(!dark) };
}
