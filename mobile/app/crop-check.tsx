import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Colors, Card, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { insertScan } from '@/lib/history';
import { fetchDiseaseInfo, type DiseaseInfo } from '@/lib/content';

/**
 * Crop Check — the complete farmer flow with NO authentication:
 *
 *   1. Capture      take / choose a leaf photo
 *   2. Review       confirm the photo, analyze (validation → prediction)
 *   3. Symptom      one question at a time, max 3 (deterministic rules)
 *   4. Results      evidence assessment + disease information + guidance
 *
 * Pipeline is enforced by the ML service: the classifier only runs after the
 * image passes validation. Missing/published DB content always degrades to an
 * explicit "information unavailable" state — nothing is ever invented.
 */

// Accept both variable names: EXPO_PUBLIC_ML_API_URL is the documented primary,
// EXPO_PUBLIC_ML_SERVICE_URL is accepted for compatibility with earlier .env setups.
const ML_API_URL =
  process.env.EXPO_PUBLIC_ML_API_URL ??
  process.env.EXPO_PUBLIC_ML_SERVICE_URL ??
  'http://localhost:8000';
const ANALYZE_TIMEOUT_MS = 90_000;
const API_TIMEOUT_MS = 15_000;

/**
 * Stable kebab-case slugs for every disease the app can report. Used by the
 * symptom discovery round (Round B): when the model's saturated top-3 do not
 * match the farmer's observed symptoms, we also check the remaining diseases
 * so a disease the image model scored 0.00 can still win on evidence.
 */
const ALL_DISEASE_SLUGS = [
  'bacterial-spot',
  'early-blight',
  'late-blight',
  'leaf-mold',
  'septoria-leaf-spot',
  'spider-mites',
  'target-spot',
  'yellow-leaf-curl-virus',
  'mosaic-virus',
  'healthy',
] as const;

// ─── API result types (mirrors the ML service schemas) ───────────────────────

interface PredictionAnalysis {
  crop: string;
  disease: string;
  disease_slug: string | null;
  confidence: number;
  confidence_level: 'high' | 'medium' | 'low';
  advice: string | null;
  top_candidates: { disease: string; disease_slug: string; score: number }[];
}

interface SymptomQuestion {
  id: string;
  disease_slug: string;
  question_text: string;
  observable_symptom: string;
  display_order: number;
}

interface EvidenceDetail {
  question_id: string;
  answer: string;
  evidence_type: 'supporting' | 'conflicting' | 'insufficient';
  evidence_effect: 'supports' | 'conflicts' | 'neutral';
  weight: number;
  explanation: string;
}

interface VerificationResult {
  verdict: 'CONFIRMED' | 'SUPPORTED' | 'INCONCLUSIVE' | 'CONFLICTING';
  dominant_slug: string | null;
  supporting_score: number;
  conflicting_score: number;
  total_weight: number;
  message: string;
  evidence_details: EvidenceDetail[];
  candidate_assessments: {
    slug: string;
    model_score: number | null;
    supporting_score: number;
    conflicting_score: number;
    total_weight: number;
    verdict: string;
  }[];
}

/**
 * Ranks candidate assessments for the results screen: verdict strength first,
 * then symptom evidence balance, then the image-model score (nulls last).
 */
const VERDICT_RANK: Record<string, number> = {
  CONFIRMED: 3,
  SUPPORTED: 2,
  CONFLICTING: 1,
  INCONCLUSIVE: 0,
};

type Answer = 'yes' | 'no' | 'not_sure';
type Step = 'capture' | 'review' | 'symptoms' | 'results';

