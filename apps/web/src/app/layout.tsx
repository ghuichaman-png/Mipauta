import { Archivo, Big_Shoulders } from 'next/font/google';
import type { ReactNode } from 'react';
import { DuotoneDefs } from '@/components/ui';
import './globals.css';

// Google unificó "Big Shoulders Display" en la familia variable "Big Shoulders": el eje opsz (10–72) da el
// estilo Display a tamaños grandes y el peso 700–900 sale del eje wght.
const bigShoulders = Big_Shoulders({
  subsets: ['latin'],
  axes: ['opsz'],
  adjustFontFallback: false,
  variable: '--font-big-shoulders',
  display: 'swap',
});
const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '800'],
  variable: '--font-archivo',
  display: 'swap',
});

export const metadata = { title: 'MiPauta' };

/** Aplica el tema guardado antes de pintar (evita el parpadeo); claro por defecto. */
const THEME_SCRIPT = `try{var t=localStorage.getItem('mipauta-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" data-theme="light" suppressHydrationWarning className={`${bigShoulders.variable} ${archivo.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=block"
        />
      </head>
      <body className="min-h-screen bg-background font-body text-on-background antialiased">
        <DuotoneDefs />
        {children}
      </body>
    </html>
  );
}
