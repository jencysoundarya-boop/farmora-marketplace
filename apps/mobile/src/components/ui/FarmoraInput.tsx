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

export function FarmoraInput({ label, error, style, ...props }: FarmoraInputProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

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
        placeholderTextColor="#7C8D82"
        {...props}
        style={[
          styles.input,
          {
            backgroundColor: colors.white,
            borderColor: error ? colors.danger : colors.sageGreen,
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
    borderWidth: 1,
  },
});
