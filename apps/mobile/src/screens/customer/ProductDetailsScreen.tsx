import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useCartMutations,
  useProduceDetail,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import {
  formatDateShort,
  formatInr,
  formatQuantity,
  formatUnit,
  getCategoryLabel,
  getEffectiveUnitPrice,
} from '@/utils/format';

export function ProductDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [quantity, setQuantity] = useState(1);
  const [imageFailed, setImageFailed] = useState(false);

  const produceQuery = useProduceDetail(id ?? '');
  const { addToCart } = useCartMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const item = produceQuery.data;
  const minQty = item?.minOrderQty
    ? Math.max(1, Math.ceil(Number(item.minOrderQty)))
    : 1;
  const maxQty = item
    ? Math.max(minQty, Math.floor(Number(item.availableQty)))
    : 1;
  const effectivePrice = item
    ? getEffectiveUnitPrice(item.priceInr, item.discountPercent)
    : 0;
  const hasDiscount = item ? Number(item.discountPercent ?? 0) > 0 : false;
  const effectiveQty = Math.max(minQty, quantity);

  const handleAddToCart = async () => {
    if (!item) return;
    try {
      await addToCart.mutateAsync({
        produceItemId: item.id,
        quantity: effectiveQty,
      });
      Alert.alert(
        'Added to Cart',
        `${effectiveQty} ${formatUnit(item.unit)} of ${item.name} added.`,
        [
          { text: 'Keep Shopping', style: 'cancel' },
          {
            text: 'Go to Cart',
            onPress: () => router.push('/(customer)/(tabs)/cart'),
          },
        ],
      );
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
              gap: spacing.lg,
            }}
          >
            <View
              style={[
                styles.heroImageBox,
                {
                  backgroundColor:
                    CATEGORY_VISUALS[item.category]?.tint ?? colors.cream,
                  borderRadius: radii.xl,
                },
              ]}
            >
              {item.imageUrl && !imageFailed ? (
                <Image
                  source={{ uri: item.imageUrl }}
                  style={styles.heroImage}
                  contentFit="cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <Ionicons
                  name={
                    (CATEGORY_VISUALS[item.category]?.icon as keyof typeof Ionicons.glyphMap) ??
                    'leaf-outline'
                  }
                  size={72}
                  color={
                    CATEGORY_VISUALS[item.category]?.accent ?? colors.forestGreen
                  }
                />
              )}
            </View>

            <View style={{ gap: spacing.xs }}>
              <View style={styles.badgesRow}>
                {item.isOrganic ? (
                  <FarmoraBadge label="Certified Organic" tone="gold" />
                ) : null}
                <FarmoraBadge
                  label={getCategoryLabel(item.category)}
                  tone="sage"
                />
              </View>

              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize['2xl'],
                  fontWeight: typography.fontWeight.bold,
                  marginTop: spacing.xs,
                }}
              >
                {item.name}
              </Text>

              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text
                  style={{
                    color: colors.primaryGreen,
                    fontSize: typography.fontSize.xl,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatInr(effectivePrice)} / {formatUnit(item.unit)}
                </Text>
                {hasDiscount ? (
                  <Text
                    style={{
                      color: '#5B6E61',
                      fontSize: typography.fontSize.sm,
                      textDecorationLine: 'line-through',
                    }}
                  >
                    {formatInr(item.priceInr)}
                  </Text>
                ) : null}
              </View>
            </View>

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <View style={styles.metaRow}>
                <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.sm }}>
                  Available Stock
                </Text>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.sm,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatQuantity(item.availableQty, item.unit)}
                </Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.sm }}>
                  Harvest Date
                </Text>
                <Text
                  style={{
                    color: colors.darkText,
                    fontSize: typography.fontSize.sm,
                    fontWeight: typography.fontWeight.semibold,
                  }}
                >
                  {formatDateShort(item.harvestedAt)}
                </Text>
              </View>
            </FarmoraCard>

            {item.description ? (
              <FarmoraCard style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  About This Harvest
                </Text>
                <Text
                  style={{
                    color: colors.darkText,
                    fontSize: typography.fontSize.sm,
                    lineHeight: typography.lineHeight.sm,
                  }}
                >
                  {item.description}
                </Text>
              </FarmoraCard>
            ) : null}

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(customer)/farms/[id]',
                  params: { id: item.farmer.id },
                })
              }
            >
              <FarmoraCard style={styles.farmLinkRow}>
                <View style={[styles.farmIcon, { backgroundColor: colors.sageGreen }]}>
                  <Ionicons name="leaf" size={20} color={colors.forestGreen} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.base,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {item.farmer.farmName}
                  </Text>
                  <Text style={{ color: colors.primaryGreen, fontSize: typography.fontSize.xs }}>
                    {item.farmer.locationName} · Tap to view farm
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.primaryGreen}
                />
              </FarmoraCard>
            </Pressable>
          </ScrollView>

          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.white,
                borderTopColor: colors.sageGreen,
                padding: spacing.lg,
                gap: spacing.md,
              },
            ]}
          >
            <View
              style={[
                styles.stepper,
                {
                  borderColor: colors.sageGreen,
                  borderRadius: radii.md,
                  backgroundColor: colors.cream,
                },
              ]}
            >
              <Pressable
                onPress={() => setQuantity((q) => Math.max(minQty, q - 1))}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={18} color={colors.forestGreen} />
              </Pressable>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                  minWidth: 28,
                  textAlign: 'center',
                }}
              >
                {effectiveQty}
              </Text>
              <Pressable
                onPress={() =>
                  setQuantity((q) => Math.min(maxQty, Math.max(minQty, q) + 1))
                }
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={18} color={colors.forestGreen} />
              </Pressable>
            </View>

            <View style={{ flex: 1 }}>
              <FarmoraButton
                label={`Add · ${formatInr(effectivePrice * effectiveQty)}`}
                onPress={() => void handleAddToCart()}
                loading={addToCart.isPending}
                disabled={Number(item.availableQty) <= 0 || !item.isAvailable}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroImageBox: {
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  farmLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  farmIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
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
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
