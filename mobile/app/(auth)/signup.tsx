import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/auth-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { UserRole } from '@/types/user-role';

export default function SignupScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('farmer');

  const { signUp } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  const handleSignup = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please fill in both email and password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password should be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await signUp(email, password, fullName, selectedRole);
    setIsSubmitting(false);

    if (error) {
      setErrorMessage(error.message || 'Failed to create account. Please try again.');
    } else {
      setSuccessMessage('Account created! You can now sign in.');
      setTimeout(() => {
        router.replace('/(auth)/login' as any);
      }, 1500);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.header}>
          <View style={[styles.logoCircle, { backgroundColor: theme.primaryLight }]}>
            <Text style={styles.logoEmoji}>🌱</Text>
          </View>
          <Text style={[styles.brandTitle, { color: theme.primary }]}>FarmEasy</Text>
          <Text style={[styles.brandTagline, { color: theme.subtext }]}>
            Join Karnataka's smart farming community
          </Text>
        </View>

        {/* Signup Card */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Create Account</Text>
          <Text style={[styles.cardSubtitle, { color: theme.subtext }]}>Start scanning your crops today</Text>

          {errorMessage ? (
            <View style={[styles.errorBanner, { backgroundColor: '#FFEBEE', borderColor: theme.error }]}>
              <Text style={[styles.errorText, { color: theme.error }]}>⚠ {errorMessage}</Text>
            </View>
          ) : null}

          {successMessage ? (
            <View style={[styles.successBanner, { backgroundColor: '#E8F5E9', borderColor: theme.primary }]}>
              <Text style={[styles.successText, { color: theme.primary }]}>✅ {successMessage}</Text>
            </View>
          ) : null}

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>Name (Optional)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: theme.border,
                  backgroundColor: colorScheme === 'dark' ? theme.cardElevated : '#F5F8F5',
                  color: theme.text,
                },
              ]}
              placeholder="e.g. Ramesh Gowda"
              placeholderTextColor={theme.subtext}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              editable={!isSubmitting}
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>Email Address</Text>
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: theme.border,
                  backgroundColor: colorScheme === 'dark' ? theme.cardElevated : '#F5F8F5',
                  color: theme.text,
                },
              ]}
              placeholder="farmer@example.com"
              placeholderTextColor={theme.subtext}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              editable={!isSubmitting}
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>Password (min 6 chars)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: theme.border,
                  backgroundColor: colorScheme === 'dark' ? theme.cardElevated : '#F5F8F5',
                  color: theme.text,
                },
              ]}
              placeholder="••••••••"
              placeholderTextColor={theme.subtext}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!isSubmitting}
              returnKeyType="go"
              onSubmitEditing={handleSignup}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>I am signing up as a...</Text>
            <View style={[styles.roleSelector, { backgroundColor: colorScheme === 'dark' ? theme.cardElevated : '#F5F8F5', borderColor: theme.border }]}>
              <TouchableOpacity
                style={[
                  styles.roleOption,
                  selectedRole === 'farmer' && [styles.roleOptionSelected, { backgroundColor: theme.primary }],
                ]}
                onPress={() => setSelectedRole('farmer')}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.roleOptionText, 
                  { color: selectedRole === 'farmer' ? '#FFF' : theme.subtext }
                ]}>🚜 Farmer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.roleOption,
                  selectedRole === 'shopkeeper' && [styles.roleOptionSelected, { backgroundColor: theme.primary }],
                ]}
                onPress={() => setSelectedRole('shopkeeper')}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.roleOptionText, 
                  { color: selectedRole === 'shopkeeper' ? '#FFF' : theme.subtext }
                ]}>🏪 Shopkeeper</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: isSubmitting ? 0.7 : 1 }]}
            onPress={handleSignup}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>Create Account</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footerRow}>
          <Text style={[styles.footerText, { color: theme.subtext }]}>
            Already have an account?{' '}
          </Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/login')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={[styles.footerLink, { color: theme.primary }]}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  header: { alignItems: 'center', marginBottom: 32 },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoEmoji: { fontSize: 42 },
  brandTitle: { fontSize: 36, fontWeight: '800', letterSpacing: 0.3 },
  brandTagline: { fontSize: 15, marginTop: 6, fontWeight: '500', textAlign: 'center' },
  card: {
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTitle: { fontSize: 24, fontWeight: '800', marginBottom: 2 },
  cardSubtitle: { fontSize: 15, marginBottom: 22 },
  errorBanner: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 18 },
  errorText: { fontSize: 14, fontWeight: '600', lineHeight: 18 },
  successBanner: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 18 },
  successText: { fontSize: 14, fontWeight: '600', lineHeight: 18 },
  inputGroup: { marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  primaryButton: {
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#2E7D32',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 28,
  },
  footerText: { fontSize: 15 },
  footerLink: { fontSize: 15, fontWeight: '700' },
  roleSelector: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    height: 52,
  },
  roleOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  roleOptionSelected: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  roleOptionText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
