import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

const SLIDES = [
  {
    icon: 'leaf-outline' as const,
    title: 'Direct From Local Farms',
    description:
      'Shop morning-harvested vegetables, greens, fruits, and farm dairy directly from verified regional growers.',
  },
  {
    icon: 'basket-outline' as const,
    title: 'Multi-Farm Basket, One Delivery',
    description:
      'Combine fresh produce from multiple farms in a single checkout with transparent farm-gate pricing in INR.',
  },
  {
    icon: 'bicycle-outline' as const,
    title: 'Track Every Step Home',
    description:
      'Follow your harvest from farm packing to doorstep delivery with live status updates at every stage.',
  },
];

export function OnboardingScreen() {
  const router = useRouter();
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const finishOnboarding = async (target: '/(auth)/register' | '/(auth)/login') => {
    await completeOnboarding();
    router.replace(target);
  };

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: colors.lightBackground, padding: spacing.xl },
      ]}
    >
      <View style={styles.topBar}>
        <Text
          style={{
            color: colors.forestGreen,
            fontSize: typography.fontSize.lg,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          {FarmoraTheme.brand.name}
        </Text>
        <Pressable onPress={() => void finishOnboarding('/(auth)/login')}>
          <Text
            style={{
              color: colors.primaryGreen,
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.semibold,
            }}
          >
            Skip
          </Text>
        </Pressable>
      </View>

      <View style={styles.centerContent}>
        <View
          style={[
            styles.illustration,
            {
              backgroundColor: colors.cream,
              borderColor: colors.sageGreen,
              borderRadius: radii.xl,
            },
          ]}
        >
          <View
            style={[
              styles.iconRing,
              { backgroundColor: colors.sageGreen },
            ]}
          >
            <Ionicons name={slide.icon} size={60} color={colors.forestGreen} />
          </View>
        </View>

        <View style={{ gap: spacing.sm, marginTop: spacing['2xl'] }}>
          <Text
            style={{
              color: colors.forestGreen,
              fontSize: typography.fontSize['2xl'],
              fontWeight: typography.fontWeight.bold,
              textAlign: 'center',
            }}
          >
            {slide.title}
          </Text>
          <Text
            style={{
              color: colors.darkText,
              fontSize: typography.fontSize.base,
              lineHeight: typography.lineHeight.base,
              textAlign: 'center',
              opacity: 0.82,
            }}
          >
            {slide.description}
          </Text>
        </View>

        <View style={[styles.dotsRow, { marginTop: spacing.xl }]}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={{
                width: idx === step ? 24 : 8,
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  idx === step ? colors.primaryGreen : colors.sageGreen,
              }}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.md }}>
        {isLast ? (
          <>
            <FarmoraButton
              label="Create Customer Account"
              onPress={() => void finishOnboarding('/(auth)/register')}
            />
            <FarmoraButton
              label="I Already Have an Account"
              variant="secondary"
              onPress={() => void finishOnboarding('/(auth)/login')}
            />
          </>
        ) : (
          <FarmoraButton
            label="Continue"
            onPress={() => setStep((s) => s + 1)}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  illustration: {
    width: 220,
    height: 220,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
