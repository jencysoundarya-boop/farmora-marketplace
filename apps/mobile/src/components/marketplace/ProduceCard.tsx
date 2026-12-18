import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { formatInr, formatUnit } from '@/utils/format';
import { FarmoraBadge } from '../ui/FarmoraBadge';

interface ProduceCardProps {
  item: ProduceItem;
  onPress: () => void;
  onAdd?: () => void;
  adding?: boolean;
  compact?: boolean;
}

export function ProduceCard({
  item,
  onPress,
  onAdd,
  adding = false,
  compact = false,
}: ProduceCardProps) {
  const { colors, radii, spacing, typography, shadows } = FarmoraTheme;
  const visual = CATEGORY_VISUALS[item.category];
  const outOfStock = Number(item.availableQty) <= 0 || !item.isAvailable;
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadows.card,
        {
          backgroundColor: colors.white,
          borderColor: colors.sageGreen,
          borderRadius: radii.lg,
          padding: spacing.md,
          width: compact ? 176 : '100%',
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.imageBox,
          {
            backgroundColor: visual?.tint ?? colors.cream,
            borderRadius: radii.md,
            height: compact ? 110 : 132,
          },
        ]}
      >
        {item.imageUrl && !imageFailed ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.image}
            contentFit="cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <Ionicons
            name={(visual?.icon as keyof typeof Ionicons.glyphMap) ?? 'leaf-outline'}
            size={42}
            color={visual?.accent ?? colors.forestGreen}
          />
        )}

        <View style={styles.badgeOverlay}>
          {item.isOrganic ? (
            <FarmoraBadge label="Organic" tone="gold" />
          ) : null}
        </View>
      </View>

      <View style={{ marginTop: spacing.sm, gap: 4, flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{
            color: colors.forestGreen,
            fontSize: typography.fontSize.base,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          {item.name}
        </Text>

        <Text
          numberOfLines={1}
          style={{
            color: colors.primaryGreen,
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.medium,
          }}
        >
          {item.farmer.farmName}
        </Text>

        <View style={styles.footerRow}>
          <View>
            {Number(item.discountPercent ?? 0) > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text
                  style={{
                    color: colors.darkText,
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatInr(
                    Number(item.priceInr) *
                      (1 - Number(item.discountPercent ?? 0) / 100),
                  )}
                </Text>
                <Text
                  style={{
                    color: '#7A8C80',
                    fontSize: typography.fontSize.xs,
                    textDecorationLine: 'line-through',
                  }}
                >
                  {formatInr(item.priceInr)}
                </Text>
              </View>
            ) : (
              <Text
                style={{
                  color: colors.darkText,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(item.priceInr)}
              </Text>
            )}
            <Text
              style={{
                color: outOfStock ? colors.danger : '#5B6E61',
                fontSize: typography.fontSize.xs,
              }}
            >
              {outOfStock ? 'Out of stock' : `per ${formatUnit(item.unit)}`}
            </Text>
          </View>

          {onAdd ? (
            <Pressable
              onPress={onAdd}
              disabled={outOfStock || adding}
              style={({ pressed }) => [
                styles.addButton,
                {
                  backgroundColor: outOfStock
                    ? colors.sageGreen
                    : colors.primaryGreen,
                  borderRadius: radii.md,
                  opacity: pressed || adding ? 0.75 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons
                name={outOfStock ? 'close' : 'add'}
                size={20}
                color={outOfStock ? colors.darkText : colors.white}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  imageBox: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badgeOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  footerRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
