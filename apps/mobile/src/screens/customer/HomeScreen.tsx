import { Ionicons } from '@expo/vector-icons';
import type { ProduceCategory } from '@farmora/types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPills } from '@/components/marketplace/CategoryPills';
import { FarmCard } from '@/components/marketplace/FarmCard';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraLogo } from '@/components/ui/FarmoraLogo';
import { StateView } from '@/components/ui/StateView';
import {
  useCartMutations,
  useFarmersList,
  useProduceList,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >();

  const produceQuery = useProduceList({ category: selectedCategory });
  const farmersQuery = useFarmersList();
  const { addToCart } = useCartMutations();

  const { colors, radii, spacing, typography } = FarmoraTheme;
  const firstName = user?.fullName?.split(' ')[0] ?? 'Friend';

  const handleQuickAdd = async (produceItemId: string, name: string) => {
    try {
      await addToCart.mutateAsync({ produceItemId, quantity: 1 });
      Alert.alert('Added to Basket', `${name} added to your cart.`);
    } catch (err) {
      Alert.alert(
        'Cannot Add Item',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    }
  };

  const refreshing = produceQuery.isRefetching || farmersQuery.isRefetching;
  const onRefresh = () => {
    void produceQuery.refetch();
    void farmersQuery.refetch();
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primaryGreen}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.xl,
        }}
      >
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: colors.forestGreen,
              borderRadius: radii.xl,
              padding: spacing.xl,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={styles.heroTop}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <FarmoraLogo variant="mark" size={34} badge />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
                  FARMORA · From Farm to Home
                </Text>
                <Text
                  style={{
                    color: colors.white,
                    fontSize: typography.fontSize['2xl'],
                    fontWeight: typography.fontWeight.bold,
                    marginTop: 2,
                  }}
                >
                  Hello, {firstName}
                </Text>
              </View>
            </View>
            <FarmoraBadge label="Fresh Harvest" tone="gold" />
          </View>

          <Text
            style={{
              color: colors.cream,
              fontSize: typography.fontSize.sm,
              lineHeight: typography.lineHeight.sm,
              opacity: 0.9,
            }}
          >
            Morning-picked vegetables, greens, fruits, and farm dairy delivered
            from regional growers.
          </Text>

          <Pressable
            onPress={() => router.push('/(customer)/(tabs)/search')}
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.white,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
                marginTop: spacing.xs,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.primaryGreen} />
            <Text style={{ color: '#6E8074', fontSize: typography.fontSize.sm }}>
              Search organic tomatoes, spinach, mangoes...
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={styles.sectionHeader}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Browse by Category
            </Text>
            <Pressable onPress={() => router.push('/(customer)/products')}>
              <Text
                style={{
                  color: colors.primaryGreen,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                View All
              </Text>
            </Pressable>
          </View>
          <CategoryPills
            selected={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </View>

        <View style={{ gap: spacing.md }}>
          <View style={styles.sectionHeader}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Fresh From Farms
            </Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(customer)/products',
                  params: selectedCategory ? { category: selectedCategory } : {},
                })
              }
            >
              <Text
                style={{
                  color: colors.primaryGreen,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                See Catalog
              </Text>
            </Pressable>
          </View>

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
                  : 'Check API connection.'
              }
              actionLabel="Retry"
              onAction={() => void produceQuery.refetch()}
            />
          ) : !produceQuery.data || produceQuery.data.length === 0 ? (
            <StateView
              mode="empty"
              title="No Harvest Found"
              message="Try clearing the category filter to view all available produce."
              actionLabel="Show All"
              onAction={() => setSelectedCategory(undefined)}
            />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md }}
            >
              {produceQuery.data.map((item) => (
                <ProduceCard
                  key={item.id}
                  item={item}
                  compact
                  adding={addToCart.isPending}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/products/[id]',
                      params: { id: item.id },
                    })
                  }
                  onAdd={() => void handleQuickAdd(item.id, item.name)}
                />
              ))}
            </ScrollView>
          )}
        </View>

        <View style={{ gap: spacing.md }}>
          <Text
            style={{
              color: colors.forestGreen,
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            Partner Farms
          </Text>

          {farmersQuery.isLoading ? (
            <StateView mode="loading" title="Loading Farms" />
          ) : farmersQuery.isError ? (
            <StateView
              mode="error"
              title="Could Not Load Farms"
              actionLabel="Retry"
              onAction={() => void farmersQuery.refetch()}
            />
          ) : !farmersQuery.data || farmersQuery.data.length === 0 ? (
            <StateView
              mode="empty"
              title="No Farms Available Yet"
              message="Verified partner farms will appear here."
            />
          ) : (
            <View style={{ gap: spacing.md }}>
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
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCard: {},
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
