import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { FarmoraTheme } from '@/theme/farmora';
import { FarmoraButton } from './FarmoraButton';

interface StateViewProps {
  mode: 'loading' | 'empty' | 'error';
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

function SkeletonLoader({ title }: { title: string }) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.skeletonWrap}>
      <Text style={styles.skeletonLabel}>{title}</Text>
      <View style={styles.skeletonGrid}>
        {[0, 1].map((idx) => (
          <Animated.View
            key={idx}
            style={[styles.skeletonCard, { opacity }]}
          >
            <View style={styles.skeletonImg} />
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineShort} />
            <View style={styles.skeletonBottomRow}>
              <View style={styles.skeletonPrice} />
              <View style={styles.skeletonBtn} />
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

export function StateView({
  mode,
  title,
  message,
  actionLabel,
  onAction,
}: StateViewProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

  if (mode === 'loading') {
    return <SkeletonLoader title={title} />;
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.white,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing['2xl'],
          gap: spacing.md,
        },
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor:
              mode === 'error' ? '#FDECEA' : colors.softGreen,
          },
        ]}
      >
        <Ionicons
          name={mode === 'error' ? 'alert-circle-outline' : 'leaf-outline'}
          size={28}
          color={mode === 'error' ? colors.danger : colors.primaryGreen}
        />
      </View>

      <Text
        style={{
          color: colors.darkText,
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.bold,
          textAlign: 'center',
        }}
      >
        {title}
      </Text>

      {message ? (
        <Text
          style={{
            color: colors.secondaryText,
            fontSize: typography.fontSize.sm,
            lineHeight: typography.lineHeight.sm,
            textAlign: 'center',
          }}
        >
          {message}
        </Text>
      ) : null}

      {actionLabel && onAction ? (
        <FarmoraButton
          label={actionLabel}
          onPress={onAction}
          variant={mode === 'error' ? 'outline' : 'primary'}
          style={{ alignSelf: 'stretch', marginTop: spacing.xs }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonWrap: {
    gap: 12,
  },
  skeletonLabel: {
    color: '#757575',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  skeletonGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  skeletonCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    padding: 8,
    gap: 8,
  },
  skeletonImg: {
    height: 112,
    borderRadius: 12,
    backgroundColor: '#EAEAEA',
  },
  skeletonLineWide: {
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E5E5',
    width: '88%',
  },
  skeletonLineShort: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EEEEEE',
    width: '52%',
  },
  skeletonBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  skeletonPrice: {
    height: 14,
    width: 44,
    borderRadius: 6,
    backgroundColor: '#E5E5E5',
  },
  skeletonBtn: {
    height: 28,
    width: 54,
    borderRadius: 8,
    backgroundColor: '#E8F5E9',
  },
});
