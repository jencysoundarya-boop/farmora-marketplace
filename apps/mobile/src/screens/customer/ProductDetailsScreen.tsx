import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useCartMutations,
  useProduceDetail,
  useProduceList,
} from '@/hooks/useMarketplaceQueries';
import { ApiError, resolveMediaUrl } from '@/services/api-client';
import { showFarmoraToast } from '@/store/useToastStore';
import {
  computeOptionPricePaise,
  getDefaultQuantityPresets,
  paiseToRupees,
} from '@farmora/shared';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { CATEGORY_IMAGES, FARMORA_BADGE_IMAGES } from '@/utils/brand-assets';
import {
  formatDateShort,
  formatInr,
  formatQuantity,
  formatUnit,
  getCategoryLabel,
  getEffectiveUnitPrice,
} from '@/utils/format';
import { recordRecentlyViewedId } from '@/utils/recently-viewed';

export function ProductDetailsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const produceQuery = useProduceDetail(id ?? '');
  const listQuery = useProduceList();
  const { addToCart } = useCartMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const item = produceQuery.data;

  useEffect(() => {
    if (id) {
      void recordRecentlyViewedId(id);
    }
    setActiveImageIdx(0);
    setFailedImages({});
  }, [id]);

  const galleryUris = useMemo(() => {
    if (!item) return [] as string[];
    const list = [
      ...(item.imageUrl ? [item.imageUrl] : []),
      ...(item.imageUrls ?? []),
    ];
    const unique: string[] = [];
    for (const raw of list) {
      const resolved = resolveMediaUrl(raw);
      if (resolved && !unique.includes(resolved)) {
        unique.push(resolved);
      }
    }
    return unique;
  }, [item]);

  const relatedItems = useMemo<ProduceItem[]>(() => {
    if (!item || !listQuery.data) return [];
    return listQuery.data
      .filter(
        (p) =>
          p.id !== item.id &&
          p.category === item.category &&
          p.isAvailable &&
          Number(p.availableQty) > 0,
      )
      .slice(0, 6);
  }, [item, listQuery.data]);

  const [selectedOptIdx, setSelectedOptIdx] = useState(0);
  const quantityOptions = useMemo(() => {
    if (!item) return [];
    const custom = (item.quantityOptions ?? []).filter((o) => o.isEnabled);
    if (custom.length > 0) {
      return custom.map((o) => ({
        key: o.id,
        label: o.label,
        qty: Number(o.quantityInBaseUnits),
        customPriceInr: o.customPriceInr,
      }));
    }
    const min = item.minOrderQty ? Number(item.minOrderQty) : 0;
    const max = item.maxOrderQty ? Number(item.maxOrderQty) : Infinity;
    return getDefaultQuantityPresets(item.unit)
      .filter((p) => p.quantityInBaseUnits >= min && p.quantityInBaseUnits <= max)
      .map((p) => ({
        key: `preset-${p.quantityInBaseUnits}`,
        label: p.label,
        qty: p.quantityInBaseUnits,
        customPriceInr: null as number | null,
      }));
  }, [item]);

  const activeOption = quantityOptions[selectedOptIdx] ?? quantityOptions[0];
  const minQty = item?.minOrderQty
    ? Math.max(0.01, Number(item.minOrderQty))
    : 0.25;
  const maxQty = item
    ? Math.min(
        Number(item.availableQty),
        item.maxOrderQty ? Number(item.maxOrderQty) : Number(item.availableQty),
      )
    : 1;
  const discountPct = Number(item?.discountPercent ?? 0);
  const hasDiscount = discountPct > 0;
  const effectiveQty = activeOption ? activeOption.qty : Math.max(minQty, quantity);
  const optionPricing = item
    ? computeOptionPricePaise({
        basePriceInr: item.priceInr,
        discountPercent: item.discountPercent,
        quantityInBaseUnits: effectiveQty,
        customPriceInr: activeOption?.customPriceInr,
      })
    : { mrpPaise: 0, effectivePaise: 0, savingsPaise: 0 };
  const effectivePrice = paiseToRupees(optionPricing.effectivePaise);
  const mrpPrice = paiseToRupees(optionPricing.mrpPaise);
  const savings = paiseToRupees(optionPricing.savingsPaise);
  const galleryWidth = width - spacing.lg * 2;

  const handleGalleryScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / galleryWidth);
    if (idx >= 0 && idx < galleryUris.length) {
      setActiveImageIdx(idx);
    }
  };

  const handleAddToCart = async (
    target: ProduceItem = item!,
    qty = effectiveQty,
    selectedLabel?: string,
  ) => {
    if (!target) return;
    try {
      await addToCart.mutateAsync({
        produceItemId: target.id,
        quantity: qty,
        selectedLabel:
          selectedLabel ??
          (target.id === item?.id ? activeOption?.label : undefined),
      });
      showFarmoraToast(
        `Added ${target.name} (${selectedLabel ?? (target.id === item?.id ? activeOption?.label : qty)}) to cart`,
        'success',
      );
    } catch (err) {
      showFarmoraToast(
        err instanceof ApiError ? err.message : 'Unable to add item.',
        'error',
      );
    }
  };

  const fallbackAsset = item
    ? item.category === 'GRAINS_PULSES'
      ? FARMORA_BADGE_IMAGES.pulsesClean
      : CATEGORY_IMAGES[item.category]
    : undefined;

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title={item?.name ?? 'Produce Details'}
        subtitle={item ? getCategoryLabel(item.category) : undefined}
        showBack
      />

      {produceQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Produce Details..." />
        </View>
      ) : produceQuery.isError || !item ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="error"
            title="Produce Not Found"
            message="Unable to load this harvest item."
            actionLabel="Retry"
            onAction={() => void produceQuery.refetch()}
          />
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: spacing['4xl'],
              gap: spacing.md,
            }}
          >
            {/* Large Multi-Image Gallery */}
            <View
              style={[
                styles.heroGalleryCard,
                {
                  borderRadius: radii.xl,
                  borderColor: colors.border,
                  backgroundColor: colors.white,
                },
              ]}
            >
              {galleryUris.length > 0 ? (
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={handleGalleryScroll}
                  decelerationRate="fast"
                >
                  {galleryUris.map((uri, idx) => (
                    <View
                      key={uri}
                      style={{ width: galleryWidth, height: 248 }}
                    >
                      {!failedImages[idx] ? (
                        <Image
                          source={{ uri }}
                          style={styles.heroImage}
                          contentFit="cover"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [idx]: true }))
                          }
                        />
                      ) : fallbackAsset ? (
                        <Image
                          source={fallbackAsset}
                          style={styles.heroImage}
                          contentFit="cover"
                        />
                      ) : null}
                    </View>
                  ))}
                </ScrollView>
              ) : fallbackAsset ? (
                <Image
                  source={fallbackAsset}
                  style={{ width: galleryWidth, height: 248 }}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.emptyGallery}>
                  <Ionicons
                    name={
                      (CATEGORY_VISUALS[item.category]?.icon as keyof typeof Ionicons.glyphMap) ??
                      'leaf-outline'
                    }
                    size={72}
                    color={colors.primaryGreen}
                  />
                </View>
              )}

              {hasDiscount ? (
                <View style={styles.discountRibbon}>
                  <Text style={styles.discountRibbonText}>
                    {Math.round(discountPct)}% OFF
                  </Text>
                </View>
              ) : null}

              {galleryUris.length > 1 ? (
                <View style={styles.dotsRow}>
                  {galleryUris.map((_, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.dot,
                        {
                          width: idx === activeImageIdx ? 16 : 6,
                          backgroundColor:
                            idx === activeImageIdx
                              ? colors.primaryGreen
                              : '#BDBDBD',
                        },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            {/* Quick-Commerce Trust Strip */}
            <View style={styles.trustStrip}>
              <View style={styles.trustItem}>
                <Ionicons name="flash" size={14} color="#212121" />
                <Text style={styles.trustText}>15–20 mins</Text>
              </View>
              <View style={styles.trustDivider} />
              <View style={styles.trustItem}>
                <Ionicons name="leaf" size={14} color="#0C831F" />
                <Text style={styles.trustText}>Farm Direct</Text>
              </View>
              <View style={styles.trustDivider} />
              <View style={styles.trustItem}>
                <Ionicons name="shield-checkmark" size={14} color="#0C831F" />
                <Text style={styles.trustText}>Quality Checked</Text>
              </View>
            </View>

            {/* Title, Weight & Price Card */}
            <FarmoraCard style={{ gap: spacing.sm }}>
              <View style={styles.badgesRow}>
                {item.isOrganic ? (
                  <FarmoraBadge label="Certified Organic" tone="gold" />
                ) : null}
                <FarmoraBadge
                  label={getCategoryLabel(item.category)}
                  tone="sage"
                />
              </View>

              <Text style={styles.productTitle}>{item.name}</Text>
              <Text style={styles.weightLabel}>
                Base rate: {formatInr(item.priceInr)} / {formatUnit(item.unit)} · Stock:{' '}
                {formatQuantity(item.availableQty, item.unit)}
              </Text>

              {/* Flexible Quantity Selector Chips */}
              {quantityOptions.length > 0 ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Text style={styles.qtySelectHeading}>Select Quantity</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {quantityOptions.map((opt, idx) => {
                      const selected = idx === selectedOptIdx;
                      const outOfOptStock = opt.qty > maxQty;
                      const priceInfo = computeOptionPricePaise({
                        basePriceInr: item.priceInr,
                        discountPercent: item.discountPercent,
                        quantityInBaseUnits: opt.qty,
                        customPriceInr: opt.customPriceInr,
                      });
                      return (
                        <Pressable
                          key={opt.key}
                          disabled={outOfOptStock}
                          onPress={() => setSelectedOptIdx(idx)}
                          style={[
                            styles.qtyChip,
                            selected && styles.qtyChipSelected,
                            outOfOptStock && { opacity: 0.45 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.qtyChipLabel,
                              selected && styles.qtyChipLabelSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                          <Text
                            style={[
                              styles.qtyChipPrice,
                              selected && styles.qtyChipPriceSelected,
                            ]}
                          >
                            {formatInr(paiseToRupees(priceInfo.effectivePaise))}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              <View style={styles.priceRow}>
                <Text style={styles.priceMain}>{formatInr(effectivePrice)}</Text>
                {hasDiscount ? (
                  <>
                    <Text style={styles.priceMrp}>{formatInr(mrpPrice)}</Text>
                    <View style={styles.savingsPill}>
                      <Text style={styles.savingsText}>
                        SAVE {formatInr(savings)}
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>

              <View style={styles.freshnessRow}>
                <Ionicons name="calendar-outline" size={15} color="#757575" />
                <Text style={styles.freshnessText}>
                  Harvested: {formatDateShort(item.harvestedAt)}
                </Text>
              </View>
            </FarmoraCard>

            {/* Description */}
            {item.description ? (
              <FarmoraCard style={{ gap: spacing.xs }}>
                <Text style={styles.sectionHeading}>About This Harvest</Text>
                <Text style={styles.bodyText}>{item.description}</Text>
              </FarmoraCard>
            ) : null}

            {/* Partner Farm Link */}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(customer)/farms/[id]',
                  params: { id: item.farmer.id },
                })
              }
            >
              <FarmoraCard style={styles.farmLinkRow}>
                <View
                  style={[styles.farmIcon, { backgroundColor: colors.softGreen }]}
                >
                  <Ionicons name="leaf" size={20} color={colors.primaryGreen} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.farmName}>{item.farmer.farmName}</Text>
                  <Text style={styles.farmMeta}>
                    {item.farmer.locationName} · View all farm produce
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.primaryGreen}
                />
              </FarmoraCard>
            </Pressable>

            {/* Related Products Carousel */}
            {relatedItems.length > 0 ? (
              <View style={{ gap: 10, marginTop: 4 }}>
                <Text style={styles.sectionHeading}>You Might Also Like</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10, paddingRight: 8 }}
                >
                  {relatedItems.map((rel) => (
                    <ProduceCard
                      key={rel.id}
                      item={rel}
                      compact
                      onPress={() =>
                        router.push({
                          pathname: '/(customer)/products/[id]',
                          params: { id: rel.id },
                        })
                      }
                      onAdd={() => void handleAddToCart(rel, 1)}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </ScrollView>

          {/* Sticky Bottom Add Bar */}
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.white,
                borderTopColor: colors.border,
                padding: spacing.lg,
                gap: spacing.md,
              },
            ]}
          >
            <View
              style={[
                styles.stepper,
                {
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  backgroundColor: colors.lightBackground,
                },
              ]}
            >
              <Pressable
                onPress={() => setQuantity((q) => Math.max(minQty, q - 1))}
                style={styles.stepBtn}
                accessibilityLabel="Decrease quantity"
              >
                <Ionicons name="remove" size={18} color={colors.primaryGreen} />
              </Pressable>
              <Text style={styles.stepQtyText}>{effectiveQty}</Text>
              <Pressable
                onPress={() =>
                  setQuantity((q) => Math.min(maxQty, Math.max(minQty, q) + 1))
                }
                style={styles.stepBtn}
                accessibilityLabel="Increase quantity"
              >
                <Ionicons name="add" size={18} color={colors.primaryGreen} />
              </Pressable>
            </View>

            <View style={{ flex: 1 }}>
              <FarmoraButton
                label={`Add ${activeOption?.label ?? effectiveQty} · ${formatInr(effectivePrice)}`}
                onPress={() => void handleAddToCart()}
                loading={addToCart.isPending}
                disabled={
                  Number(item.availableQty) <= 0 ||
                  !item.isAvailable ||
                  effectiveQty > maxQty
                }
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroGalleryCard: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  emptyGallery: {
    height: 248,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8F5E9',
  },
  discountRibbon: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#F8CB46',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  discountRibbonText: {
    color: '#212121',
    fontSize: 11,
    fontWeight: '800',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  trustStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFF3CD',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trustText: {
    color: '#212121',
    fontSize: 11.5,
    fontWeight: '700',
  },
  trustDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(33,33,33,0.18)',
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  productTitle: {
    color: '#212121',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
  },
  weightLabel: {
    color: '#757575',
    fontSize: 12.5,
    fontWeight: '500',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  priceMain: {
    color: '#212121',
    fontSize: 22,
    fontWeight: '800',
  },
  priceMrp: {
    color: '#757575',
    fontSize: 14,
    textDecorationLine: 'line-through',
  },
  savingsPill: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  savingsText: {
    color: '#0C831F',
    fontSize: 10.5,
    fontWeight: '800',
  },
  freshnessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    paddingTop: 10,
    marginTop: 2,
  },
  freshnessText: {
    color: '#757575',
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeading: {
    color: '#212121',
    fontSize: 16,
    fontWeight: '800',
  },
  bodyText: {
    color: '#424242',
    fontSize: 14,
    lineHeight: 21,
  },
  farmLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  farmIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  farmName: {
    color: '#212121',
    fontSize: 15,
    fontWeight: '700',
  },
  farmMeta: {
    color: '#757575',
    fontSize: 12,
    marginTop: 2,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    height: 48,
    paddingHorizontal: 6,
  },
  stepBtn: {
    minWidth: 36,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQtyText: {
    color: '#212121',
    fontSize: 16,
    fontWeight: '800',
    minWidth: 28,
    textAlign: 'center',
  },
  qtySelectHeading: {
    color: '#212121',
    fontSize: 12.5,
    fontWeight: '700',
  },
  qtyChip: {
    minWidth: 74,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E5E5E5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    gap: 2,
  },
  qtyChipSelected: {
    borderColor: '#0C831F',
    backgroundColor: '#E8F5E9',
  },
  qtyChipLabel: {
    color: '#212121',
    fontSize: 12.5,
    fontWeight: '700',
  },
  qtyChipLabelSelected: {
    color: '#0C831F',
  },
  qtyChipPrice: {
    color: '#757575',
    fontSize: 11,
    fontWeight: '600',
  },
  qtyChipPriceSelected: {
    color: '#0C831F',
    fontWeight: '700',
  },
});
