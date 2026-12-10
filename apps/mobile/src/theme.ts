// Tokens MiPauta, sistema "Entrenamiento" (paleta Señal + Big Shoulders Display / Archivo).
// La app sigue el modo claro/oscuro del teléfono.
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

export type Palette = {
  /** Fondo de pantalla y cabeceras. */
  bg: string;
  /** Tarjetas, campos y franjas pendientes. */
  surface: string;
  surface2: string;
  line: string;
  text: string;
  /** Texto secundario (AA sobre bg y surface). */
  textSoft: string;
  /** Señal: lo que toca hacer ahora. Lleva texto en `onSignal` (tinta), nunca blanco. */
  signal: string;
  onSignal: string;
  signalSoft: string;
  ink: string;
  ink2: string;
  ink3: string;
  /** Sobre fondo oscuro (ink) y sobre señal oscura. */
  onInk: string;
  onInkSoft: string;
  /** Hecho: relleno y texto verde legible sobre bg. */
  go: string;
  goText: string;
  goSoft: string;
  onGoSoft: string;
  hot: string;
  /** Rojo para texto sobre bg (AA). */
  hotText: string;
  hotSoft: string;
  onHotSoft: string;
  warn: string;
  warnSoft: string;
  onWarnSoft: string;
  /** Botón/chip "oscuro" (tinta en claro, blanco en oscuro). */
  strong: string;
  onStrong: string;
};

const base = {
  signal: '#FF5B1F',
  onSignal: '#131B34',
  ink: '#131B34',
  ink2: '#1E2A4E',
  ink3: '#34426E',
  onInk: '#FFFFFF',
  onInkSoft: '#B4BDD4',
  go: '#1FC07A',
  hot: '#E3262F',
  warn: '#F2B21B',
} as const;

export const palettes: Record<'light' | 'dark', Palette> = {
  light: {
    ...base,
    bg: '#FFFFFF',
    surface: '#F3F5F9',
    surface2: '#E6EAF2',
    line: '#D6DCE7',
    text: '#131B34',
    textSoft: '#5B6581',
    signalSoft: '#FFE3D6',
    goText: '#0A7F4C',
    goSoft: '#D3F5E4',
    onGoSoft: '#0B5A3A',
    hotText: '#C8131D',
    hotSoft: '#FDE0E1',
    onHotSoft: '#8E0F16',
    warnSoft: '#FFF1C9',
    onWarnSoft: '#6B4C00',
    strong: '#131B34',
    onStrong: '#FFFFFF',
  },
  dark: {
    ...base,
    bg: '#131B34',
    surface: '#1E2A4E',
    surface2: '#34426E',
    line: '#34426E',
    text: '#FFFFFF',
    textSoft: '#B4BDD4',
    signalSoft: '#4A2A2A',
    goText: '#1FC07A',
    goSoft: '#12453A',
    onGoSoft: '#BFF3D9',
    hotText: '#FF7B82',
    hotSoft: '#4A2230',
    onHotSoft: '#FFC9CC',
    warnSoft: '#4A3F1E',
    onWarnSoft: '#FFE4A0',
    strong: '#FFFFFF',
    onStrong: '#131B34',
  },
};

export function useTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return useMemo(() => ({ scheme, isDark: scheme === 'dark', c: palettes[scheme] }), [scheme]);
}

export const fonts = {
  display: 'BigShouldersDisplay_900Black',
  body: 'Archivo_400Regular',
  bodyMedium: 'Archivo_500Medium',
  bodySemi: 'Archivo_600SemiBold',
  bodyBold: 'Archivo_800ExtraBold',
} as const;

export const radius = { sm: 6, md: 12, lg: 14, xl: 18, xxl: 20, full: 9999 } as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, section: 48, pageMargin: 20 } as const;

/** Alto mínimo de toda área táctil. */
export const TOUCH = 52;

/** Display: Big Shoulders 900, números tabulares. El interlineado va un poco sobre el cuerpo para no recortar. */
function display(size: number) {
  return { fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 0.98) } as const;
}

export const type = {
  displayHuge: display(124),
  displayXl: display(78),
  displayLg: display(56),
  displayMd: display(44),
  displaySm: display(32),
  displayXs: display(26),
  bodyLg: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25 },
  bodyMd: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  titleMd: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22 },
  labelLg: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22 },
  labelMd: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  labelSm: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18 },
} as const;

export type TypeVariant = keyof typeof type;

export function isDisplay(v: TypeVariant): boolean {
  return v.startsWith('display');
}
