import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'farmora.customer.recently_viewed.v1';
const MAX_ITEMS = 10;

export async function getRecentlyViewedIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export async function recordRecentlyViewedId(productId: string): Promise<string[]> {
  if (!productId) return [];
  try {
    const current = await getRecentlyViewedIds();
    const next = [productId, ...current.filter((id) => id !== productId)].slice(
      0,
      MAX_ITEMS,
    );
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
