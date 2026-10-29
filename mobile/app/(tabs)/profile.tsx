import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Card, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { clearScans } from '@/lib/history';

/**
 * Profile & Settings — NO account section (authentication removed).
 * Preferences, data & privacy controls, and app information only.
 */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [clearing, setClearing] = useState(false);

  const handleClearHistory = () => {
    Alert.alert('Clear scan history', 'This permanently deletes your saved scans and their photos from this device. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear history',
        style: 'destructive',
        onPress: async () => {
          setClearing(true);
          await clearScans();
          setClearing(false);
          Alert.alert('Cleared', 'All scans were removed from this device.');
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.lg, paddingBottom: Spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.brandRow}>
        <Text style={styles.brandEmoji}>🌾</Text>
        <Text style={[styles.brandTitle, { color: theme.primary }]}>FarmEasy</Text>
      </View>

      {/* ── Preferences ───────────────────────────────────────── */}
      <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Preferences</Text>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Language</Text>
            <Text style={[styles.rowBody, { color: theme.subtext }]}>English</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: theme.primaryLight }]}>
            <Text style={[styles.badgeText, { color: theme.primary }]}>More soon</Text>
          </View>
        </View>

        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Scan region</Text>
            <Text style={[styles.rowBody, { color: theme.subtext }]}>Tomato leaf diseases only</Text>
          </View>
        </View>
      </View>

      {/* ── Data & privacy ────────────────────────────────────── */}
      <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Data & privacy</Text>
        <Text style={[styles.privacyText, { color: theme.subtext }]}>
          Scans are stored only on this device — photos and results never leave
          your phone and there are no user accounts.
        </Text>
        <TouchableOpacity
          style={[styles.clearButton, { borderColor: theme.error }]}
          onPress={handleClearHistory}
          disabled={clearing}
        >
          <Text style={[styles.clearButtonText, { color: theme.error }]}>
            {clearing ? 'Clearing…' : 'Clear scan history'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── About ─────────────────────────────────────────────── */}
      <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>About</Text>
        <View style={styles.aboutRow}>
          <Text style={[styles.aboutLabel, { color: theme.subtext }]}>App</Text>
          <Text style={[styles.aboutValue, { color: theme.text }]}>FarmEasy 2.0</Text>
        </View>
        <View style={styles.aboutRow}>
          <Text style={[styles.aboutLabel, { color: theme.subtext }]}>Disease coverage</Text>
          <Text style={[styles.aboutValue, { color: theme.text }]}>10 tomato classes</Text>
        </View>
        <View style={styles.aboutRow}>
          <Text style={[styles.aboutLabel, { color: theme.subtext }]}>Information sources</Text>
          <Text style={[styles.aboutValue, { color: theme.text }]} numberOfLines={2}>
            University extension publications (Cornell, UF IFAS, UC IPM, Penn State)
          </Text>
        </View>
      </View>

      <Text style={[styles.disclaimer, { color: theme.subtext }]}>
        FarmEasy provides decision support, not a certified diagnosis. For critical
        decisions, consult your local KVK or agricultural extension officer.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.md },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  brandEmoji: { fontSize: 22 },
  brandTitle: { fontSize: 20, fontWeight: '700' },

  sectionCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    marginBottom: Spacing.md,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.md },

  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowBody: { fontSize: 13, marginTop: 2 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badgeText: { fontSize: 12, fontWeight: '600' },

  privacyText: { fontSize: 13, lineHeight: 19, marginBottom: Spacing.md },
  clearButton: {
    height: 48,
    borderRadius: Card.radius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearButtonText: { fontSize: 15, fontWeight: '600' },

  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: Spacing.xs,
  },
  aboutLabel: { fontSize: 13 },
  aboutValue: { fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right', marginLeft: Spacing.md },

  disclaimer: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: Spacing.sm },
});
