import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';
import type { FarmerSummary } from '@/types/marketplace';
import { FarmoraBadge } from '../ui/FarmoraBadge';

interface FarmCardProps {
  farmer: FarmerSummary;
  onPress: () => void;
}

export function FarmCard({ farmer, onPress }: FarmCardProps) {
  const { colors, radii, spacing, typography, shadows } = FarmoraTheme;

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
          padding: spacing.lg,
          gap: spacing.sm,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.avatar, { backgroundColor: colors.sageGreen }]}>
          <Ionicons name="leaf" size={20} color={colors.forestGreen} />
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
    gap: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
