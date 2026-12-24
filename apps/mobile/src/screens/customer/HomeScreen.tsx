import { Ionicons } from '@expo/vector-icons';
import { ProduceCategory } from '@farmora/types';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPills } from '@/components/marketplace/CategoryPills';
import { FarmCard } from '@/components/marketplace/FarmCard';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { FarmoraLogo } from '@/components/ui/FarmoraLogo';
import { StateView } from '@/components/ui/StateView';
import {
  useAddresses,
  useCart,
  useCartMutations,
  useFarmersList,
  useProduceList,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { couponsService } from '@/services/coupons.service';
import { showFarmoraToast } from '@/store/useToastStore';
import { FarmoraTheme } from '@/theme/farmora';
import type { AvailableCoupon, ProduceItem } from '@/types/marketplace';
import {
  FARMORA_GRAINS_DAL_BANNER,
  FARMORA_HERO_BANNER,
  FARMORA_LOCAL_FARMS_BANNER,
} from '@/utils/brand-assets';
import { formatInr } from '@/utils/format';
import { getRecentlyViewedIds } from '@/utils/recently-viewed';

const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';

type PromoSlide = {
  id: string;
  image: typeof FARMORA_HERO_BANNER;
  accessibilityLabel: string;
  category?: ProduceCategory;
};

const PROMO_SLIDES: PromoSlide[] = [
  {
    id: 'morning-hero',
    image: FARMORA_HERO_BANNER,
    accessibilityLabel:
      'FARMORA – Farm to Home Every Morning, Direct from Farmers, Shop Fresh',
  },
  {
    id: 'local-farms',
    image: FARMORA_LOCAL_FARMS_BANNER,
    accessibilityLabel:
      'FARMORA – Fresh from Local Farms, 100% Fresh and Locally Sourced',
  },
  {
    id: 'grains-dal',
    image: FARMORA_GRAINS_DAL_BANNER,
    accessibilityLabel:
      'FARMORA – Pure Grains and Unpolished Dal, 100% Pure, Shop Now',
    category: ProduceCategory.GRAINS_PULSES,
  },
];

function ProductGrid({
  items,
  twoColumns,
  cartQtyMap,
  busyItemId,
  onPressItem,
  onAddItem,
  onIncrementItem,
  onDecrementItem,
}: {
  items: ProduceItem[];
  twoColumns: boolean;
  cartQtyMap: Map<string, number>;
  busyItemId: string | null;
  onPressItem: (id: string) => void;
  onAddItem: (item: ProduceItem) => void;
  onIncrementItem: (item: ProduceItem) => void;
  onDecrementItem: (item: ProduceItem) => void;
}) {
  const rows: ProduceItem[][] = [];
  if (twoColumns) {
    for (let i = 0; i < items.length; i += 2) {
      rows.push(items.slice(i, i + 2));
    }
  } else {
    for (const item of items) {
      rows.push([item]);
    }
  }

  return (
    <View style={styles.gridRows}>
      {rows.map((row, idx) => (
        <View key={row[0]?.id ?? idx} style={styles.gridRow}>
          {row.map((item) => (
            <View key={item.id} style={styles.gridCell}>
              <ProduceCard
                item={item}
                cartQuantity={cartQtyMap.get(item.id) ?? 0}
                adding={busyItemId === item.id}
                onPress={() => onPressItem(item.id)}
                onAdd={() => onAddItem(item)}
                onIncrement={() => onIncrementItem(item)}
                onDecrement={() => onDecrementItem(item)}
              />
            </View>
          ))}
          {twoColumns && row.length === 1 ? (
            <View style={styles.gridCell} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function HorizontalProductRow({
  items,
  cartQtyMap,
  busyItemId,
  onPressItem,
  onAddItem,
  onIncrementItem,
  onDecrementItem,
}: {
  items: ProduceItem[];
  cartQtyMap: Map<string, number>;
  busyItemId: string | null;
  onPressItem: (id: string) => void;
  onAddItem: (item: ProduceItem) => void;
  onIncrementItem: (item: ProduceItem) => void;
  onDecrementItem: (item: ProduceItem) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 10, paddingRight: 16 }}
    >
      {items.map((item) => (
        <ProduceCard
          key={item.id}
          item={item}
          compact
          cartQuantity={cartQtyMap.get(item.id) ?? 0}
          adding={busyItemId === item.id}
          onPress={() => onPressItem(item.id)}
          onAdd={() => onAddItem(item)}
          onIncrement={() => onIncrementItem(item)}
          onDecrement={() => onDecrementItem(item)}
        />
      ))}
    </ScrollView>
  );
}

function SectionHeader({
  title,
  badge,
  onViewAll,
}: {
  title: string;
  badge?: string;
  onViewAll?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        {badge ? (
          <View style={styles.sectionBadge}>
            <Text style={styles.sectionBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {onViewAll ? (
        <Pressable onPress={onViewAll} hitSlop={8} style={styles.viewAllBtn}>
          <Text style={styles.viewAllText}>See All</Text>
          <Ionicons name="chevron-forward" size={14} color="#0C831F" />
        </Pressable>
      ) : null}
    </View>
  );
}

export function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const twoColumns = width >= 340;
  const horizontalPad = 16;
  const bannerWidth = width - horizontalPad * 2;
  const bannerHeight = Math.round(bannerWidth / 2);

  const [activeSlide, setActiveSlide] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >();
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [liveCoupons, setLiveCoupons] = useState<AvailableCoupon[]>([]);

  useFocusEffect(
    useCallback(() => {
      void getRecentlyViewedIds().then(setRecentIds);
      void couponsService
        .listAvailable()
        .then(setLiveCoupons)
        .catch(() => setLiveCoupons([]));
    }, []),
  );

  const produceQuery = useProduceList();
  const farmersQuery = useFarmersList();
  const addressesQuery = useAddresses();
  const cartQuery = useCart();
  const { addToCart, updateQuantity, removeItem } = useCartMutations();

  const { colors, radii } = FarmoraTheme;
  const cartCount = cartQuery.data?.summary.itemCount ?? 0;
  const cartTotal = cartQuery.data?.summary.totalInr ?? '0';

  useFocusEffect(
    useCallback(() => {
      void getRecentlyViewedIds().then(setRecentIds);
    }, []),
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cartQuery.data?.items ?? []) {
      map.set(line.produceItemId, Number(line.quantity));
    }
    return map;
  }, [cartQuery.data?.items]);

  const defaultAddress = useMemo(() => {
    const list = addressesQuery.data ?? [];
    return list.find((a) => a.isDefault) ?? list[0] ?? null;
  }, [addressesQuery.data]);

  const searchSuggestions = useMemo(() => {
    const all = produceQuery.data ?? [];
    return all
      .filter((i) => Number(i.availableQty) > 0 && i.isAvailable)
      .slice(0, 6)
      .map((i) => i.name.split(' ').slice(0, 2).join(' '));
  }, [produceQuery.data]);

  const sections = useMemo(() => {
    const all = produceQuery.data ?? [];
    if (all.length === 0) {
      return {
        deals: [] as ProduceItem[],
        popular: [] as ProduceItem[],
        fruits: [] as ProduceItem[],
        vegetables: [] as ProduceItem[],
        essentials: [] as ProduceItem[],
        recent: [] as ProduceItem[],
        recentlyViewed: [] as ProduceItem[],
      };
    }

    const deals = all
      .filter(
        (i) =>
          Number(i.discountPercent ?? 0) > 0 &&
          Number(i.availableQty) > 0 &&
          i.isAvailable,
      )
      .sort(
        (a, b) =>
          Number(b.discountPercent ?? 0) - Number(a.discountPercent ?? 0),
      )
      .slice(0, 6);

    const used = new Set<string>(deals.map((d) => d.id));
    const takeUnique = (list: ProduceItem[], limit: number) => {
      const picked: ProduceItem[] = [];
      for (const item of list) {
        if (picked.length >= limit) break;
        if (!used.has(item.id)) {
          used.add(item.id);
          picked.push(item);
        }
      }
      return picked;
    };

    const popularPool = [...all].sort((a, b) => {
      const score = (x: ProduceItem) =>
        (Number(x.discountPercent ?? 0) > 0 ? 3 : 0) +
        (x.isOrganic ? 2 : 0) +
        (Number(x.availableQty) > 0 ? 1 : 0);
      return score(b) - score(a);
    });
    const popular = takeUnique(popularPool, 4);

    const vegetables = takeUnique(
      all.filter((i) => i.category === ProduceCategory.VEGETABLES),
      4,
    );
    const fruits = takeUnique(
      all.filter((i) => i.category === ProduceCategory.FRUITS),
      4,
    );
    const essentials = takeUnique(
      all.filter(
        (i) =>
          i.category === ProduceCategory.GRAINS_PULSES ||
          i.category === ProduceCategory.LEAFY_GREENS ||
          i.category === ProduceCategory.HERBS_SPICES ||
          i.category === ProduceCategory.DAIRY_EGGS,
      ),
      4,
    );

    const recentPool = [...all].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const recent = takeUnique(recentPool, 6);

    const byId = new Map(all.map((i) => [i.id, i]));
    const recentlyViewed = recentIds
      .map((id) => byId.get(id))
      .filter((x): x is ProduceItem => Boolean(x))
      .slice(0, 6);

    return {
      deals,
      popular,
      fruits,
      vegetables,
      essentials,
      recent,
      recentlyViewed,
    };
  }, [produceQuery.data, recentIds]);

  const filteredItems = useMemo(() => {
    if (!selectedCategory) return [];
    return (produceQuery.data ?? []).filter(
      (item) => item.category === selectedCategory,
    );
  }, [produceQuery.data, selectedCategory]);

  const handleQuickAdd = async (item: ProduceItem) => {
    setBusyItemId(item.id);
    try {
      const qty = item.minOrderQty
        ? Math.max(1, Math.ceil(Number(item.minOrderQty)))
        : 1;
      await addToCart.mutateAsync({ produceItemId: item.id, quantity: qty });
      showFarmoraToast(`Added ${item.name} to cart`, 'success');
    } catch (err) {
      showFarmoraToast(
        err instanceof ApiError ? err.message : 'Unable to add item.',
        'error',
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleIncrement = async (item: ProduceItem) => {
    const current = cartQtyMap.get(item.id) ?? 0;
    const maxQty = Math.max(1, Math.floor(Number(item.availableQty)));
    if (current >= maxQty) {
      Alert.alert('Stock Limit', `Only ${maxQty} available right now.`);
      return;
    }
    setBusyItemId(item.id);
    try {
      await updateQuantity.mutateAsync({
        produceItemId: item.id,
        quantity: current + 1,
      });
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDecrement = async (item: ProduceItem) => {
    const current = cartQtyMap.get(item.id) ?? 0;
    const minQty = item.minOrderQty
      ? Math.max(1, Math.ceil(Number(item.minOrderQty)))
      : 1;
    setBusyItemId(item.id);
    try {
      if (current <= minQty) {
        await removeItem.mutateAsync(item.id);
      } else {
        await updateQuantity.mutateAsync({
          produceItemId: item.id,
          quantity: current - 1,
        });
      }
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleOpenProduct = (id: string) => {
    router.push({
      pathname: '/(customer)/products/[id]',
      params: { id },
    });
  };

  const handleBannerScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / bannerWidth);
    if (idx >= 0 && idx < PROMO_SLIDES.length) {
      setActiveSlide(idx);
    }
  };

  const refreshing = produceQuery.isRefetching || farmersQuery.isRefetching;
  const onRefresh = () => {
    void produceQuery.refetch();
    void farmersQuery.refetch();
    void addressesQuery.refetch();
    void cartQuery.refetch();
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.cream }}
    >
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.forestGreen}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          cartCount > 0 ? { paddingBottom: 92 } : null,
        ]}
      >
        {/* Quick-Commerce Sticky-Style Top Header */}
        <View style={styles.headerBlock}>
          <View style={styles.topMetaRow}>
            <View style={styles.etaChip}>
              <Ionicons name="flash" size={12} color="#212121" />
              <Text style={styles.etaChipText}>Delivery in 15–20 mins</Text>
            </View>
            <FarmoraLogo variant="full" size={26} />
            <View style={styles.headerIcons}>
              <Pressable
                onPress={() => router.push('/(customer)/(tabs)/orders')}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityLabel="Orders and updates"
              >
                <Ionicons
                  name="notifications-outline"
                  size={21}
                  color={TEXT_PRIMARY}
                />
              </Pressable>
            </View>
          </View>

          {/* Delivery Location Selector */}
          <Pressable
            onPress={() => router.push('/(customer)/addresses')}
            style={styles.locationRow}
          >
            <View style={styles.locIconWrap}>
              <Ionicons name="location" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.locationTitle} numberOfLines={1}>
                  {defaultAddress
                    ? `${defaultAddress.label}`
                    : 'Set Delivery Location'}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={15}
                  color={colors.forestGreen}
                />
              </View>
              <Text style={styles.locationSubtitle} numberOfLines={1}>
                {defaultAddress
                  ? `${defaultAddress.street}, ${defaultAddress.city}`
                  : 'Tap to add your delivery address'}
              </Text>
            </View>
          </Pressable>

          {/* Search Bar */}
          <Pressable
            onPress={() => router.push('/(customer)/(tabs)/search')}
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.white,
                borderColor: '#E5E5E5',
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.forestGreen} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>
              Search “tomato”, “banana”, “spinach”...
            </Text>
            <Ionicons name="mic-outline" size={17} color={TEXT_SECONDARY} />
          </Pressable>

          {/* Quick Search Suggestion Chips */}
          {searchSuggestions.length > 0 && !selectedCategory ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingTop: 2 }}
            >
              {searchSuggestions.map((label) => (
                <Pressable
                  key={label}
                  onPress={() => router.push('/(customer)/(tabs)/search')}
                  style={styles.suggestionChip}
                >
                  <Ionicons name="trending-up" size={11} color="#0C831F" />
                  <Text style={styles.suggestionText}>{label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Promo Coupon Offers Strip (live from backend — zero mock data) */}
        {!selectedCategory && liveCoupons.length > 0 ? (
          <View style={styles.sectionPad}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10 }}
            >
              {liveCoupons.slice(0, 6).map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    showFarmoraToast(
                      `Use code ${c.code} in Cart to save!`,
                      'info',
                    );
                    router.push('/(customer)/(tabs)/cart');
                  }}
                  style={styles.couponBanner}
                >
                  <View style={styles.couponBannerCode}>
                    <Text style={styles.couponBannerCodeText}>{c.code}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.couponBannerTitle} numberOfLines={1}>
                      {c.discountType === 'FREE_DELIVERY'
                        ? 'Free Delivery'
                        : c.discountType === 'PERCENTAGE'
                          ? `${c.discountValue}% OFF`
                          : `₹${c.discountValue} OFF`}
                    </Text>
                    <Text style={styles.couponBannerSub} numberOfLines={1}>
                      {c.title}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Horizontal Category Tiles */}
        <View style={styles.sectionPad}>
          <CategoryPills
            selected={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </View>

        {/* Promo Banner Carousel */}
        {!selectedCategory ? (
          <View style={styles.bannerSection}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleBannerScroll}
              decelerationRate="fast"
              contentContainerStyle={{ paddingHorizontal: horizontalPad }}
            >
              {PROMO_SLIDES.map((slide) => (
                <Pressable
                  key={slide.id}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/products',
                      params: slide.category ? { category: slide.category } : {},
                    })
                  }
                  accessibilityLabel={slide.accessibilityLabel}
                  style={[
                    styles.fullBannerCard,
                    {
                      width: bannerWidth,
                      height: bannerHeight,
                      borderColor: '#E5E5E5',
                    },
                  ]}
                >
                  <Image
                    source={slide.image}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.dotsRow}>
              {PROMO_SLIDES.map((slide, idx) => (
                <View
                  key={slide.id}
                  style={[
                    styles.dot,
                    {
                      width: idx === activeSlide ? 18 : 6,
                      backgroundColor:
                        idx === activeSlide ? colors.forestGreen : '#BDBDBD',
                    },
                  ]}
                />
              ))}
            </View>
          </View>
        ) : null}

        {/* Loading / Error / Empty / Catalog Sections */}
        <View style={styles.sectionPad}>
          {produceQuery.isLoading ? (
            <StateView
              mode="loading"
              title="Loading Today's Harvest"
              message="Fetching fresh listings from verified farms..."
            />
          ) : produceQuery.isError ? (
            <StateView
              mode="error"
              title="Could Not Load Produce"
              message={
                produceQuery.error instanceof Error
                  ? produceQuery.error.message
                  : 'Check your network connection and retry.'
              }
              actionLabel="Retry"
              onAction={() => void produceQuery.refetch()}
            />
          ) : !produceQuery.data || produceQuery.data.length === 0 ? (
            <StateView
              mode="empty"
              title="No Harvest Available"
              message="Verified farm produce will appear here shortly."
            />
          ) : selectedCategory ? (
            <View style={styles.block}>
              <SectionHeader
                title={`${selectedCategory.replace('_', ' ')} (${filteredItems.length})`}
                onViewAll={() => setSelectedCategory(undefined)}
              />
              {filteredItems.length === 0 ? (
                <StateView
                  mode="empty"
                  title="No Items in Category"
                  message="Try selecting another category."
                  actionLabel="Show All"
                  onAction={() => setSelectedCategory(undefined)}
                />
              ) : (
                <ProductGrid
                  items={filteredItems}
                  twoColumns={twoColumns}
                  cartQtyMap={cartQtyMap}
                  busyItemId={busyItemId}
                  onPressItem={handleOpenProduct}
                  onAddItem={(item) => void handleQuickAdd(item)}
                  onIncrementItem={(item) => void handleIncrement(item)}
                  onDecrementItem={(item) => void handleDecrement(item)}
                />
              )}
            </View>
          ) : (
            <View style={styles.sectionsStack}>
              {/* Deals & Discounts */}
              {sections.deals.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Deals & Discounts"
                    badge="SAVE"
                    onViewAll={() => router.push('/(customer)/products')}
                  />
                  <HorizontalProductRow
                    items={sections.deals}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Best-Selling Products */}
              {sections.popular.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Best-Selling Products"
                    onViewAll={() => router.push('/(customer)/products')}
                  />
                  <ProductGrid
                    items={sections.popular}
                    twoColumns={twoColumns}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Farm-Fresh Vegetables */}
              {sections.vegetables.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Farm-Fresh Vegetables"
                    onViewAll={() =>
                      router.push({
                        pathname: '/(customer)/products',
                        params: { category: ProduceCategory.VEGETABLES },
                      })
                    }
                  />
                  <ProductGrid
                    items={sections.vegetables}
                    twoColumns={twoColumns}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Seasonal Fruits */}
              {sections.fruits.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Seasonal Fruits"
                    onViewAll={() =>
                      router.push({
                        pathname: '/(customer)/products',
                        params: { category: ProduceCategory.FRUITS },
                      })
                    }
                  />
                  <ProductGrid
                    items={sections.fruits}
                    twoColumns={twoColumns}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Daily Essentials */}
              {sections.essentials.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Daily Essentials"
                    onViewAll={() =>
                      router.push({
                        pathname: '/(customer)/products',
                        params: { category: ProduceCategory.GRAINS_PULSES },
                      })
                    }
                  />
                  <ProductGrid
                    items={sections.essentials}
                    twoColumns={twoColumns}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Fresh Arrivals */}
              {sections.recent.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader
                    title="Fresh Arrivals"
                    badge="NEW"
                    onViewAll={() => router.push('/(customer)/products')}
                  />
                  <HorizontalProductRow
                    items={sections.recent}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}

              {/* Recently Viewed */}
              {sections.recentlyViewed.length > 0 ? (
                <View style={styles.block}>
                  <SectionHeader title="Recently Viewed" />
                  <HorizontalProductRow
                    items={sections.recentlyViewed}
                    cartQtyMap={cartQtyMap}
                    busyItemId={busyItemId}
                    onPressItem={handleOpenProduct}
                    onAddItem={(item) => void handleQuickAdd(item)}
                    onIncrementItem={(item) => void handleIncrement(item)}
                    onDecrementItem={(item) => void handleDecrement(item)}
                  />
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* Partner Farms */}
        {!selectedCategory &&
        farmersQuery.data &&
        farmersQuery.data.length > 0 ? (
          <View style={[styles.sectionPad, styles.block]}>
            <SectionHeader title="Partner Farms" />
            <View style={{ gap: 12 }}>
              {farmersQuery.data.map((farmer) => (
                <FarmCard
                  key={farmer.id}
                  farmer={farmer}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/farms/[id]',
                      params: { id: farmer.id },
                    })
                  }
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Quick-Commerce Floating Cart Bar */}
      {cartCount > 0 ? (
        <Pressable
          onPress={() => router.push('/(customer)/(tabs)/cart')}
          style={({ pressed }) => [
            styles.floatingCartBar,
            { opacity: pressed ? 0.94 : 1 },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.cartBarIcon}>
              <Ionicons name="cart" size={16} color="#0C831F" />
            </View>
            <View>
              <Text style={styles.cartBarCount}>
                {cartCount} {cartCount === 1 ? 'item' : 'items'}
              </Text>
              <Text style={styles.cartBarTotal}>{formatInr(cartTotal)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={styles.cartBarCta}>View Cart</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </View>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 28,
    gap: 16,
  },
  headerBlock: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 10,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  etaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8CB46',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  etaChipText: {
    color: '#212121',
    fontSize: 10.5,
    fontWeight: '800',
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0C831F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTitle: {
    color: '#212121',
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  locationSubtitle: {
    color: '#757575',
    fontSize: 11.5,
    marginTop: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchPlaceholder: {
    flex: 1,
    color: '#757575',
    fontSize: 13,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  suggestionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0C831F',
  },
  sectionPad: {
    paddingHorizontal: 16,
  },
  bannerSection: {
    gap: 10,
  },
  fullBannerCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  bannerCard: {
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    paddingLeft: 18,
  },
  bannerTextCol: {
    flex: 1.2,
    gap: 6,
    paddingRight: 8,
  },
  bannerTitle: {
    color: '#0C831F',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
  },
  bannerSubtitle: {
    color: '#757575',
    fontSize: 11.5,
    fontWeight: '400',
    lineHeight: 15,
  },
  bannerCta: {
    alignSelf: 'flex-start',
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  bannerCtaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  bannerImageWrap: {
    width: 148,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  sectionsStack: {
    gap: 22,
  },
  block: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    color: '#212121',
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  sectionBadge: {
    backgroundColor: '#F8CB46',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sectionBadgeText: {
    color: '#212121',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewAllText: {
    color: '#0C831F',
    fontSize: 12.5,
    fontWeight: '700',
  },
  gridRows: {
    gap: 10,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  gridCell: {
    flex: 1,
  },
  floatingCartBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    backgroundColor: '#0C831F',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  cartBarIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBarCount: {
    color: '#E8F5E9',
    fontSize: 10.5,
    fontWeight: '600',
  },
  cartBarTotal: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  cartBarCta: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  couponBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF3CD',
    borderWidth: 1,
    borderColor: '#F8CB46',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 195,
  },
  couponBannerCode: {
    backgroundColor: '#F8CB46',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  couponBannerCodeText: {
    color: '#212121',
    fontSize: 11,
    fontWeight: '800',
  },
  couponBannerTitle: {
    color: '#0C831F',
    fontSize: 13,
    fontWeight: '800',
  },
  couponBannerSub: {
    color: '#212121',
    fontSize: 11,
  },
});
