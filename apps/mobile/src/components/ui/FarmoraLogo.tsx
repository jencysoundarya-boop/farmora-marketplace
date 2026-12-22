import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const FULL_LOGO = require('../../../assets/images/farmora-logo.png');
const MARK_LOGO = require('../../../assets/images/farmora-logo-mark.png');

// Exact aspect ratio of farmora-logo.png (1200 x 296)
const FULL_LOGO_ASPECT = 1200 / 296;

interface FarmoraLogoProps {
  variant?: 'full' | 'mark';
  /** Height in dp for `full` variant, or square size in dp for `mark` variant. */
  size?: number;
  /** Wrap inside a crisp white rounded container for dark backgrounds. */
  badge?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function FarmoraLogo({
  variant = 'full',
  size = variant === 'full' ? 40 : 40,
  badge = false,
  style,
}: FarmoraLogoProps) {
  const imageNode =
    variant === 'full' ? (
      <Image
        source={FULL_LOGO}
        style={{
          width: Math.round(size * FULL_LOGO_ASPECT),
          height: size,
        }}
        contentFit="contain"
        accessibilityLabel="FARMORA — Farm to Home, Fresh to You"
      />
    ) : (
      <Image
        source={MARK_LOGO}
        style={{
          width: size,
          height: size,
        }}
        contentFit="contain"
        accessibilityLabel="FARMORA logo"
      />
    );

  if (!badge) {
    return <View style={style}>{imageNode}</View>;
  }

  return (
    <View
      style={[
        styles.badge,
        variant === 'full'
          ? {
              paddingHorizontal: Math.round(size * 0.35),
              paddingVertical: Math.round(size * 0.22),
              borderRadius: Math.round(size * 0.32),
            }
          : {
              padding: Math.max(4, Math.round(size * 0.14)),
              borderRadius: Math.max(8, Math.round(size * 0.28)),
            },
        style,
      ]}
    >
      {imageNode}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
