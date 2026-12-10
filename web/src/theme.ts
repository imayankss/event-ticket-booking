import { useEffect, useState } from 'react';

/** Dark is the default look; light is kept only if the user switched to it. */
const prefersDark = () => localStorage.getItem('theme') !== 'light';

// Apply the saved theme before React renders, so there's no flash on logged-out pages too.
document.documentElement.classList.toggle('dark', prefersDark());

/** Light/dark mode, remembered in localStorage and defaulting to dark. */
export function useTheme() {
  const [dark, setDark] = useState(prefersDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  return { dark, toggle: () => setDark(!dark) };
}
