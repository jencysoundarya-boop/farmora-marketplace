import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export default function CustomerLayout() {
  const status = useAuthStore((s) => s.status);

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: FarmoraTheme.colors.lightBackground },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="products/index" />
      <Stack.Screen name="products/[id]" />
      <Stack.Screen name="farms/[id]" />
      <Stack.Screen name="addresses/index" />
      <Stack.Screen name="checkout/index" />
      <Stack.Screen name="orders/[id]" />
      <Stack.Screen name="orders/confirmation/[id]" />
      <Stack.Screen name="settings/index" />
    </Stack>
  );
}
