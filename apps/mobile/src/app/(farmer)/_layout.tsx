import { UserRole } from '@farmora/types';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export default function FarmerLayout() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/login" />;
  }
  if (status === 'authenticated' && user?.role !== UserRole.FARMER) {
    return (
      <Redirect
        href={
          user?.role === UserRole.DELIVERY_PARTNER
            ? '/(delivery)/(tabs)'
            : user?.role === UserRole.CUSTOMER
              ? '/(customer)/(tabs)'
              : '/(auth)/login'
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
      <Stack.Screen name="products/new" />
      <Stack.Screen name="products/[id]" />
      <Stack.Screen name="orders/[id]" />
    </Stack>
  );
}
