import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { StateView } from '@/components/ui/StateView';
import {
  useFarmerProduceList,
  useFarmerProduceMutations,
} from '@/hooks/useFarmerQueries';
import { ApiError } from '@/services/api-client';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { formatInr, formatQuantity, formatUnit } from '@/utils/format';

type ProductFilter = 'all' | 'active' | 'low_stock' | 'out_of_stock' | 'inactive';

const FILTERS: Array<{ label: string; value: ProductFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Low Stock', value: 'low_stock' },
  { label: 'Out of Stock', value: 'out_of_stock' },
  { label: 'Inactive', value: 'inactive' },
];

export function FarmerProductsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<ProductFilter>('all');
  const [search, setSearch] = useState('');
  const productsQuery = useFarmerProduceList({
    filter,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const { updateProduce, deleteProduce } = useFarmerProduceMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const handleToggleActive = async (item: ProduceItem) => {
    try {
      await updateProduce.mutateAsync({
        id: item.id,
        input: { isAvailable: !item.isAvailable },
      });
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Unable to update availability.',
      );
    }
  };

  const confirmDelete = (item: ProduceItem) => {
    Alert.alert(
      'Delete Product?',
      `Remove "${item.name}" from your storefront? Past customer order records stay preserved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteProduce.mutateAsync(item.id);
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof ApiError
                  ? err.message
                  : 'Unable to delete product.',
              );
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.forestGreen,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          },
        ]}
      >
        <View style={styles.rowBetween}>
          <View>
            <Text
              style={{
                color: colors.white,
                fontSize: typography.fontSize.xl,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Farm Products &amp; Stock
            </Text>
            <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
              Add listings, pricing, discounts, and live inventory
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(farmer)/products/new')}
            style={[
              styles.addPill,
              {
                backgroundColor: colors.accentGold,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <Ionicons name="add" size={16} color={colors.darkText} />
            <Text
              style={{
                color: colors.darkText,
                fontWeight: typography.fontWeight.bold,
                fontSize: typography.fontSize.xs,
              }}
            >
              Add Product
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={productsQuery.isRefetching}
            onRefresh={() => void productsQuery.refetch()}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.md,
        }}
      >
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.white,
              borderColor: colors.sageGreen,
              borderRadius: radii.md,
              paddingHorizontal: spacing.md,
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color="#757575" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search products or subcategory..."
            placeholderTextColor="#8AA092"
            style={[styles.searchInput, { color: colors.darkText }]}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm }}
        >
          {FILTERS.map((f) => {
            const active = filter === f.value;
            return (
              <Pressable
                key={f.value}
                onPress={() => setFilter(f.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.forestGreen : colors.white,
                    borderColor: active ? colors.forestGreen : colors.sageGreen,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.white : colors.darkText,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.semibold,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {productsQuery.isLoading ? (
          <StateView mode="loading" title="Loading Your Products..." />
        ) : productsQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Products"
            actionLabel="Retry"
            onAction={() => void productsQuery.refetch()}
          />
        ) : !productsQuery.data || productsQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Products Match"
            message="Add fresh produce from your harvest so customers can place COD orders."
            actionLabel="Add First Product"
            onAction={() => router.push('/(farmer)/products/new')}
          />
        ) : (
          productsQuery.data.map((item) => {
            const visual = CATEGORY_VISUALS[item.category];
            const outOfStock = Number(item.availableQty) <= 0;
            const lowStock =
              !outOfStock &&
              Number(item.availableQty) <= Number(item.lowStockThreshold ?? 5);
            const discountPct = Number(item.discountPercent ?? 0);
            const effectivePrice =
              discountPct > 0
                ? Number(item.priceInr) * (1 - discountPct / 100)
                : Number(item.priceInr);

            return (
              <FarmoraCard key={item.id} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <View
                    style={[
                      styles.thumb,
                      {
                        backgroundColor: visual?.tint ?? colors.cream,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    {item.imageUrl ? (
                      <Image
                        source={{ uri: item.imageUrl }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons
                        name={
                          (visual?.icon as keyof typeof Ionicons.glyphMap) ??
                          'leaf-outline'
                        }
                        size={28}
                        color={visual?.accent ?? colors.forestGreen}
                      />
                    )}
                  </View>

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.forestGreen,
                          fontSize: typography.fontSize.base,
                          fontWeight: typography.fontWeight.bold,
                          flex: 1,
                        }}
                      >
                        {item.name}
                      </Text>
                      <FarmoraBadge
                        label={item.isAvailable ? 'Active' : 'Inactive'}
                        tone={item.isAvailable ? 'forest' : 'sage'}
                      />
                    </View>

                    <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                      {visual?.label ?? item.category}
                      {item.subcategory ? ` · ${item.subcategory}` : ''}
                    </Text>

                    <View style={styles.rowBetween}>
                      <Text
                        style={{
                          color: colors.darkText,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {formatInr(effectivePrice)} / {formatUnit(item.unit)}
                        {discountPct > 0 ? ` (${discountPct}% off)` : ''}
                      </Text>
                      <Text
                        style={{
                          color: outOfStock
                            ? colors.danger
                            : lowStock
                              ? colors.forestGreen
                              : '#757575',
                          fontSize: typography.fontSize.xs,
                          fontWeight: typography.fontWeight.semibold,
                        }}
                      >
                        {outOfStock
                          ? 'Out of Stock'
                          : `${formatQuantity(item.availableQty, item.unit)} left`}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                  <View style={{ flex: 1 }}>
                    <FarmoraButton
                      label="Edit & Stock"
                      onPress={() =>
                        router.push({
                          pathname: '/(farmer)/products/[id]',
                          params: { id: item.id },
                        })
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FarmoraButton
                      label={item.isAvailable ? 'Deactivate' : 'Activate'}
                      variant="secondary"
                      onPress={() => void handleToggleActive(item)}
                    />
                  </View>
                  <Pressable
                    onPress={() => confirmDelete(item)}
                    style={[
                      styles.deleteIconBtn,
                      {
                        borderColor: colors.sageGreen,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.danger}
                    />
                  </Pressable>
                </View>
              </FarmoraCard>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {},
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchBox: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  filterChip: {
    borderWidth: 1,
  },
  thumb: {
    width: 68,
    height: 68,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    width: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
