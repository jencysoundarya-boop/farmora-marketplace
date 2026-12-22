import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { API_BASE_URL } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import {
  mobileNotificationsService,
  type BackendNotificationPreferences,
} from '@/services/notifications.service';
import { useAuthStore } from '@/store/useAuthStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { FarmoraTheme } from '@/theme/farmora';

export function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);
  const {
    orderUpdatesEnabled,
    harvestAlertsEnabled,
    toggleOrderUpdates,
    toggleHarvestAlerts,
  } = usePreferencesStore();
  const [loggingOut, setLoggingOut] = useState(false);

  const prefsQuery = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => mobileNotificationsService.getPreferences(),
  });

  const updatePrefs = useMutation({
    mutationFn: (
      patch: Partial<Omit<BackendNotificationPreferences, 'id' | 'userId'>>,
    ) => mobileNotificationsService.updatePreferences(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['notifications', 'preferences'], updated);
    },
  });

  const { colors, spacing, typography } = FarmoraTheme;

  const handleLogout = async (allDevices: boolean) => {
    setLoggingOut(true);
    try {
      if (allDevices) {
        await authService.logoutAll();
      } else {
        await authService.logout();
      }
      await clearSession();
      queryClient.clear();
      router.replace('/(auth)/login');
    } catch {
      await clearSession();
      queryClient.clear();
      router.replace('/(auth)/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const confirmLogoutAll = () => {
    Alert.alert(
      'Log Out All Devices',
      'This will revoke every active FARMORA session across all your devices.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out All',
          style: 'destructive',
          onPress: () => void handleLogout(true),
        },
      ],
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title="Settings & Security"
        subtitle="Notifications & session controls"
        showBack
      />

      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        <FarmoraCard style={{ gap: spacing.md }}>
          <Text
            style={{
              color: colors.forestGreen,
              fontSize: typography.fontSize.base,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            Notification Preferences
          </Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                Order Delivery Updates
              </Text>
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Alerts when farm packs or dispatches your order
              </Text>
            </View>
            <Switch
              value={prefsQuery.data?.orderUpdatesEnabled ?? orderUpdatesEnabled}
              onValueChange={(next) => {
                toggleOrderUpdates();
                updatePrefs.mutate({ orderUpdatesEnabled: next });
              }}
              trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
              thumbColor={colors.white}
            />
          </View>

          <View
            style={[
              styles.switchRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.sageGreen,
                paddingTop: spacing.md,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                Push Notifications
              </Text>
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Instant Expo mobile push updates for orders and deliveries
              </Text>
            </View>
            <Switch
              value={prefsQuery.data?.pushEnabled ?? true}
              onValueChange={(next) => updatePrefs.mutate({ pushEnabled: next })}
              trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
              thumbColor={colors.white}
            />
          </View>

          <View
            style={[
              styles.switchRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.sageGreen,
                paddingTop: spacing.md,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                SMS Delivery OTP Alerts
              </Text>
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Delivery OTPs and urgent dispatch SMS alerts
              </Text>
            </View>
            <Switch
              value={prefsQuery.data?.smsEnabled ?? true}
              onValueChange={(next) => updatePrefs.mutate({ smsEnabled: next })}
              trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
              thumbColor={colors.white}
            />
          </View>

          <View
            style={[
              styles.switchRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.sageGreen,
                paddingTop: spacing.md,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                Email Order Updates
              </Text>
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Order confirmations and status receipts by email
              </Text>
            </View>
            <Switch
              value={prefsQuery.data?.emailEnabled ?? true}
              onValueChange={(next) =>
                updatePrefs.mutate({ emailEnabled: next })
              }
              trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
              thumbColor={colors.white}
            />
          </View>

          <View
            style={[
              styles.switchRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.sageGreen,
                paddingTop: spacing.md,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                Seasonal Harvest Alerts
              </Text>
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Updates when local farms list fresh organic crops
              </Text>
            </View>
            <Switch
              value={harvestAlertsEnabled}
              onValueChange={toggleHarvestAlerts}
              trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
              thumbColor={colors.white}
            />
          </View>
        </FarmoraCard>

        <FarmoraCard variant="cream" style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: colors.forestGreen,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            App Info
          </Text>
          {__DEV__ ? (
            <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
              API Endpoint: {API_BASE_URL}
            </Text>
          ) : null}
          <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
            App Version: {Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
        </FarmoraCard>

        <View style={{ gap: spacing.sm }}>
          <FarmoraButton
            label="Log Out This Device"
            variant="secondary"
            loading={loggingOut}
            onPress={() => void handleLogout(false)}
          />
          <FarmoraButton
            label="Log Out From All Devices"
            variant="danger"
            disabled={loggingOut}
            onPress={confirmLogoutAll}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
