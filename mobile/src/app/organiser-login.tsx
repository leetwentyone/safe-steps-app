import { useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useOrganiserAuth } from '@/contexts/organiser-auth-context';

const BACKGROUND = '#F5F7FA';
const TEXT = '#000000';
const MUTED = '#526575';

export default function OrganiserLoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { signIn, loading } = useOrganiserAuth();

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert(
        'Missing information',
        'Please enter your email address and password.',
      );
      return;
    }

    try {
      setSubmitting(true);

      await signIn(email.trim(), password);

      router.replace('/(tabs)/organiser');
    } catch (error) {
      Alert.alert(
        'Login unsuccessful',
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoSymbol}>S</Text>
          </View>

          <Text style={styles.heading}>Organiser Login</Text>

          <Text style={styles.description}>
            Sign in to manage the Safe Steps service.
          </Text>

          <View style={styles.formCard}>
            <Text style={styles.formHeading}>Welcome back</Text>

            <Text style={styles.inputLabel}>EMAIL ADDRESS</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your email address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!submitting}
            />

            <Text style={styles.inputLabel}>PASSWORD</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="current-password"
              editable={!submitting}
            />

            <Pressable
              onPress={() => setShowPassword(!showPassword)}
              style={styles.passwordToggle}
              disabled={submitting}
            >
              <Text style={styles.passwordToggleText}>
                {showPassword ? 'Hide password' : 'Show password'}
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.loginButton,
                (submitting || loading) && styles.loginButtonDisabled,
              ]}
              onPress={handleLogin}
              disabled={submitting || loading}
            >
              <Text style={styles.loginButtonText}>
                {submitting ? 'SIGNING IN...' : 'SIGN IN'}
              </Text>
            </Pressable>

            <Text style={styles.helpText}>
              Organiser access is restricted to authorised Safe Steps
              organisers.
            </Text>
          </View>

          <Text style={styles.footer}>
            Safe Steps · Organiser access
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  keyboard: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: TEXT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  logoSymbol: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '800',
  },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    color: TEXT,
    marginBottom: 10,
  },
  description: {
    fontSize: 14,
    lineHeight: 22,
    color: MUTED,
    textAlign: 'center',
    marginBottom: 26,
  },
  formCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#DCE3E9',
  },
  formHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
    marginBottom: 8,
    marginTop: 16,
    letterSpacing: 0.5,
  },
  input: {
    width: '100%',
    backgroundColor: BACKGROUND,
    borderWidth: 1,
    borderColor: '#DCE3E9',
    borderRadius: 9,
    padding: 14,
    fontSize: 15,
    color: TEXT,
  },
  passwordToggle: {
    alignSelf: 'flex-end',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  passwordToggleText: {
    color: TEXT,
    fontSize: 13,
    fontWeight: '700',
  },
  loginButton: {
    backgroundColor: TEXT,
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    marginTop: 26,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  helpText: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 18,
  },
  footer: {
    color: MUTED,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 28,
  },
});