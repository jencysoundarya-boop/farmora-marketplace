import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightAction?: React.ReactNode;
  tone?: 'forest' | 'light';
}

export function ScreenHeader({
  title,
  subtitle,
  showBack = false,
  rightAction,
  tone = 'forest',
}: ScreenHeaderProps) {
  const router = useRouter();
  const { colors, spacing, typography } = FarmoraTheme;
  const isLight = tone === 'light';

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: isLight ? colors.cream : colors.forestGreen,
          borderBottomWidth: isLight ? 1 : 0,
          borderBottomColor: '#E5E5E5',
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
            {
              backgroundColor: isLight
                ? colors.white
                : 'rgba(255,255,255,0.14)',
              borderWidth: isLight ? 1 : 0,
              borderColor: '#E5E5E5',
            },
            pressed && { opacity: 0.75 },
          ]}
          hitSlop={8}
        >
          <Ionicons
            name="arrow-back"
            size={19}
            color={isLight ? '#212121' : colors.white}
          />
        </Pressable>
      ) : null}

      <View style={styles.titleBlock}>
        <Text
          numberOfLines={1}
          style={{
            color: isLight ? '#212121' : colors.white,
            fontSize: typography.fontSize.lg,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              color: isLight ? '#757575' : colors.sageGreen,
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
