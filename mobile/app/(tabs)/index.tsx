import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Colors, Card, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { fetchCultivationTips, type CultivationTip } from '@/lib/content';

/**
 * Home — simple and focused (spec §7):
 *  1. scan a leaf (one prominent button)
 *  2. useful tomato cultivation practices (4 compact cards)
 * No weather, marketplaces, dashboards or unrelated features here.
 */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const [tips, setTips] = useState<CultivationTip[]>([]);
  const [tipsLoading, setTipsLoading] = useState(true);

  const loadTips = useCallback(async () => {
    setTipsLoading(true);
    setTips(await fetchCultivationTips());
    setTipsLoading(false);
  }, []);

  useEffect(() => {
    loadTips();
  }, [loadTips]);

  // Re-load silently when returning to the tab so content edits show promptly.
  useFocusEffect(
    useCallback(() => {
      loadTips();
      return;
    }, [loadTips])
  );

  const fallbackNote = tips.some((t) => t.is_fallback);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingTop: insets.top + Spacing.lg },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Branding + compact profile icon ─────────────────────── */}
      <View style={styles.headerRow}>
        <View style={[styles.brandRow]}>
          <Text style={styles.brandEmoji}>🌾</Text>
          <Text style={[styles.brandTitle, { color: theme.primary }]}>FarmEasy</Text>
        </View>
        <TouchableOpacity
          accessibilityLabel="Profile and settings"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={[styles.profileButton, { borderColor: theme.border, backgroundColor: theme.card }]}
          onPress={() => router.navigate('/profile')}
        >
          <IconSymbol name="person.fill" size={20} color={theme.primary} />
        </TouchableOpacity>
      </View>

      {/* ── Heading + brief explanation ─────────────────────────── */}
      <Text style={[styles.heading, { color: theme.text }]}>
        Keep your tomato crop healthy.
      </Text>
      <Text style={[styles.subheading, { color: theme.subtext }]}>
        Scan a tomato leaf and get an instant disease read-out with practical,
        science-backed treatment guidance — no sign-up needed.
      </Text>

      {/* ── One prominent Scan button ───────────────────────────── */}
      <TouchableOpacity
        style={[styles.scanButton, { backgroundColor: theme.primary }]}
        onPress={() => router.push('/crop-check')}
        activeOpacity={0.85}
        accessibilityLabel="Scan a leaf"
      >
        <IconSymbol name="camera.fill" size={22} color="#FFFFFF" />
        <Text style={styles.scanButtonText}>Scan a Leaf</Text>
      </TouchableOpacity>

      {/* ── Good practices section ──────────────────────────────── */}
      <View style={[styles.section, { marginTop: Spacing.lg }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Good practices for healthier tomatoes
        </Text>

        {tipsLoading ? (
          <View style={[styles.tipSkeleton, { backgroundColor: theme.card, borderColor: theme.border }]} />
        ) : (
          <>
            {fallbackNote && (
              <Text style={[styles.offlineNote, { color: theme.subtext }]}>
                Showing bundled tips (content server unreachable)
              </Text>
            )}
            <View style={styles.tipsGrid}>
              {tips.slice(0, 4).map((tip) => (
                <View
                  key={tip.id}
                  style={[styles.tipCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <View style={[styles.tipIcon, { backgroundColor: theme.primaryLight }]}>
                    <Text style={styles.tipEmoji}>{tip.icon_emoji}</Text>
                  </View>
                  <View style={styles.tipText}>
                    <Text style={[styles.tipTitle, { color: theme.text }]}>{tip.title}</Text>
                    <Text style={[styles.tipBody, { color: theme.subtext }]} numberOfLines={3}>
                      {tip.body}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </View>

      <Text style={[styles.footNote, { color: theme.subtext }]}>
        FarmEasy: Tomato leaf disease detection (10 diseases) · Symptom verification ·
        Your scans stay on your device.
      </Text>
    </ScrollView>
  );
}

// ─── Styles (8-pt grid, minimal shadows, consistent radius) ────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentContainer: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl + Spacing.md,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  brandEmoji: { fontSize: 22 },
  brandTitle: { fontSize: 20, fontWeight: '700', letterSpacing: 0.2 },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heading: { fontSize: 28, fontWeight: '700', lineHeight: 36 },
  subheading: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },

  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: Card.radius,
    gap: Spacing.sm,
  },
  scanButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  section: { marginBottom: Spacing.lg },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: Spacing.md },
  offlineNote: { fontSize: 12, marginBottom: Spacing.sm },
  tipsGrid: { gap: Spacing.sm },

  tipCard: {
    flexDirection: 'row',
    borderRadius: Card.radius,
    padding: Card.padding,
    borderWidth: Card.borderWidth,
    alignItems: 'center',
  },
  tipIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  tipEmoji: { fontSize: 20 },
  tipText: { flex: 1 },
  tipTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  tipBody: { fontSize: 13, lineHeight: 18 },

  tipSkeleton: {
    height: 68,
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
  },

  footNote: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: Spacing.lg,
    textAlign: 'center',
  },
});
