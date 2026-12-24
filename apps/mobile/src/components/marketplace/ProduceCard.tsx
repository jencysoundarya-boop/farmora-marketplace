import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '@/services/api-client';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceItem } from '@/types/marketplace';
import { CATEGORY_IMAGES, FARMORA_BADGE_IMAGES } from '@/utils/brand-assets';
import {
  formatInr,
  formatUnit,
  getEffectiveUnitPrice,
} from '@/utils/format';

interface ProduceCardProps {
  item: ProduceItem;
  onPress: () => void;
  onAdd?: () => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
  cartQuantity?: number;
  adding?: boolean;
  compact?: boolean;
}

const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';

export function ProduceCard({
  item,
  onPress,
  onAdd,
  onIncrement,
  onDecrement,
  cartQuantity = 0,
  adding = false,
  compact = false,
}: ProduceCardProps) {
  const { colors, radii, shadows } = FarmoraTheme;
  const visual = CATEGORY_VISUALS[item.category];
  const outOfStock = Number(item.availableQty) <= 0 || !item.isAvailable;
  const discountPct = Number(item.discountPercent ?? 0);
  const hasDiscount = discountPct > 0;
  const effectivePrice = getEffectiveUnitPrice(
    item.priceInr,
    item.discountPercent,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const bounce = useRef(new Animated.Value(1)).current;
  const triggerBounce = () => {
    Animated.sequence([
      Animated.timing(bounce, {
        toValue: 0.9,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(bounce, {
        toValue: 1,
        useNativeDriver: true,
        speed: 24,
        bounciness: 10,
      }),
    ]).start();
  };
  const resolvedUri = resolveMediaUrl(item.imageUrl);
  const fallbackAsset =
    item.category === 'GRAINS_PULSES'
      ? FARMORA_BADGE_IMAGES.pulsesClean
      : CATEGORY_IMAGES[item.category];

  const qtyUnitLabel = `1 ${formatUnit(item.unit)}`;
  const inCart = cartQuantity > 0 && Boolean(onIncrement && onDecrement);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadows.card,
        {
          backgroundColor: colors.white,
          borderColor: inCart ? '#A9C8A6' : '#E5E5E5',
          borderRadius: radii.lg,
          width: compact ? 156 : '100%',
          opacity: pressed ? 0.96 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.imageBox,
          {
            backgroundColor: '#F5F5F5',
            borderRadius: radii.md,
            height: compact ? 112 : 124,
          },
        ]}
      >
        {resolvedUri && !imageFailed ? (
          <Image
            source={{ uri: resolvedUri }}
            style={styles.image}
            contentFit="cover"
            transition={140}
            onError={() => setImageFailed(true)}
          />
        ) : fallbackAsset ? (
          <Image
            source={fallbackAsset}
            style={styles.image}
            contentFit="cover"
          />
        ) : (
          <Ionicons
            name={(visual?.icon as keyof typeof Ionicons.glyphMap) ?? 'leaf-outline'}
            size={36}
            color={visual?.accent ?? colors.forestGreen}
          />
        )}

        {hasDiscount ? (
          <View style={styles.discountRibbon}>
            <Text style={styles.discountRibbonText}>
              {Math.round(discountPct)}% OFF
            </Text>
          </View>
        ) : item.isOrganic ? (
          <View style={styles.organicBadge}>
            <Ionicons name="leaf" size={9} color="#FFFFFF" />
            <Text style={styles.discountText}>Organic</Text>
          </View>
        ) : null}

        {outOfStock ? (
          <View style={styles.soldOutOverlay}>
            <Text style={styles.soldOutText}>Out of Stock</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.title}>
          {item.name}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.meta,
            { color: outOfStock ? colors.danger : TEXT_SECONDARY },
          ]}
        >
          {outOfStock ? 'Restocking soon' : qtyUnitLabel}
        </Text>

        <View style={styles.footerRow}>
          <View style={styles.priceCol}>
            <Text style={styles.price}>{formatInr(effectivePrice)}</Text>
            {hasDiscount ? (
              <Text style={styles.mrp}>{formatInr(item.priceInr)}</Text>
            ) : null}
          </View>

          {inCart ? (
            <Animated.View style={[styles.stepper, { transform: [{ scale: bounce }] }]}>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  triggerBounce();
                  onDecrement?.();
                }}
                disabled={adding}
                hitSlop={6}
                style={styles.stepBtn}
                accessibilityLabel={`Decrease ${item.name} quantity`}
              >
                <Ionicons name="remove" size={14} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.stepQty}>{cartQuantity}</Text>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  triggerBounce();
                  onIncrement?.();
                }}
                disabled={adding}
                hitSlop={6}
                style={styles.stepBtn}
                accessibilityLabel={`Increase ${item.name} quantity`}
              >
                <Ionicons name="add" size={14} color="#FFFFFF" />
              </Pressable>
            </Animated.View>
          ) : onAdd ? (
            <Animated.View style={{ transform: [{ scale: bounce }] }}>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  triggerBounce();
                  onAdd();
                }}
                disabled={outOfStock || adding}
                accessibilityLabel={`Add ${item.name} to cart`}
                style={({ pressed }) => [
                  styles.addPill,
                  {
                    borderColor: outOfStock ? '#BDBDBD' : colors.forestGreen,
                    backgroundColor: outOfStock ? '#F1F4F0' : '#FFFFFF',
                    opacity: pressed || adding ? 0.7 : 1,
                  },
                ]}
                hitSlop={6}
              >
                <Text
                  style={[
                    styles.addPillText,
                    { color: outOfStock ? '#BDBDBD' : colors.forestGreen },
                  ]}
                >
                  {outOfStock ? 'N/A' : adding ? '...' : 'ADD'}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 8,
    flex: 1,
    justifyContent: 'space-between',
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
  discountRibbon: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#F8CB46',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  discountRibbonText: {
    color: '#212121',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  organicBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#0C831F',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  discountText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  soldOutOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldOutText: {
    color: '#5B645C',
    fontSize: 11,
    fontWeight: '700',
  },
  body: {
    marginTop: 7,
    flex: 1,
    justifyContent: 'space-between',
    gap: 2,
  },
  title: {
    color: TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
    minHeight: 34,
  },
  meta: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14,
  },
  footerRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  priceCol: {
    flex: 1,
    minWidth: 0,
  },
  price: {
    color: TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
  },
  mrp: {
    color: TEXT_SECONDARY,
    fontSize: 10.5,
    textDecorationLine: 'line-through',
    lineHeight: 13,
  },
  addPill: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 6,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0C831F',
    borderRadius: 8,
    height: 30,
    paddingHorizontal: 2,
  },
  stepBtn: {
    width: 24,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQty: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
  },
});
