import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useDeliveryDashboard } from '@/hooks/useDeliveryQueries';
import { FarmoraTheme } from '@/theme/farmora';

export default function DeliveryTabsLayout() {
  const dashboardQuery = useDeliveryDashboard();
  const activeBadge =
    (dashboardQuery.data?.summary.newAssignmentsCount ?? 0) +
    (dashboardQuery.data?.summary.availablePoolCount ?? 0);
  const { colors } = FarmoraTheme;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.forestGreen,
        tabBarInactiveTintColor: '#758A7D',
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.sageGreen,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="navigate-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="assignments"
        options={{
          title: 'Deliveries',
          tabBarBadge: activeBadge > 0 ? activeBadge : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accentGold,
            color: colors.darkText,
            fontSize: 10,
            fontWeight: '700',
          },
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="cube-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Earnings',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="wallet-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Partner',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="person-circle-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
