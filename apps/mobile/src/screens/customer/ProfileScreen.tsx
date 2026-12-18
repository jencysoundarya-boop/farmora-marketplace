import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { StateView } from '@/components/ui/StateView';
import {
  useMyProfile,
  useUpdateProfile,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { FarmoraTheme } from '@/theme/farmora';

export function ProfileScreen() {
  const router = useRouter();
  const profileQuery = useMyProfile();
  const updateProfile = useUpdateProfile();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [showEmailVerify, setShowEmailVerify] = useState(false);

  const user = profileQuery.data;

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  const { colors, spacing, typography } = FarmoraTheme;

  const handleSaveProfile = async () => {
    if (fullName.trim().length < 2) {
      Alert.alert('Invalid Name', 'Full name must be at least 2 characters.');
      return;
    }

    try {
      await updateProfile.mutateAsync({
        fullName: fullName.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      Alert.alert('Profile Saved', 'Your profile details were updated.');
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Unable to save profile.',
      );
    }
  };

  const handleRequestEmailVerify = async () => {
    try {
      await authService.requestEmailVerification();
      setShowEmailVerify(true);
      Alert.alert(
        'Verification Code Sent',
        'Enter the 6-digit verification code sent to your email.',
      );
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : 'Could not send code.',
      );
    }
  };

  const handleConfirmEmailVerify = async () => {
    try {
      await authService.confirmEmailVerification(emailOtp.trim());
      setShowEmailVerify(false);
      setEmailOtp('');
      await profileQuery.refetch();
      Alert.alert('Verified', 'Your email address is now verified.');
    } catch (err) {
      Alert.alert(
        'Verification Failed',
        err instanceof ApiError ? err.message : 'Invalid or expired code.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.forestGreen,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          },
        ]}
      >
        <Text
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Customer Profile
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Account details &amp; saved addresses
        </Text>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {profileQuery.isLoading ? (
          <StateView mode="loading" title="Loading Profile..." />
        ) : profileQuery.isError || !user ? (
          <StateView
            mode="error"
            title="Could Not Load Profile"
            actionLabel="Retry"
            onAction={() => void profileQuery.refetch()}
          />
        ) : (
          <>
            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.lg,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {user.fullName}
                  </Text>
                  <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.sm }}>
                    {user.email}
                  </Text>
                </View>
                <FarmoraBadge
                  label={user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                  tone={user.emailVerifiedAt ? 'forest' : 'gold'}
                />
              </View>

              {!user.emailVerifiedAt && !showEmailVerify ? (
                <FarmoraButton
                  label="Verify Email Address"
                  variant="secondary"
                  onPress={() => void handleRequestEmailVerify()}
                />
              ) : null}

              {showEmailVerify ? (
                <View style={{ gap: spacing.sm }}>
                  <FarmoraInput
                    label="Email Verification Code"
                    value={emailOtp}
                    onChangeText={setEmailOtp}
                    keyboardType="number-pad"
                    placeholder="6-digit code"
                  />
                  <FarmoraButton
                    label="Confirm Email Code"
                    onPress={() => void handleConfirmEmailVerify()}
                  />
                </View>
              ) : null}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Edit Profile
              </Text>
              <FarmoraInput
                label="Full Name"
                value={fullName}
                onChangeText={setFullName}
              />
              <FarmoraInput
                label="Phone Number"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91-9800000000"
              />
              <FarmoraButton
                label="Save Changes"
                onPress={() => void handleSaveProfile()}
                loading={updateProfile.isPending}
              />
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.sm }}>
              <Pressable
                onPress={() => router.push('/(customer)/addresses')}
                style={styles.menuRow}
              >
                <Ionicons
                  name="location-outline"
                  size={20}
                  color={colors.primaryGreen}
                />
                <Text style={[styles.menuLabel, { color: colors.darkText }]}>
                  Delivery Addresses
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.primaryGreen}
                />
              </Pressable>

              <Pressable
                onPress={() => router.push('/(customer)/settings')}
                style={[
                  styles.menuRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: colors.sageGreen,
                    paddingTop: spacing.md,
                  },
                ]}
              >
                <Ionicons
                  name="settings-outline"
                  size={20}
                  color={colors.primaryGreen}
                />
                <Text style={[styles.menuLabel, { color: colors.darkText }]}>
                  Settings &amp; Sign Out
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.primaryGreen}
                />
              </Pressable>
            </FarmoraCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
});
