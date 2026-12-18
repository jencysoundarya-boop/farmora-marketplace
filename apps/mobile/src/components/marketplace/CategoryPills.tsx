import { Ionicons } from '@expo/vector-icons';
import { ProduceCategory } from '@farmora/types';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';

interface CategoryPillsProps {
  selected?: ProduceCategory;
  onSelect: (category?: ProduceCategory) => void;
}

const CATEGORIES = Object.values(ProduceCategory);

export function CategoryPills({ selected, onSelect }: CategoryPillsProps) {
  const { colors, radii, spacing, typography } = FarmoraTheme;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
    >
      <Pressable
        onPress={() => onSelect(undefined)}
        style={[
          styles.pill,
          {
            backgroundColor: !selected ? colors.forestGreen : colors.white,
            borderColor: !selected ? colors.forestGreen : colors.sageGreen,
            borderRadius: radii.pill,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          },
        ]}
      >
        <Text
          style={{
            color: !selected ? colors.white : colors.darkText,
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.semibold,
          }}
        >
          All Harvest
        </Text>
      </Pressable>

      {CATEGORIES.map((category) => {
        const meta = CATEGORY_VISUALS[category];
        const active = selected === category;
        return (
          <Pressable
            key={category}
            onPress={() => onSelect(active ? undefined : category)}
            style={[
              styles.pill,
              {
                backgroundColor: active ? colors.forestGreen : colors.white,
                borderColor: active ? colors.forestGreen : colors.sageGreen,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                gap: 6,
              },
            ]}
          >
            <Ionicons
              name={meta.icon as keyof typeof Ionicons.glyphMap}
              size={14}
              color={active ? colors.accentGold : colors.primaryGreen}
            />
            <Text
              style={{
                color: active ? colors.white : colors.darkText,
                fontSize: typography.fontSize.xs,
                fontWeight: typography.fontWeight.semibold,
              }}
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
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
