import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFarmerDashboard } from '@/hooks/useFarmerQueries';
import { FarmoraTheme } from '@/theme/farmora';

export default function FarmerTabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(8, insets.bottom);
  const dashboardQuery = useFarmerDashboard();
  const newOrderCount = dashboardQuery.data?.summary.newOrders ?? 0;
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
          height: 54 + bottomPadding,
          paddingBottom: bottomPadding,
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
          title: 'Dashboard',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="speedometer-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: 'Products',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="leaf-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarBadge: newOrderCount > 0 ? newOrderCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accentGold,
            color: colors.darkText,
            fontSize: 10,
            fontWeight: '700',
          },
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="clipboard-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: 'Analytics',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="bar-chart-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Farm',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="storefront-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
