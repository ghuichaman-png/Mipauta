'use client';

import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'mipauta-theme';

const OPTIONS: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];

/** Alterna Claro/Oscuro sobre <html data-theme> y lo guarda en el navegador. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Sin almacenamiento (modo privado): el cambio vale solo para esta visita.
    }
  }

  return (
    <div role="group" aria-label="Modo de color" className="flex rounded-full bg-nav-chip p-0.5">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={theme === o.value}
          onClick={() => choose(o.value)}
          className={`min-h-10 rounded-full px-3.5 text-label-md transition-colors duration-[120ms] ${
            theme === o.value ? 'bg-on-nav-strong text-nav' : 'text-on-nav hover:text-on-nav-strong'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
