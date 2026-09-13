import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  ScrollView,
  Animated,
  Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { supabase } from '@/lib/supabase';

// ─── Step Indicator ───────────────────────────────────────────────────────────
const STEPS = ['Capture', 'Review', 'Results'] as const;

function StepIndicator({ currentStep, theme }: { currentStep: number; theme: typeof Colors.light }) {
  return (
    <View style={stepStyles.container}>
      {STEPS.map((label, idx) => {
        const isActive = idx <= currentStep;
        const isCurrent = idx === currentStep;
        return (
          <View key={label} style={stepStyles.stepWrapper}>
            <View
              style={[
                stepStyles.dot,
                {
                  backgroundColor: isActive ? theme.primary : theme.border,
                  transform: [{ scale: isCurrent ? 1.25 : 1 }],
                },
              ]}
            >
              {idx < currentStep ? (
                <Text style={stepStyles.checkmark}>✓</Text>
              ) : (
                <Text style={[stepStyles.dotNumber, { color: isActive ? '#FFF' : theme.subtext }]}>
                  {idx + 1}
                </Text>
              )}
            </View>
            <Text
              style={[
                stepStyles.label,
                { color: isActive ? theme.text : theme.subtext, fontWeight: isCurrent ? '700' : '500' },
              ]}
            >
              {label}
            </Text>
            {idx < STEPS.length - 1 && (
              <View
                style={[
                  stepStyles.connector,
                  { backgroundColor: idx < currentStep ? theme.primary : theme.border },
                ]}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const stepStyles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  stepWrapper: { alignItems: 'center', flexDirection: 'row' },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotNumber: { fontSize: 13, fontWeight: '700' },
  checkmark: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  label: { fontSize: 12, marginLeft: 4, marginRight: 4 },
  connector: { width: 28, height: 2, borderRadius: 1, marginHorizontal: 2 },
});

// ─── Analyzing Overlay ──────────────────────────────────────────────────────
function AnalyzingOverlay({ theme }: { theme: typeof Colors.light }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  return (
    <View style={overlayStyles.container}>
      <View style={[overlayStyles.backdrop]} />
      <View style={overlayStyles.content}>
        <Animated.View
          style={[
            overlayStyles.iconCircle,
            { backgroundColor: theme.primary + '22', transform: [{ scale: pulseAnim }] },
          ]}
        >
          <Text style={overlayStyles.emoji}>🌿</Text>
        </Animated.View>
        <Text style={[overlayStyles.title, { color: theme.text }]}>Analyzing Tomato Leaf…</Text>
        <Text style={[overlayStyles.subtitle, { color: theme.subtext }]}>
          Our AI is inspecting the leaf for disease patterns
        </Text>
        <ActivityIndicator color={theme.primary} size="small" style={{ marginTop: 16 }} />
      </View>
    </View>
  );
}

const overlayStyles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  content: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 24,
    padding: 36,
    marginHorizontal: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  iconCircle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emoji: { fontSize: 40 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 6 },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
});

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function CropCheckScreen() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState<{
    crop: string;
    disease: string;
    confidence: number;
    confidence_level: 'high' | 'medium' | 'low';
    advice?: string;
  } | null>(null);

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const currentStep = prediction ? 2 : imageUri ? 1 : 0;

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'We need gallery access to select a crop photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false, // Prevents forced cropping, preserves original aspect
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.length > 0) {
        setImageUri(result.assets[0].uri);
        setPrediction(null);
      }
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to pick an image.');
    }
  };

  const takePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'We need camera access to take a crop photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false, // Prevents forced cropping, preserves original aspect
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.length > 0) {
        setImageUri(result.assets[0].uri);
        setPrediction(null);
      }
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to take a photo.');
    }
  };

  const handleAnalyze = async () => {
    if (!imageUri) return;
    setIsAnalyzing(true);

    try {
      // Fetch Supabase JWT for authenticated requests
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      // Prepare multipart form
      const formData = new FormData();
      formData.append('file', {
        uri: imageUri,
        name: 'scan.jpg',
        type: 'image/jpeg',
      } as any);

      const backendUrl = process.env.EXPO_PUBLIC_ML_SERVICE_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${backendUrl}/predict/tomato`, { // Hardcoded to tomato
        method: 'POST',
        body: formData,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'multipart/form-data',
          'Authorization': token ? `Bearer ${token}` : '',
        },
      });

      if (!response.ok) {
        let errDetail = 'Inference server error.';
        try {
          const errJson = await response.json();
          errDetail = errJson.detail || errDetail;
        } catch {}
        throw new Error(errDetail);
      }

      const result = await response.json();
      setPrediction(result);

      // Record analysis to Supabase
      if (session?.user) {
        try {
          await supabase.from('analyses').insert({
            user_id: session.user.id,
            crop_type: result.crop,
            predicted_disease: result.disease,
            confidence: result.confidence,
            confidence_level: result.confidence_level,
            image_url: imageUri,
          });
        } catch (dbErr) {
          console.warn('Could not save analysis history.', dbErr);
        }
      }
    } catch (error: any) {
      console.error(error);
      Alert.alert(
        'Analysis Failed',
        error.message || 'An error occurred during crop analysis. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleShare = async () => {
    if (!prediction) return;
    const isHealthy = prediction.disease.includes('healthy') || prediction.disease.includes('normal');
    const message = isHealthy
      ? `🌱 FarmEasy Scan: My Tomato crop is healthy! (${Math.round(prediction.confidence * 100)}% confidence)`
      : `🔬 FarmEasy Scan: Tomato — ${prediction.disease.replace(/_/g, ' ')} detected (${Math.round(prediction.confidence * 100)}% confidence).\n\n${getTreatmentGuidance(prediction.disease)}`;

    try {
      await Share.share({ message });
    } catch {}
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <View style={{ transform: [{ rotate: '180deg' }] }}>
            <IconSymbol name="chevron.right" size={26} color={theme.text} />
          </View>
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Tomato Scanner</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Step Indicator */}
      <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
        <StepIndicator currentStep={currentStep} theme={theme} />
      </View>

      <View style={styles.content}>
        {prediction ? (
          /* ─── Results ─────────────────────────────────────────── */
          <ScrollView contentContainerStyle={styles.resultContainer} showsVerticalScrollIndicator={false}>
            <Image source={{ uri: imageUri || undefined }} style={styles.resultImage} resizeMode="cover" />

            {/* Combined Diagnosis & Guidance Card */}
            <View style={[styles.resultCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.resultHeader}>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: (prediction.disease.includes('healthy') || prediction.disease.includes('normal')) ? '#E8F5E9' : '#FFF3E0',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: (prediction.disease.includes('healthy') || prediction.disease.includes('normal')) ? '#2E7D32' : '#E65100' },
                    ]}
                  >
                    {(prediction.disease.includes('healthy') || prediction.disease.includes('normal')) ? '✅ Healthy Tomato' : `⚠️ ${prediction.disease.replace(/_/g, ' ').toUpperCase()}`}
                  </Text>
                </View>
                <Text style={[styles.confidenceText, { color: theme.subtext }]}>
                  {Math.round(prediction.confidence * 100)}% Match
                </Text>
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              <Text style={[styles.cardSectionTitle, { color: theme.text }]}>Action Plan</Text>
              <Text style={[styles.bodyText, { color: theme.subtext, marginTop: 6, lineHeight: 22 }]}>
                {getTreatmentGuidance(prediction.disease)}
              </Text>
            </View>

            {/* Low Confidence Warning */}
            {prediction.confidence_level === 'low' && (
              <View style={[styles.warningCard, { borderColor: theme.error, backgroundColor: '#FFF8F8' }]}>
                <Text style={[styles.warningTitle, { color: theme.error }]}>⚠️ Uncertain Prediction</Text>
                <Text style={[styles.bodyText, { color: theme.text, marginTop: 4, lineHeight: 20 }]}>
                  {prediction.advice || "The model is not highly confident about this diagnosis. Retake the photo with better lighting or consult an agricultural advisor."}
                </Text>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.previewActions}>
              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={() => {
                  setPrediction(null);
                  setImageUri(null);
                }}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.text }]}>🔄 Scan Another</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.iconButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={handleShare}
              >
                <IconSymbol name="paperplane.fill" size={20} color={theme.primary} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : imageUri ? (
          /* ─── Preview ────────────────────────────────────────── */
          <View style={styles.previewContainer}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="contain" />

            {isAnalyzing && <AnalyzingOverlay theme={theme} />}

            <View style={styles.previewActions}>
              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={() => setImageUri(null)}
                disabled={isAnalyzing}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.text }]}>Retake</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  { backgroundColor: theme.primary, opacity: isAnalyzing ? 0.6 : 1 },
                ]}
                onPress={handleAnalyze}
                disabled={isAnalyzing}
              >
                <Text style={styles.primaryButtonText}>
                  {isAnalyzing ? 'Analyzing…' : '🔬 Analyze Leaf'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ─── Capture ────────────────────────────────────────── */
          <View style={styles.selectionContainer}>
            <View style={styles.instructionsContainer}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colorScheme === 'dark' ? '#1E2C20' : '#E8F5E9' },
                ]}
              >
                <Text style={{ fontSize: 44 }}>🍅</Text>
              </View>
              <Text style={[styles.instructionsTitle, { color: theme.text }]}>
                Capture Tomato Leaf
              </Text>
              <Text style={[styles.instructionsBody, { color: theme.subtext }]}>
                Make sure the leaf is well lit and the disease spots are clearly visible. Avoid blurry photos.
              </Text>
            </View>

            <View style={styles.tipsRow}>
              {['☀️ Good light', '📏 Close-up', '🔍 Focus spots'].map((tip) => (
                <View key={tip} style={[styles.tipChip, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Text style={[styles.tipChipText, { color: theme.subtext }]}>{tip}</Text>
                </View>
              ))}
            </View>

            <View style={styles.actionButtonsContainer}>
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: theme.primary }]}
                onPress={takePhoto}
                activeOpacity={0.85}
              >
                <IconSymbol name="camera.fill" size={24} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>Take a Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.outlineButton, { borderColor: theme.primary }]}
                onPress={pickImage}
                activeOpacity={0.85}
              >
                <IconSymbol name="house.fill" size={22} color={theme.primary} />
                <Text style={[styles.outlineButtonText, { color: theme.primary }]}>
                  Choose from Gallery
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Treatment Guidance Data ────────────────────────────────────────────────

const getTreatmentGuidance = (disease: string): string => {
  const isHealthy = disease.toLowerCase().includes('healthy') || disease.toLowerCase().includes('normal');
  if (isHealthy) {
    return 'Your tomato plant looks healthy! Keep up standard irrigation and fertilization. Monitor leaves weekly for any spots or pests.';
  }

  const guidanceMap: Record<string, string> = {
    'tomato_tomato_bacterial_spot':
      'Bacterial Spot:\n• Use copper-based bactericides.\n• Rotate crops and remove plant debris.\n• Avoid overhead watering.',
    'tomato_tomato_early_blight':
      'Early Blight:\n• Remove and destroy infected lower leaves immediately.\n• Avoid overhead watering.\n• Apply copper-based organic fungicides.',
    'tomato_tomato_late_blight':
      'Late Blight:\n• Destroy infected plants immediately to check spread.\n• Ensure proper spacing for air circulation.\n• Apply contact fungicides early in the morning.',
    'tomato_tomato_leaf_mold':
      'Leaf Mold:\n• Provide good ventilation and reduce humidity.\n• Remove infected leaves to slow down spread.\n• Apply appropriate fungicides.',
    'tomato_tomato_septoria_leaf_spot':
      'Septoria Leaf Spot:\n• Remove diseased leaves.\n• Do not work in the plants when they are wet.\n• Apply fungicidal sprays.',
    'tomato_tomato_spider_mites_two_spotted_spider_mite':
      'Two-Spotted Spider Mite:\n• Use insecticidal soap or horticultural oil.\n• Introduce predatory mites if possible.',
  };

  return (
    guidanceMap[disease.toLowerCase()] ||
    'Detected disease anomaly. Inspect the leaf closely, check the local agri-shop for generic treatments, or consult a regional expert for specific advisory.'
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: { padding: 8, marginLeft: -8 },
  title: { fontSize: 20, fontWeight: '700' },
  content: { flex: 1, paddingHorizontal: 20 },

  /* Capture */
  selectionContainer: { flex: 1, justifyContent: 'center', paddingBottom: 20, gap: 32 },
  instructionsContainer: { alignItems: 'center' },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  instructionsTitle: { fontSize: 24, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  instructionsBody: { fontSize: 16, textAlign: 'center', lineHeight: 24, paddingHorizontal: 20 },
  tipsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 8 },
  tipChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  tipChipText: { fontSize: 13, fontWeight: '600' },
  actionButtonsContainer: { gap: 16 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 60,
    borderRadius: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  actionButtonText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 60,
    borderRadius: 16,
    borderWidth: 2,
    gap: 12,
  },
  outlineButtonText: { fontSize: 18, fontWeight: '700' },

  /* Preview */
  previewContainer: { flex: 1, justifyContent: 'center' },
  previewImage: { flex: 1, borderRadius: 20, marginBottom: 20, backgroundColor: '#000' },
  previewActions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  secondaryButton: {
    flex: 1,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '700' },
  iconButton: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flex: 2,
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  /* Results */
  resultContainer: { flexGrow: 1, paddingBottom: 24, paddingTop: 16 },
  resultImage: { width: '100%', height: 240, borderRadius: 16, marginBottom: 16 },
  resultCard: { borderRadius: 16, padding: 20, borderWidth: 1, marginBottom: 16 },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  badge: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  badgeText: { fontSize: 14, fontWeight: '700' },
  confidenceText: { fontSize: 15, fontWeight: '700' },
  divider: { height: 1, width: '100%', marginBottom: 16 },
  bodyText: { fontSize: 16, lineHeight: 24 },
  cardSectionTitle: { fontSize: 18, fontWeight: '700' },
  warningCard: { borderRadius: 16, padding: 16, borderWidth: 2, borderStyle: 'dashed', marginBottom: 16 },
  warningTitle: { fontSize: 16, fontWeight: '700' },
});
