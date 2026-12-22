import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect, useState, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { mobileNotificationsService } from '@/services/notifications.service';
import { useAuthStore } from '@/store/useAuthStore';

function RealtimeAndPushBridge() {
  const status = useAuthStore((s) => s.status);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (status !== 'authenticated') return;

    void mobileNotificationsService.registerExpoPushToken();

    const sub = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['farmer'] });
      void queryClient.invalidateQueries({ queryKey: ['delivery'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    const abortController = new AbortController();
    void mobileNotificationsService.startOrderStream(() => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['farmer'] });
      void queryClient.invalidateQueries({ queryKey: ['delivery'] });
    }, abortController.signal);

    // Lightweight fallback sync when runtime environment doesn't expose ReadableStream over fetch
    const syncInterval = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['farmer'] });
      void queryClient.invalidateQueries({ queryKey: ['delivery'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }, 20_000);

    return () => {
      sub.remove();
      abortController.abort();
      clearInterval(syncInterval);
    };
  }, [status, queryClient]);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <RealtimeAndPushBridge />
        {children}
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
