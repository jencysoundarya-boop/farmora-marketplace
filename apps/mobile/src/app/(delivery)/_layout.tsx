import { UserRole } from '@farmora/types';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export default function DeliveryLayout() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/login" />;
  }
  if (
    status === 'authenticated' &&
    user?.role !== UserRole.DELIVERY_PARTNER
  ) {
    return (
      <Redirect
        href={
          user?.role === UserRole.FARMER
            ? '/(farmer)/(tabs)'
            : '/(customer)/(tabs)'
        }
      />
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: FarmoraTheme.colors.lightBackground },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="assignments/[id]" />
    </Stack>
  );
}
