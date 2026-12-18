import { isValidEmail } from '@farmora/validation';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { FarmoraTheme } from '@/theme/farmora';

export function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { colors, spacing, typography } = FarmoraTheme;

  const handleRequestReset = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!isValidEmail(email)) {
      setErrorMessage('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      setStatusMessage(res.message);
      setStep('reset');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Unable to process request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async () => {
    setErrorMessage(null);
    if (token.trim().length < 16) {
      setErrorMessage('Paste the full reset token sent to your email.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(newPassword)) {
      setErrorMessage(
        'New password must be at least 8 characters with upper, lower, and a digit.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword(token.trim(), newPassword);
      setStep('done');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Reset failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader title="Reset Password" subtitle="Account recovery" showBack />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}
        >
        {step === 'done' ? (
          <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Password Updated
            </Text>
            <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
              Your password has been reset and previous sessions were signed out.
            </Text>
            <FarmoraButton
              label="Back to Sign In"
              onPress={() => router.replace('/(auth)/login')}
            />
          </FarmoraCard>
        ) : (
          <FarmoraCard style={{ gap: spacing.md }}>
            <FarmoraInput
              label="Registered Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
            />

            {statusMessage ? (
              <View
                style={[
                  styles.infoBox,
                  {
                    backgroundColor: colors.sageGreen,
                    borderRadius: FarmoraTheme.radii.sm,
                    padding: spacing.sm,
                  },
                ]}
              >
                <Text style={{ color: colors.forestGreen, fontSize: typography.fontSize.xs }}>
                  {statusMessage}
                </Text>
              </View>
            ) : null}

            {step === 'reset' ? (
              <>
                <FarmoraInput
                  label="Reset Token"
                  value={token}
                  onChangeText={setToken}
                  autoCapitalize="none"
                  placeholder="Paste reset token"
                />
                <FarmoraInput
                  label="New Password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  placeholder="Min 8 chars, upper, lower & number"
                />
              </>
            ) : null}

            {errorMessage ? (
              <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                {errorMessage}
              </Text>
            ) : null}

            {step === 'request' ? (
              <FarmoraButton
                label="Send Reset Instructions"
                onPress={() => void handleRequestReset()}
                loading={submitting}
              />
            ) : (
              <View style={{ gap: spacing.sm }}>
                <FarmoraButton
                  label="Confirm New Password"
                  onPress={() => void handleConfirmReset()}
                  loading={submitting}
                />
                <FarmoraButton
                  label="Request Another Token"
                  variant="outline"
                  onPress={() => void handleRequestReset()}
                  disabled={submitting}
                />
              </View>
            )}
          </FarmoraCard>
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  infoBox: {},
});
