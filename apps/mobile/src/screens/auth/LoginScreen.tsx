import { UserRole } from '@farmora/types';
import { isValidEmail } from '@farmora/validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';

export function LoginScreen() {
  const router = useRouter();
  const setSessionUser = useAuthStore((s) => s.setSessionUser);

  const [role, setRole] = useState<'CUSTOMER' | 'FARMER' | 'DELIVERY_PARTNER'>(
    'CUSTOMER',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { colors, spacing, typography } = FarmoraTheme;

  const handleLogin = async () => {
    setErrorMessage(null);
    if (!isValidEmail(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const targetRole =
        role === 'FARMER'
          ? UserRole.FARMER
          : role === 'DELIVERY_PARTNER'
            ? UserRole.DELIVERY_PARTNER
            : UserRole.CUSTOMER;
      const session = await authService.loginWithRole(
        {
          email: email.trim(),
          password,
        },
        targetRole,
      );
      setSessionUser(session.user);
      router.replace(
        session.user.role === UserRole.FARMER
          ? '/(farmer)/(tabs)'
          : session.user.role === UserRole.DELIVERY_PARTNER
            ? '/(delivery)/(tabs)'
            : '/(customer)/(tabs)',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to sign in. Check your network connection and API server.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            padding: spacing.xl,
            justifyContent: 'center',
            gap: spacing.lg,
          }}
        >
          <View style={{ gap: spacing.xs }}>
            <Text
              style={{
                color: colors.primaryGreen,
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.bold,
                letterSpacing: 1,
              }}
            >
              {FarmoraTheme.brand.name}
            </Text>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize['2xl'],
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Welcome Back
            </Text>
            <Text
              style={{
                color: colors.darkText,
                fontSize: typography.fontSize.sm,
                opacity: 0.8,
              }}
            >
              {role === 'FARMER'
                ? 'Sign in to manage your farm produce, inventory, and harvest orders.'
                : role === 'DELIVERY_PARTNER'
                  ? 'Sign in to manage farm pickups, customer deliveries, and COD tracking.'
                  : 'Sign in to browse fresh farm harvests and manage your deliveries.'}
            </Text>
          </View>

          <View
            style={[
              styles.roleSwitch,
              {
                backgroundColor: colors.sageGreen,
                borderRadius: FarmoraTheme.radii.pill,
                padding: 4,
              },
            ]}
          >
            {(['CUSTOMER', 'FARMER', 'DELIVERY_PARTNER'] as const).map((option) => {
              const active = role === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setRole(option)}
                  style={[
                    styles.roleTab,
                    {
                      backgroundColor: active ? colors.forestGreen : 'transparent',
                      borderRadius: FarmoraTheme.radii.pill,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.white : colors.darkText,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {option === 'CUSTOMER'
                      ? 'Customer'
                      : option === 'FARMER'
                        ? 'Farmer'
                        : 'Delivery'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <FarmoraCard style={{ gap: spacing.md }}>
            <FarmoraInput
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
            />

            <FarmoraInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Enter your password"
            />

            <Pressable
              onPress={() => router.push('/(auth)/forgot-password')}
              style={{ alignSelf: 'flex-end' }}
            >
              <Text
                style={{
                  color: colors.primaryGreen,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                Forgot password?
              </Text>
            </Pressable>

            {errorMessage ? (
              <View
                style={[
                  styles.errorBox,
                  {
                    backgroundColor: '#FDECEA',
                    borderColor: colors.danger,
                    borderRadius: FarmoraTheme.radii.sm,
                    padding: spacing.sm,
                  },
                ]}
              >
                <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                  {errorMessage}
                </Text>
              </View>
            ) : null}

            <FarmoraButton
              label="Sign In"
              onPress={() => void handleLogin()}
              loading={submitting}
            />
          </FarmoraCard>

          <View style={styles.footerRow}>
            <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
              New to FARMORA?
            </Text>
            <Pressable onPress={() => router.push('/(auth)/register')}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.sm,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Create Account
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  roleSwitch: {
    flexDirection: 'row',
    gap: 4,
  },
  roleTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
});
