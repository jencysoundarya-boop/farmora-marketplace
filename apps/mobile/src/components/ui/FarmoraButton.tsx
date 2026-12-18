import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'danger';

interface FarmoraButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export function FarmoraButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
}: FarmoraButtonProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const variantContainer: Record<ButtonVariant, ViewStyle> = {
    primary: { backgroundColor: colors.primaryGreen },
    secondary: {
      backgroundColor: colors.sageGreen,
      borderWidth: 1,
      borderColor: colors.primaryGreen,
    },
    accent: { backgroundColor: colors.accentGold },
    outline: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.sageGreen,
    },
    danger: {
      backgroundColor: '#FDECEA',
      borderWidth: 1,
      borderColor: colors.danger,
    },
  };

  const variantTextColor: Record<ButtonVariant, string> = {
    primary: colors.white,
    secondary: colors.forestGreen,
    accent: colors.darkText,
    outline: colors.forestGreen,
    danger: colors.danger,
  };

  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          borderRadius: radii.md,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
          minHeight: 48,
        },
        variantContainer[variant],
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variantTextColor[variant]} />
      ) : (
        <Text
          style={{
            color: variantTextColor[variant],
            fontSize: typography.fontSize.base,
            fontWeight: typography.fontWeight.semibold,
            textAlign: 'center',
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.86,
  },
  disabled: {
    opacity: 0.55,
  },
});
