import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '@/hooks/useMarketplaceQueries';
import { FarmoraTheme } from '@/theme/farmora';

const INACTIVE_TINT = '#757575';

function TabIcon({
  focused,
  activeName,
  inactiveName,
  size,
}: {
  focused: boolean;
  activeName: keyof typeof Ionicons.glyphMap;
  inactiveName: keyof typeof Ionicons.glyphMap;
  size: number;
}) {
  return (
    <View style={styles.iconContainer}>
      {focused ? <View style={styles.activeBar} /> : null}
      <Ionicons
        name={focused ? activeName : inactiveName}
        size={size - 1}
        color={focused ? '#0C831F' : INACTIVE_TINT}
      />
    </View>
  );
}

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
        tabBarInactiveTintColor: INACTIVE_TINT,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: '#E5E5E5',
          borderTopWidth: 1,
          height: 58 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 4,
          elevation: 6,
          shadowColor: '#212121',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, size }) => (
            <TabIcon
              focused={focused}
              activeName="home"
              inactiveName="home-outline"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Categories',
          tabBarIcon: ({ focused, size }) => (
            <TabIcon
              focused={focused}
              activeName="grid"
              inactiveName="grid-outline"
              size={size}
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
            backgroundColor: colors.forestGreen,
            color: colors.white,
            fontSize: 10,
            fontWeight: '700',
            minWidth: 18,
            height: 18,
            lineHeight: 18,
          },
          tabBarIcon: ({ focused, size }) => (
            <TabIcon
              focused={focused}
              activeName="cart"
              inactiveName="cart-outline"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ focused, size }) => (
            <TabIcon
              focused={focused}
              activeName="receipt"
              inactiveName="receipt-outline"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused, size }) => (
            <TabIcon
              focused={focused}
              activeName="person"
              inactiveName="person-outline"
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingTop: 4,
  },
  activeBar: {
    position: 'absolute',
    top: -4,
    width: 24,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#0C831F',
  },
});
