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
      ? colors.cream
      : variant === 'forest'
        ? colors.forestGreen
        : colors.white;

  const borderColor =
    variant === 'forest' ? colors.forestGreen : colors.sageGreen;

  return (
    <View
      style={[
        styles.card,
        shadows.card,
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
