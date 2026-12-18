import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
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
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useAddresses,
  useAddressMutations,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';

export function AddressesScreen() {
  const addressesQuery = useAddresses();
  const { createAddress, updateAddress, removeAddress } = useAddressMutations();

  const [showForm, setShowForm] = useState(false);
  const [label, setLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const { colors, spacing, typography } = FarmoraTheme;

  const handleSave = async () => {
    if (
      label.trim().length < 2 ||
      street.trim().length < 4 ||
      city.trim().length < 2 ||
      stateName.trim().length < 2 ||
      postalCode.trim().length < 4
    ) {
      Alert.alert(
        'Incomplete Address',
        'Please enter label, street, city, state, and postal code.',
      );
      return;
    }

    try {
      await createAddress.mutateAsync({
        label: label.trim(),
        ...(recipientName.trim() ? { recipientName: recipientName.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        isDefault: (addressesQuery.data?.length ?? 0) === 0,
      });
      setStreet('');
      setCity('');
      setStateName('');
      setPostalCode('');
      setShowForm(false);
    } catch (err) {
      Alert.alert(
        'Failed to Save',
        err instanceof ApiError ? err.message : 'Unable to save address.',
      );
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await updateAddress.mutateAsync({ id, input: { isDefault: true } });
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Unable to update default address.',
      );
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await removeAddress.mutateAsync(id);
    } catch (err) {
      Alert.alert(
        'Remove Failed',
        err instanceof ApiError ? err.message : 'Unable to remove address.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title="Delivery Addresses"
        subtitle="Manage home & office drop-offs"
        showBack
        rightAction={
          <Pressable onPress={() => setShowForm((s) => !s)}>
            <Ionicons
              name={showForm ? 'close' : 'add-circle'}
              size={26}
              color={colors.accentGold}
            />
          </Pressable>
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {showForm ? (
          <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Add New Address
            </Text>
            <FarmoraInput label="Label" value={label} onChangeText={setLabel} placeholder="Home / Office" />
            <FarmoraInput label="Recipient Name" value={recipientName} onChangeText={setRecipientName} placeholder="Optional" />
            <FarmoraInput label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91-9800000000" />
            <FarmoraInput label="Street Address" value={street} onChangeText={setStreet} placeholder="42 Garden View Road" />
            <FarmoraInput label="City" value={city} onChangeText={setCity} placeholder="Coimbatore" />
            <FarmoraInput label="State" value={stateName} onChangeText={setStateName} placeholder="Tamil Nadu" />
            <FarmoraInput label="Postal Code" value={postalCode} onChangeText={setPostalCode} keyboardType="number-pad" placeholder="641001" />

            <FarmoraButton
              label="Save Address"
              onPress={() => void handleSave()}
              loading={createAddress.isPending}
            />
          </FarmoraCard>
        ) : null}

        {addressesQuery.isLoading ? (
          <StateView mode="loading" title="Loading Addresses..." />
        ) : addressesQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Addresses"
            actionLabel="Retry"
            onAction={() => void addressesQuery.refetch()}
          />
        ) : !addressesQuery.data || addressesQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Saved Addresses"
            message="Add a delivery address to complete checkout."
            actionLabel="Add Address"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {addressesQuery.data.map((address) => (
              <FarmoraCard key={address.id} style={{ gap: spacing.sm }}>
                <View style={styles.topRow}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.base,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {address.label}
                  </Text>
                  {address.isDefault ? (
                    <FarmoraBadge label="Default" tone="gold" />
                  ) : null}
                </View>

                {address.recipientName ? (
                  <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                    {address.recipientName}
                    {address.phone ? ` · ${address.phone}` : ''}
                  </Text>
                ) : null}

                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                  {address.street}, {address.city}, {address.state} -{' '}
                  {address.postalCode}
                </Text>

                <View style={styles.actionRow}>
                  {!address.isDefault ? (
                    <FarmoraButton
                      label="Set Default"
                      variant="secondary"
                      onPress={() => void handleSetDefault(address.id)}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  <FarmoraButton
                    label="Remove"
                    variant="danger"
                    onPress={() => void handleDelete(address.id)}
                    style={{ flex: 1 }}
                  />
                </View>
              </FarmoraCard>
            ))}

            {!showForm ? (
              <FarmoraButton
                label="Add Another Address"
                variant="outline"
                onPress={() => setShowForm(true)}
              />
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
});
