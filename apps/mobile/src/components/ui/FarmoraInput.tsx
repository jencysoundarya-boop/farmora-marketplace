import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

interface FarmoraInputProps extends TextInputProps {
  label: string;
  error?: string;
}

export function FarmoraInput({
  label,
  error,
  style,
  onFocus,
  onBlur,
  ...props
}: FarmoraInputProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: spacing.xs }}>
      <Text
        style={{
          color: colors.darkText,
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        {label}
      </Text>
      <TextInput
        placeholderTextColor="#757575"
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: colors.white,
            borderColor: error
              ? colors.danger
              : focused
                ? colors.primaryGreen
                : colors.border,
            borderWidth: focused || error ? 1.5 : 1,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            color: colors.darkText,
            fontSize: typography.fontSize.base,
          },
          style,
        ]}
      />
      {error ? (
        <Text
          style={{
            color: colors.danger,
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.medium,
          }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
  },
});
