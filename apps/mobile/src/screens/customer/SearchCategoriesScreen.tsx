import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { ProduceCategory } from '@farmora/types';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPills } from '@/components/marketplace/CategoryPills';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import { useCartMutations, useProduceList } from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { showFarmoraToast } from '@/store/useToastStore';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { CATEGORY_IMAGES } from '@/utils/brand-assets';
import { getEffectiveUnitPrice } from '@/utils/format';

const CATEGORIES = Object.values(ProduceCategory);
const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';
const HISTORY_KEY = 'farmora.customer.search.history.v1';

const SUGGESTIONS = [
  'Tomato',
  'Spinach',
  'Mango',
  'Carrot',
  'Banana',
  'Toor Dal',
  'Coriander',
  'Onion',
];

type SortOption = 'RELEVANCE' | 'PRICE_LOW' | 'PRICE_HIGH' | 'NEWEST';

const SORT_OPTIONS: Array<{ key: SortOption; label: string }> = [
  { key: 'RELEVANCE', label: 'Relevant' },
  { key: 'PRICE_LOW', label: 'Price: Low' },
  { key: 'PRICE_HIGH', label: 'Price: High' },
  { key: 'NEWEST', label: 'Newest' },
];

export function SearchCategoriesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const twoColumns = width >= 340;

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >();
  const [organicOnly, setOrganicOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('RELEVANCE');
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    void AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setHistory(parsed.filter((x): x is string => typeof x === 'string'));
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = search.trim();
      setDebouncedSearch(trimmed);
      if (trimmed.length >= 2) {
        setHistory((prev) => {
          const next = [
            trimmed,
            ...prev.filter((h) => h.toLowerCase() !== trimmed.toLowerCase()),
          ].slice(0, 6);
          void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(
            () => undefined,
          );
          return next;
        });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const produceQuery = useProduceList({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    organic: organicOnly ? true : undefined,
  });
  const { addToCart } = useCartMutations();
  const { colors, radii } = FarmoraTheme;

  const sortedItems = useMemo(() => {
    const list = [...(produceQuery.data ?? [])];
    if (sortBy === 'PRICE_LOW') {
      list.sort(
        (a, b) =>
          getEffectiveUnitPrice(a.priceInr, a.discountPercent) -
          getEffectiveUnitPrice(b.priceInr, b.discountPercent),
      );
    } else if (sortBy === 'PRICE_HIGH') {
      list.sort(
        (a, b) =>
          getEffectiveUnitPrice(b.priceInr, b.discountPercent) -
          getEffectiveUnitPrice(a.priceInr, a.discountPercent),
      );
    } else if (sortBy === 'NEWEST') {
      list.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }
    return list;
  }, [produceQuery.data, sortBy]);

  const rows: ProduceItem[][] = useMemo(() => {
    const result: ProduceItem[][] = [];
    if (twoColumns) {
      for (let i = 0; i < sortedItems.length; i += 2) {
        result.push(sortedItems.slice(i, i + 2));
      }
    } else {
      for (const item of sortedItems) result.push([item]);
    }
    return result;
  }, [sortedItems, twoColumns]);

  const handleAdd = async (item: ProduceItem) => {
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
    }
  };

  const clearHistory = () => {
    setHistory([]);
    void AsyncStorage.removeItem(HISTORY_KEY).catch(() => undefined);
  };

  const activeFilters =
    Boolean(selectedCategory) || organicOnly || debouncedSearch.length > 0;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.cream }}
    >
      <ScreenHeader
        tone="light"
        title="Categories & Search"
        subtitle="Browse by category, filter, and sort"
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Search Input */}
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.lightBackground,
              borderColor: '#E5E5E5',
              borderRadius: radii.md,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={TEXT_SECONDARY} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search tomatoes, spinach, rice, mangoes..."
            placeholderTextColor={TEXT_SECONDARY}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={TEXT_SECONDARY} />
            </Pressable>
          ) : null}
        </View>

        {/* Recent Searches */}
        {!search.trim() && history.length > 0 ? (
          <View style={styles.chipSection}>
            <View style={styles.chipHeader}>
              <Text style={styles.chipTitle}>Recent Searches</Text>
              <Pressable onPress={clearHistory} hitSlop={6}>
                <Text style={styles.clearLink}>Clear</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {history.map((term) => (
                <Pressable
                  key={term}
                  onPress={() => setSearch(term)}
                  style={styles.historyChip}
                >
                  <Ionicons
                    name="time-outline"
                    size={13}
                    color={TEXT_SECONDARY}
                  />
                  <Text style={styles.historyChipText}>{term}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Quick Suggestions */}
        {!search.trim() ? (
          <View style={styles.chipSection}>
            <Text style={styles.chipTitle}>Popular Searches</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {SUGGESTIONS.map((term) => (
                <Pressable
                  key={term}
                  onPress={() => setSearch(term)}
                  style={styles.suggestionChip}
                >
                  <Text style={styles.suggestionText}>{term}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Compact Category Tiles */}
        <CategoryPills
          selected={selectedCategory}
          onSelect={setSelectedCategory}
        />

        {/* Category Quick Cards (hidden when typing a search query) */}
        {!debouncedSearch && !selectedCategory ? (
          <View style={styles.categoryGrid}>
            {CATEGORIES.map((category) => {
              const meta = CATEGORY_VISUALS[category];
              const thumb = CATEGORY_IMAGES[category];
              return (
                <Pressable
                  key={category}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/products',
                      params: { category },
                    })
                  }
                  style={styles.categoryTile}
                >
                  <View style={[styles.tileIcon, { backgroundColor: meta.tint }]}>
                    {thumb ? (
                      <Image
                        source={thumb}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons
                        name={meta.icon as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={colors.forestGreen}
                      />
                    )}
                  </View>
                  <Text style={styles.tileLabel} numberOfLines={1}>
                    {meta.label}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={TEXT_SECONDARY}
                  />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Organic Filter + Sort Controls */}
        <View style={styles.organicToggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.filterTitle}>Certified Organic Only</Text>
            <Text style={styles.filterSubtitle}>
              Show naturally grown farm produce
            </Text>
          </View>
          <Switch
            value={organicOnly}
            onValueChange={setOrganicOnly}
            trackColor={{ false: '#E5E5E5', true: colors.forestGreen }}
            thumbColor={colors.white}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setSortBy(opt.key)}
                style={[
                  styles.sortChip,
                  {
                    backgroundColor: active ? colors.forestGreen : colors.white,
                    borderColor: active ? colors.forestGreen : '#E5E5E5',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortChipText,
                    { color: active ? colors.white : TEXT_PRIMARY },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Results Grid */}
        <View style={{ gap: 12 }}>
          <View style={styles.resultsHeader}>
            <Text style={styles.resultsTitle}>
              {activeFilters ? 'Filtered Results' : 'All Harvest'} (
              {sortedItems.length})
            </Text>
            {activeFilters ? (
              <Pressable
                onPress={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setSelectedCategory(undefined);
                  setOrganicOnly(false);
                }}
                hitSlop={6}
              >
                <Text style={styles.clearLink}>Reset</Text>
              </Pressable>
            ) : null}
          </View>

          {produceQuery.isLoading ? (
            <StateView mode="loading" title="Searching Harvest..." />
          ) : produceQuery.isError ? (
            <StateView
              mode="error"
              title="Search Failed"
              actionLabel="Retry"
              onAction={() => void produceQuery.refetch()}
            />
          ) : sortedItems.length === 0 ? (
            <StateView
              mode="empty"
              title="No Matching Produce"
              message="Try another keyword or turn off filters."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setDebouncedSearch('');
                setSelectedCategory(undefined);
                setOrganicOnly(false);
              }}
            />
          ) : (
            <View style={{ gap: 12 }}>
              {rows.map((row, idx) => (
                <View key={row[0]?.id ?? idx} style={styles.gridRow}>
                  {row.map((item) => (
                    <View key={item.id} style={styles.gridCell}>
                      <ProduceCard
                        item={item}
                        adding={addToCart.isPending}
                        onPress={() =>
                          router.push({
                            pathname: '/(customer)/products/[id]',
                            params: { id: item.id },
                          })
                        }
                        onAdd={() => void handleAdd(item)}
                      />
                    </View>
                  ))}
                  {twoColumns && row.length === 1 ? (
                    <View style={styles.gridCell} />
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 10,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: TEXT_PRIMARY,
    fontSize: 13.5,
  },
  chipSection: {
    gap: 8,
  },
  chipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipTitle: {
    color: TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: '700',
  },
  clearLink: {
    color: '#0C831F',
    fontSize: 12.5,
    fontWeight: '600',
  },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  historyChipText: {
    color: TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: '500',
  },
  suggestionChip: {
    backgroundColor: '#F5F5F5',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  suggestionText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '600',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryTile: {
    width: '48.4%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 14,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileLabel: {
    flex: 1,
    color: TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: '600',
  },
  organicToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  filterTitle: {
    color: TEXT_PRIMARY,
    fontSize: 13.5,
    fontWeight: '600',
  },
  filterSubtitle: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  sortChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  sortChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultsTitle: {
    color: TEXT_PRIMARY,
    fontSize: 16,
    fontWeight: '700',
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridCell: {
    flex: 1,
  },
});
