import { Ionicons } from '@expo/vector-icons';
import { OrderStatus } from '@farmora/types';
import { StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';
import type { DeliveryStatus } from '@/types/marketplace';

interface StepSpec {
  key: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const STEPS: StepSpec[] = [
  {
    key: 'PLACED',
    title: 'Order Placed',
    subtitle: 'Received and sent to partner farms',
    icon: 'receipt-outline',
  },
  {
    key: 'CONFIRMED',
    title: 'Confirmed by Farm',
    subtitle: 'Farm accepted and reserved your harvest',
    icon: 'checkmark-done-outline',
  },
  {
    key: 'PREPARING',
    title: 'Preparing Your Order',
    subtitle: 'Freshly picked, sorted, and packed',
    icon: 'bag-check-outline',
  },
  {
    key: 'PICKED_UP',
    title: 'Picked Up',
    subtitle: 'Collected by delivery partner',
    icon: 'cube-outline',
  },
  {
    key: 'OUT_FOR_DELIVERY',
    title: 'Out for Delivery',
    subtitle: 'On the way to your doorstep',
    icon: 'bicycle-outline',
  },
  {
    key: 'DELIVERED',
    title: 'Delivered',
    subtitle: 'Delivered fresh from farm to home',
    icon: 'home-outline',
  },
];

function computeCurrentStepIndex(
  status: OrderStatus,
  deliveryStatus?: DeliveryStatus | null,
): number {
  if (status === OrderStatus.CANCELLED) return -1;
  if (status === OrderStatus.DELIVERED || deliveryStatus === 'DELIVERED') return 5;
  if (
    status === OrderStatus.OUT_FOR_DELIVERY ||
    deliveryStatus === 'OUT_FOR_DELIVERY' ||
    deliveryStatus === 'IN_TRANSIT'
  ) {
    return 4;
  }
  if (deliveryStatus === 'PICKED_UP') return 3;
  if (
    status === OrderStatus.PACKED ||
    deliveryStatus === 'PICKUP_IN_PROGRESS' ||
    deliveryStatus === 'ACCEPTED' ||
    deliveryStatus === 'ASSIGNED'
  ) {
    return 2;
  }
  if (status === OrderStatus.CONFIRMED) return 1;
  return 0;
}

export function OrderStatusTimeline({
  status,
  deliveryStatus,
}: {
  status: OrderStatus;
  deliveryStatus?: DeliveryStatus | null;
}) {
  const { colors, spacing, typography } = FarmoraTheme;
  const currentIdx = computeCurrentStepIndex(status, deliveryStatus);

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
        <Ionicons name="close-circle" size={22} color={colors.danger} />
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
    <View>
      {STEPS.map((step, idx) => {
        const isDone = idx < currentIdx || (idx === currentIdx && currentIdx === 5);
        const isCurrent = idx === currentIdx && currentIdx < 5;
        const isUpcoming = idx > currentIdx;

        return (
          <View key={step.key} style={styles.stepRow}>
            <View style={styles.indicatorCol}>
              <View
                style={[
                  styles.dotOuter,
                  isCurrent && styles.dotOuterActive,
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isDone
                        ? '#0C831F'
                        : isCurrent
                          ? '#F8CB46'
                          : '#E5E5E5',
                    },
                  ]}
                >
                  <Ionicons
                    name={isDone ? 'checkmark' : step.icon}
                    size={isDone ? 13 : 12}
                    color={isDone ? '#FFFFFF' : isCurrent ? '#212121' : '#757575'}
                  />
                </View>
              </View>
              {idx < STEPS.length - 1 ? (
                <View
                  style={[
                    styles.line,
                    {
                      backgroundColor:
                        idx < currentIdx ? '#0C831F' : '#E5E5E5',
                    },
                  ]}
                />
              ) : null}
            </View>

            <View
              style={[
                styles.labelCol,
                { paddingBottom: idx < STEPS.length - 1 ? 14 : 2 },
              ]}
            >
              <View style={styles.titleRow}>
                <Text
                  style={[
                    styles.stepTitle,
                    {
                      color: isDone
                        ? '#0C831F'
                        : isCurrent
                          ? '#0C831F'
                          : '#757575',
                      fontWeight: isCurrent || isDone ? '700' : '600',
                    },
                  ]}
                >
                  {step.title}
                </Text>
                {isCurrent ? (
                  <View style={styles.currentPill}>
                    <Text style={styles.currentPillText}>NOW</Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={[
                  styles.stepSubtitle,
                  { color: isUpcoming ? '#BDBDBD' : '#757575' },
                ]}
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
    width: 30,
  },
  dotOuter: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOuterActive: {
    backgroundColor: 'rgba(248, 203, 70, 0.35)',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    width: 2.5,
    flex: 1,
    minHeight: 16,
    marginVertical: 2,
    borderRadius: 2,
  },
  labelCol: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepTitle: {
    fontSize: 13.5,
  },
  stepSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  currentPill: {
    backgroundColor: '#F8CB46',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  currentPillText: {
    color: '#212121',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
  },
});
