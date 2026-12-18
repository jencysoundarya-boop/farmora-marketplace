import type { ProduceCategory } from '@farmora/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
import { getCategoryLabel } from '@/utils/format';

export function ProductListingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: ProduceCategory }>();
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >(params.category);

  const { width } = useWindowDimensions();
  const twoColumns = width >= 360;

  const produceQuery = useProduceList({ category: selectedCategory });
  const { addToCart } = useCartMutations();
  const { colors, spacing } = FarmoraTheme;

  const handleAdd = async (id: string, name: string) => {
    try {
      await addToCart.mutateAsync({ produceItemId: id, quantity: 1 });
      Alert.alert('Added to Cart', `${name} added to your basket.`);
    } catch (err) {
      Alert.alert(
        'Cannot Add Item',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title={
          selectedCategory ? getCategoryLabel(selectedCategory) : 'All Produce'
        }
        subtitle="Fresh daily farm listings"
        showBack
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={produceQuery.isRefetching}
            onRefresh={() => void produceQuery.refetch()}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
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
        ) : !produceQuery.data || produceQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Produce Listed"
            message="No items match this category right now."
            actionLabel="Show All"
            onAction={() => setSelectedCategory(undefined)}
          />
        ) : (
          <View style={styles.grid}>
            {produceQuery.data.map((item) => (
              <View
                key={item.id}
                style={{ width: twoColumns ? '48%' : '100%' }}
              >
                <ProduceCard
                  item={item}
                  adding={addToCart.isPending}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/products/[id]',
                      params: { id: item.id },
                    })
                  }
                  onAdd={() => void handleAdd(item.id, item.name)}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
});
