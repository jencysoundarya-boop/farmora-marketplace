import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { FarmerSummary } from '@/types/marketplace';
import { getFarmFallbackCover } from '@/utils/brand-assets';
import { FarmoraBadge } from '../ui/FarmoraBadge';

interface FarmCardProps {
  farmer: FarmerSummary;
  onPress: () => void;
}

export function FarmCard({ farmer, onPress }: FarmCardProps) {
  const { colors, radii, spacing, typography, shadows } = FarmoraTheme;
  const [coverFailed, setCoverFailed] = useState(false);
  const coverUri = resolveMediaUrl(farmer.coverImageUrl);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadows.card,
        {
          backgroundColor: colors.cream,
          borderColor: colors.sageGreen,
          borderRadius: radii.lg,
          padding: spacing.md,
          gap: spacing.sm,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: colors.white, borderColor: colors.sageGreen },
          ]}
        >
          <Image
            source={
              coverUri && !coverFailed
                ? { uri: coverUri }
                : getFarmFallbackCover(farmer.id || farmer.farmName)
            }
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            onError={() => setCoverFailed(true)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              color: colors.forestGreen,
              fontSize: typography.fontSize.base,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            {farmer.farmName}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              color: colors.primaryGreen,
              fontSize: typography.fontSize.xs,
            }}
          >
            {farmer.locationName}
          </Text>
        </View>
        {farmer.isVerified ? (
          <FarmoraBadge label="Verified Farm" tone="forest" />
        ) : null}
      </View>

      {farmer.bio ? (
        <Text
          numberOfLines={2}
          style={{
            color: colors.darkText,
            fontSize: typography.fontSize.xs,
            lineHeight: typography.lineHeight.xs,
            opacity: 0.85,
          }}
        >
          {farmer.bio}
        </Text>
      ) : null}

      {farmer._count ? (
        <Text
          style={{
            color: colors.primaryGreen,
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.semibold,
          }}
        >
          {farmer._count.produceItems} fresh items listed
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
