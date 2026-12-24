import { Ionicons } from '@expo/vector-icons';
import { ProduceCategory } from '@farmora/types';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import { CATEGORY_IMAGES } from '@/utils/brand-assets';

interface CategoryPillsProps {
  selected?: ProduceCategory;
  onSelect: (category?: ProduceCategory) => void;
}

const CATEGORIES = Object.values(ProduceCategory);
const TEXT_PRIMARY = '#212121';

export function CategoryPills({ selected, onSelect }: CategoryPillsProps) {
  const { colors } = FarmoraTheme;
  const allActive = !selected;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      <Pressable
        onPress={() => onSelect(undefined)}
        style={({ pressed }) => [
          styles.tile,
          {
            backgroundColor: allActive ? colors.forestGreen : colors.lightBackground,
            borderColor: allActive ? colors.forestGreen : '#E5E5E5',
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: allActive
                ? 'rgba(255,255,255,0.14)'
                : colors.white,
            },
          ]}
        >
          <Ionicons
            name="grid-outline"
            size={22}
            color={allActive ? colors.white : colors.forestGreen}
          />
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { color: allActive ? colors.white : TEXT_PRIMARY },
          ]}
        >
          All
        </Text>
      </Pressable>

      {CATEGORIES.map((category) => {
        const meta = CATEGORY_VISUALS[category];
        const active = selected === category;
        const thumb = CATEGORY_IMAGES[category];
        return (
          <Pressable
            key={category}
            onPress={() => onSelect(active ? undefined : category)}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: active ? colors.forestGreen : colors.lightBackground,
                borderColor: active ? colors.forestGreen : '#E5E5E5',
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.iconWrap,
                { backgroundColor: colors.white, overflow: 'hidden' },
              ]}
            >
              {thumb ? (
                <Image
                  source={thumb}
                  style={styles.thumb}
                  contentFit="cover"
                />
              ) : (
                <Ionicons
                  name={meta.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={colors.forestGreen}
                />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: active ? colors.white : TEXT_PRIMARY },
              ]}
            >
              {meta.shortLabel}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 8,
    paddingVertical: 2,
  },
  tile: {
    width: 68,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    textAlign: 'center',
  },
});
