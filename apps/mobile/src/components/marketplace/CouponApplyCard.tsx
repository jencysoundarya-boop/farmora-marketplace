import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError } from '@/services/api-client';
import { couponsService } from '@/services/coupons.service';
import { useCouponStore } from '@/store/useCouponStore';
import { showFarmoraToast } from '@/store/useToastStore';
import type { AvailableCoupon } from '@/types/marketplace';
import { formatDateShort, formatInr } from '@/utils/format';

function describeOffer(c: AvailableCoupon): string {
  if (c.discountType === 'FREE_DELIVERY') return 'Free Delivery';
  if (c.discountType === 'PERCENTAGE') {
    return c.maxDiscountAmountInr
      ? `${c.discountValue}% OFF (up to ${formatInr(c.maxDiscountAmountInr)})`
      : `${c.discountValue}% OFF`;
  }
  return `${formatInr(c.discountValue)} OFF`;
}

export function CouponApplyCard({
  cartSignature,
}: {
  cartSignature: string;
}) {
  const { appliedCoupon, setAppliedCoupon, clearCoupon } = useCouponStore();
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [coupons, setCoupons] = useState<AvailableCoupon[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Re-validate applied coupon whenever cart changes so discount stays accurate
  useEffect(() => {
    if (!appliedCoupon?.code) return;
    let active = true;
    void couponsService
      .validateCoupon(appliedCoupon.code)
      .then((res) => {
        if (!active) return;
        if (res.eligible) {
          setAppliedCoupon(res);
          setInlineError(null);
        } else {
          clearCoupon();
          setInlineError(res.reason ?? 'Coupon is no longer eligible for this cart.');
        }
      })
      .catch(() => {
        // Keep last valid state during transient network drop
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSignature]);

  const loadCoupons = async () => {
    setLoadingList(true);
    try {
      const list = await couponsService.getEligibility();
      setCoupons(list);
    } catch {
      setCoupons([]);
    } finally {
      setLoadingList(false);
    }
  };

  const handleOpenModal = () => {
    setModalOpen(true);
    void loadCoupons();
  };

  const handleApply = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setInlineError('Please enter a coupon code.');
      return;
    }
    setBusy(true);
    setInlineError(null);
    try {
      const res = await couponsService.validateCoupon(clean);
      if (!res.eligible) {
        setInlineError(res.reason ?? 'Coupon is not applicable.');
        showFarmoraToast(res.reason ?? 'Coupon not eligible', 'error');
        return;
      }
      setAppliedCoupon(res);
      setCodeInput('');
      setModalOpen(false);
      showFarmoraToast(
        res.freeDeliveryApplied
          ? `${res.code} applied · Free Delivery!`
          : `${res.code} applied · Saved ${formatInr(res.couponDiscountInr)}`,
        'success',
      );
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to validate coupon.';
      setInlineError(msg);
      showFarmoraToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={styles.iconCircle}>
            <Ionicons name="pricetag" size={14} color="#212121" />
          </View>
          <Text style={styles.title}>Have a coupon code?</Text>
        </View>
        <Pressable onPress={handleOpenModal} hitSlop={8}>
          <Text style={styles.viewAllText}>View Offers →</Text>
        </Pressable>
      </View>

      {appliedCoupon ? (
        <View style={styles.appliedBox}>
          <Ionicons name="checkmark-circle" size={20} color="#0C831F" />
          <View style={{ flex: 1 }}>
            <Text style={styles.appliedCode}>{appliedCoupon.code}</Text>
            <Text style={styles.appliedSavings}>
              {appliedCoupon.freeDeliveryApplied
                ? 'Free Delivery Applied!'
                : `You saved ${formatInr(appliedCoupon.couponDiscountInr)}`}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              clearCoupon();
              setInlineError(null);
            }}
            hitSlop={8}
            style={styles.removeBtn}
          >
            <Text style={styles.removeText}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.inputRow}>
          <TextInput
            value={codeInput}
            onChangeText={(t) => {
              setCodeInput(t.toUpperCase());
              setInlineError(null);
            }}
            placeholder="Enter coupon code"
            placeholderTextColor="#757575"
            autoCapitalize="characters"
            style={styles.input}
          />
          <Pressable
            onPress={() => void handleApply(codeInput)}
            disabled={busy}
            style={styles.applyBtn}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.applyBtnText}>APPLY</Text>
            )}
          </Pressable>
        </View>
      )}

      {inlineError ? <Text style={styles.errorText}>{inlineError}</Text> : null}

      {/* View All Coupons Modal */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Available Coupons &amp; Offers</Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color="#212121" />
              </Pressable>
            </View>

            {loadingList ? (
              <View style={{ padding: 28, alignItems: 'center' }}>
                <ActivityIndicator color="#0C831F" />
              </View>
            ) : coupons.length === 0 ? (
              <Text style={styles.emptyText}>
                No active coupons are available right now. Check back soon!
              </Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
                {coupons.map((c) => (
                  <View
                    key={c.id}
                    style={[
                      styles.couponItem,
                      !c.eligible && { opacity: 0.72 },
                    ]}
                  >
                    <View style={styles.couponTop}>
                      <View style={styles.codePill}>
                        <Text style={styles.codePillText}>{c.code}</Text>
                      </View>
                      {c.campaignTag ? (
                        <View style={styles.tagPill}>
                          <Text style={styles.tagPillText}>{c.campaignTag}</Text>
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }} />
                      <Pressable
                        disabled={!c.eligible || busy}
                        onPress={() => void handleApply(c.code)}
                        style={[
                          styles.itemApplyBtn,
                          !c.eligible && { backgroundColor: '#BDBDBD' },
                        ]}
                      >
                        <Text style={styles.itemApplyText}>
                          {appliedCoupon?.code === c.code ? 'APPLIED' : 'APPLY'}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={styles.couponOffer}>{describeOffer(c)}</Text>
                    <Text style={styles.couponTitle}>{c.title}</Text>
                    {c.description ? (
                      <Text style={styles.couponDesc}>{c.description}</Text>
                    ) : null}
                    <Text style={styles.couponMeta}>
                      Min order {formatInr(c.minOrderAmountInr)} · Valid till{' '}
                      {formatDateShort(c.expiryDate)}
                      {c.firstOrderOnly ? ' · First order only' : ''}
                    </Text>
                    {!c.eligible && c.ineligibleReason ? (
                      <Text style={styles.ineligibleText}>
                        {c.ineligibleReason}
                      </Text>
                    ) : null}
                    {c.terms ? (
                      <Text style={styles.termsText}>T&amp;C: {c.terms}</Text>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  iconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8CB46',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#212121',
    fontSize: 13.5,
    fontWeight: '700',
  },
  viewAllText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    paddingHorizontal: 12,
    color: '#212121',
    fontSize: 13.5,
    fontWeight: '700',
  },
  applyBtn: {
    height: 44,
    paddingHorizontal: 18,
    backgroundColor: '#0C831F',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  appliedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 10,
  },
  appliedCode: {
    color: '#0C831F',
    fontSize: 13.5,
    fontWeight: '800',
  },
  appliedSavings: {
    color: '#212121',
    fontSize: 12,
    fontWeight: '600',
  },
  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  removeText: {
    color: '#D93025',
    fontSize: 11.5,
    fontWeight: '700',
  },
  errorText: {
    color: '#D93025',
    fontSize: 11.5,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    maxHeight: '78%',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
    paddingBottom: 10,
  },
  modalTitle: {
    color: '#212121',
    fontSize: 16,
    fontWeight: '800',
  },
  emptyText: {
    color: '#757575',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  couponItem: {
    backgroundColor: '#F5F5F5',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    padding: 12,
    gap: 4,
  },
  couponTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codePill: {
    backgroundColor: '#F8CB46',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  codePillText: {
    color: '#212121',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  tagPill: {
    backgroundColor: '#E8F5E9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagPillText: {
    color: '#0C831F',
    fontSize: 9.5,
    fontWeight: '700',
  },
  itemApplyBtn: {
    backgroundColor: '#0C831F',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  itemApplyText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  couponOffer: {
    color: '#0C831F',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  couponTitle: {
    color: '#212121',
    fontSize: 12.5,
    fontWeight: '700',
  },
  couponDesc: {
    color: '#757575',
    fontSize: 11.5,
  },
  couponMeta: {
    color: '#757575',
    fontSize: 11,
    marginTop: 2,
  },
  ineligibleText: {
    color: '#D93025',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  termsText: {
    color: '#757575',
    fontSize: 10.5,
    fontStyle: 'italic',
  },
});
