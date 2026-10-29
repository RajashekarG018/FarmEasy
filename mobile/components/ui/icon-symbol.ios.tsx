import { SymbolView, SymbolViewProps, SymbolWeight } from 'expo-symbols';
import { ColorValue, StyleProp, ViewStyle } from 'react-native';

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
  weight = 'regular',
}: {
  name: SymbolViewProps['name'];
  size?: number;
  // SDK 58 / RN 0.88 routes colors through the strict ColorValue type.
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <SymbolView
      weight={weight}
      // expo-symbols 58.0.4 still types tintColor pre-0.88 (no null|number);
      // tab colors are plain theme hex strings at runtime.
      tintColor={color as string}
      resizeMode="scaleAspectFit"
      name={name}
      style={[
        {
          width: size,
          height: size,
        },
        style,
      ]}
    />
  );
}
