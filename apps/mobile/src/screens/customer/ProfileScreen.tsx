import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useAddresses,
  useMyProfile,
  useUpdateProfile,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { FarmoraTheme } from '@/theme/farmora';

const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'F';
}

export function ProfileScreen() {
  const router = useRouter();
  const profileQuery = useMyProfile();
  const addressesQuery = useAddresses();
  const updateProfile = useUpdateProfile();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [showEmailVerify, setShowEmailVerify] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);

  const user = profileQuery.data;

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  const { colors, spacing } = FarmoraTheme;
  const savedAddressCount = addressesQuery.data?.length ?? 0;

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
      setShowEditForm(false);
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

  const handleSupport = () => {
    Alert.alert(
      'FARMORA Support',
      'Need help with a harvest order or delivery?\nEmail: support@farmora.in\nHours: 6:00 AM – 9:00 PM IST',
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.cream }}
    >
      <ScreenHeader
        tone="light"
        title="Profile"
        subtitle="Account, addresses, and preferences"
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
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
              {/* Compact Profile Summary Card */}
              <FarmoraCard style={styles.summaryCard}>
                <View style={styles.profileRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {getInitials(user.fullName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {user.fullName}
                      </Text>
                      <FarmoraBadge
                        label={user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                        tone={user.emailVerifiedAt ? 'forest' : 'gold'}
                      />
                    </View>
                    <Text style={styles.userEmail} numberOfLines={1}>
                      {user.email}
                    </Text>
                    {user.phone ? (
                      <Text style={styles.userPhone}>{user.phone}</Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.summaryActions}>
                  <Pressable
                    onPress={() => setShowEditForm((v) => !v)}
                    style={styles.pillAction}
                  >
                    <Ionicons
                      name="create-outline"
                      size={15}
                      color={colors.forestGreen}
                    />
                    <Text style={styles.pillActionText}>
                      {showEditForm ? 'Close Editor' : 'Edit Profile'}
                    </Text>
                  </Pressable>
                  {!user.emailVerifiedAt && !showEmailVerify ? (
                    <Pressable
                      onPress={() => void handleRequestEmailVerify()}
                      style={[
                        styles.pillAction,
                        { backgroundColor: '#F9EBC8' },
                      ]}
                    >
                      <Ionicons
                        name="mail-outline"
                        size={15}
                        color="#7D5611"
                      />
                      <Text
                        style={[styles.pillActionText, { color: '#7D5611' }]}
                      >
                        Verify Email
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {showEmailVerify ? (
                  <View style={{ gap: spacing.sm, marginTop: 6 }}>
                    <FarmoraInput
                      label="Email Verification Code"
                      value={emailOtp}
                      onChangeText={(t) =>
                        setEmailOtp(t.replace(/[^0-9]/g, '').slice(0, 6))
                      }
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="6-digit code"
                    />
                    <FarmoraButton
                      label="Confirm Email Code"
                      onPress={() => void handleConfirmEmailVerify()}
                    />
                  </View>
                ) : null}
              </FarmoraCard>

              {/* Collapsible Edit Profile Form */}
              {showEditForm ? (
                <FarmoraCard style={styles.formCard}>
                  <Text style={styles.sectionHeading}>
                    Personal Information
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
              ) : null}

              {/* Quick Navigation Menu */}
              <FarmoraCard style={styles.menuCard}>
                <Pressable
                  onPress={() => router.push('/(customer)/(tabs)/orders')}
                  style={styles.menuRow}
                >
                  <View style={styles.menuIconWrap}>
                    <Ionicons
                      name="receipt-outline"
                      size={18}
                      color={colors.forestGreen}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuLabel}>My Orders</Text>
                    <Text style={styles.menuSub}>
                      Track active &amp; past harvests
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={TEXT_SECONDARY}
                  />
                </Pressable>

                <View style={styles.menuDivider} />

                <Pressable
                  onPress={() => router.push('/(customer)/addresses')}
                  style={styles.menuRow}
                >
                  <View style={styles.menuIconWrap}>
                    <Ionicons
                      name="location-outline"
                      size={18}
                      color={colors.forestGreen}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuLabel}>Delivery Addresses</Text>
                    <Text style={styles.menuSub}>
                      {savedAddressCount > 0
                        ? `${savedAddressCount} saved address${savedAddressCount === 1 ? '' : 'es'}`
                        : 'Add your doorstep address'}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={TEXT_SECONDARY}
                  />
                </Pressable>

                <View style={styles.menuDivider} />

                <Pressable
                  onPress={() => router.push('/(customer)/settings')}
                  style={styles.menuRow}
                >
                  <View style={styles.menuIconWrap}>
                    <Ionicons
                      name="settings-outline"
                      size={18}
                      color={colors.forestGreen}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuLabel}>Settings &amp; Sign Out</Text>
                    <Text style={styles.menuSub}>
                      Notifications, security &amp; logout
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={TEXT_SECONDARY}
                  />
                </Pressable>

                <View style={styles.menuDivider} />

                <Pressable onPress={handleSupport} style={styles.menuRow}>
                  <View style={styles.menuIconWrap}>
                    <Ionicons
                      name="help-circle-outline"
                      size={18}
                      color={colors.forestGreen}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuLabel}>Help &amp; Support</Text>
                    <Text style={styles.menuSub}>
                      Order help &amp; contact details
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={TEXT_SECONDARY}
                  />
                </Pressable>
              </FarmoraCard>

              {/* COD Payment Note */}
              <View style={styles.codBanner}>
                <Ionicons
                  name="cash-outline"
                  size={16}
                  color={colors.forestGreen}
                />
                <Text style={styles.codBannerText}>
                  FARMORA supports Cash on Delivery (COD) for safe, transparent
                  doorstep payments.
                </Text>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  summaryCard: {
    padding: 16,
    gap: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0C831F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  userName: {
    color: TEXT_PRIMARY,
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
  userEmail: {
    color: TEXT_SECONDARY,
    fontSize: 12.5,
  },
  userPhone: {
    color: TEXT_SECONDARY,
    fontSize: 12,
  },
  summaryActions: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  pillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillActionText: {
    color: '#0C831F',
    fontSize: 12.5,
    fontWeight: '600',
  },
  formCard: {
    padding: 16,
    gap: 12,
  },
  sectionHeading: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '700',
  },
  menuCard: {
    padding: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 11,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    color: TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '600',
  },
  menuSub: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
    marginTop: 1,
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#EDF2EA',
    marginLeft: 56,
  },
  codBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F5F5F5',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  codBannerText: {
    flex: 1,
    color: '#0C831F',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
});
