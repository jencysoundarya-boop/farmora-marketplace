import {
  FARMORA_BRAND,
  FARMORA_COLORS,
  FARMORA_DESIGN_TOKENS,
  FARMORA_RADII,
  FARMORA_SPACING,
  FARMORA_TYPOGRAPHY,
} from '@farmora/shared';
import { ProduceCategory } from '@farmora/types';
import { Platform } from 'react-native';

export const FarmoraTheme = {
  brand: FARMORA_BRAND,
  colors: FARMORA_COLORS,
  spacing: FARMORA_SPACING,
  radii: FARMORA_RADII,
  typography: FARMORA_TYPOGRAPHY,
  tokens: FARMORA_DESIGN_TOKENS,
  shadows: {
    card: Platform.select({
      android: { elevation: 2 },
      default: {
        shadowColor: '#212121',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
    }),
    elevated: Platform.select({
      android: { elevation: 4 },
      default: {
        shadowColor: '#212121',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
    }),
  },
} as const;

export const CATEGORY_VISUALS: Record<
  ProduceCategory,
  {
    label: string;
    shortLabel: string;
    icon: string;
    tint: string;
    accent: string;
  }
> = {
  [ProduceCategory.VEGETABLES]: {
    label: 'Fresh Vegetables',
    shortLabel: 'Veggies',
    icon: 'nutrition-outline',
    tint: '#E8F5E9',
    accent: '#0C831F',
  },
  [ProduceCategory.FRUITS]: {
    label: 'Orchard Fruits',
    shortLabel: 'Fruits',
    icon: 'sunny-outline',
    tint: '#FFF3CD',
    accent: '#212121',
  },
  [ProduceCategory.LEAFY_GREENS]: {
    label: 'Leafy Greens',
    shortLabel: 'Greens',
    icon: 'leaf-outline',
    tint: '#E8F5E9',
    accent: '#0C831F',
  },
  [ProduceCategory.GRAINS_PULSES]: {
    label: 'Grains & Pulses',
    shortLabel: 'Grains',
    icon: 'basket-outline',
    tint: '#FFF3CD',
    accent: '#212121',
  },
  [ProduceCategory.DAIRY_EGGS]: {
    label: 'Dairy & Eggs',
    shortLabel: 'Dairy',
    icon: 'water-outline',
    tint: '#F5F5F5',
    accent: '#0C831F',
  },
  [ProduceCategory.HERBS_SPICES]: {
    label: 'Herbs & Spices',
    shortLabel: 'Herbs',
    icon: 'sparkles-outline',
    tint: '#E8F5E9',
    accent: '#0C831F',
  },
};
