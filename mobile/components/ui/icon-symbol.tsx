// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolWeight } from 'expo-symbols';
import { ComponentProps } from 'react';
import {
  ColorValue,
  OpaqueColorValue,
  type StyleProp,
  type TextStyle,
} from 'react-native';

type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING: Record<string, MaterialIconName> = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'chevron.left': 'chevron-left',
  'camera.fill': 'photo-camera',
  'leaf.fill': 'eco',
  'store.fill': 'storefront',
  'person.fill': 'person',
  'clock.fill': 'history',
  'arrow.right.square': 'logout',
  'arrow.left': 'arrow-back',
  'arrow.clockwise': 'refresh',
  'xmark': 'close',
  'photo.on.rectangle': 'photo-library',
  'photo': 'photo',
  'checkmark.circle.fill': 'check-circle',
  'exclamationmark.triangle.fill': 'warning',
  'link': 'link',
};

export type IconSymbolName = keyof typeof MAPPING;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  // SDK 58 / RN 0.88 tab colors arrive as the strict root ColorValue
  // (null|number|string|Opaque). Atomic color — cast before the legacy
  // vector-icons prop, which predates the strict shape.
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <MaterialIcons
      color={color as string | OpaqueColorValue}
      size={size}
      name={MAPPING[name]}
      style={style}
    />
  );
}
