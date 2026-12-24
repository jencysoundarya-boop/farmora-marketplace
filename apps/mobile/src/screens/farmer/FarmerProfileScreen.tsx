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
  useFarmerProfile,
  useUpdateFarmerProfile,
} from '@/hooks/useFarmerQueries';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { farmerService } from '@/services/farmer.service';
import { useAuthStore } from '@/store/useAuthStore';
import { FarmoraTheme } from '@/theme/farmora';
import { getFarmFallbackCover } from '@/utils/brand-assets';

export function FarmerProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);

  const profileQuery = useFarmerProfile();
  const updateProfile = useUpdateFarmerProfile();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [farmName, setFarmName] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [locationName, setLocationName] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [bio, setBio] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [galleryImageUrls, setGalleryImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const p = profileQuery.data;
    if (p && !hydrated) {
      setFullName(p.user.fullName);
      setPhone(p.user.phone ?? '');
      setFarmName(p.farmName);
      setAddressLine(p.addressLine ?? '');
      setLocationName(p.locationName);
      setCity(p.city);
      setStateName(p.state);
      setPostalCode(p.postalCode);
      setBio(p.bio ?? '');
      setCoverImageUrl(p.coverImageUrl);
      setGalleryImageUrls(p.galleryImageUrls ?? []);
      setHydrated(true);
    }
  }, [profileQuery.data, hydrated]);

  const { colors, radii, spacing, typography } = FarmoraTheme;

  const uploadFarmPhoto = async (target: 'cover' | 'gallery') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Allow photo library access to upload farm photos.',
        );
        return;
      }

      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        return;
      }

      setUploading(true);
      const uploaded = await farmerService.uploadImage(picked.assets[0]);
      if (target === 'cover') {
        setCoverImageUrl(uploaded.url);
      } else {
        setGalleryImageUrls((prev) => [...prev, uploaded.url].slice(0, 8));
      }
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof ApiError ? err.message : 'Unable to upload photo.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (farmName.trim().length < 2) {
      Alert.alert('Validation Error', 'Farm name is required.');
      return;
    }

    try {
      await updateProfile.mutateAsync({
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        farmName: farmName.trim(),
        addressLine: addressLine.trim() || undefined,
        locationName: locationName.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        bio: bio.trim() || undefined,
        coverImageUrl: coverImageUrl ?? undefined,
        galleryImageUrls,
      });
      Alert.alert('Saved', 'Farm profile updated successfully.');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof ApiError ? err.message : 'Unable to update farm profile.',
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
      // Clear local tokens cleanly even if already expired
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
          Farm Profile &amp; Account
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Manage farm details, verification status, photos, and security
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={profileQuery.isRefetching}
            onRefresh={() => {
              setHydrated(false);
              void profileQuery.refetch();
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
          <StateView mode="loading" title="Loading Farm Profile..." />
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
                  label={profile.isVerified ? 'Verified Farm' : 'Pending Approval'}
                  tone={profile.isVerified ? 'forest' : 'gold'}
                />
              </View>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                {profile.user.email} · {profile._count.produceItems} products ·{' '}
                {profile._count.farmerOrders} farm orders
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
                Farm Cover &amp; Gallery Images
              </Text>

              <Image
                source={
                  coverImageUrl
                    ? { uri: coverImageUrl }
                    : getFarmFallbackCover(profile.id || profile.farmName)
                }
                style={[
                  styles.coverImg,
                  { borderRadius: radii.md, borderColor: colors.sageGreen },
                ]}
                contentFit="cover"
              />

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label={coverImageUrl ? 'Change Cover' : 'Upload Cover'}
                    variant="secondary"
                    loading={uploading}
                    onPress={() => void uploadFarmPhoto('cover')}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label="Add Gallery Photo"
                    variant="outline"
                    loading={uploading}
                    onPress={() => void uploadFarmPhoto('gallery')}
                  />
                </View>
              </View>

              {galleryImageUrls.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.sm }}
                >
                  {galleryImageUrls.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.galleryWrap}>
                      <Image
                        source={{ uri }}
                        style={[
                          styles.galleryImg,
                          { borderRadius: radii.md, borderColor: colors.sageGreen },
                        ]}
                        contentFit="cover"
                      />
                      <Pressable
                        onPress={() =>
                          setGalleryImageUrls((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        style={styles.removeBtn}
                      >
                        <Ionicons name="close-circle" size={20} color={colors.danger} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              ) : null}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <FarmoraInput
                label="Farmer Full Name"
                value={fullName}
                onChangeText={setFullName}
              />
              <FarmoraInput
                label="Contact Phone"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <FarmoraInput
                label="Farm Name"
                value={farmName}
                onChangeText={setFarmName}
              />
              <FarmoraInput
                label="Farm Street Address"
                value={addressLine}
                onChangeText={setAddressLine}
                placeholder="14 Riverbed Road"
              />
              <FarmoraInput
                label="Area / Region"
                value={locationName}
                onChangeText={setLocationName}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <FarmoraInput label="City" value={city} onChangeText={setCity} />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="State"
                    value={stateName}
                    onChangeText={setStateName}
                  />
                </View>
              </View>
              <FarmoraInput
                label="Postal Code"
                value={postalCode}
                onChangeText={setPostalCode}
              />
              <FarmoraInput
                label="Farm Description"
                value={bio}
                onChangeText={setBio}
                multiline
              />
              <FarmoraButton
                label="Save Farm Profile"
                loading={updateProfile.isPending}
                onPress={() => void handleSave()}
              />
            </FarmoraCard>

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
  coverImg: {
    width: '100%',
    height: 150,
    borderWidth: 1,
  },
  galleryWrap: {
    position: 'relative',
  },
  galleryImg: {
    width: 82,
    height: 82,
    borderWidth: 1,
  },
  removeBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
});
