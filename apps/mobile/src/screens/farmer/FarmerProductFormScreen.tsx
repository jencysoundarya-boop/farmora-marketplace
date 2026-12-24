import { ProduceCategory } from '@farmora/types';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
  useFarmerProduceMutations,
  useProduceStockLogs,
} from '@/hooks/useFarmerQueries';
import { useProduceDetail } from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { farmerService } from '@/services/farmer.service';
import { getDefaultQuantityPresets } from '@farmora/shared';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { ProduceUnit } from '@/types/marketplace';
import { formatDateShort } from '@/utils/format';

const CATEGORIES: ProduceCategory[] = [
  ProduceCategory.VEGETABLES,
  ProduceCategory.FRUITS,
  ProduceCategory.LEAFY_GREENS,
  ProduceCategory.GRAINS_PULSES,
  ProduceCategory.DAIRY_EGGS,
  ProduceCategory.HERBS_SPICES,
];

const UNITS: ProduceUnit[] = [
  'KG',
  'GRAM',
  'BUNCH',
  'LITER',
  'ML',
  'DOZEN',
  'PIECE',
  'PACK',
];

export function FarmerProductFormScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);

  const detailQuery = useProduceDetail(id ?? '');
  const stockLogsQuery = useProduceStockLogs(id ?? '');
  const { createProduce, updateProduce, adjustStock } =
    useFarmerProduceMutations();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProduceCategory>(
    ProduceCategory.VEGETABLES,
  );
  const [subcategory, setSubcategory] = useState('');
  const [unit, setUnit] = useState<ProduceUnit>('KG');
  const [priceInr, setPriceInr] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [availableQty, setAvailableQty] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [minOrderQty, setMinOrderQty] = useState('');
  const [maxOrderQty, setMaxOrderQty] = useState('');
  const [enabledPresetQtys, setEnabledPresetQtys] = useState<number[]>([]);
  const [isOrganic, setIsOrganic] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [stockMode, setStockMode] = useState<'DELTA' | 'SET'>('DELTA');
  const [stockDeltaOrValue, setStockDeltaOrValue] = useState('');
  const [stockReason, setStockReason] = useState('Fresh harvest restock');

  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const item = detailQuery.data;
    if (isEdit && item && !hydrated) {
      setName(item.name);
      setDescription(item.description ?? '');
      setCategory(item.category);
      setSubcategory(item.subcategory ?? '');
      setUnit(item.unit);
      setPriceInr(String(item.priceInr));
      setDiscountPercent(String(item.discountPercent ?? 0));
      setAvailableQty(String(item.availableQty));
      setLowStockThreshold(String(item.lowStockThreshold ?? 5));
      setMinOrderQty(item.minOrderQty ? String(item.minOrderQty) : '');
      setMaxOrderQty(item.maxOrderQty ? String(item.maxOrderQty) : '');
      if (item.quantityOptions && item.quantityOptions.length > 0) {
        setEnabledPresetQtys(
          item.quantityOptions
            .filter((o) => o.isEnabled)
            .map((o) => Number(o.quantityInBaseUnits)),
        );
      }
      setIsOrganic(item.isOrganic);
      setIsAvailable(item.isAvailable);
      const list =
        item.imageUrls && item.imageUrls.length > 0
          ? item.imageUrls
          : item.imageUrl
            ? [item.imageUrl]
            : [];
      setImageUrls(list);
      setHydrated(true);
    }
  }, [isEdit, detailQuery.data, hydrated]);

  const { colors, radii, spacing, typography } = FarmoraTheme;

  const handlePickImage = async (fromCamera: boolean) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Allow camera or photo library access to upload product images.',
        );
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.8,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.8,
          });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      setUploadingImage(true);
      const uploaded = await farmerService.uploadImage(result.assets[0]);
      setImageUrls((prev) => [...prev, uploaded.url].slice(0, 6));
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof ApiError ? err.message : 'Unable to upload image.',
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddManualImageUrl = () => {
    const trimmed = manualImageUrl.trim();
    if (!trimmed.startsWith('http')) {
      Alert.alert('Invalid URL', 'Enter an http:// or https:// image URL.');
      return;
    }
    setImageUrls((prev) => [...prev, trimmed].slice(0, 6));
    setManualImageUrl('');
  };

  const handleSaveProduct = async () => {
    const parsedPrice = Number(priceInr);
    const parsedDiscount = Number(discountPercent || '0');
    const parsedThreshold = Number(lowStockThreshold || '5');
    const parsedMinOrder = minOrderQty.trim() ? Number(minOrderQty) : null;
    const parsedStock = Number(availableQty || '0');

    if (name.trim().length < 2) {
      Alert.alert('Validation Error', 'Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      Alert.alert('Validation Error', 'Price must be greater than zero.');
      return;
    }
    if (
      !Number.isFinite(parsedDiscount) ||
      parsedDiscount < 0 ||
      parsedDiscount > 90
    ) {
      Alert.alert(
        'Validation Error',
        'Discount percent must be between 0 and 90.',
      );
      return;
    }
    if (!isEdit && (!Number.isFinite(parsedStock) || parsedStock < 0)) {
      Alert.alert(
        'Validation Error',
        'Initial stock cannot be negative.',
      );
      return;
    }

    const parsedMaxOrder = maxOrderQty.trim() ? Number(maxOrderQty) : null;
    const presetList = getDefaultQuantityPresets(unit);
    const configuredOptions =
      enabledPresetQtys.length > 0
        ? presetList
            .filter((p) => enabledPresetQtys.includes(p.quantityInBaseUnits))
            .map((p, idx) => ({
              label: p.label,
              quantityInBaseUnits: p.quantityInBaseUnits,
              isEnabled: true,
              sortOrder: idx + 1,
            }))
        : undefined;

    try {
      if (isEdit && id) {
        await updateProduce.mutateAsync({
          id,
          input: {
            name: name.trim(),
            description: description.trim() || undefined,
            category,
            subcategory: subcategory.trim() || undefined,
            unit,
            priceInr: parsedPrice,
            discountPercent: parsedDiscount,
            lowStockThreshold: parsedThreshold,
            minOrderQty: parsedMinOrder,
            maxOrderQty: parsedMaxOrder,
            ...(configuredOptions ? { quantityOptions: configuredOptions } : {}),
            isOrganic,
            isAvailable,
            imageUrl: imageUrls[0] ?? null,
            imageUrls,
          },
        });
        Alert.alert('Saved', 'Product listing updated.');
        router.back();
      } else {
        await createProduce.mutateAsync({
          name: name.trim(),
          description: description.trim() || undefined,
          category,
          subcategory: subcategory.trim() || undefined,
          unit,
          priceInr: parsedPrice,
          discountPercent: parsedDiscount,
          availableQty: parsedStock,
          lowStockThreshold: parsedThreshold,
          minOrderQty: parsedMinOrder,
          maxOrderQty: parsedMaxOrder,
          ...(configuredOptions ? { quantityOptions: configuredOptions } : {}),
          isOrganic,
          isAvailable,
          imageUrl: imageUrls[0] ?? null,
          imageUrls,
        });
        Alert.alert('Created', 'Produce listing added to your farm.');
        router.back();
      }
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof ApiError ? err.message : 'Unable to save product.',
      );
    }
  };

  const handleAdjustStock = async () => {
    if (!id) return;
    const qty = Number(stockDeltaOrValue);
    if (!Number.isFinite(qty)) {
      Alert.alert('Invalid Quantity', 'Enter a valid numeric stock value.');
      return;
    }
    if (stockMode === 'SET' && qty < 0) {
      Alert.alert('Invalid Stock', 'Stock quantity cannot be negative.');
      return;
    }
    if (!stockReason.trim()) {
      Alert.alert('Reason Required', 'Please provide a reason for stock change.');
      return;
    }

    try {
      const updated = await adjustStock.mutateAsync({
        id,
        mode: stockMode,
        quantity: qty,
        reason: stockReason.trim(),
      });
      setAvailableQty(String(updated.availableQty));
      setStockDeltaOrValue('');
      Alert.alert(
        'Stock Updated',
        `Current stock is now ${updated.availableQty} ${updated.unit}.`,
      );
    } catch (err) {
      Alert.alert(
        'Stock Adjustment Failed',
        err instanceof ApiError ? err.message : 'Unable to adjust stock.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title={isEdit ? 'Edit Product & Stock' : 'Add Farm Product'}
        subtitle="Manage harvest pricing, photos, and stock"
        showBack
      />

      {isEdit && detailQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Product..." />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: spacing['4xl'],
              gap: spacing.lg,
            }}
          >
            <FarmoraCard style={{ gap: spacing.md }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                  fontSize: typography.fontSize.base,
                }}
              >
                Product Images ({imageUrls.length}/6)
              </Text>

              {imageUrls.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.sm }}
                >
                  {imageUrls.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.previewWrap}>
                      <Image
                        source={{ uri }}
                        style={[
                          styles.previewImg,
                          { borderRadius: radii.md, borderColor: colors.sageGreen },
                        ]}
                        contentFit="cover"
                      />
                      <Pressable
                        onPress={() =>
                          setImageUrls((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        style={styles.removeImgBtn}
                      >
                        <Ionicons name="close-circle" size={20} color={colors.danger} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              ) : null}

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label="Gallery Upload"
                    variant="secondary"
                    loading={uploadingImage}
                    onPress={() => void handlePickImage(false)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraButton
                    label="Take Photo"
                    variant="outline"
                    loading={uploadingImage}
                    onPress={() => void handlePickImage(true)}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Or Image URL"
                    value={manualImageUrl}
                    onChangeText={setManualImageUrl}
                    autoCapitalize="none"
                    placeholder="https://..."
                  />
                </View>
                <FarmoraButton
                  label="Add"
                  variant="secondary"
                  onPress={handleAddManualImageUrl}
                />
              </View>
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <FarmoraInput
                label="Product Name"
                value={name}
                onChangeText={setName}
                placeholder="Heirloom Red Tomatoes"
              />
              <FarmoraInput
                label="Description"
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Vine-ripened morning harvest from natural beds"
              />

              <Text style={styles.fieldLabel}>Category</Text>
              <View style={styles.chipWrap}>
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? colors.forestGreen
                            : colors.white,
                          borderColor: active
                            ? colors.forestGreen
                            : colors.sageGreen,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? colors.white : colors.darkText,
                          fontSize: typography.fontSize.xs,
                          fontWeight: typography.fontWeight.semibold,
                        }}
                      >
                        {CATEGORY_VISUALS[cat]?.label ?? cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <FarmoraInput
                label="Subcategory (Optional)"
                value={subcategory}
                onChangeText={setSubcategory}
                placeholder="Root Vegetables, Seasonal Mangoes, Microgreens..."
              />

              <Text style={styles.fieldLabel}>Unit</Text>
              <View style={styles.chipWrap}>
                {UNITS.map((u) => {
                  const active = unit === u;
                  return (
                    <Pressable
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? colors.primaryGreen
                            : colors.white,
                          borderColor: active
                            ? colors.primaryGreen
                            : colors.sageGreen,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? colors.white : colors.darkText,
                          fontSize: typography.fontSize.xs,
                          fontWeight: typography.fontWeight.semibold,
                        }}
                      >
                        {u}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Price (INR)"
                    value={priceInr}
                    onChangeText={setPriceInr}
                    keyboardType="decimal-pad"
                    placeholder="45.00"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Discount (%)"
                    value={discountPercent}
                    onChangeText={setDiscountPercent}
                    keyboardType="decimal-pad"
                    placeholder="0"
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                {!isEdit ? (
                  <View style={{ flex: 1 }}>
                    <FarmoraInput
                      label="Initial Stock Qty"
                      value={availableQty}
                      onChangeText={setAvailableQty}
                      keyboardType="decimal-pad"
                      placeholder="25"
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Low-Stock Alert At"
                    value={lowStockThreshold}
                    onChangeText={setLowStockThreshold}
                    keyboardType="decimal-pad"
                    placeholder="5"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Min Order Qty"
                    value={minOrderQty}
                    onChangeText={setMinOrderQty}
                    keyboardType="decimal-pad"
                    placeholder="Optional"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FarmoraInput
                    label="Max Order Qty"
                    value={maxOrderQty}
                    onChangeText={setMaxOrderQty}
                    keyboardType="decimal-pad"
                    placeholder="Optional"
                  />
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    color: colors.darkText,
                    fontSize: typography.fontSize.sm,
                    fontWeight: typography.fontWeight.semibold,
                  }}
                >
                  Customer Quantity Options ({unit})
                </Text>
                <Text style={{ color: '#757575', fontSize: 11.5 }}>
                  Select which pack sizes buyers can choose (leave empty to allow all defaults).
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {getDefaultQuantityPresets(unit).map((preset) => {
                    const active = enabledPresetQtys.includes(
                      preset.quantityInBaseUnits,
                    );
                    return (
                      <Pressable
                        key={preset.label}
                        onPress={() =>
                          setEnabledPresetQtys((prev) =>
                            active
                              ? prev.filter((q) => q !== preset.quantityInBaseUnits)
                              : [...prev, preset.quantityInBaseUnits],
                          )
                        }
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: active
                            ? colors.primaryGreen
                            : colors.border,
                          backgroundColor: active
                            ? colors.softGreen
                            : colors.white,
                        }}
                      >
                        <Text
                          style={{
                            color: active
                              ? colors.primaryGreen
                              : colors.darkText,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                  Certified Organic / Natural
                </Text>
                <Switch
                  value={isOrganic}
                  onValueChange={setIsOrganic}
                  trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                  Visible to Customers
                </Text>
                <Switch
                  value={isAvailable}
                  onValueChange={setIsAvailable}
                  trackColor={{ false: colors.sageGreen, true: colors.primaryGreen }}
                />
              </View>

              <FarmoraButton
                label={isEdit ? 'Save Product Details' : 'Publish Produce Listing'}
                loading={createProduce.isPending || updateProduce.isPending}
                onPress={() => void handleSaveProduct()}
              />
            </FarmoraCard>

            {isEdit && id ? (
              <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
                <View style={styles.rowBetween}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontWeight: typography.fontWeight.bold,
                      fontSize: typography.fontSize.base,
                    }}
                  >
                    Atomic Stock Management
                  </Text>
                  <FarmoraBadge label={`Current: ${availableQty} ${unit}`} tone="gold" />
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['DELTA', 'SET'] as const).map((mode) => {
                    const active = stockMode === mode;
                    return (
                      <Pressable
                        key={mode}
                        onPress={() => setStockMode(mode)}
                        style={[
                          styles.chip,
                          {
                            flex: 1,
                            alignItems: 'center',
                            backgroundColor: active
                              ? colors.forestGreen
                              : colors.white,
                            borderColor: colors.sageGreen,
                            borderRadius: radii.md,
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
                          {mode === 'DELTA' ? 'Add / Deduct (+/-)' : 'Set Exact Qty'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <FarmoraInput
                  label={
                    stockMode === 'DELTA'
                      ? 'Quantity Change (e.g. +10 or -3)'
                      : 'New Exact Stock Quantity'
                  }
                  value={stockDeltaOrValue}
                  onChangeText={setStockDeltaOrValue}
                  keyboardType="numbers-and-punctuation"
                  placeholder={stockMode === 'DELTA' ? '10' : '25'}
                />
                <FarmoraInput
                  label="Stock Change Reason"
                  value={stockReason}
                  onChangeText={setStockReason}
                  placeholder="Morning harvest / Spoilage deduction"
                />
                <FarmoraButton
                  label="Apply Stock Update"
                  loading={adjustStock.isPending}
                  onPress={() => void handleAdjustStock()}
                />

                {stockLogsQuery.data && stockLogsQuery.data.length > 0 ? (
                  <View style={{ gap: 6, marginTop: 4 }}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                        fontSize: typography.fontSize.xs,
                      }}
                    >
                      Recent Stock History
                    </Text>
                    {stockLogsQuery.data.slice(0, 8).map((log) => (
                      <View key={log.id} style={styles.logRow}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: colors.darkText,
                              fontSize: typography.fontSize.xs,
                              fontWeight: typography.fontWeight.semibold,
                            }}
                          >
                            {Number(log.deltaQty) >= 0
                              ? `+${log.deltaQty}`
                              : String(log.deltaQty)}{' '}
                            ({log.previousQty} → {log.newQty})
                          </Text>
                          <Text style={{ color: '#757575', fontSize: 11 }}>
                            {log.reason}
                          </Text>
                        </View>
                        <Text style={{ color: '#757575', fontSize: 11 }}>
                          {formatDateShort(log.createdAt)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </FarmoraCard>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    color: FarmoraTheme.colors.forestGreen,
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewWrap: {
    position: 'relative',
  },
  previewImg: {
    width: 84,
    height: 84,
    borderWidth: 1,
  },
  removeImgBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: FarmoraTheme.colors.sageGreen,
    paddingTop: 6,
  },
});
