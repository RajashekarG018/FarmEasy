/**
 * FarmEasy Design System — Color Palette & Typography
 *
 * A rich, agricultural-themed palette with both light and dark mode support.
 * All screens should pull colors from these tokens for a cohesive premium feel.
 */

import { Platform } from 'react-native';

// ─── Brand Palette ──────────────────────────────────────────────────────────
const FOREST_GREEN = '#2E7D32';
const LIGHT_GREEN = '#81C784';
const SAGE = '#A5D6A7';

export const Colors = {
  light: {
    text: '#1B2E1E',
    background: '#F6FAF6',
    card: '#FFFFFF',
    cardElevated: '#F0F7F0',
    border: '#DDE6DD',
    tint: FOREST_GREEN,
    primary: FOREST_GREEN,
    primaryLight: '#E8F5E9',
    accent: '#FF8F00',     // Warm amber for CTAs & highlights
    success: '#2E7D32',
    warning: '#F57C00',
    icon: '#4A6B50',
    tabIconDefault: '#8FA893',
    tabIconSelected: FOREST_GREEN,
    error: '#D32F2F',
    subtext: '#5C7A60',
    // Gradient endpoints for hero cards
    gradientStart: '#2E7D32',
    gradientEnd: '#1B5E20',
    // Tab bar
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#E8EDE8',
  },
  dark: {
    text: '#ECF5EE',
    background: '#0D140E',
    card: '#182019',
    cardElevated: '#1E2C20',
    border: '#2A3D2E',
    tint: LIGHT_GREEN,
    primary: LIGHT_GREEN,
    primaryLight: '#1E2C20',
    accent: '#FFB74D',
    success: '#66BB6A',
    warning: '#FFB74D',
    icon: '#9EBAA2',
    tabIconDefault: '#5A7A5E',
    tabIconSelected: LIGHT_GREEN,
    error: '#EF5350',
    subtext: '#96B29A',
    gradientStart: '#1B5E20',
    gradientEnd: '#0D3B12',
    tabBarBg: '#141C15',
    tabBarBorder: '#232E25',
  },
};

// ─── Typography ──────────────────────────────────────────────────────────────
export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
