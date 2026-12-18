import { UserRole } from '@farmora/types';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export function SplashScreenView() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const hasSeenOnboarding = useAuthStore((s) => s.hasSeenOnboarding);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  useEffect(() => {
    if (status === 'authenticated') {
      router.replace(
        user?.role === UserRole.FARMER
          ? '/(farmer)/(tabs)'
          : user?.role === UserRole.DELIVERY_PARTNER
            ? '/(delivery)/(tabs)'
            : '/(customer)/(tabs)',
      );
    } else if (status === 'unauthenticated') {
      router.replace(hasSeenOnboarding ? '/(auth)/login' : '/onboarding');
    }
  }, [status, user?.role, hasSeenOnboarding, router]);

  const { colors, spacing, typography } = FarmoraTheme;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.forestGreen, padding: spacing['2xl'] },
      ]}
    >
      <View
        style={[
          styles.logoCircle,
          { backgroundColor: colors.accentGold },
        ]}
      >
        <Ionicons name="leaf" size={44} color={colors.forestGreen} />
      </View>

      <Text
        style={{
          color: colors.white,
          fontSize: 34,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 1.5,
          marginTop: spacing.lg,
        }}
      >
        {FarmoraTheme.brand.name}
      </Text>
      <Text
        style={{
          color: colors.sageGreen,
          fontSize: typography.fontSize.base,
          marginTop: spacing.xs,
        }}
      >
        {FarmoraTheme.brand.tagline}
      </Text>

      <ActivityIndicator
        size="small"
        color={colors.accentGold}
        style={{ marginTop: spacing['3xl'] }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
