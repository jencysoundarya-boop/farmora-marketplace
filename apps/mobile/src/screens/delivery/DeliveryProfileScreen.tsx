import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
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
  useDeliveryProfile,
  useDeliveryProfileMutations,
  useDeliveryWorkflowMutations,
  useNotifications,
} from '@/hooks/useDeliveryQueries';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { deliveryService } from '@/services/delivery.service';
import { uploadPrivateDocument } from '@/services/upload.service';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';
import { formatDateShort } from '@/utils/format';

export function DeliveryProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);

  const profileQuery = useDeliveryProfile();
  const notificationsQuery = useNotifications();
  const { updateProfile } = useDeliveryProfileMutations();
  const { markNotificationRead } = useDeliveryWorkflowMutations();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenseReference, setLicenseReference] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [licenseImageUrl, setLicenseImageUrl] = useState<string | null>(null);
  const [documentUrls, setDocumentUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const p = profileQuery.data;
    if (p && !hydrated) {
      setFullName(p.user.fullName);
      setPhone(p.user.phone ?? '');
      setVehicleType(p.vehicleType);
      setVehicleNumber(p.vehicleNumber ?? '');
      setLicenseReference(p.licenseReference ?? '');
      setServiceArea(p.serviceArea);
      setAddressLine(p.addressLine ?? '');
      setCity(p.city ?? '');
      setStateName(p.state ?? '');
      setPostalCode(p.postalCode ?? '');
      setProfilePhotoUrl(p.profilePhotoUrl);
      setLicenseImageUrl(p.licenseImageUrl);
      setDocumentUrls(p.documentUrls ?? []);
      setHydrated(true);
    }
  }, [profileQuery.data, hydrated]);

  const { colors, radii, spacing, typography } = FarmoraTheme;

  const uploadDoc = async (target: 'photo' | 'license' | 'doc') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Allow photo library access to upload photos and documents.',
        );
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      setUploading(true);
      if (target === 'photo') {
        const uploaded = await deliveryService.uploadImage(picked.assets[0]);
        setProfilePhotoUrl(uploaded.url);
      } else if (target === 'license') {
        const uploaded = await uploadPrivateDocument(picked.assets[0]);
        setLicenseImageUrl(uploaded.signedUrl ?? uploaded.url);
      } else {
        const uploaded = await uploadPrivateDocument(picked.assets[0]);
        setDocumentUrls((prev) =>
          [...prev, uploaded.signedUrl ?? uploaded.url].slice(0, 6),
        );
      }
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof ApiError ? err.message : 'Unable to upload document.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    try {
      await updateProfile.mutateAsync({
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        vehicleType: vehicleType.trim(),
        vehicleNumber: vehicleNumber.trim() || undefined,
        licenseReference: licenseReference.trim() || undefined,
        serviceArea: serviceArea.trim(),
        addressLine: addressLine.trim() || undefined,
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        profilePhotoUrl: profilePhotoUrl ?? undefined,
        licenseImageUrl: licenseImageUrl ?? undefined,
        documentUrls,
      });
      Alert.alert('Saved', 'Delivery partner profile updated.');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof ApiError ? err.message : 'Unable to save profile.',
      );
    }
  };

  const handleLogout = async (allDevices: boolean) => {
    setLoggingOut(true);
    try {
      if (allDevices) {
        await authService.logoutAll();
      } else {
        await authService.logout();
      }
    } catch {
      // Clear local session regardless
    } finally {
      await clearSession();
      queryClient.clear();
      setLoggingOut(false);
      router.replace('/(auth)/login');
    }
  };

  const profile = profileQuery.data;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={{
          backgroundColor: colors.forestGreen,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          gap: 2,
        }}
      >
        <Text
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Partner Profile &amp; Alerts
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Documents, approval status, notifications, and security
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={profileQuery.isRefetching}
            onRefresh={() => {
              setHydrated(false);
              void profileQuery.refetch();
              void notificationsQuery.refetch();
            }}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {profileQuery.isLoading ? (
          <StateView mode="loading" title="Loading Profile..." />
        ) : profileQuery.isError || !profile ? (
          <StateView
            mode="error"
            title="Could Not Load Profile"
            actionLabel="Retry"
            onAction={() => void profileQuery.refetch()}
          />
        ) : (
          <>
            <FarmoraCard variant="cream" style={{ gap: spacing.xs }}>
              <View style={styles.rowBetween}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Admin Approval Status
                </Text>
                <FarmoraBadge
                  label={profile.isVerified ? 'Approved Partner' : 'Pending Approval'}
                  tone={profile.isVerified ? 'forest' : 'gold'}
                />
              </View>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                {profile.user.email} · {profile._count.deliveries} total assignments
              </Text>
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                  fontSize: typography.fontSize.base,
                }}
              >
                Photo &amp; Verification Documents
              </Text>

              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                {profilePhotoUrl ? (
                  <Image
                    source={{ uri: profilePhotoUrl }}
                    style={[styles.photoPreview, { borderColor: colors.sageGreen }]}
                    contentFit="cover"
                  />
                ) : (
                  <View
                    style={[
                      styles.photoPreview,
                      {
                        backgroundColor: colors.sageGreen,
                        alignItems: 'center',
                        justifyContent: 'center',
                      },
                    ]}
                  >
                    <Ionicons name="person" size={30} color={colors.forestGreen} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label="Upload Profile Photo"
                    variant="secondary"
                    loading={uploading}
                    onPress={() => void uploadDoc('photo')}
                  />
                </View>
              </View>

              {licenseImageUrl ? (
                <Image
                  source={{ uri: licenseImageUrl }}
                  style={[
                    styles.licenseImg,
                    { borderRadius: radii.md, borderColor: colors.sageGreen },
                  ]}
                  contentFit="cover"
                />
              ) : null}

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label={licenseImageUrl ? 'Replace Licence' : 'Upload Licence'}
                    variant="secondary"
                    loading={uploading}
                    onPress={() => void uploadDoc('license')}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label="Add Document"
                    variant="outline"
                    loading={uploading}
                    onPress={() => void uploadDoc('doc')}
                  />
                </View>
              </View>

              {documentUrls.length > 0 ? (
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  {documentUrls.length} verification document(s) attached
                </Text>
              ) : null}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <FarmoraInput label="Full Name" value={fullName} onChangeText={setFullName} />
              <FarmoraInput label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              <FarmoraInput label="Vehicle Type" value={vehicleType} onChangeText={setVehicleType} />
              <FarmoraInput label="Vehicle Number" value={vehicleNumber} onChangeText={setVehicleNumber} />
              <FarmoraInput label="Driving Licence Reference" value={licenseReference} onChangeText={setLicenseReference} />
              <FarmoraInput label="Service Area" value={serviceArea} onChangeText={setServiceArea} />
              <FarmoraInput label="Street Address" value={addressLine} onChangeText={setAddressLine} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <FarmoraInput label="City" value={city} onChangeText={setCity} />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraInput label="State" value={stateName} onChangeText={setStateName} />
                </View>
              </View>
              <FarmoraInput label="Postal Code" value={postalCode} onChangeText={setPostalCode} />
              <FarmoraButton
                label="Save Partner Profile"
                loading={updateProfile.isPending}
                onPress={() => void handleSave()}
              />
            </FarmoraCard>

            {notificationsQuery.data ? (
              <FarmoraCard style={{ gap: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    Notifications ({notificationsQuery.data.unreadCount} unread)
                  </Text>
                </View>
                {notificationsQuery.data.items.length === 0 ? (
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                    No delivery notifications yet.
                  </Text>
                ) : (
                  notificationsQuery.data.items.slice(0, 8).map((n) => (
                    <Pressable
                      key={n.id}
                      onPress={() => {
                        if (!n.readAt) void markNotificationRead.mutateAsync(n.id);
                      }}
                      style={styles.notifRow}
                    >
                      <View style={styles.rowBetween}>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontSize: typography.fontSize.xs,
                            fontWeight: n.readAt ? '500' : '700',
                            flex: 1,
                          }}
                        >
                          {n.title}
                        </Text>
                        <Text style={{ color: '#757575', fontSize: 11 }}>
                          {formatDateShort(n.createdAt)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.darkText, fontSize: 11 }}>
                        {n.message}
                      </Text>
                    </Pressable>
                  ))
                )}
              </FarmoraCard>
            ) : null}

            <FarmoraCard style={{ gap: spacing.sm }}>
              <FarmoraButton
                label="Log Out"
                variant="secondary"
                loading={loggingOut}
                onPress={() => void handleLogout(false)}
              />
              <FarmoraButton
                label="Log Out All Devices"
                variant="outline"
                loading={loggingOut}
                onPress={() => void handleLogout(true)}
              />
            </FarmoraCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  photoPreview: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
  },
  licenseImg: {
    width: '100%',
    height: 140,
    borderWidth: 1,
  },
  notifRow: {
    borderTopWidth: 1,
    borderTopColor: FarmoraTheme.colors.sageGreen,
    paddingTop: 8,
    gap: 2,
  },
});
