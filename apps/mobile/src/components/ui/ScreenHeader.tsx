import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightAction?: React.ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  showBack = false,
  rightAction,
}: ScreenHeaderProps) {
  const router = useRouter();
  const { colors, spacing, typography } = FarmoraTheme;

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: colors.forestGreen,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          gap: spacing.md,
        },
      ]}
    >
      {showBack ? (
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backButton,
            { backgroundColor: 'rgba(255,255,255,0.14)' },
            pressed && { opacity: 0.75 },
          ]}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </Pressable>
      ) : null}

      <View style={styles.titleBlock}>
        <Text
          numberOfLines={1}
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              color: colors.sageGreen,
              fontSize: typography.fontSize.xs,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightAction ? <View>{rightAction}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
});
