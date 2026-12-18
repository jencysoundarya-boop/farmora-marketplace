import { StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

interface FarmoraBadgeProps {
  label: string;
  tone?: 'sage' | 'gold' | 'forest';
}

export function FarmoraBadge({ label, tone = 'sage' }: FarmoraBadgeProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const backgroundColor =
    tone === 'gold'
      ? colors.accentGold
      : tone === 'forest'
        ? colors.forestGreen
        : colors.sageGreen;

  const textColor =
    tone === 'forest' ? colors.white : colors.darkText;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor,
          borderRadius: radii.pill,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <Text
        style={{
          color: textColor,
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
  },
});
