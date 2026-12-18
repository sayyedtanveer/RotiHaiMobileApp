import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { PartnerChefStatus, PartnerPreorderSettings } from '../../../core/api/partner.types';
import { partnerApi } from '../../../core/api/partnerApi';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, ScreenHeading, StatusBadge, ui } from '../KitchenUI';
import { kitchen as c } from '../theme';

export function SettingsScreen() {
  const [chef, setChef] = useState<PartnerChefStatus | null>(null);
  const [preorder, setPreorder] = useState<PartnerPreorderSettings | null>(null);
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const saving = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [chefResult, preorderResult] = await Promise.allSettled([partnerApi.getChefStatus(), partnerApi.getPreorderSettings()]);
    setChef(chefResult.status === 'fulfilled' ? chefResult.value : null);
    const data = preorderResult.status === 'fulfilled' ? preorderResult.value : null;
    setPreorder(data);
    setTime(data?.nextDayPreorderOpensAt ?? '');
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { if (!saving.current) void load(); }, [load]));

  async function save() {
    if (saving.current) return;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      setFeedback({ text: 'Enter a valid 24-hour time, such as 22:00.', error: true });
      return;
    }
    saving.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await partnerApi.updatePreorderOpeningTime(time);
      setPreorder(updated);
      setTime(updated.nextDayPreorderOpensAt);
      setFeedback({ text: 'Preorder opening time saved.', error: false });
    } catch {
      setFeedback({ text: 'The opening time couldn’t be saved. Try again.', error: true });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <KitchenPage>
    <ScreenHeading title="Settings" />
    {loading ? <KitchenState kind="loading" title="Loading kitchen settings" /> : <>
      {preorder ? <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Next-day preorders</Text>
        <Text style={ui.body}>Choose when customers can start ordering for tomorrow.</Text>
        <TextInput accessibilityLabel="Next-day preorder opening time" value={time} onChangeText={setTime} placeholder="22:00"
          keyboardType="numbers-and-punctuation" maxLength={5} editable={!busy} style={styles.input} />
        <KitchenButton label="Save opening time" disabled={time === preorder.nextDayPreorderOpensAt} busy={busy} onPress={() => void save()} />
        {feedback ? <Text accessibilityLiveRegion="polite" style={[ui.body, { color: feedback.error ? c.danger : c.success }]}>{feedback.text}</Text> : null}
      </KitchenCard> : <KitchenState kind="error" title="Preorder settings couldn’t load" retry={() => void load()} />}
      {chef ? <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Kitchen compliance</Text>
        <StatusBadge label={chef.fssaiVerified ? 'FSSAI verified' : 'FSSAI verification pending'} positive={chef.fssaiVerified} />
        <Text style={ui.body}>FSSAI licence · {chef.fssaiNumber || 'Not provided'}</Text>
        <Text style={ui.body}>Kitchen type · {chef.chefType || 'Not specified'}</Text>
        <Text style={ui.body}>Compliance · {chef.complianceStatus || 'Pending'}</Text>
        <Text style={ui.body}>Contact your platform admin to update these details.</Text>
      </KitchenCard> : <KitchenState kind="error" title="Compliance details couldn’t load" retry={() => void load()} />}
    </>}
  </KitchenPage>;
}

const styles = StyleSheet.create({
  input: { minHeight: 46, color: c.ink, borderWidth: 1, borderColor: c.muted, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
});
