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
  container: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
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
        <Text style={[overlayStyles.title, { color: theme.text }]}>Analyzing your crop…</Text>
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

// ─── Confidence Bar ────────────────────────────────────────────────────────
function ConfidenceBar({ confidence, level, theme }: { confidence: number; level: string; theme: typeof Colors.light }) {
  const widthAnim = useRef(new Animated.Value(0)).current;
  const percent = Math.round(confidence * 100);

  const barColor =
    level === 'high' ? '#2E7D32' :
    level === 'medium' ? '#F57C00' :
    '#D32F2F';

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: percent,
      duration: 900,
      useNativeDriver: false,
    }).start();
  }, [percent, widthAnim]);

  return (
    <View style={barStyles.container}>
      <View style={barStyles.labelRow}>
        <Text style={[barStyles.label, { color: theme.subtext }]}>Confidence</Text>
        <Text style={[barStyles.value, { color: barColor }]}>
          {percent}% • {level.charAt(0).toUpperCase() + level.slice(1)}
        </Text>
      </View>
      <View style={[barStyles.track, { backgroundColor: theme.border }]}>
        <Animated.View
          style={[
            barStyles.fill,
            {
              backgroundColor: barColor,
              width: widthAnim.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
              }),
            },
          ]}
        />
      </View>
    </View>
  );
}

