import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { FarmoraToastHost } from '@/components/ui/FarmoraToastHost';
import { AppProviders } from '@/providers/AppProviders';
import { FarmoraTheme } from '@/theme/farmora';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Ignore if already hidden
    });
  }, []);

  return (
    <AppProviders>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade_from_bottom',
          contentStyle: { backgroundColor: FarmoraTheme.colors.lightBackground },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(customer)" />
        <Stack.Screen name="(farmer)" />
        <Stack.Screen name="(delivery)" />
      </Stack>
      <FarmoraToastHost />
    </AppProviders>
  );
}
