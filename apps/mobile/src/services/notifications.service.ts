import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { API_BASE_URL, apiRequest } from './api-client';
import { tokenStorage } from './token-storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export interface BackendNotificationPreferences {
  id: string;
  userId: string;
  pushEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  orderUpdatesEnabled: boolean;
  deliveryUpdatesEnabled: boolean;
  inventoryAlertsEnabled: boolean;
  marketingEnabled: boolean;
}

export const mobileNotificationsService = {
  async registerExpoPushToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('farmora-updates', {
          name: 'FARMORA Order & Delivery Updates',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
        });
      }

      if (!Device.isDevice) {
        return null;
      }

      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        return null;
      }

      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ??
        Constants.easConfig?.projectId;
      const tokenRes = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      const token = tokenRes.data;
      if (!token) return null;

      await apiRequest('/notifications/push-tokens', {
        method: 'POST',
        body: {
          token,
          platform:
            Platform.OS === 'ios' || Platform.OS === 'android'
              ? Platform.OS
              : 'web',
          deviceName: Device.deviceName ?? undefined,
          appVersion: Constants.expoConfig?.version ?? '1.0.0',
        },
      });
      return token;
    } catch {
      // Safe fallback on simulators / Expo Go environments without FCM configured
      return null;
    }
  },

  async getPreferences(): Promise<BackendNotificationPreferences> {
    return apiRequest<BackendNotificationPreferences>(
      '/notifications/preferences',
    );
  },

  async updatePreferences(
    patch: Partial<Omit<BackendNotificationPreferences, 'id' | 'userId'>>,
  ): Promise<BackendNotificationPreferences> {
    return apiRequest<BackendNotificationPreferences>(
      '/notifications/preferences',
      {
        method: 'PATCH',
        body: patch,
      },
    );
  },

  async startOrderStream(
    onEvent: (event: { type?: string; orderId?: string }) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const token = await tokenStorage.getAccessToken();
    if (!token) return;

    try {
      const response = await fetch(`${API_BASE_URL}/realtime/orders/stream`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        signal,
      });

      const reader = response.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buffer = '';

      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';
        for (const block of blocks) {
          const dataLine = block
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          try {
            const parsed = JSON.parse(dataLine.slice(5).trim()) as {
              type?: string;
              orderId?: string;
            };
            onEvent(parsed);
          } catch {
            // Ignore heartbeat / malformed frames
          }
        }
      }
    } catch {
      // Fallback polling continues silently when SSE stream closes or RN stream unsupported
    }
  },
};
