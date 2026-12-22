import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthManager } from '../../../core/auth/AuthManager';
import { ENV } from '../../../core/config/env';
import { kitchen as c } from '../theme';
import { openPartnerApplication, partnerApplicationAvailable } from '../../../core/auth/partnerApplication';

export function AuthScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [focused, setFocused] = useState<'username' | 'password' | null>(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [method, setMethod] = useState<'password' | 'email' | 'setup'>('password');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const passwordField = useRef<React.ComponentRef<typeof TextInput>>(null);
  const submitting = useRef(false);

  useEffect(() => {
    if (!ENV.API_BASE_URL) return;
    let mounted = true;
    void AuthManager.emailCodeAvailable().then(result => {
      if (mounted) setEmailAvailable(result.available);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  function chooseMethod(next: typeof method) {
    setMethod(next);
    setChallenge('');
    setCode('');
    setPassword('');
    setError('');
  }

  async function signIn() {
    if (submitting.current) return;
    if (method === 'password' && (!username.trim() || !password)) {
      setError(!username.trim() ? 'Enter your username.' : 'Enter your password.');
      return;
    }
    if (!ENV.API_BASE_URL) {
      setError('Sign-in is unavailable in this build.');
      return;
    }
    if (method !== 'password' && (challenge ? !/^\d{6}$/.test(code) : !email.trim())) {
      setError(challenge ? 'Enter the six-digit email code.' : 'Enter your email address.');
      return;
    }
    if (method === 'setup' && !challenge && (!username.trim() || !password)) {
      setError('Enter your Partner username and account password to set up email sign-in.');
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError('');
    try {
      if (method === 'password') {
        await AuthManager.login({ username: username.trim(), password });
      } else if (challenge) {
        await AuthManager.loginWithEmailCode(challenge, code);
      } else {
        const result = await AuthManager.requestEmailCode(email.trim(), method === 'setup'
          ? { identifier: username.trim(), password }
          : undefined);
        setChallenge(result.challenge);
        setPassword('');
        return;
      }
      onAuthenticated();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not sign in. Try again.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={s.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.hero}>
            <View pointerEvents="none" style={[s.orbit, s.orbitOuter]} />
            <View pointerEvents="none" style={[s.orbit, s.orbitInner]} />
            <View pointerEvents="none" style={s.swoop} />
            <Image
              accessible={false}
              source={require('../../../../assets/partner-logo.png')}
              resizeMode="contain"
              style={s.logo}
            />
            <Text style={s.brandName}>ROTIHAI</Text>
            <Text accessibilityRole="header" style={s.headline}>Partner Portal</Text>
            <Text style={s.heroCopy}>Manage your restaurant &amp; orders</Text>
          </View>

          <View style={s.card}>
            <Text accessibilityRole="header" style={s.title}>Sign in</Text>
            {method === 'setup' && !challenge && <Text style={s.label}>Confirm your account password once to verify your registered email.</Text>}
            {(method === 'password' || (method === 'setup' && !challenge)) && <>
            <Text style={s.label}>Username</Text>
            <TextInput
              accessibilityLabel="Username" editable={!loading} onFocus={() => setFocused("username")} onBlur={() => setFocused(null)} value={username} onChangeText={setUsername}
              placeholder="Enter your username" placeholderTextColor={c.muted} style={[s.input, focused === "username" && s.focused]}
              autoCapitalize="none" autoCorrect={false} autoComplete="username"
              returnKeyType="next" onSubmitEditing={() => passwordField.current?.focus()}
            />
            <Text style={s.label}>Password</Text>
            <View style={[s.passwordRow, focused === "password" && s.focused]}>
              <TextInput
                ref={passwordField} accessibilityLabel="Password" editable={!loading} onFocus={() => setFocused("password")} onBlur={() => setFocused(null)} value={password}
                onChangeText={setPassword} placeholder="Enter your password" placeholderTextColor={c.muted}
                style={s.password} secureTextEntry={!visible} autoComplete="current-password"
                autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={signIn}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                onPress={() => setVisible(value => !value)} style={s.toggle}>
                <Text style={s.toggleText}>{visible ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>
            </>}
            {method !== 'password' && (challenge ? <>
              <Text style={s.label} accessibilityLiveRegion="polite">{method === 'setup'
                ? 'Check your inbox for a six-digit code.'
                : 'If this email is set up for sign-in, you’ll receive a six-digit code.'}</Text>
              <TextInput accessibilityLabel="Email code" style={s.input} keyboardType="number-pad" autoComplete="one-time-code"
                editable={!loading} maxLength={6} value={code} onChangeText={setCode} returnKeyType="go" onSubmitEditing={signIn} />
            </> : <>
              <Text style={s.label}>Email address</Text>
              <TextInput accessibilityLabel="Email address" style={s.input} keyboardType="email-address" autoComplete="email"
                autoCapitalize="none" autoCorrect={false} editable={!loading} value={email} onChangeText={setEmail} />
            </>)}
            {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityState={{busy:loading,disabled:loading}}
              disabled={loading} onPress={signIn}
              style={({pressed}) => [s.button, (pressed || loading) && {opacity:0.8}]}>
              {loading && <ActivityIndicator color="#fff" />}
              <Text style={s.buttonText}>{loading ? 'Please wait…' : method === 'password' ? 'Login to Dashboard'
                : challenge ? 'Verify code and sign in' : 'Send email code'}</Text>
              {!loading && <Text accessible={false} style={s.arrow}>→</Text>}
            </Pressable>
            {emailAvailable && <View style={s.setup}>
              {method === 'password' ? <Pressable accessibilityRole="button" disabled={loading} style={s.emailAction}
                onPress={() => chooseMethod('email')}><Text style={s.toggleText}>Sign in with email code</Text></Pressable>
                : <>
                  {challenge ? <Pressable accessibilityRole="button" disabled={loading} style={s.emailAction}
                    onPress={() => chooseMethod(method)}><Text style={s.toggleText}>Change email or request a new code</Text></Pressable>
                    : <Pressable accessibilityRole="button" disabled={loading} style={s.emailAction}
                      onPress={() => chooseMethod(method === 'setup' ? 'email' : 'setup')}>
                      <Text style={s.toggleText}>{method === 'setup' ? 'Use a verified email' : 'Set up email sign-in'}</Text>
                    </Pressable>}
                  <Pressable accessibilityRole="button" disabled={loading} style={s.emailAction}
                    onPress={() => chooseMethod('password')}><Text style={s.toggleText}>Sign in with password</Text></Pressable>
                </>}
            </View>}
            {partnerApplicationAvailable && <View style={s.setup}>
              {(['start', 'resume'] as const).map(action => <Pressable key={action} accessibilityRole="button"
                style={({pressed}) => [s.button, s.setupButton, action === 'resume' && s.setupSecondary, pressed && { opacity: 0.85 }]}
                onPress={() => void openPartnerApplication(action).catch(failure => setError(failure instanceof Error ? failure.message : 'Could not open Partner setup.'))}>
                <Text style={[s.buttonText, action === 'resume' && s.setupSecondaryText]}>
                  {action === 'start' ? 'Register as Partner' : 'Continue Existing Application'}
                </Text>
              </Pressable>)}
            </View>}
            <View style={s.info}>
              <Text accessible={false} style={s.infoIcon}>i</Text>
              <View style={s.infoText}>
                <Text style={s.infoTitle}>Partner account required</Text>
                <Text style={s.infoCopy}>Sign in with the credentials for your kitchen.</Text>
              </View>
            </View>
          </View>
          <Text style={s.support}>For support, contact your admin.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingBottom: 24 },
  hero: { alignItems: 'center', overflow: 'hidden', backgroundColor: '#f6e2cc', borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingHorizontal: 20, paddingTop: 27, paddingBottom: 39 },
  orbit: { position: 'absolute', borderColor: '#d9ab82', borderWidth: 1, borderRadius: 180, transform: [{rotate: '-23deg'}] },
  orbitOuter: { width: 277, height: 152, top: 25, right: -159 },
  orbitInner: { width: 234, height: 122, top: 42, right: -141 },
  swoop: { position: 'absolute', width: 260, height: 158, borderRadius: 130, backgroundColor: '#f0d1b4', bottom: -106, left: -62, transform: [{rotate: '22deg'}] },
  logo: { width: 66, height: 66, borderRadius: 15, marginBottom: 12 },
  brandName: { color: c.action, fontSize: 11, letterSpacing: 3, fontWeight: '800' },
  headline: { marginTop: 3, color: c.dark, fontFamily: 'serif', fontSize: 39, fontWeight: '700', letterSpacing: -1.6, textAlign: 'center' },
  heroCopy: { color: '#60483b', marginTop: 4, fontSize: 14, textAlign: 'center' },
  card: { marginHorizontal: 18, marginTop: -18, padding: 20, backgroundColor: c.surface, borderRadius: 21, borderWidth: 1, borderColor: c.border, elevation: 2, shadowColor: '#5b321e', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  title: { color: c.ink, fontSize: 23, fontWeight: '800', letterSpacing: -0.5 },
  label: { color: c.ink, fontSize: 13, fontWeight: '700', marginTop: 13, marginBottom: 6 },
  input: { minHeight: 52, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#cbb9a8', backgroundColor: '#fffcf8', color: c.ink, fontSize: 16 },
  passwordRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, borderColor: '#cbb9a8', borderRadius: 12, backgroundColor: '#fffcf8' },
  focused: { borderColor: c.action, backgroundColor: '#fff6e9' },
  password: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 14, fontSize: 16, color: c.ink },
  toggle: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  toggleText: { fontWeight: '800', color: c.action },
  error: { marginTop: 12, backgroundColor: '#fff0ed', padding: 12, borderRadius: 10, color: c.danger, fontSize: 14 },
  button: { marginTop: 18, minHeight: 52, flexDirection: 'row', gap: 10, backgroundColor: c.action, borderRadius: 12, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15, flexShrink: 1, textAlign: 'center' },
  setup: { borderTopWidth: 1, borderTopColor: '#eedbd1', paddingTop: 12, marginTop: 16, gap: 8 },
  emailAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  setupButton: { backgroundColor: '#a92c15', borderRadius: 14, marginTop: 0 },
  setupSecondary: { backgroundColor: '#fff8f2', borderWidth: 1, borderColor: '#e8c6b9' },
  setupSecondaryText: { color: '#8a271e' },
  arrow: { color: '#ffe2bd', fontSize: 19 },
  info: { marginTop: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: '#f9efe3', padding: 11, borderRadius: 11 },
  infoIcon: { color: c.action, fontFamily: 'serif', fontWeight: '700', borderColor: c.action, borderWidth: 1, borderRadius: 8, textAlign: 'center', width: 16, height: 16, fontSize: 11 },
  infoText: { flex: 1, gap: 2 },
  infoTitle: { color: c.dark, fontWeight: '800', fontSize: 12 },
  infoCopy: { color: '#694f40', fontSize: 12, lineHeight: 17 },
  support: { marginTop: 17, paddingHorizontal: 20, textAlign: 'center', color: c.muted, fontSize: 12 },
});
