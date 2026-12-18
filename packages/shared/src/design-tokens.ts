export const FARMORA_COLORS = {
  forestGreen: '#234F35',
  primaryGreen: '#477B50',
  sageGreen: '#DCE8D5',
  cream: '#F8F8F1',
  lightBackground: '#EFF3ED',
  darkText: '#243329',
  accentGold: '#E9B95B',
  white: '#FFFFFF',

  // Semantic aliases derived strictly from the FARMORA palette
  surface: '#FFFFFF',
  surfaceMuted: '#F8F8F1',
  canvas: '#EFF3ED',
  border: '#DCE8D5',
  textPrimary: '#243329',
  textSecondary: '#477B50',
  textOnPrimary: '#FFFFFF',
  textOnDark: '#F8F8F1',
  highlight: '#E9B95B',
  success: '#477B50',
  warning: '#E9B95B',
  danger: '#B84A39',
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
