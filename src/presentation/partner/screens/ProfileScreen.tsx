import { kitchen as c } from '../theme';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Alert, ActivityIndicator, TextInput } from 'react-native';

import { removePartnerAlerts } from '../../../core/notifications/PushNotificationManager';
import { KitchenPage, ScreenHeading } from '../KitchenUI';
import { AuthManager } from '../../../core/auth/AuthManager';
import { openPartnerApplication, partnerApplicationAvailable } from '../../../core/auth/partnerApplication';
import { PartnerProfile } from '../../../core/api/partner.types';
import { partnerApi } from '../../../core/api/partnerApi';

export function ProfileScreen({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [readiness, setReadiness] = useState<Awaited<ReturnType<typeof partnerApi.getReadiness>>["application"]>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [picture, setPicture] = useState('');
  const [email, setEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    let mounted = true;

    void partnerApi.getReadiness().then(result => { if (mounted) setReadiness(result.application); }).catch(() => {});

    partnerApi.getProfile()
      .then((data) => {
        if (mounted) {
          setProfile(data);
          setPicture(data.profilePictureUrl ?? '');
          setEmail(data.email ?? '');
        }
      })
      .catch((error: unknown) => {
        if (mounted) {
          Alert.alert('Profile error', error instanceof Error ? error.message : 'Unable to load profile');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const saveProfile = async () => {
    const nextEmail = email.trim();
    if (!nextEmail || !nextEmail.includes('@')) {
      Alert.alert('Check email', 'Enter a valid email address.');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await partnerApi.updateProfile({ email: nextEmail, profilePictureUrl: picture.trim() || null });
      setProfile(updated);
      setEmail(updated.email);
      Alert.alert('Profile saved', 'Your profile was updated.');
    } catch (error) {
      Alert.alert('Profile not saved', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async () => {
    if (!currentPassword || newPassword.length < 6) {
      Alert.alert('Check password', 'Enter your current password and a new password with at least 6 characters.');
      return;
    }
    setChangingPassword(true);
    try {
      await partnerApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Password changed', 'Your partner password has been updated.');
    } catch (error) {
      Alert.alert('Password not changed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      try { await removePartnerAlerts(); } finally { await AuthManager.logout(); onLoggedOut(); }
    } catch (error) {
      console.warn(error);
      Alert.alert('Logout failed', 'Unable to clear the saved session. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <KitchenPage>
      <ScreenHeading title="Profile" />
      {loading ? (
        <ActivityIndicator color="#1f9d68" />
      ) : profile ? (
        <View style={styles.profileCard}>
          <Text style={styles.chefName}>{profile.chefName || 'Partner account'}</Text>
          <Text style={styles.body}>Username: {profile.username}</Text>
          <Text style={styles.label}>Email</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={styles.input} accessibilityLabel="Partner email" />
          <Text style={styles.label}>Profile picture URL</Text><TextInput accessibilityLabel="Profile picture URL" autoCapitalize="none" value={picture} onChangeText={setPicture} style={styles.input} />
          <Pressable style={[styles.actionButton, (savingProfile || (email.trim() === profile.email && picture.trim() === (profile.profilePictureUrl ?? ''))) && styles.disabledButton]} onPress={() => void saveProfile()} disabled={savingProfile || (email.trim() === profile.email && picture.trim() === (profile.profilePictureUrl ?? ''))}>
            <Text style={styles.actionText}>{savingProfile ? 'Saving…' : 'Save profile'}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.body}>Profile information is unavailable.</Text>
      )}

      {readiness && <View style={styles.profileCard}>
        <Text style={styles.chefName}>Readiness Passport</Text>
        <Text style={styles.body}>{readiness.approvalState.replaceAll("_", " ")}</Text>
        {readiness.steps.map(step => <Text key={step.requirement} style={styles.label}>
          {step.requirement.replaceAll("_", " ")} · {step.status.replaceAll("_", " ")}
        </Text>)}
        {partnerApplicationAvailable && <Pressable accessibilityRole="button" style={styles.actionButton}
          onPress={() => void openPartnerApplication('application').catch(failure => Alert.alert('Application unavailable', failure.message))}>
          <Text style={styles.actionText}>Open my application</Text>
        </Pressable>}
      </View>}

      <View style={styles.profileCard}>
        <Text style={styles.chefName}>Change password</Text>
        <TextInput value={currentPassword} onChangeText={setCurrentPassword} placeholder="Current password" secureTextEntry autoCapitalize="none" style={styles.input} accessibilityLabel="Current password" />
        <TextInput value={newPassword} onChangeText={setNewPassword} placeholder="New password (6+ characters)" secureTextEntry autoCapitalize="none" style={styles.input} accessibilityLabel="New password" />
        <Pressable style={[styles.actionButton, changingPassword && styles.disabledButton]} onPress={() => void savePassword()} disabled={changingPassword}>
          <Text style={styles.actionText}>{changingPassword ? 'Updating…' : 'Update password'}</Text>
        </Pressable>
      </View>

      <Pressable style={[styles.button, loggingOut && styles.disabledButton]} onPress={handleLogout} disabled={loggingOut}>
        <Text style={styles.buttonText}>{loggingOut ? 'Logging out…' : 'Logout'}</Text>
      </Pressable>
    </KitchenPage>
  );
}

const styles = StyleSheet.create({
  screenSection: { color: c.action, fontWeight: '800', fontSize: 10, letterSpacing: 1.5 },
  container: {
    flex: 1,
    backgroundColor: c.background,
    padding: 24,
  },
  content: { paddingVertical: 24, gap: 8 },
  title: {
    fontSize: 30,
    fontWeight: '700',
    color: '#111',
    marginBottom: 8,
  },
  body: {
    color: '#666',
    fontSize: 16,
    marginBottom: 10,
  },
  profileCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
    gap: 8,
    marginBottom: 20,
  },
  chefName: {
    color: '#111',
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 4,
  },
  button: {
    backgroundColor: '#d73f3f',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.55,
  },
  label: { color: '#475467', fontSize: 13, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#d0d5dd', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, color: '#101828', fontSize: 15, backgroundColor: '#fff' },
  actionButton: { backgroundColor: c.action, paddingVertical: 13, borderRadius: 11, alignItems: 'center' },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
