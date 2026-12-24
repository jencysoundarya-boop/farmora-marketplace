export const FARMORA_COLORS = {
  // New Blinkit-inspired FARMORA Global Palette (exact tokens)
  primaryYellow: '#F8CB46',
  primaryGreen: '#0C831F',
  white: '#FFFFFF',
  darkCharcoal: '#212121',
  lightGrey: '#F5F5F5',
  softGreen: '#E8F5E9',
  secondaryText: '#757575',
  borderGrey: '#E5E5E5',
  errorRed: '#D93025',
  warningYellow: '#FFF3CD',
  disabledGrey: '#BDBDBD',

  // Backward-compatible keys mapped cleanly to the new global palette
  forestGreen: '#0C831F',
  sageGreen: '#E8F5E9',
  cream: '#FFFFFF',
  lightBackground: '#F5F5F5',
  darkText: '#212121',
  accentGold: '#F8CB46',

  // Semantic aliases derived strictly from the FARMORA global palette
  surface: '#FFFFFF',
  surfaceMuted: '#F5F5F5',
  canvas: '#F5F5F5',
  border: '#E5E5E5',
  textPrimary: '#212121',
  textSecondary: '#757575',
  textOnPrimary: '#FFFFFF',
  textOnYellow: '#212121',
  textOnDark: '#FFFFFF',
  highlight: '#F8CB46',
  success: '#0C831F',
  warning: '#F8CB46',
  danger: '#D93025',
  disabled: '#BDBDBD',
} as const;

export const FARMORA_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

export const FARMORA_RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 9999,
} as const;

export const FARMORA_TYPOGRAPHY = {
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
  },
  lineHeight: {
    xs: 16,
    sm: 20,
    base: 24,
    lg: 26,
    xl: 28,
    '2xl': 32,
    '3xl': 38,
  },
  fontWeight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const FARMORA_DESIGN_TOKENS = {
  colors: FARMORA_COLORS,
  spacing: FARMORA_SPACING,
  radii: FARMORA_RADII,
  typography: FARMORA_TYPOGRAPHY,
} as const;
