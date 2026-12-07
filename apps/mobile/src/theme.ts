// Tokens KinePulso (modo claro) del sistema de diseño: kinepulso_design_system.md
export const colors = {
  primary: '#0037B0',
  onPrimary: '#FFFFFF',
  primaryContainer: '#1D4ED8',
  onPrimaryContainer: '#FFFFFF',
  secondary: '#904D00',
  secondaryContainer: '#FFEDE3',
  onSecondaryContainer: '#4D2600',
  accent: '#D97707',
  success: '#157F56',
  onSuccess: '#FFFFFF',
  successContainer: '#D3F7E7',
  onSuccessContainer: '#06402A',
  warning: '#904D00',
  warningContainer: '#FFEDE3',
  onWarningContainer: '#4D2600',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  background: '#FAF8FF',
  surface: '#FAF8FF',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F3F2FE',
  surfaceContainer: '#EDEDF9',
  surfaceHigh: '#E8E7F3',
  surfaceHighest: '#E2E1ED',
  onSurface: '#1A1B23',
  onSurfaceVariant: '#434655',
  surfaceVariant: '#E0E1F4',
  outline: '#747686',
  outlineVariant: '#C4C5D7',
  inverseSurface: '#2E3039',
  inverseOnSurface: '#F0F0FB',
} as const;

export const fonts = {
  headingBold: 'Manrope_700Bold',
  headingSemi: 'Manrope_600SemiBold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  mono: 'FiraCode_500Medium',
  monoSemi: 'FiraCode_600SemiBold',
} as const;

export const radius = { sm: 6, md: 12, lg: 16, xl: 20, xxl: 24, full: 9999 } as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, section: 48, pageMargin: 24 } as const;

export const type = {
  displayMobile: { fontFamily: fonts.headingBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.25 },
  headlineMd: { fontFamily: fonts.headingBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.15 },
  titleLg: { fontFamily: fonts.headingSemi, fontSize: 18, lineHeight: 24 },
  titleMd: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  bodyLg: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyMd: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  labelLg: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMd: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  labelSm: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.3 },
  monoLg: { fontFamily: fonts.monoSemi, fontSize: 24, lineHeight: 30, letterSpacing: -0.2 },
  monoMd: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 20 },
} as const;
