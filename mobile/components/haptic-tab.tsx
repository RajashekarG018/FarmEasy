// SDK 58: expo-router forks react-navigation (58-strict, RN 0.88 ColorValue).
// The tab bar button props AND the Pressable that renders them must come from
// the same fork — @react-navigation/elements types are one specifier behind
// (its pressColor is still `string | undefined`). Import path resolves through
// expo-router's public "./build/*" entry.
import type { BottomTabBarButtonProps } from 'expo-router/tabs';
import { PlatformPressable } from 'expo-router/build/react-navigation/elements/PlatformPressable';
import * as Haptics from 'expo-haptics';

export function HapticTab(props: BottomTabBarButtonProps) {
  return (
    <PlatformPressable
      {...props}
      onPressIn={(ev) => {
        if (process.env.EXPO_OS === 'ios') {
          // Add a soft haptic feedback when pressing down on the tabs.
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
    />
  );
}
