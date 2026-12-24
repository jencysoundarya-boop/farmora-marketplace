import { ProduceCategory } from '@farmora/types';
import type { ImageSource } from 'expo-image';

export const FARMORA_HERO_BANNER =
  require('../../assets/images/brand/hero-farm-morning.jpg') as ImageSource;

export const FARMORA_LOCAL_FARMS_BANNER =
  require('../../assets/images/brand/banner-local-farms.jpg') as ImageSource;

export const FARMORA_GRAINS_DAL_BANNER =
  require('../../assets/images/brand/banner-grains-dal.jpg') as ImageSource;

export const FARMORA_PROMO_BANNERS = [
  {
    id: 'farmers',
    image: require('../../assets/images/brand/promo-farmers.jpg') as ImageSource,
    label: 'Direct From Farmers',
  },
  {
    id: 'crates',
    image: require('../../assets/images/brand/promo-crates.jpg') as ImageSource,
    label: '100% Quality Checked',
  },
  {
    id: 'garden',
    image: require('../../assets/images/brand/promo-garden.jpg') as ImageSource,
    label: 'Fresh Harvest Daily',
  },
] as const;

export const FARMORA_BADGE_IMAGES = {
  vegetables: require('../../assets/images/brand/badge-vegetables.png') as ImageSource,
  pulses: require('../../assets/images/brand/badge-pulses.png') as ImageSource,
  pulsesClean: require('../../assets/images/brand/pulses-clean.jpg') as ImageSource,
} as const;

export const CATEGORY_IMAGES: Partial<Record<ProduceCategory, ImageSource>> = {
  [ProduceCategory.VEGETABLES]: require('../../assets/images/brand/category-vegetables.jpg') as ImageSource,
  [ProduceCategory.FRUITS]: require('../../assets/images/brand/category-fruits.jpg') as ImageSource,
  [ProduceCategory.LEAFY_GREENS]: require('../../assets/images/brand/category-greens.jpg') as ImageSource,
  [ProduceCategory.GRAINS_PULSES]: require('../../assets/images/brand/category-grains.jpg') as ImageSource,
  [ProduceCategory.DAIRY_EGGS]: require('../../assets/images/brand/category-dairy.jpg') as ImageSource,
  [ProduceCategory.HERBS_SPICES]: require('../../assets/images/brand/category-herbs.jpg') as ImageSource,
};