const STEP_TITLE: Record<Step, string> = {
  capture: 'New Scan',
  review: 'Review Photo',
  symptoms: 'Symptom Check',
  results: 'Result',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function humanizeDisease(raw: string): string {
  return (raw || 'Unknown')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const VERDICT_STYLES: Record<
  string,
  { bgKey: 'successBg' | 'warningBg' | 'errorBg' | 'primaryLight'; textKey: 'success' | 'warning' | 'error' | 'primary'; icon: string }
> = {
  CONFIRMED: { bgKey: 'successBg', textKey: 'success', icon: '✓' },
  SUPPORTED: { bgKey: 'primaryLight', textKey: 'primary', icon: '✓' },
  INCONCLUSIVE: { bgKey: 'warningBg', textKey: 'warning', icon: '?' },
  CONFLICTING: { bgKey: 'errorBg', textKey: 'error', icon: '!' },
};

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function CropCheckScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  // Flow state
  const [step, setStep] = useState<Step>('capture');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PredictionAnalysis | null>(null);
  const [diseaseInfo, setDiseaseInfo] = useState<DiseaseInfo | null>(null);
  const [questions, setQuestions] = useState<SymptomQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verificationNote, setVerificationNote] = useState<string | null>(null);

  // Busy flags
  const [analyzing, setAnalyzing] = useState(false);
  const [verifyStage, setVerifyStage] = useState<'questions' | 'verifying' | null>(null);
  // Evidence round: 1 = questions for the model's top-3 candidates (2 each).
  // 2 = discovery round for the remaining diseases (fires only when no
  // candidate reached CONFIRMED/SUPPORTED).
  const [evidenceRound, setEvidenceRound] = useState<1 | 2>(1);

  // Once-only history save per scan
  const savedRef = useRef<string | null>(null);

  const resetForNewScan = useCallback(() => {
    setStep('capture');
    setImageUri(null);
    setAnalysis(null);
    setDiseaseInfo(null);
    setQuestions([]);
    setAnswers({});
    setQuestionIndex(0);
    setVerification(null);
    setVerificationNote(null);
    setAnalyzing(false);
    setVerifyStage(null);
    setEvidenceRound(1);
    savedRef.current = null;
  }, []);

  const closeAndGoHome = useCallback(() => {
    resetForNewScan();
    router.back();
  }, [resetForNewScan, router]);

  // ── Image selection ────────────────────────────────────────────────────

  const pickPhoto = useCallback(
    async (fromCamera: boolean) => {
      try {
        const options: ImagePicker.ImagePickerOptions = {
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.8,
        };
        const result = fromCamera
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

        if (result.canceled || !result.assets?.length) return;
        const uri = result.assets[0].uri;
        setImageUri(uri);
        savedRef.current = null; // re-scan of the same photo still saves a new history row
        setAnalysis(null);
        setVerification(null);
        setVerificationNote(null);
        setQuestions([]);
        setAnswers({});
        setQuestionIndex(0);
        setEvidenceRound(1);
        setStep('review');
      } catch {
        Alert.alert('Camera error', 'The photo could not be taken or loaded. Please try again.');
      }
    },
    []
  );

  // ── Analysis (validation + prediction, then content/questions) ─────────

  const runAnalysis = useCallback(async () => {
    if (!imageUri) return;
    setAnalyzing(true);
    try {
      // SDK 58 (react-native 0.88) no longer accepts the { uri, name, type }
      // object shape in FormData — building this upload with RN FormData throws
      // "Unsupported FormDataPart implementation" before any bytes leave the
      // phone. Use expo-file-system's native multipart upload instead: same
      // "file" field the backend expects, no RN FormData involved.
      // (uploadAsync has no client-side timeout; the service bounds requests.)
      const upload = await FileSystem.uploadAsync(
        `${ML_API_URL}/predict/tomato`,
        imageUri,
        {
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
          fieldName: 'file',
          mimeType: 'image/jpeg',
        }
      );

      if (upload.status === 400) {
        let detail = 'The photo could not be validated. Please retake it.';
        try {
          const err = JSON.parse(upload.body);
          if (err?.detail) detail = err.detail;
        } catch {
          // keep default
        }
        Alert.alert('Photo not suitable', detail);
        return;
      }
      if (upload.status === 503) {
        Alert.alert(
          'Service busy',
          'The diagnosis service is starting up or its model is unavailable. Please try again in a moment.'
        );
        return;
      }
      if (upload.status < 200 || upload.status >= 300) {
        Alert.alert('Analysis failed', 'Something went wrong while analyzing the photo. Please try again.');
        return;
      }

      const data = JSON.parse(upload.body) as PredictionAnalysis;
      setAnalysis(data);
      setStep('symptoms');
      setVerifyStage('questions');

      // Content + questions fetched after the prediction succeeds.
      const infoPromise = data.disease_slug
        ? fetchDiseaseInfo(data.disease_slug)
        : Promise.resolve(null);

      let selected: SymptomQuestion[] = [];
      try {
        const candidates = (data.top_candidates?.length
          ? data.top_candidates.map((c) => ({ slug: c.disease_slug, score: c.score }))
          : [{ slug: data.disease_slug, score: data.confidence }]
        ).filter((c) => c.slug);

        if (candidates.length > 0) {
          const qRes = await fetchWithTimeout(
            `${ML_API_URL}/symptoms/questions`,
            {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              // Round A: 2 questions per top-3 candidate = up to 6 (the
              // engine selects them deterministically, round-robin).
              body: JSON.stringify({ candidates, max_questions: 6 }),
            },
            API_TIMEOUT_MS
          );
          if (qRes.ok) {
            const qData = await qRes.json();
            selected = (qData?.questions ?? []) as SymptomQuestion[];
          }
        }
      } catch {
        // Symptom questions are optional; fall through to results.
      }

      setQuestions(selected);
      if (selected.length === 0) {
        setVerificationNote('No symptom checks are available for this result yet — the assessment is based on the image analysis only.');
      }
      const info = await infoPromise;
      setDiseaseInfo(info);
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      const reason = err instanceof Error ? err.message : String(err);
      Alert.alert(
        'Connection problem',
        aborted
          ? `The analysis took too long (service: ${ML_API_URL}). Make sure the FarmEasy service is running, then try again.`
          : `Could not reach the diagnosis service at ${ML_API_URL}.\n\nNetwork reason: ${reason}`
      );
    } finally {
      setAnalyzing(false);
      setVerifyStage(null);
    }
  }, [imageUri]);

  // ── Symptom verification ───────────────────────────────────────────────

  const goToResults = useCallback((verdictData: VerificationResult | null, note: string | null) => {
    setVerification(verdictData);
    setVerificationNote(note);
    setStep('results');
  }, []);

  const runVerification = useCallback(async () => {
    if (!analysis) return;
    setVerifyStage('verifying');
    try {
      const rawCandidates: { slug: string | null; score: number }[] =
        analysis.top_candidates?.length
          ? analysis.top_candidates.map((c) => ({ slug: c.disease_slug, score: c.score }))
          : [{ slug: analysis.disease_slug, score: analysis.confidence }];
      const topCandidates: { slug: string; score: number | null }[] = rawCandidates.filter(
        (c): c is { slug: string; score: number } => c.slug != null && c.slug !== ''
      );

      // Round 1 verifies only the model's top-3. In the FINAL round the
      // candidate set grows to every known disease so symptom answers can
      // promote a disease the (saturated) image model scored 0.00 — its
      // top-3 could otherwise never include the true disease.
      const candidateSet: { slug: string; score: number | null }[] =
        evidenceRound === 1
          ? topCandidates
          : [
              ...topCandidates,
              ...ALL_DISEASE_SLUGS
                .filter((s) => !topCandidates.some((c) => c.slug === s))
                .map((s) => ({ slug: s, score: null })),
            ];

      // ALL questions asked so far (Round A + discovery) carry over.
      const allAnswers = questions.map((q) => ({
        question_id: q.id,
        answer: answers[q.id] ?? 'not_sure' as Answer,
      }));

      const res = await fetchWithTimeout(
        `${ML_API_URL}/symptoms/verify`,
        {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidates: candidateSet,
            answers: allAnswers,
          }),
        },
        API_TIMEOUT_MS
      );
      if (!res.ok) {
        goToResults(null, 'The symptom check could not be completed — this assessment is based on the image analysis only.');
        return;
      }
      const data = (await res.json()) as VerificationResult;

      const dominantAssessment = (data.candidate_assessments ?? []).find(
        (a) => a.slug === data.dominant_slug
      );
      // CONFIRMED (>=70% support) is strong enough to stop at Round A.
      // Anything weaker (SUPPORTED / INCONCLUSIVE / CONFLICTING) justifies
      // discovering what the model's saturated top-3 could not propose.
      const dominantConfirmed = dominantAssessment?.verdict === 'CONFIRMED';

      if (evidenceRound === 1 && !dominantConfirmed) {
        // ── Round B: deterministic discovery of the remaining diseases ──
        const remaining = ALL_DISEASE_SLUGS
          .filter((s) => !topCandidates.some((c) => c.slug === s))
          .map((s) => ({ slug: s, score: null }));
        const askedIds = questions.map((q) => q.id);
        try {
          const qRes = await fetchWithTimeout(
            `${ML_API_URL}/symptoms/questions`,
            {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({
                candidates: remaining,
                max_questions: 7,
                exclude_question_ids: askedIds,
              }),
            },
            API_TIMEOUT_MS
          );
          if (qRes.ok) {
            const qData = await qRes.json();
            const more = (qData?.questions ?? []) as SymptomQuestion[];
            if (more.length > 0) {
              const firstNewIndex = questions.length;
              setQuestions((prev) => [...prev, ...more]);
              setQuestionIndex(firstNewIndex);
              setEvidenceRound(2);
              return;
            }
          }
        } catch {
          // Discovery is best-effort: fall through to results with the
          // Round-1 evidence and honest messaging.
        }
      }

      goToResults(data, null);
    } catch {
      goToResults(null, 'The symptom check service could not be reached — this assessment is based on the image analysis only.');
    } finally {
      setVerifyStage(null);
    }
  }, [analysis, evidenceRound, answers, questions, goToResults]);

  const skipSymptoms = useCallback(() => {
    goToResults(null, 'Symptom check skipped — this assessment is based on the image analysis only.');
  }, [goToResults]);

  // ── History save (once per scan, on entering results) ──────────────────

  useEffect(() => {
    if (step !== 'results' || !analysis || !imageUri) return;
    if (savedRef.current === imageUri) return;
    savedRef.current = imageUri;
    insertScan({
      crop: analysis.crop || 'tomato',
      disease: diseaseInfo?.display_name ?? humanizeDisease(analysis.disease),
      disease_slug: analysis.disease_slug ?? '',
      confidence: analysis.confidence,
      confidence_level: analysis.confidence_level,
      advice: analysis.advice,
      verdict: verification?.verdict ?? null,
      verdict_message: verification?.message ?? verificationNote,
      imageUri,
    });
  }, [step, analysis, imageUri, diseaseInfo, verification, verificationNote]);

  // ── Derived UI data ────────────────────────────────────────────────────

  const suspectedName = useMemo(
    () => diseaseInfo?.display_name ?? (analysis ? humanizeDisease(analysis.disease) : ''),
    [diseaseInfo, analysis]
  );
  const confidencePct = analysis ? Math.round(analysis.confidence * 100) : 0;
  const lowConfidence = analysis?.confidence_level === 'low';

  const currentQuestion = questions[questionIndex] ?? null;
  const isLastQuestion = questions.length > 0 && questionIndex === questions.length - 1;
  const currentAnswered = currentQuestion ? answers[currentQuestion.id] != null : false;

  // ── Header ─────────────────────────────────────────────────────────────

  const headerBack: (() => void) | null =
    step === 'capture'
      ? null
      : step === 'results'
        ? () => setStep('symptoms')
        : step === 'symptoms'
          ? () => setStep('review')
          : () => setStep('capture');

  // ═══════════════════════════════ RENDER ════════════════════════════════

  return (
    <View style={[styles.screen, { backgroundColor: theme.background, paddingTop: 0 }]}>
      {/* ── Header ─────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm, backgroundColor: theme.background }]}>
        <TouchableOpacity
          disabled={!headerBack || analyzing}
          onPress={headerBack ?? undefined}
          style={[styles.headerButton, { opacity: headerBack && !analyzing ? 1 : 0.25 }]}
          accessibilityLabel="Go back"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <IconSymbol name="arrow.left" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{STEP_TITLE[step]}</Text>
        <TouchableOpacity
          onPress={closeAndGoHome}
          style={styles.headerButton}
          accessibilityLabel="Close scanner"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <IconSymbol name="xmark" size={20} color={theme.subtext} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.xl + Spacing.md }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ══ STEP 1 · CAPTURE ══ */}
        {step === 'capture' && (
          <>
            <View style={[styles.instructionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.instructionIcon, { backgroundColor: theme.primaryLight }]}>
                <Text style={{ fontSize: 26 }}>🌿</Text>
              </View>
              <Text style={[styles.instructionTitle, { color: theme.text }]}>Scan a tomato leaf</Text>
              <Text style={[styles.instructionBody, { color: theme.subtext }]}>
                Take a clear, well-lit and sharply focused close-up of the affected leaf. Fill the frame
                with the leaf — one plant only per photo.
              </Text>
            </View>

            <View style={styles.captureChecklist}>
              {[
                'Good natural light on the leaf (no shadow)',
                'Focus closely on spots / discolored patches',
                'Hold steady — no blur',
                'One leaf per photo',
              ].map((line, i) => (
                <View key={i} style={styles.checkRow}>
                  <View style={[styles.checkDot, { backgroundColor: theme.primaryLight }]}>
                    <Text style={[styles.checkNum, { color: theme.primary }]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.checkText, { color: theme.text }]}>{line}</Text>
                </View>
              ))}
            </View>

            <View style={styles.captureButtons}>
              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: theme.primary }]}
                onPress={() => pickPhoto(true)}
                activeOpacity={0.85}
              >
                <IconSymbol name="camera.fill" size={20} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Take Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={() => pickPhoto(false)}
                activeOpacity={0.85}
              >
                <IconSymbol name="photo.on.rectangle" size={20} color={theme.primary} />
                <Text style={[styles.secondaryButtonText, { color: theme.primary }]}>Choose from Library</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.captureNote, { color: theme.subtext }]}>
              App-free to use — no account needed. Your scan history stays on this device.
            </Text>
          </>
        )}

        {/* ══ STEP 2 · REVIEW ══ */}
        {step === 'review' && imageUri && (
          <>
            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
            <Text style={[styles.reviewHint, { color: theme.subtext }]}>
              Make sure the affected leaf is clearly visible and in focus.
            </Text>

            {analyzing ? (
              <View style={[styles.analyzingCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <ActivityIndicator size="large" color={theme.primary} />
                <Text style={[styles.analyzingTitle, { color: theme.text }]}>Analyzing your leaf…</Text>
                <Text style={[styles.analyzingBody, { color: theme.subtext }]}>
                  Checking image quality · Identifying the disease. This can take up to a minute.
                </Text>
              </View>
            ) : (
              <View style={styles.captureButtons}>
                <TouchableOpacity
                  style={[styles.primaryButton, { backgroundColor: theme.primary }]}
                  onPress={runAnalysis}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryButtonText}>Analyze Leaf</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                  onPress={() => setStep('capture')}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.secondaryButtonText, { color: theme.primary }]}>Retake Photo</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {/* ══ STEP 3 · SYMPTOM CHECK (one at a time: 2 per top-3 candidate, then optional discovery round) ══ */}
        {step === 'symptoms' && analysis && (
          <>
            {/* Suspected disease banner */}
            <View style={[styles.suspectedCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.suspectedLabel, { color: theme.subtext }]}>Suspected disease</Text>
              <Text style={[styles.suspectedName, { color: theme.text }]}>{suspectedName}</Text>
              <Text style={[styles.suspectedConfidence, { color: theme.subtext }]}>
                {confidencePct}% model confidence · not a confirmed diagnosis
              </Text>
            </View>

            {lowConfidence && (
              <View style={[styles.warnCard, { backgroundColor: theme.warningBg }]}>
                <IconSymbol name="exclamationmark.triangle.fill" size={16} color={theme.warning} />
                <Text style={[styles.warnText, { color: theme.warning }]}>
                  Low confidence. Retaking a clearer photo is recommended, or continue carefully.
                </Text>
              </View>
            )}

            {verifyStage === 'questions' ? (
              <View style={[styles.inlineLoader, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={[styles.stateText, { color: theme.subtext }]}>Preparing symptom checks…</Text>
              </View>
            ) : questions.length > 0 && currentQuestion ? (
              <>
                {/* progress + one question */}
                <View style={styles.progressRow}>
                  <Text style={[styles.progressText, { color: theme.subtext }]}>
                    Question {questionIndex + 1} of {questions.length}
                  </Text>
                  <View style={styles.dots}>
                    {questions.map((q, i) => (
                      <View
                        key={q.id}
                        style={[
                          styles.dot,
                          { backgroundColor: i === questionIndex ? theme.primary : theme.primaryLight },
                          i < questionIndex && { opacity: 0.4 },
                        ]}
                      />
                    ))}
                  </View>
                </View>

                <View style={[styles.questionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Text style={[styles.questionText, { color: theme.text }]}>
                    {currentQuestion.question_text}
                  </Text>
                  <View style={[styles.lookForChip, { backgroundColor: theme.primaryLight }]}>
                    <Text style={[styles.lookForText, { color: theme.primary }]}>
                      Look for: {currentQuestion.observable_symptom}
                    </Text>
                  </View>

                  <View style={styles.answerRow}>
                    {(
                      [
                        { key: 'no' as Answer, label: 'No' },
                        { key: 'not_sure' as Answer, label: 'Not sure' },
                        { key: 'yes' as Answer, label: 'Yes' },
                      ] as const
                    ).map((opt) => {
                      const selected = answers[currentQuestion.id] === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          onPress={() => setAnswers((a) => ({ ...a, [currentQuestion.id]: opt.key }))}
                          style={[
                            styles.answerButton,
                            {
                              borderColor: selected ? theme.primary : theme.border,
                              backgroundColor: selected ? theme.primary : theme.card,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.answerButtonText,
                              { color: selected ? '#FFFFFF' : theme.text },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.questionNav}>
                  <TouchableOpacity
                    disabled={questionIndex === 0}
                    onPress={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                    style={[styles.navTextButton, questionIndex === 0 && { opacity: 0.3 }]}
                  >
                    <Text style={[styles.navText, { color: theme.primary }]}>‹ Back</Text>
                  </TouchableOpacity>

                  {isLastQuestion ? (
                    <TouchableOpacity
                      style={[
                        styles.primaryButton,
                        styles.seeAssessmentButton,
                        { backgroundColor: theme.primary, opacity: currentAnswered ? 1 : 0.45 },
                      ]}
                      disabled={!currentAnswered || verifyStage === 'verifying'}
                      onPress={runVerification}
                    >
                      {verifyStage === 'verifying' ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryButtonText}>See Assessment →</Text>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.primaryButton,
                        styles.seeAssessmentButton,
                        { backgroundColor: theme.primary, opacity: currentAnswered ? 1 : 0.45 },
                      ]}
                      disabled={!currentAnswered}
                      onPress={() => setQuestionIndex((i) => Math.min(questions.length - 1, i + 1))}
                    >
                      <Text style={styles.primaryButtonText}>Next Question →</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity onPress={skipSymptoms} style={styles.skipButton}>
                  <Text style={[styles.skipText, { color: theme.subtext }]}>Skip symptom check →</Text>
                </TouchableOpacity>
              </>
            ) : (
              /* No questions available for this result */
              <View style={[styles.inlineLoader, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ fontSize: 24, marginBottom: Spacing.sm }}>🧪</Text>
                <Text style={[styles.stateTitle, { color: theme.text }]}>No symptom checks available</Text>
                <Text style={[styles.stateText, { color: theme.subtext }]}>
                  {verificationNote ?? 'Proceed to the assessment based on the image analysis.'}
                </Text>
                <TouchableOpacity
                  style={[styles.primaryButton, { backgroundColor: theme.primary, alignSelf: 'center', marginTop: Spacing.sm }]}
                  onPress={() => goToResults(null, verificationNote)}
                >
                  <Text style={styles.primaryButtonText}>See Result →</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {/* ══ STEP 4 · RESULTS ══ */}
        {step === 'results' && analysis && (
          <>
            {/* Verdict banner */}
            {verification ? (
              (() => {
                const vs = VERDICT_STYLES[verification.verdict];
                return (
                  <View style={[styles.verdictCard, { backgroundColor: theme[vs.bgKey] }]}>
                    <View style={styles.verdictHeaderRow}>
                      <Text style={[styles.verdictIcon, { color: theme[vs.textKey] }]}>{vs.icon}</Text>
                      <Text style={[styles.verdictTitle, { color: theme[vs.textKey] }]}>
                        {verification.verdict.charAt(0) + verification.verdict.slice(1).toLowerCase()}
                      </Text>
                    </View>
                    <Text style={[styles.verdictMessage, { color: theme.text }]}>{verification.message}</Text>
                  </View>
                );
              })()
            ) : (
              <View style={[styles.verdictCard, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.verdictMessage, { color: theme.text }]}>
                  {verificationNote ?? 'Assessment based on the image analysis.'}
                </Text>
              </View>
            )}

            {/* Prediction summary */}
            <View style={[styles.resultSummaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.subtext }]}>Suspected</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={2}>
                  {suspectedName}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.subtext }]}>Model confidence</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]}>{confidencePct}%</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.subtext }]}>Answers used</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]}>
                  {Object.keys(answers).length} · {Math.round(verification?.supporting_score ?? 0)} support ·{' '}
                  {Math.round(verification?.conflicting_score ?? 0)} conflict
                </Text>
              </View>
            </View>

            {/* Evidence-ranked candidates: the disease(s) the farmer's own
                symptom answers point to, shown with confidence — including
                the image model's pick when evidence ranked it second. */}
            {verification && verification.candidate_assessments?.length > 0 && (
              <View style={[styles.resultSummaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.summaryLabel, { color: theme.subtext, marginBottom: Spacing.xs }]}>
                  Verify evidence ranking
                </Text>
                {(() => {
                  const ranked = [...verification.candidate_assessments]
                    .sort((a, b) => {
                      const d = (VERDICT_RANK[b.verdict] ?? 0) - (VERDICT_RANK[a.verdict] ?? 0);
                      if (d !== 0) return d;
                      const eb = (b.supporting_score - b.conflicting_score);
                      const ea = (a.supporting_score - a.conflicting_score);
                      if (eb !== ea) return eb - ea;
                      return (b.model_score ?? 0) - (a.model_score ?? 0);
                    })
                    .slice(0, 2);
                  return ranked.map((a, i) => {
                    const ratio = a.total_weight > 0 ? a.supporting_score / a.total_weight : 0;
                    const pct = a.total_weight > 0 ? Math.round(ratio * 100) : null;
                    return (
                      <View key={a.slug} style={[styles.summaryRow, i > 0 && { marginTop: Spacing.xs }]}>
                        <Text style={[styles.summaryLabel, { color: theme.subtext }]}>
                          {i === 0 ? 'Best evidence' : 'Also possible'}
                        </Text>
                        <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={2}>
                          {humanizeDisease(a.slug)}
                          {pct != null ? ` · ${pct}% symptom match` : ' · not enough answer data'}
                          {a.model_score != null ? ` (image ${(Math.round(a.model_score * 100))}%)` : ''}
                          {'\n'}
                          <Text style={{ color: theme.subtext, fontSize: 12 }}>
                            {a.verdict.charAt(0) + a.verdict.slice(1).toLowerCase()}
                          </Text>
                        </Text>
                      </View>
                    );
                  });
                })()}
              </View>
            )}

            {/* Uncertainty guidance (spec: actionable uncertainty messaging) */}
            {analysis.advice && (
              <View style={[styles.warnCard, { backgroundColor: theme.warningBg }]}>
                <IconSymbol name="exclamationmark.triangle.fill" size={16} color={theme.warning} />
                <Text style={[styles.warnText, { color: theme.warning }]}>{analysis.advice}</Text>
              </View>
            )}
            {lowConfidence && (
              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: theme.border, backgroundColor: theme.card }]}
                onPress={() => {
                  resetForNewScan();
                }}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.primary }]}>Retake a clearer photo</Text>
              </TouchableOpacity>
            )}

            {/* Disease information (Supabase content DB → bundled reviewed pack) */}
            {diseaseInfo ? (
              <View style={styles.infoSectionList}>
                {diseaseInfo.is_fallback && (
                  <Text style={[styles.offlineNote, { color: theme.subtext }]}>
                    Showing the bundled reference pack (content server unreachable right now).
                  </Text>
                )}
                <InfoCard
                  theme={theme}
                  icon="🔬"
                  title="Description"
                  body={diseaseInfo.description}
                />
                <InfoCard
                  theme={theme}
                  icon="🍂"
                  title="Symptoms"
                  body={diseaseInfo.symptoms}
                />
                <InfoCard
                  theme={theme}
                  icon="⚙️"
                  title="Causes"
                  body={diseaseInfo.causes}
                />
                <InfoCard
                  theme={theme}
                  icon="🛡️"
                  title="Prevention"
                  body={diseaseInfo.prevention}
                />
                <InfoCard
                  theme={theme}
                  icon="💊"
                  title="Management"
                  body={diseaseInfo.management}
                />
                {diseaseInfo.expert_consultation && (
                  <InfoCard
                    theme={theme}
                    icon="👨‍🌾"
                    title="When to consult an expert"
                    body={diseaseInfo.expert_consultation}
                  />
                )}

                {/* Evidence details (deterministic, every answered question shown) */}
                {verification && verification.evidence_details.length > 0 && (
                  <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Text style={[styles.infoTitle, { color: theme.text }]}>🧾 How your answers were weighed</Text>
                    {verification.evidence_details.map((d) => (
                      <View key={d.question_id} style={styles.evidenceRow}>
                        <Text style={[styles.evidenceEffect, { color: theme[d.evidence_effect === 'conflicts' ? 'error' : d.evidence_effect === 'supports' ? 'success' : 'subtext'] }]}>
                          {d.evidence_effect === 'supports' ? '✓' : d.evidence_effect === 'conflicts' ? '✕' : '–'}
                        </Text>
                        <Text style={[styles.evidenceText, { color: theme.text }]}>
                          {answers[d.question_id] === 'yes'
                            ? 'You answered "Yes"'
                            : answers[d.question_id] === 'no'
                              ? 'You answered "No"'
                              : 'You were not sure'}{' '}
                          · {d.explanation}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Sources */}
                {diseaseInfo.source_urls && diseaseInfo.source_urls.length > 0 && (
                  <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Text style={[styles.infoTitle, { color: theme.text }]}>🔗 Sources</Text>
                    {diseaseInfo.source_urls.map((url) => (
                      <TouchableOpacity
                        key={url}
                        style={styles.sourceRow}
                        onPress={() => Linking.openURL(url).catch(() => {})}
                      >
                        <Text style={[styles.sourceLink, { color: theme.primary }]} numberOfLines={1}>
                          {url.replace(/^https?:\/\//, '')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.infoTitle, { color: theme.text }]}>📋 Detailed information</Text>
                <Text style={[styles.stateText, { color: theme.subtext }]}>
                  Detailed information for this disease is temporarily unavailable. Check your
                  content database or try again later — no details are invented.
                </Text>
              </View>
            )}

            {/* Saved note + actions */}
            <View style={styles.savedRow}>
              <IconSymbol name="checkmark.circle.fill" size={16} color={theme.success} />
              <Text style={[styles.savedText, { color: theme.subtext }]}>Saved to your device history</Text>
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: theme.primary }]}
              onPress={resetForNewScan}
              activeOpacity={0.85}
            >
              <IconSymbol name="camera.fill" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Scan Another Leaf</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// Reusable info section
function InfoCard({
  theme,
  icon,
  title,
  body,
}: {
  theme: typeof Colors.light;
  icon: string;
  title: string;
  body: string;
}) {
  if (!body) return null;
  return (
    <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.infoTitle, { color: theme.text }]}>
        {icon} {title}
      </Text>
      <Text style={[styles.infoBody, { color: theme.text }]}>{body}</Text>
    </View>
  );
}

// ─── Styles (8-pt grid · flat · consistent) ─────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  headerButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  headerTitle: { fontSize: 17, fontWeight: '700' },

  content: { paddingHorizontal: Spacing.md },

  // Capture
  instructionCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  instructionIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  instructionTitle: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.xs, textAlign: 'center' },
  instructionBody: { fontSize: 14, lineHeight: 21, textAlign: 'center' },

  captureChecklist: { gap: Spacing.sm + 4, marginBottom: Spacing.lg },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm + 4 },
  checkDot: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkNum: { fontSize: 13, fontWeight: '700' },
  checkText: { flex: 1, fontSize: 14, lineHeight: 20 },

  captureButtons: { gap: Spacing.sm },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: Card.radius,
    gap: Spacing.sm,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: Card.radius,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '600' },
  captureNote: { fontSize: 12, textAlign: 'center', marginTop: Spacing.md, lineHeight: 18 },

  // Review
  previewImage: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: Card.radius,
    marginBottom: Spacing.md,
    backgroundColor: '#00000010',
  },
  reviewHint: { fontSize: 13, marginBottom: Spacing.md, textAlign: 'center' },

  analyzingCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  analyzingTitle: { fontSize: 16, fontWeight: '700', marginTop: Spacing.xs },
  analyzingBody: { fontSize: 13, lineHeight: 19, textAlign: 'center' },

  // Symptoms
  suspectedCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    marginBottom: Spacing.sm,
  },
  suspectedLabel: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  suspectedName: { fontSize: 22, fontWeight: '800' },
  suspectedConfidence: { fontSize: 13, marginTop: Spacing.xs },

  warnCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Card.radius,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  warnText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600' },

  inlineLoader: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stateTitle: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateText: { fontSize: 13, lineHeight: 19, textAlign: 'center' },

  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  progressText: { fontSize: 13, fontWeight: '600' },
  dots: { flexDirection: 'row', gap: Spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },

  questionCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    marginBottom: Spacing.md,
  },
  questionText: { fontSize: 18, fontWeight: '700', lineHeight: 26, marginBottom: Spacing.sm },
  lookForChip: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.md,
  },
  lookForText: { fontSize: 12, fontWeight: '600' },

  answerRow: { gap: Spacing.sm },
  answerButton: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: Card.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerButtonText: { fontSize: 15, fontWeight: '600' },

  questionNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  navTextButton: { paddingVertical: Spacing.sm, paddingHorizontal: 4 },
  navText: { fontSize: 15, fontWeight: '700' },
  seeAssessmentButton: {
    flexGrow: 1,
    marginLeft: Spacing.sm,
  },

  skipButton: { alignSelf: 'center', padding: Spacing.sm },
  skipText: { fontSize: 13 },

  // Results
  verdictCard: {
    borderRadius: Card.radius,
    padding: Card.padding,
    marginBottom: Spacing.sm,
  },
  verdictHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.xs },
  verdictIcon: { fontSize: 20, fontWeight: '800' },
  verdictTitle: { fontSize: 17, fontWeight: '800' },
  verdictMessage: { fontSize: 14, lineHeight: 21 },

  resultSummaryCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
    marginBottom: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: Spacing.xs,
  },
  summaryLabel: { fontSize: 13 },
  summaryValue: { fontSize: 14, fontWeight: '700', flex: 1, textAlign: 'right', marginLeft: Spacing.md },

  infoSectionList: { gap: Spacing.sm, marginBottom: Spacing.md },
  infoCard: {
    borderRadius: Card.radius,
    borderWidth: Card.borderWidth,
    padding: Card.padding,
  },
  infoTitle: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  infoBody: { fontSize: 14, lineHeight: 21 },

  offlineNote: { fontSize: 12, lineHeight: 17 },
  evidenceRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    alignItems: 'flex-start',
  },
  evidenceEffect: { fontSize: 14, fontWeight: '800', width: 16, textAlign: 'center' },
  evidenceText: { flex: 1, fontSize: 13, lineHeight: 19 },

  sourceRow: { paddingVertical: 2 },
  sourceLink: { fontSize: 13, textDecorationLine: 'underline' },

  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    marginVertical: Spacing.md,
  },
  savedText: { fontSize: 12, fontWeight: '600' },
});
