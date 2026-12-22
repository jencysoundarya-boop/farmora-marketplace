import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '@/hooks/useMarketplaceQueries';
import { FarmoraTheme } from '@/theme/farmora';

export default function CustomerTabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(8, insets.bottom);
  const cartQuery = useCart();
  const itemCount = cartQuery.data?.summary.itemCount ?? 0;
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
          title: 'Home',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="home-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="search-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          tabBarBadge: itemCount > 0 ? itemCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accentGold,
            color: colors.darkText,
            fontSize: 10,
            fontWeight: '700',
          },
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="basket-outline"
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
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="receipt-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="person-outline"
              size={size}
              color={focused ? colors.forestGreen : '#758A7D'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