const barStyles = StyleSheet.create({
  container: { marginTop: 12 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  value: { fontSize: 14, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function CropCheckScreen() {
  const [selectedCrop, setSelectedCrop] = useState<'tomato' | 'paddy'>('tomato');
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
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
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
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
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
      const response = await fetch(`${backendUrl}/predict/${selectedCrop}`, {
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
      ? `🌱 FarmEasy Scan: My ${prediction.crop} crop is healthy! (${Math.round(prediction.confidence * 100)}% confidence)`
      : `🔬 FarmEasy Scan: ${prediction.crop} — ${prediction.disease.replace(/_/g, ' ')} detected (${Math.round(prediction.confidence * 100)}% confidence).\n\n${getTreatmentGuidance(prediction.crop, prediction.disease)}`;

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
        <Text style={[styles.title, { color: theme.text }]}>Crop Scanner</Text>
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
            <Image source={{ uri: imageUri || undefined }} style={styles.resultImage} />

            {/* Diagnosis Card */}
            <View style={[styles.resultCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.resultSubtitle, { color: theme.subtext }]}>DIAGNOSIS</Text>

              <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: '#E8F5E9' }]}>
                  <Text style={[styles.badgeText, { color: '#2E7D32' }]}>
                    🌱 {prediction.crop.toUpperCase()}
                  </Text>
                </View>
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
                    {(prediction.disease.includes('healthy') || prediction.disease.includes('normal')) ? '✅ ' : '⚠️ '}
                    {prediction.disease.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                </View>
              </View>

              <ConfidenceBar
                confidence={prediction.confidence}
                level={prediction.confidence_level}
                theme={theme}
              />
            </View>

            {/* Treatment Guidance */}
            <View style={[styles.guidanceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardSectionTitle, { color: theme.text }]}>🌱 Practical Guidance</Text>
              <Text style={[styles.bodyText, { color: theme.subtext, marginTop: 8, lineHeight: 22 }]}>
                {getTreatmentGuidance(prediction.crop, prediction.disease)}
              </Text>
            </View>

            {/* Low Confidence Warning */}
            {prediction.confidence_level === 'low' && (
              <View style={[styles.warningCard, { borderColor: theme.error, backgroundColor: '#FFF8F8' }]}>
                <Text style={[styles.warningTitle, { color: theme.error }]}>⚠️ Uncertain Prediction</Text>
                <Text style={[styles.bodyText, { color: theme.text, marginTop: 4, lineHeight: 20 }]}>
                  {prediction.advice || "The model is not highly confident about this diagnosis. Retake the photo with better lighting or consult an agricultural advisor."}
                </Text>
                <TouchableOpacity
                  style={[styles.escalateButton, { backgroundColor: theme.error }]}
                  onPress={() =>
                    Alert.alert(
                      'Escalate to Expert',
                      'Connecting you to regional Krishi Vigyan Kendra advisors…'
                    )
                  }
                >
                  <Text style={styles.escalateButtonText}>📞 Contact KVK Advisor</Text>
                </TouchableOpacity>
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
                <Text style={[styles.secondaryButtonText, { color: theme.text }]}>🔄 Scan Again</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.iconButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={handleShare}
              >
                <IconSymbol name="paperplane.fill" size={20} color={theme.primary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: theme.primary }]}
                onPress={() => router.back()}
              >
                <Text style={styles.primaryButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : imageUri ? (
          /* ─── Preview ────────────────────────────────────────── */
          <View style={styles.previewContainer}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} />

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
                  {isAnalyzing ? 'Analyzing…' : '🔬 Analyze Crop'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ─── Capture ────────────────────────────────────────── */
          <View style={styles.selectionContainer}>
            <View style={styles.instructionsContainer}>
              <View style={styles.cropToggleRow}>
                <TouchableOpacity
                  style={[
                    styles.cropToggleButton,
                    { 
                      backgroundColor: selectedCrop === 'tomato' ? theme.primary : 'transparent',
                      borderColor: selectedCrop === 'tomato' ? theme.primary : theme.border,
                    }
                  ]}
                  onPress={() => setSelectedCrop('tomato')}
                >
                  <Text style={[styles.cropToggleText, { color: selectedCrop === 'tomato' ? '#FFF' : theme.text }]}>🍅 Tomato</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.cropToggleButton,
                    { 
                      backgroundColor: selectedCrop === 'paddy' ? theme.primary : 'transparent',
                      borderColor: selectedCrop === 'paddy' ? theme.primary : theme.border,
                    }
                  ]}
                  onPress={() => setSelectedCrop('paddy')}
                >
                  <Text style={[styles.cropToggleText, { color: selectedCrop === 'paddy' ? '#FFF' : theme.text }]}>🌾 Paddy</Text>
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colorScheme === 'dark' ? '#1E2C20' : '#E8F5E9' },
                ]}
              >
                <Text style={{ fontSize: 44 }}>🍃</Text>
              </View>
              <Text style={[styles.instructionsTitle, { color: theme.text }]}>
                Capture the affected area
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

const getTreatmentGuidance = (crop: string, disease: string): string => {
  const isHealthy = disease.toLowerCase().includes('healthy') || disease.toLowerCase().includes('normal');
  if (isHealthy) {
    return 'Your crop looks healthy! Keep up standard irrigation and fertilization. Monitor leaves weekly for any spots or pests.';
  }

  const guidanceMap: Record<string, string> = {
    'tomato_tomato_bacterial_spot':
      'Tomato Bacterial Spot:\n• Use copper-based bactericides.\n• Rotate crops and remove plant debris.\n• Avoid overhead watering.',
    'tomato_tomato_early_blight':
      'Tomato Early Blight:\n• Remove and destroy infected lower leaves immediately.\n• Avoid overhead watering.\n• Apply copper-based organic fungicides.',
    'tomato_tomato_late_blight':
      'Tomato Late Blight:\n• Destroy infected plants immediately to check spread.\n• Ensure proper spacing for air circulation.\n• Apply contact fungicides early in the morning.',
    'tomato_tomato_leaf_mold':
      'Tomato Leaf Mold:\n• Provide good ventilation and reduce humidity.\n• Remove infected leaves to slow down spread.\n• Apply appropriate fungicides.',
    'tomato_tomato_septoria_leaf_spot':
      'Tomato Septoria Leaf Spot:\n• Remove diseased leaves.\n• Do not work in the plants when they are wet.\n• Apply fungicidal sprays.',
    'tomato_tomato_spider_mites_two_spotted_spider_mite':
      'Two-Spotted Spider Mite:\n• Use insecticidal soap or horticultural oil.\n• Introduce predatory mites if possible.',
    'paddy_blast':
      'Paddy Blast:\n• Avoid excessive nitrogen application.\n• Maintain proper flooding of the field.\n• Apply tricyclazole or other appropriate fungicides.',
    'paddy_brown_spot':
      'Paddy Brown Spot:\n• Ensure proper potassium nutrition.\n• Treat seeds before planting.\n• Maintain good field hygiene.',
    'paddy_bacterial_leaf_blight':
      'Paddy Bacterial Leaf Blight:\n• Drain the field if severely flooded.\n• Avoid excess nitrogen fertilizers.\n• Use resistant varieties for next planting.',
    'paddy_bacterial_leaf_streak':
      'Paddy Bacterial Leaf Streak:\n• Use disease-free seeds.\n• Apply copper-based chemicals if needed.\n• Ensure proper field drainage.',
    'paddy_tungro':
      'Paddy Tungro Virus:\n• Control green leafhoppers using appropriate insecticides.\n• Remove and destroy infected plants.',
  };

  const key = `${crop.toLowerCase()}_${disease.toLowerCase()}`;
  return (
    guidanceMap[key] ||
    'Detected disease anomaly. Inspect the leaf closely, check the local agri-shop for generic treatments, or escalate this analysis record to a regional expert for specific advisory.'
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
  selectionContainer: { flex: 1, justifyContent: 'space-between', paddingBottom: 8 },
  instructionsContainer: { alignItems: 'center', marginTop: 12 },
  cropToggleRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  cropToggleButton: {
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cropToggleText: {
    fontSize: 16,
    fontWeight: '700',
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  instructionsTitle: { fontSize: 22, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
  instructionsBody: { fontSize: 15, textAlign: 'center', lineHeight: 22, paddingHorizontal: 16 },
  tipsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  tipChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  tipChipText: { fontSize: 12, fontWeight: '600' },
  actionButtonsContainer: { gap: 14, marginBottom: 12 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 58,
    borderRadius: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  actionButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 58,
    borderRadius: 16,
    borderWidth: 2,
    gap: 10,
  },
  outlineButtonText: { fontSize: 17, fontWeight: '700' },

  /* Preview */
  previewContainer: { flex: 1, justifyContent: 'center' },
  previewImage: { flex: 1, borderRadius: 20, marginBottom: 20 },
  previewActions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  secondaryButton: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '700' },
  iconButton: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    flex: 2,
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  /* Results */
  resultContainer: { flexGrow: 1, paddingBottom: 24, paddingTop: 4 },
  resultImage: { width: '100%', height: 200, borderRadius: 16, marginBottom: 16 },
  resultCard: { borderRadius: 16, padding: 18, borderWidth: 1, marginBottom: 14 },
  resultSubtitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 10 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  badge: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  bodyText: { fontSize: 15, lineHeight: 20 },
  guidanceCard: { borderRadius: 16, padding: 18, borderWidth: 1, marginBottom: 14 },
  cardSectionTitle: { fontSize: 16, fontWeight: '700' },
  warningCard: { borderRadius: 16, padding: 18, borderWidth: 2, borderStyle: 'dashed', marginBottom: 14 },
  warningTitle: { fontSize: 16, fontWeight: '700' },
  escalateButton: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  escalateButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
