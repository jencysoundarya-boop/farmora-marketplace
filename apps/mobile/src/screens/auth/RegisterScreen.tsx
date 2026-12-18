import { isValidEmail, isValidPhone } from '@farmora/validation';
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

export function RegisterScreen() {
  const router = useRouter();
  const setSessionUser = useAuthStore((s) => s.setSessionUser);

  const [role, setRole] = useState<'CUSTOMER' | 'FARMER' | 'DELIVERY_PARTNER'>(
    'CUSTOMER',
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [farmName, setFarmName] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [locationName, setLocationName] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [bio, setBio] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenseReference, setLicenseReference] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { colors, spacing, typography } = FarmoraTheme;

  const handleRegister = async () => {
    setErrorMessage(null);
    if (fullName.trim().length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }
    if (!isValidEmail(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (phone.trim().length > 0 && !isValidPhone(phone)) {
      setErrorMessage('Please enter a valid phone number.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) {
      setErrorMessage(
        'Password must be at least 8 characters and include uppercase, lowercase, and a digit.',
      );
      return;
    }

    if (role === 'FARMER') {
      if (farmName.trim().length < 2) {
        setErrorMessage('Farm name must be at least 2 characters.');
        return;
      }
      if (
        locationName.trim().length < 2 ||
        city.trim().length < 2 ||
        stateName.trim().length < 2 ||
        postalCode.trim().length < 4
      ) {
        setErrorMessage(
          'Please enter farm location, city, state, and postal code.',
        );
        return;
      }
    }

    if (role === 'DELIVERY_PARTNER') {
      if (vehicleType.trim().length < 2 || serviceArea.trim().length < 2) {
        setErrorMessage(
          'Please enter your vehicle type and primary service area.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      if (role === 'FARMER') {
        const session = await authService.registerFarmer({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          farmName: farmName.trim(),
          ...(addressLine.trim() ? { addressLine: addressLine.trim() } : {}),
          locationName: locationName.trim(),
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          ...(bio.trim() ? { bio: bio.trim() } : {}),
        });
        setSessionUser(session.user);
        router.replace('/(farmer)/(tabs)');
      } else if (role === 'DELIVERY_PARTNER') {
        const session = await authService.registerDeliveryPartner({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          vehicleType: vehicleType.trim(),
          serviceArea: serviceArea.trim(),
          ...(vehicleNumber.trim()
            ? { vehicleNumber: vehicleNumber.trim() }
            : {}),
          ...(licenseReference.trim()
            ? { licenseReference: licenseReference.trim() }
            : {}),
          ...(addressLine.trim() ? { addressLine: addressLine.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(stateName.trim() ? { state: stateName.trim() } : {}),
          ...(postalCode.trim() ? { postalCode: postalCode.trim() } : {}),
        });
        setSessionUser(session.user);
        router.replace('/(delivery)/(tabs)');
      } else {
        const session = await authService.registerCustomer({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        });
        setSessionUser(session.user);
        router.replace('/(customer)/(tabs)');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Registration failed. Please check your connection.',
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
              {role === 'FARMER'
                ? 'Register Your Farm'
                : role === 'DELIVERY_PARTNER'
                  ? 'Become a Delivery Partner'
                  : 'Create Customer Account'}
            </Text>
            <Text
              style={{
                color: colors.darkText,
                fontSize: typography.fontSize.sm,
                opacity: 0.8,
              }}
            >
              {role === 'FARMER'
                ? 'List fresh harvests, track stock, and fulfil customer orders directly.'
                : role === 'DELIVERY_PARTNER'
                  ? 'Pick up multi-farm harvests and deliver fresh produce to customers.'
                  : 'Order farm-fresh produce delivered straight to your home.'}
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
              label="Full Name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Ananya Krishnan"
            />
            <FarmoraInput
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <FarmoraInput
              label="Phone Number (Optional)"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+91-9800000000"
            />
            <FarmoraInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Min 8 chars, upper, lower & number"
            />

            {role === 'FARMER' ? (
              <>
                <FarmoraInput
                  label="Farm Name"
                  value={farmName}
                  onChangeText={setFarmName}
                  placeholder="Green Valley Natural Farm"
                />
                <FarmoraInput
                  label="Farm Street Address (Optional)"
                  value={addressLine}
                  onChangeText={setAddressLine}
                  placeholder="14 Riverbed Road, Pollachi"
                />
                <FarmoraInput
                  label="Location / Area"
                  value={locationName}
                  onChangeText={setLocationName}
                  placeholder="Pollachi, Tamil Nadu"
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="City"
                      value={city}
                      onChangeText={setCity}
                      placeholder="Pollachi"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="State"
                      value={stateName}
                      onChangeText={setStateName}
                      placeholder="Tamil Nadu"
                    />
                  </View>
                </View>
                <FarmoraInput
                  label="Postal Code"
                  value={postalCode}
                  onChangeText={setPostalCode}
                  keyboardType="number-pad"
                  placeholder="642001"
                />
                <FarmoraInput
                  label="Farm Description (Optional)"
                  value={bio}
                  onChangeText={setBio}
                  placeholder="Natural seasonal produce harvested every morning"
                />
              </>
            ) : role === 'DELIVERY_PARTNER' ? (
              <>
                <FarmoraInput
                  label="Vehicle Type"
                  value={vehicleType}
                  onChangeText={setVehicleType}
                  placeholder="Electric Cargo Scooter"
                />
                <FarmoraInput
                  label="Service Area"
                  value={serviceArea}
                  onChangeText={setServiceArea}
                  placeholder="Coimbatore Central"
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="Vehicle No. (Optional)"
                      value={vehicleNumber}
                      onChangeText={setVehicleNumber}
                      placeholder="TN-37-AB-1234"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="Driving Licence No."
                      value={licenseReference}
                      onChangeText={setLicenseReference}
                      placeholder="TN37 20220001234"
                    />
                  </View>
                </View>
                <FarmoraInput
                  label="Address (Optional)"
                  value={addressLine}
                  onChangeText={setAddressLine}
                  placeholder="22 Race Course Road"
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="City (Optional)"
                      value={city}
                      onChangeText={setCity}
                      placeholder="Coimbatore"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="State (Optional)"
                      value={stateName}
                      onChangeText={setStateName}
                      placeholder="Tamil Nadu"
                    />
                  </View>
                </View>
                <FarmoraInput
                  label="Postal Code (Optional)"
                  value={postalCode}
                  onChangeText={setPostalCode}
                  keyboardType="number-pad"
                  placeholder="641018"
                />
              </>
            ) : null}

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
              label="Create Account"
              onPress={() => void handleRegister()}
              loading={submitting}
            />
          </FarmoraCard>

          <View style={styles.footerRow}>
            <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
              Already registered?
            </Text>
            <Pressable onPress={() => router.replace('/(auth)/login')}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.sm,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Sign In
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
