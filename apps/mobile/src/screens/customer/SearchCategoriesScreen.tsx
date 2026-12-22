import { Ionicons } from '@expo/vector-icons';
import { ProduceCategory } from '@farmora/types';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPills } from '@/components/marketplace/CategoryPills';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { StateView } from '@/components/ui/StateView';
import { useCartMutations, useProduceList } from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';

const CATEGORIES = Object.values(ProduceCategory);

export function SearchCategoriesScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    ProduceCategory | undefined
  >();
  const [organicOnly, setOrganicOnly] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const produceQuery = useProduceList({
    search: debouncedSearch,
    category: selectedCategory,
    organic: organicOnly ? true : undefined,
  });
  const { addToCart } = useCartMutations();

  const { colors, radii, spacing, typography } = FarmoraTheme;

  const handleAdd = async (id: string, name: string) => {
    try {
      await addToCart.mutateAsync({ produceItemId: id, quantity: 1 });
      Alert.alert('Added to Cart', `${name} added to your basket.`);
    } catch (err) {
      Alert.alert(
        'Unable to Add',
        err instanceof ApiError ? err.message : 'Please try again.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        <Text
          style={{
            color: colors.forestGreen,
            fontSize: typography.fontSize['2xl'],
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Search &amp; Categories
        </Text>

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
          <Ionicons name="search" size={18} color={colors.primaryGreen} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search fresh produce..."
            placeholderTextColor="#7C8D82"
            style={[
              styles.searchInput,
              { color: colors.darkText, fontSize: typography.fontSize.base },
            ]}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="#7C8D82" />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.organicToggleRow}>
          <View>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Certified Organic Only
            </Text>
            <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
              Filter naturally grown harvests
            </Text>
          </View>
          <Switch
            value={organicOnly}
            onValueChange={setOrganicOnly}
            trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
            thumbColor={colors.white}
          />
        </View>

        <CategoryPills
          selected={selectedCategory}
          onSelect={setSelectedCategory}
        />

        <View style={styles.categoryGrid}>
          {CATEGORIES.map((category) => {
            const meta = CATEGORY_VISUALS[category];
            const active = selectedCategory === category;
            return (
              <Pressable
                key={category}
                onPress={() =>
                  router.push({
                    pathname: '/(customer)/products',
                    params: { category },
                  })
                }
                style={[
                  styles.categoryTile,
                  {
                    backgroundColor: active ? colors.sageGreen : colors.white,
                    borderColor: active ? colors.primaryGreen : colors.sageGreen,
                    borderRadius: radii.md,
                    padding: spacing.md,
                  },
                ]}
              >
                <View
                  style={[styles.tileIcon, { backgroundColor: meta.tint }]}
                >
                  <Ionicons
                    name={meta.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={meta.accent}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: spacing.md }}>
          <Text
            style={{
              color: colors.forestGreen,
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            Results ({produceQuery.data?.length ?? 0})
          </Text>

          {produceQuery.isLoading ? (
            <StateView mode="loading" title="Searching Harvest..." />
          ) : produceQuery.isError ? (
            <StateView
              mode="error"
              title="Search Failed"
              actionLabel="Retry"
              onAction={() => void produceQuery.refetch()}
            />
          ) : !produceQuery.data || produceQuery.data.length === 0 ? (
            <StateView
              mode="empty"
              title="No Matching Produce"
              message="Try another keyword or turn off filters."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setSelectedCategory(undefined);
                setOrganicOnly(false);
              }}
            />
          ) : (
            <View style={{ gap: spacing.md }}>
              {produceQuery.data.map((item) => (
                <ProduceCard
                  key={item.id}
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
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
  },
  organicToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F8F1',
    borderWidth: 1,
    borderColor: '#DCE8D5',
    borderRadius: 12,
    padding: 12,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryTile: {
    width: '48%',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
