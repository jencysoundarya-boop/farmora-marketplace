import { UserRole } from '@farmora/types';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FarmoraLogo } from '@/components/ui/FarmoraLogo';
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

  const { colors, spacing } = FarmoraTheme;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.white, padding: spacing['2xl'] },
      ]}
    >
      <FarmoraLogo variant="full" size={64} />

      <ActivityIndicator
        size="small"
        color={colors.forestGreen}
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
});
