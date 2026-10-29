import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Colors, Card, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { listScans, type ScanRecord } from '@/lib/history';
import { isHealthyName } from '@/lib/content';

/**
 * History — previous diagnoses stored ON DEVICE (no accounts).
 * Tapping a card opens its detail; deletion lives on the detail screen.
 */

const SCANNING_TIPS = [
  { num: '1', text: 'Ensure good natural lighting on the leaf — avoid deep shade.' },
  { num: '2', text: 'Focus closely on the affected spots or discoloration.' },
  { num: '3', text: 'Avoid blurry photos — hold the camera steady for a few seconds.' },
  { num: '4', text: 'Capture a single leaf, not the entire plant or field.' },
];

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export default function HistoryScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Reload every time the tab gains focus (history is local).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        setLoading(true);
        const rows = await listScans();
        if (active) {
          setScans(rows);
          setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [])
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingTop: insets.top + Spacing.lg },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>History</Text>
        <Text style={[styles.subtitle, { color: theme.subtext }]}>
          Saved on this device only. Tap a scan for details; delete it there.
        </Text>
      </View>

      {loading ? (
        <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.stateText, { color: theme.subtext }]}>Loading your scans…</Text>
        </View>
      ) : scans.length === 0 ? (
        <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primaryLight }]}>
            <Text style={{ fontSize: 32 }}>🔍</Text>
          </View>
          <Text style={[styles.stateTitle, { color: theme.text }]}>No scans recorded yet</Text>
          <Text style={[styles.stateText, { color: theme.subtext }]}>
            Scan a leaf and your diagnosis, confidence level, and treatment plan will
            be saved here on this device.
          </Text>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: theme.primary }]}
            onPress={() => router.push('/crop-check')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>📸 Scan your first leaf</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.scanList}>
          {scans.map((scan) => {
            const healthy = isHealthyName(scan.disease);
            return (
              <TouchableOpacity
                key={scan.id}
                style={[styles.scanCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                onPress={() => router.push(`/scan-detail?id=${scan.id}`)}
                activeOpacity={0.8}
              >
                {scan.image_path ? (
                  <Image source={{ uri: scan.image_path }} style={styles.thumbnail} />
                ) : (
                  <View style={[styles.thumbnailPlaceholder, { backgroundColor: theme.primaryLight }]}>
                    <Text style={{ fontSize: 22 }}>🌿</Text>
                  </View>
                )}

                <View style={styles.scanInfo}>
                  <View style={styles.badgeRow}>
                    <View
                      style={[
                        styles.diseaseBadge,
                        { backgroundColor: healthy ? theme.successBg : theme.warningBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.diseaseBadgeText,
                          { color: healthy ? theme.success : theme.warning },
                        ]}
                        numberOfLines={1}
                      >
                        {healthy ? 'Healthy' : scan.disease.replace(/_/g, ' ')}
                      </Text>
                    </View>
                    <Text style={[styles.confidenceText, { color: theme.subtext }]}>
                      {Math.round((scan.confidence || 0) * 100)}%
                    </Text>
                  </View>
                  <Text style={[styles.scanDate, { color: theme.subtext }]}>
                    {formatDate(scan.created_at)}
                  </Text>
                </View>
                <IconChevron />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Tips for better scans */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>📋 Tip for better scans</Text>
        <View style={[styles.tipsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {SCANNING_TIPS.map((tip) => (
            <View key={tip.num} style={styles.tipRow}>
              <View style={[styles.tipNum, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.tipNumText, { color: theme.primary }]}>{tip.num}</Text>
              </View>
              <Text style={[styles.tipText, { color: theme.text }]}>{tip.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

/** Small inline chevron (no extra dependency). */
function IconChevron() {
  return <Text style={styles.chevron}>›</Text>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentContainer: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xl },

  header: { marginBottom: Spacing.md },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 13, marginTop: 2, lineHeight: 18 },

  stateCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  stateTitle: { fontSize: 17, fontWeight: '700', marginBottom: Spacing.sm, textAlign: 'center' },
  stateText: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: Spacing.md },

  primaryButton: {
    height: 48,
    borderRadius: Card.radius,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },

  scanList: { gap: Spacing.sm, marginBottom: Spacing.lg },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Spacing.sm + 4,
    gap: Spacing.sm + 4,
  },
  thumbnail: { width: 56, height: 56, borderRadius: 10 },
  thumbnailPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanInfo: { flex: 1 },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  diseaseBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: '78%',
    flexShrink: 1,
  },
  diseaseBadgeText: { fontSize: 13, fontWeight: '700' },
  confidenceText: { fontSize: 12, fontWeight: '700' },
  scanDate: { fontSize: 12 },
  chevron: { fontSize: 22, color: '#98A39A', marginLeft: 4 },

  section: { marginBottom: Spacing.lg },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  tipsCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    gap: Spacing.md,
  },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm + 4 },
  tipNum: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipNumText: { fontSize: 13, fontWeight: '700' },
  tipText: { flex: 1, fontSize: 13, lineHeight: 19 },
});
