import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/auth-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { IconSymbol } from '@/components/ui/icon-symbol';

// ─── Data ─────────────────────────────────────────────────────────────────────

// ─── Component ───────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const farmerName =
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Farmer';

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of FarmEasy?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login' as any);
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[styles.contentContainer, { paddingTop: insets.top + 12 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Header ──────────────────────────────────────────── */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greetingText, { color: theme.subtext }]}>
            Namaskara
          </Text>
          <Text style={[styles.farmerName, { color: theme.text }]} numberOfLines={1}>
            {farmerName}
          </Text>
          <View style={styles.seasonRow}>
            <Text style={[styles.seasonBadge, { color: theme.primary }]}>
              📍 South Karnataka
            </Text>
            <View style={[styles.seasonChip, { backgroundColor: theme.primaryLight }]}>
              <Text style={[styles.seasonChipText, { color: theme.primary }]}>🌦 Kharif 2026</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.signOutButton, { borderColor: theme.border, backgroundColor: theme.card }]}
          onPress={handleSignOut}
          activeOpacity={0.7}
        >
          <IconSymbol name="arrow.right.square" size={18} color={theme.error} />
        </TouchableOpacity>
      </View>

      {/* ── Hero: Scan CTA ──────────────────────────────────── */}
      <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
        <View style={styles.heroContent}>
          <View style={styles.heroIconCircle}>
            <Text style={{ fontSize: 28 }}>📸</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Check My Crop</Text>
            <Text style={styles.heroSubtitle}>
              Snap a leaf photo → AI detects disease → Get treatment advice instantly.
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.heroButton}
          onPress={() => router.push('/crop-check' as any)}
          activeOpacity={0.9}
        >
          <Text style={styles.heroButtonText}>🔬 Scan Leaf Now</Text>
        </TouchableOpacity>
      </View>

      {/* ── Coming Soon ──────────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Coming Soon</Text>
        <Text style={[styles.sectionSubtitle, { color: theme.subtext }]}>
          Exciting new features in development
        </Text>

        <View style={styles.featuresGrid}>
          {[
            { name: 'Multi-Crop Support', icon: '🌾', desc: 'Predict diseases for more crops' },
            { name: 'Kannada Language', icon: '🗣️', desc: 'Native language interface' },
            { name: 'Marketplace', icon: '🛒', desc: 'Buy & sell farming supplies' },
          ].map((feature, idx) => (
            <View
              key={idx}
              style={[
                styles.featureCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.featureIconContainer}>
                <Text style={styles.featureEmoji}>{feature.icon}</Text>
              </View>
              <View style={styles.featureTextContainer}>
                <Text style={[styles.featureName, { color: theme.text }]}>{feature.name}</Text>
                <Text style={[styles.featureDesc, { color: theme.subtext }]}>{feature.desc}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* ── Expert Help ──────────────────────────────────────── */}
      <View
        style={[
          styles.helpCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.helpRow}>
          <View style={[styles.helpIconCircle, { backgroundColor: theme.primaryLight }]}>
            <Text style={{ fontSize: 24 }}>🧑‍🌾</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.helpTitle, { color: theme.text }]}>Need Expert Help?</Text>
            <Text style={[styles.helpBody, { color: theme.subtext }]}>
              If a prediction has low confidence, we connect you with nearby KVK agricultural advisors.
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentContainer: { padding: 20, paddingBottom: 40 },

  /* Header */
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 24, gap: 12 },
  greetingText: { fontSize: 14, fontWeight: '600' },
  farmerName: { fontSize: 26, fontWeight: '800', marginTop: 2 },
  seasonRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 },
  seasonBadge: { fontSize: 13, fontWeight: '700' },
  seasonChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  seasonChipText: { fontSize: 12, fontWeight: '700' },
  signOutButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },

  /* Hero */
  heroCard: {
    borderRadius: 20,
    padding: 22,
    marginBottom: 28,
    shadowColor: '#1B5E20',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  heroContent: { flexDirection: 'row', alignItems: 'center', marginBottom: 18, gap: 14 },
  heroIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  heroSubtitle: { color: '#C8E6C9', fontSize: 13, marginTop: 4, lineHeight: 18 },
  heroButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  heroButtonText: { color: '#1B5E20', fontSize: 17, fontWeight: '800' },

  /* Features */
  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  sectionSubtitle: { fontSize: 13, marginTop: 2, marginBottom: 14 },
  featuresGrid: { flexDirection: 'column', gap: 10 },
  featureCard: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  featureIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  featureEmoji: { fontSize: 22 },
  featureTextContainer: { flex: 1 },
  featureName: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  featureDesc: { fontSize: 13 },

  /* Help */
  helpCard: { borderRadius: 16, padding: 18, borderWidth: 1, marginBottom: 8 },
  helpRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  helpIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  helpBody: { fontSize: 13, lineHeight: 19 },
});
