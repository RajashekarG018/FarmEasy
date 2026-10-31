import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { Colors, Card, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { getScan, deleteScan, type ScanRecord } from '@/lib/history';
import { fetchDiseaseInfo, isHealthyName } from '@/lib/content';
import { IconSymbol } from '@/components/ui/icon-symbol';

/**
 * Scan Detail — one saved scan from the on-device history.
 * Delete removes BOTH the database row and the stored photo file.
 */
export default function ScanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const [scan, setScan] = useState<ScanRecord | null>(null);
  const [info, setInfo] = useState<Awaited<ReturnType<typeof fetchDiseaseInfo>>>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const row = id ? await getScan(id) : null;
    setScan(row);
    if (row?.disease_slug) {
      setInfo(await fetchDiseaseInfo(row.disease_slug));
    } else {
      setInfo(null);
    }
    setLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return;
    }, [load])
  );

  const handleDelete = () => {
    if (!scan) return;
    const deleteIt = async () => {
      await deleteScan(scan.id);
      router.back();
    };
    Alert.alert(
      'Delete scan',
      'This removes the scan and its photo from this device permanently.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: deleteIt },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background, paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!scan) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background, paddingTop: insets.top, gap: Spacing.sm }]}>
        <Text style={{ fontSize: 32 }}>🫥</Text>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>Scan not found</Text>
        <Text style={[styles.emptyBody, { color: theme.subtext }]}>It may have been deleted already.</Text>
        <TouchableOpacity
          style={[styles.primaryButton, { backgroundColor: theme.primary }]}
          onPress={() => router.back()}
        >
          <Text style={styles.primaryButtonText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const healthy = isHealthyName(scan.disease);
  const pct = Math.round((scan.confidence || 0) * 100);
  const when = new Date(scan.created_at).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.md, paddingBottom: Spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity style={styles.close} onPress={() => router.back()} accessibilityLabel="Close">
          <IconSymbol name="xmark" size={20} color={theme.text} />
        </TouchableOpacity>

        {scan.image_path ? (
          <Image source={{ uri: scan.image_path }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.imagePlaceholder, { backgroundColor: theme.cardElevated }]}>
            <Text style={{ fontSize: 40 }}>🌿</Text>
          </View>
        )}

        {/* Result summary */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.badge}>
            <Text
              style={[
                styles.badgeText,
                { color: healthy ? theme.success : theme.warning, backgroundColor: healthy ? theme.successBg : theme.warningBg },
              ]}
            >
              {healthy ? 'HEALTHY' : 'DIAGNOSIS'}
            </Text>
          </View>
          <Text style={[styles.diseaseName, { color: theme.text }]}>{scan.disease}</Text>
          <Text style={[styles.meta, { color: theme.subtext }]}>{when}</Text>

          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginVertical: Spacing.md }} />

          <View style={styles.statRow}>
            <Text style={[styles.statLabel, { color: theme.subtext }]}>Model confidence</Text>
            <Text style={[styles.statValue, { color: theme.text }]}>{pct}%</Text>
          </View>
          <View style={styles.statRow}>
            <Text style={[styles.statLabel, { color: theme.subtext }]}>Symptom check</Text>
            <Text style={[styles.statValue, { color: theme.text }]}>{scan.verdict ?? '—'}</Text>
          </View>
        </View>

        {/* Guidance saved with the scan */}
        {scan.verdict_message && (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>🧾 Assessment note</Text>
            <Text style={[styles.body, { color: theme.text }]}>{scan.verdict_message}</Text>
          </View>
        )}

        {/* Current disease info (live from content source) */}
        {info ? (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>📋 {info.display_name}</Text>
            <Text style={[styles.body, { color: theme.text }]}>{info.description}</Text>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginVertical: Spacing.md }} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>💊 Management</Text>
            <Text style={[styles.body, { color: theme.text }]}>{info.management}</Text>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginVertical: Spacing.md }} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>🛡️ Prevention</Text>
            <Text style={[styles.body, { color: theme.text }]}>{info.prevention}</Text>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.body, { color: theme.subtext }]}>
              Detailed disease information is temporarily unavailable.
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.deleteButton, { borderColor: theme.error }]}
          onPress={handleDelete}
        >
          <Text style={[styles.deleteButtonText, { color: theme.error }]}>Delete scan</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  emptyBody: { fontSize: 13 },

  content: { paddingHorizontal: Spacing.md },
  close: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
    marginBottom: Spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },

  image: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: Card.radius,
    marginBottom: Spacing.md,
  },
  imagePlaceholder: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: Card.radius,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },

  card: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    marginBottom: Spacing.md,
  },
  badge: { alignSelf: 'flex-start', marginBottom: Spacing.sm },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  diseaseName: { fontSize: 21, fontWeight: '800' },
  meta: { fontSize: 12, marginTop: 2 },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  statLabel: { fontSize: 13 },
  statValue: { fontSize: 14, fontWeight: '700' },

  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  body: { fontSize: 14, lineHeight: 21 },

  deleteButton: {
    height: 48,
    borderWidth: 1,
    borderRadius: Card.radius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  deleteButtonText: { fontSize: 15, fontWeight: '600' },

  primaryButton: {
    height: 48,
    borderRadius: Card.radius,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
});
