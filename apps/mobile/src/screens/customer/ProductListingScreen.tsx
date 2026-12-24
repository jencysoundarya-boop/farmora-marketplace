import { Ionicons } from '@expo/vector-icons';
import type { ProduceCategory } from '@farmora/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
import { FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { getCategoryLabel } from '@/utils/format';

const TEXT_SECONDARY = '#757575';

export function ProductListingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: ProduceCategory }>();
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >(params.category);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { width } = useWindowDimensions();
  const twoColumns = width >= 340;

  const produceQuery = useProduceList({
    category: selectedCategory,
    search: debouncedSearch || undefined,
  });
  const { addToCart } = useCartMutations();
  const { colors, radii } = FarmoraTheme;

  const handleAdd = async (item: ProduceItem) => {
    try {
      const qty = item.minOrderQty
        ? Math.max(1, Math.ceil(Number(item.minOrderQty)))
        : 1;
      await addToCart.mutateAsync({ produceItemId: item.id, quantity: qty });
      Alert.alert('Added to Cart', `${item.name} added to your basket.`);
    } catch (err) {
      Alert.alert(
        'Cannot Add Item',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    }
  };

  const items = produceQuery.data ?? [];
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
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.cream }}
    >
      <ScreenHeader
        tone="light"
        title={
          selectedCategory ? getCategoryLabel(selectedCategory) : 'All Products'
        }
        subtitle={`${items.length} fresh farm item${items.length === 1 ? '' : 's'}`}
        showBack
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={produceQuery.isRefetching}
            onRefresh={() => void produceQuery.refetch()}
            tintColor={colors.forestGreen}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Clean Inline Search Bar */}
        <View
          style={[
            styles.searchBar,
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
            placeholder="Search fresh produce..."
            placeholderTextColor={TEXT_SECONDARY}
            style={styles.searchInput}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={TEXT_SECONDARY} />
            </Pressable>
          ) : null}
        </View>

        <CategoryPills
          selected={selectedCategory}
          onSelect={setSelectedCategory}
        />

        {produceQuery.isLoading ? (
          <StateView mode="loading" title="Loading Catalog..." />
        ) : produceQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Catalog"
            actionLabel="Retry"
            onAction={() => void produceQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <StateView
            mode="empty"
            title="No Produce Found"
            message="Try clearing your search or choosing another category."
            actionLabel="Show All"
            onAction={() => {
              setSelectedCategory(undefined);
              setSearch('');
            }}
          />
        ) : (
          <View style={styles.gridRows}>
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: '#212121',
    fontSize: 13.5,
  },
  gridRows: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridCell: {
    flex: 1,
  },
});
