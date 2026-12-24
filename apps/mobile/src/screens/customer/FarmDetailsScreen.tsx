import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProduceCard } from '@/components/marketplace/ProduceCard';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useCartMutations,
  useFarmerDetail,
} from '@/hooks/useMarketplaceQueries';
import { ApiError, resolveMediaUrl } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import { getFarmFallbackCover } from '@/utils/brand-assets';

export function FarmDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const farmerQuery = useFarmerDetail(id ?? '');
  const { addToCart } = useCartMutations();
  const [coverFailed, setCoverFailed] = useState(false);
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const farmer = farmerQuery.data;
  const coverUri = resolveMediaUrl(farmer?.coverImageUrl);

  const handleAdd = async (produceItemId: string, name: string) => {
    try {
      await addToCart.mutateAsync({ produceItemId, quantity: 1 });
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
        title={farmer?.farmName ?? 'Farm Details'}
        subtitle={farmer?.locationName}
        showBack
      />

      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {farmerQuery.isLoading ? (
          <StateView mode="loading" title="Loading Farm Profile..." />
        ) : farmerQuery.isError || !farmer ? (
          <StateView
            mode="error"
            title="Could Not Load Farm"
            actionLabel="Retry"
            onAction={() => void farmerQuery.refetch()}
          />
        ) : (
          <>
            <View
              style={[
                styles.heroBannerWrap,
                { borderRadius: radii.lg, borderColor: colors.sageGreen },
              ]}
            >
              <Image
                source={
                  coverUri && !coverFailed
                    ? { uri: coverUri }
                    : getFarmFallbackCover(farmer.id || farmer.farmName)
                }
                style={styles.heroBannerImg}
                contentFit="cover"
                onError={() => setCoverFailed(true)}
              />
            </View>

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <View style={styles.headerRow}>
                <View style={[styles.avatar, { backgroundColor: colors.sageGreen }]}>
                  <Ionicons name="leaf" size={26} color={colors.forestGreen} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.xl,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {farmer.farmName}
                  </Text>
                  <Text style={{ color: colors.primaryGreen, fontSize: typography.fontSize.sm }}>
                    {farmer.locationName}
                  </Text>
                </View>
                {farmer.isVerified ? (
                  <FarmoraBadge label="Verified" tone="forest" />
                ) : null}
              </View>

              {farmer.user?.fullName ? (
                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                  Grower: {farmer.user.fullName}
                </Text>
              ) : null}

              {farmer.bio ? (
                <Text
                  style={{
                    color: colors.darkText,
                    fontSize: typography.fontSize.sm,
                    lineHeight: typography.lineHeight.sm,
                  }}
                >
                  {farmer.bio}
                </Text>
              ) : null}
            </FarmoraCard>

            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Fresh Produce From This Farm ({farmer.produceItems.length})
            </Text>

            {farmer.produceItems.length === 0 ? (
              <StateView
                mode="empty"
                title="No Active Harvests"
                message="This farm currently has no active produce listings."
              />
            ) : (
              <View style={{ gap: spacing.md }}>
                {farmer.produceItems.map((item) => (
                  <ProduceCard
                    key={item.id}
                    item={{ ...item, farmer }}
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
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroBannerWrap: {
    width: '100%',
    aspectRatio: 12 / 5,
    overflow: 'hidden',
    borderWidth: 1,
  },
  heroBannerImg: {
    width: '100%',
    height: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
