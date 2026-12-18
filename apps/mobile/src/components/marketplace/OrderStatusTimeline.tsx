import { Ionicons } from '@expo/vector-icons';
import { OrderStatus } from '@farmora/types';
import { StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';

const TIMELINE_STEPS: Array<{ status: OrderStatus; title: string; subtitle: string }> = [
  {
    status: OrderStatus.PENDING,
    title: 'Order Placed',
    subtitle: 'Received by FARMORA & routed to farms',
  },
  {
    status: OrderStatus.CONFIRMED,
    title: 'Confirmed by Farm',
    subtitle: 'Harvest reserved for your order',
  },
  {
    status: OrderStatus.PACKED,
    title: 'Freshly Packed',
    subtitle: 'Prepared for pickup at farm gate',
  },
  {
    status: OrderStatus.OUT_FOR_DELIVERY,
    title: 'Out for Delivery',
    subtitle: 'Picked up and on the way to your home',
  },
  {
    status: OrderStatus.DELIVERED,
    title: 'Delivered',
    subtitle: 'Arrived fresh from farm to home',
  },
];

const ORDER_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENDING]: 0,
  [OrderStatus.CONFIRMED]: 1,
  [OrderStatus.PACKED]: 2,
  [OrderStatus.OUT_FOR_DELIVERY]: 3,
  [OrderStatus.DELIVERED]: 4,
  [OrderStatus.CANCELLED]: -1,
};

export function OrderStatusTimeline({ status }: { status: OrderStatus }) {
  const { colors, spacing, typography } = FarmoraTheme;
  const currentRank = ORDER_RANK[status];

  if (status === OrderStatus.CANCELLED) {
    return (
      <View
        style={[
          styles.cancelledBox,
          {
            backgroundColor: '#FDECEA',
            borderColor: colors.danger,
            borderRadius: FarmoraTheme.radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <Ionicons name="close-circle-outline" size={22} color={colors.danger} />
        <Text
          style={{
            color: colors.danger,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
          }}
        >
          This order was cancelled.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {TIMELINE_STEPS.map((step, idx) => {
        const completed = idx <= currentRank;
        const active = idx === currentRank;
        return (
          <View key={step.status} style={styles.stepRow}>
            <View style={styles.indicatorCol}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: completed
                      ? active
                        ? colors.accentGold
                        : colors.primaryGreen
                      : colors.sageGreen,
                    borderColor: active ? colors.forestGreen : 'transparent',
                    borderWidth: active ? 2 : 0,
                  },
                ]}
              >
                {completed ? (
                  <Ionicons
                    name="checkmark"
                    size={12}
                    color={active ? colors.darkText : colors.white}
                  />
                ) : null}
              </View>
              {idx < TIMELINE_STEPS.length - 1 ? (
                <View
                  style={[
                    styles.line,
                    {
                      backgroundColor:
                        idx < currentRank ? colors.primaryGreen : colors.sageGreen,
                    },
                  ]}
                />
              ) : null}
            </View>

            <View style={{ flex: 1, paddingBottom: spacing.xs }}>
              <Text
                style={{
                  color: completed ? colors.forestGreen : '#708276',
                  fontSize: typography.fontSize.sm,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {step.title}
              </Text>
              <Text
                style={{
                  color: '#5B6E61',
                  fontSize: typography.fontSize.xs,
                }}
              >
                {step.subtitle}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stepRow: {
    flexDirection: 'row',
    gap: 12,
  },
  indicatorCol: {
    alignItems: 'center',
    width: 24,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    width: 2,
    flex: 1,
    minHeight: 18,
    marginTop: 4,
  },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
  },
});
