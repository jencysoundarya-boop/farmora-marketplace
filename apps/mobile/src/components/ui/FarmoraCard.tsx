import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { FarmoraTheme } from '@/theme/farmora';

interface FarmoraCardProps {
  children: ReactNode;
  variant?: 'default' | 'cream' | 'forest';
  style?: ViewStyle;
}

export function FarmoraCard({
  children,
  variant = 'default',
  style,
}: FarmoraCardProps) {
  const { colors, radii, spacing, shadows } = FarmoraTheme;

  const backgroundColor =
    variant === 'cream'
      ? colors.white
      : variant === 'forest'
        ? colors.primaryGreen
        : colors.white;

  const borderColor =
    variant === 'forest' ? colors.primaryGreen : colors.border;

  return (
    <View
      style={[
        styles.card,
        variant !== 'forest' ? shadows.card : undefined,
        {
          backgroundColor,
          borderColor,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
});
