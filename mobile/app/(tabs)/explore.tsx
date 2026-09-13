import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { IconSymbol } from '@/components/ui/icon-symbol';

const SCANNING_TIPS = [
  { num: '1', text: 'Ensure good natural lighting on the leaf — avoid deep shade.' },
  { num: '2', text: 'Focus closely on the affected spots or discoloration.' },
  { num: '3', text: 'Avoid blurry photos — hold the camera steady for 2 seconds.' },
  { num: '4', text: 'Capture a single leaf, not the entire plant or field.' },
];

export default function HistoryScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[styles.contentContainer, { paddingTop: insets.top + 12 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Scan History</Text>
        <Text style={[styles.subtitle, { color: theme.subtext }]}>
          Review past leaf disease scans and treatment recommendations.
        </Text>
      </View>

      {/* Empty State */}
      <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: theme.primaryLight }]}>
          <Text style={{ fontSize: 36 }}>🔍</Text>
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>No scans yet</Text>
        <Text style={[styles.emptySubtitle, { color: theme.subtext }]}>
          When you scan a crop leaf, results will appear here with the diagnosis, confidence level,
          and treatment guidance.
        </Text>

        <TouchableOpacity
          style={[styles.ctaButton, { backgroundColor: theme.primary }]}
          onPress={() => router.push('/crop-check' as any)}
          activeOpacity={0.85}
        >
          <Text style={styles.ctaButtonText}>📸 Scan Your First Crop</Text>
        </TouchableOpacity>
      </View>

      {/* Tips Section */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          📋 Tips for Better Scans
        </Text>

        <View style={[styles.tipsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {SCANNING_TIPS.map((tip, idx) => (
            <View key={idx} style={styles.tipRow}>
              <View style={[styles.tipNum, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.tipNumText, { color: theme.primary }]}>{tip.num}</Text>
              </View>
              <Text style={[styles.tipText, { color: theme.text }]}>{tip.text}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* How It Works */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>🧠 How It Works</Text>

        <View style={styles.stepsRow}>
          {[
            { emoji: '📷', label: 'Capture' },
            { emoji: '🤖', label: 'AI Analyzes' },
            { emoji: '💊', label: 'Get Advice' },
          ].map((step, idx) => (
            <View key={idx} style={styles.stepItem}>
              <View style={[styles.stepCircle, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ fontSize: 24 }}>{step.emoji}</Text>
              </View>
              <Text style={[styles.stepLabel, { color: theme.text }]}>{step.label}</Text>
              {idx < 2 && <Text style={[styles.stepArrow, { color: theme.subtext }]}>→</Text>}
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentContainer: { padding: 20, paddingBottom: 40 },

  header: { marginBottom: 24 },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { fontSize: 14, marginTop: 4, lineHeight: 20 },

  /* Empty State */
  emptyCard: {
    borderRadius: 20,
    padding: 32,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  ctaButton: {
    height: 50,
    borderRadius: 14,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2E7D32',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  ctaButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  /* Tips */
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 17, fontWeight: '700', marginBottom: 14 },
  tipsCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 14,
  },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tipNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipNumText: { fontSize: 14, fontWeight: '800' },
  tipText: { flex: 1, fontSize: 14, lineHeight: 20 },

  /* How It Works */
  stepsRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  stepItem: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  stepCircle: {
    width: 56,
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 12, fontWeight: '600', marginLeft: 4 },
  stepArrow: { fontSize: 18, marginHorizontal: 2 },
});
