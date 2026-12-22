import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Device from 'expo-device';
import { partnerDirectQaEnabled } from '../../../core/config/env';
import { kitchen as c } from '../theme';
import { customAlarmEnabled, enablePartnerAlerts, hasPartnerAlertRegistration, pushConfigured } from '../../../core/notifications/PushNotificationManager';

type Status = 'checking' | 'off' | 'ready' | 'blocked' | 'unavailable';

export function KitchenAlertsCard({ disabled }: { disabled: boolean }) {
  const [status, setStatus] = useState<Status>('checking');
  const [alarm, setAlarm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        if (!pushConfigured || !Device.isDevice) {
          if (mounted) setStatus('unavailable');
          return;
        }
        const notifications: typeof import('expo-notifications') = require('expo-notifications');
        const permission = await notifications.getPermissionsAsync();
        const registered = await hasPartnerAlertRegistration();
        const custom = registered && await customAlarmEnabled();
        if (!mounted) return;
        setAlarm(custom);
        setStatus(!permission.granted && !permission.canAskAgain ? 'blocked' : permission.granted && registered ? 'ready' : 'off');
      } catch {
        if (mounted) setStatus('off');
      }
    };
    void refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { mounted = false; listener.remove(); };
  }, []);

  async function changeSound() {
    setSaving(true);
    setError('');
    try {
      await enablePartnerAlerts(!alarm);
      const enabled = await customAlarmEnabled();
      if (enabled === alarm) setError('Sound change unavailable. Your previous alerts are still active.');
      setAlarm(enabled);
    } catch {
      setError('Could not change the kitchen alert. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function enable() {
    setSaving(true);
    setError('');
    try {
      await enablePartnerAlerts();
      setStatus(await hasPartnerAlertRegistration() ? 'ready' : 'off');
    } catch (failure) {
      const notifications: typeof import('expo-notifications') = require('expo-notifications');
      const permission = await notifications.getPermissionsAsync().catch(() => null);
      setStatus(permission && !permission.granted && !permission.canAskAgain ? 'blocked' : 'off');
      const response = (failure as { response?: { status?: number } } | null)?.response?.status;
      setError(response === 503
        ? 'Kitchen alerts are not available from the server right now.'
        : response === 401 || response === 403
          ? 'Sign in again to register this phone for alerts.'
          : failure instanceof Error && failure.message.includes('phone settings')
            ? failure.message
            : 'Could not register this phone. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  const copy = {
    checking: ['Checking', 'Checking notification settings on this phone.'],
    off: ['Not enabled', 'Get notified when a confirmed order is ready for your kitchen to accept.'],
    ready: ['This phone is set up', 'This phone is registered for kitchen alerts. New orders also appear in Orders.'],
    blocked: ['Permission off', 'Allow notifications in Android settings to receive kitchen alerts.'],
    unavailable: ['Unavailable', 'Alerts require a configured Partner build on a physical phone.'],
  }[status];

  return (
    <View style={s.card}>
      <View style={s.top}>
        <View accessible={false} style={s.icon}><Text style={s.bell}>🔔</Text></View>
        <View style={s.heading}>
          <Text accessibilityRole="header" style={s.title}>Kitchen alerts</Text>
          <Text accessibilityLiveRegion="polite" style={[s.status, status === 'ready' && s.ready]}>{copy[0]}</Text>
        </View>
      </View>
      <Text style={s.body}>{copy[1]}</Text>
      {status === 'ready' && partnerDirectQaEnabled && Platform.OS === 'android' ? (
        <>
          <Text style={s.body}>New orders use {alarm ? 'the kitchen alarm' : 'your original notification channel'}. Android sound settings still apply.</Text>
          <Pressable accessibilityRole="button" disabled={saving || disabled} style={s.button} onPress={() => void changeSound()}>
            <Text style={s.buttonText}>{saving ? 'Saving…' : alarm ? 'Use original channel' : 'Use kitchen alarm'}</Text>
          </Pressable>
        </>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text> : null}
      {status === 'off' || status === 'blocked' ? (
        <Pressable accessibilityRole="button" accessibilityState={{ busy: saving, disabled: disabled || saving }}
          disabled={disabled || saving}
          style={({ pressed }) => [s.button, (pressed || saving || disabled) && s.dim]}
          onPress={() => status === 'blocked'
            ? void Linking.openSettings().catch(() => setError('Open Settings → Apps → RotiHai Partner → Notifications.'))
            : void enable()}>
          {saving ? <ActivityIndicator color={c.dark} /> : null}
          <Text style={s.buttonText}>{saving ? 'Setting up alerts…' : status === 'blocked' ? 'Open phone settings' : error ? 'Try again' : 'Enable kitchen alerts'}</Text>
          {!saving ? <Text accessible={false} style={s.arrow}>→</Text> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: c.dark, borderRadius: 20, padding: 18, gap: 13, marginBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  icon: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#5a3c29', alignItems: 'center', justifyContent: 'center' },
  bell: { fontSize: 22 },
  heading: { flex: 1, gap: 5 },
  title: { color: c.background, fontSize: 20, fontWeight: '800', letterSpacing: -0.45 },
  status: { color: c.accent, fontSize: 12, fontWeight: '700' },
  ready: { color: '#bce8c8' },
  body: { color: '#f0ded0', fontSize: 14, lineHeight: 21 },
  error: { backgroundColor: '#62362d', color: '#fff0e6', padding: 11, borderRadius: 10, fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: c.accent, minHeight: 48, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: c.dark, fontWeight: '800', fontSize: 14, flexShrink: 1, textAlign: 'center' },
  arrow: { color: c.dark, fontSize: 18 },
  dim: { opacity: 0.75 },
});
