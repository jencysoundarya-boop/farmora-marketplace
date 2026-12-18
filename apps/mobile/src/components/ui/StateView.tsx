import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';
import { FarmoraButton } from './FarmoraButton';

interface StateViewProps {
  mode: 'loading' | 'empty' | 'error';
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function StateView({
  mode,
  title,
  message,
  actionLabel,
  onAction,
}: StateViewProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.cream,
          borderColor: colors.sageGreen,
          borderRadius: radii.lg,
          padding: spacing['2xl'],
          gap: spacing.md,
        },
      ]}
    >
      {mode === 'loading' ? (
        <ActivityIndicator size="large" color={colors.primaryGreen} />
      ) : (
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor:
                mode === 'error' ? '#FDECEA' : colors.sageGreen,
            },
          ]}
        >
          <Ionicons
            name={mode === 'error' ? 'alert-circle-outline' : 'leaf-outline'}
            size={28}
            color={mode === 'error' ? colors.danger : colors.forestGreen}
          />
        </View>
      )}

      <Text
        style={{
          color: colors.forestGreen,
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.bold,
          textAlign: 'center',
        }}
      >
        {title}
      </Text>

      {message ? (
        <Text
          style={{
            color: colors.darkText,
            fontSize: typography.fontSize.sm,
            lineHeight: typography.lineHeight.sm,
            textAlign: 'center',
            opacity: 0.8,
          }}
        >
          {message}
        </Text>
      ) : null}

      {actionLabel && onAction ? (
        <FarmoraButton
          label={actionLabel}
          onPress={onAction}
          variant={mode === 'error' ? 'secondary' : 'primary'}
          style={{ alignSelf: 'stretch', marginTop: spacing.xs }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
