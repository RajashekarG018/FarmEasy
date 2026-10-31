/**
 * FarmEasy Design System — Color Palette, Spacing & Typography
 *
 * Single source of truth for every screen. Professional agricultural utility:
 * no neon, no glow, no glassmorphism. Amber and red are used ONLY for
 * meaningful warnings and errors.
 *
 * Palette (spec):
 *   botanical green primary  #286747
 *   warm background          #F7F8F5
 *   surface                  #FFFFFF
 *   primary text             #202720
 *   secondary text           #68736A
 *   borders                  #E3E7E1
 */

import { Platform } from 'react-native';

// ─── Brand Palette ──────────────────────────────────────────────────────────
const BOTANICAL_GREEN = '#286747';
const TEXT_PRIMARY = '#202720';
const TEXT_SECONDARY = '#68736A';
const BORDER = '#E3E7E1';
const BACKGROUND = '#F7F8F5';
const SURFACE = '#FFFFFF';

// Warning / error (meaningful states only)
const WARNING = '#B45309';
const WARNING_BG = '#FBF3E4';
const ERROR = '#B3261E';
const ERROR_BG = '#FBEAE8';
const SUCCESS = '#1F5C3F';
const SUCCESS_BG = '#E9F1EA';

export const Colors = {
  light: {
    text: TEXT_PRIMARY,
    subtext: TEXT_SECONDARY,
    background: BACKGROUND,
    card: SURFACE,
    cardElevated: '#F1F4EF',
    border: BORDER,
    tint: BOTANICAL_GREEN,
    primary: BOTANICAL_GREEN,
    primaryLight: SUCCESS_BG,
    accent: WARNING,
    success: SUCCESS,
    successBg: SUCCESS_BG,
    warning: WARNING,
    warningBg: WARNING_BG,
    error: ERROR,
    errorBg: ERROR_BG,
    icon: TEXT_SECONDARY,
    tabIconDefault: '#98A39A',
    tabIconSelected: BOTANICAL_GREEN,
    tabBarBg: SURFACE,
    tabBarBorder: BORDER,
  },
  dark: {
    text: '#E9EFE9',
    subtext: '#96A096',
    background: '#131813',
    card: '#1A211A',
    cardElevated: '#222A22',
    border: '#2B352C',
    tint: '#7CBF9E',
    primary: '#7CBF9E',
    primaryLight: '#223528',
    accent: '#D8A657',
    success: '#7CBF9E',
    successBg: '#223528',
    warning: '#D8A657',
    warningBg: '#2E2618',
    error: '#E57A6E',
    errorBg: '#2E1C1A',
    icon: '#96A096',
    tabIconDefault: '#6A766C',
    tabIconSelected: '#7CBF9E',
    tabBarBg: '#1A211A',
    tabBarBorder: '#2B352C',
  },
};

export type ThemeColors = typeof Colors.light;

// ─── 8-point spacing system ─────────────────────────────────────────────────
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

// ─── Touch targets ──────────────────────────────────────────────────────────
export const TapTarget = {
  min: 48, // minimum accessible touch-target height
  button: 52,
} as const;

// ─── Motion ────────────────────────────────────────────────────────────────
export const Motion = {
  durationMs: 220, // restrained transitions (~180-250 ms per spec)
} as const;

// ─── Typography ─────────────────────────────────────────────────────────────
export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    rounded: 'sans-serif',
    mono: 'monospace',
  },
  web: {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    rounded: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    mono: 'Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  },
});

// ─── Shared component tokens ────────────────────────────────────────────────
export const Card = {
  radius: 12,
  borderWidth: 1,
  padding: Spacing.md,
} as const;

export const Button = {
  height: TapTarget.button,
  radius: 12,
  fontSize: 16,
  weight: '600' as const,
} as const;
