import React, { useCallback, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { partnerApi } from '../../../core/api/partnerApi';
import type { PartnerSubscriptionAvailability } from '../../../core/api/partner.types';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, StatusBadge, ui } from '../KitchenUI';
import { availabilityLabel, dateLabel, serviceDate, validLeave } from '../operations';
import { kitchen as c } from '../theme';

type Mode = 'available' | 'unavailable_today' | 'on_leave';
type DateField = 'start' | 'end';
const options: { mode: Mode; label: string }[] = [
  { mode: 'available', label: 'Set available' },
  { mode: 'unavailable_today', label: 'Unavailable today' },
  { mode: 'on_leave', label: 'Select leave dates' },
];

function Calendar({ title, current, minimum, onChoose, onClose }: {
  title: string; current: string; minimum: string; onChoose: (date: string) => void; onClose: () => void;
}) {
  const first = (current && current >= minimum ? current : minimum).slice(0, 7);
  const [month, setMonth] = useState(() => new Date(first + '-01T12:00:00Z'));
  const monthIndex = month.getUTCMonth();
  const year = month.getUTCFullYear();
  const prefix = month.toISOString().slice(0, 7);
  const length = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const { width } = useWindowDimensions();
  const cell = Math.min(50, Math.floor((width - 44) / 7));
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <SafeAreaView style={styles.overlay}>
      <ScrollView contentContainerStyle={styles.overlayContent} keyboardShouldPersistTaps="handled">
        <View accessibilityViewIsModal style={[styles.calendar, { width: cell * 7 + 16 }]}>
          <Text accessibilityRole="header" style={ui.heading}>{title}</Text>
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: prefix <= minimum.slice(0, 7) }}
              disabled={prefix <= minimum.slice(0, 7)} style={[styles.monthButton, prefix <= minimum.slice(0, 7) && ui.dim]}
              onPress={() => setMonth(new Date(Date.UTC(year, monthIndex - 1, 1)))}><Text style={styles.arrow}>‹</Text></Pressable>
            <Text accessibilityLiveRegion="polite" style={[ui.heading, { flex: 1, textAlign: 'center' }]}>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month" style={styles.monthButton}
              onPress={() => setMonth(new Date(Date.UTC(year, monthIndex + 1, 1)))}><Text style={styles.arrow}>›</Text></Pressable>
          </View>
          <View style={styles.days}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <Text key={index} style={[styles.weekday, { width: cell }]}>{day}</Text>)}
            {Array.from({ length: month.getUTCDay() }, (_, index) => <View key={'blank' + index} style={{ width: cell }} />)}
            {Array.from({ length }, (_, index) => {
              const day = index + 1;
              const date = prefix + '-' + String(day).padStart(2, '0');
              return <Pressable key={date} accessibilityRole="button" accessibilityLabel={dateLabel(date)}
                accessibilityState={{ disabled: date < minimum, selected: date === current }} disabled={date < minimum}
                onPress={() => onChoose(date)} style={[styles.day, { width: cell }, date === current && ui.selected, date < minimum && ui.dim]}>
                <Text style={date === current ? ui.selectedText : ui.chipText}>{day}</Text>
              </Pressable>;
            })}
          </View>
          <KitchenButton label="Cancel" secondary onPress={onClose} />
        </View>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

export function SubscriptionAvailabilityScreen() {
  const [server, setServer] = useState<PartnerSubscriptionAvailability | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [picker, setPicker] = useState<DateField | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const pending = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setServer(await partnerApi.getSubscriptionAvailability()); }
    catch { setError('Could not load subscription availability.'); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { if (!pending.current) void load(); }, [load]));

  const today = serviceDate();
  function chooseMode(next: Mode) {
    setMode(next);
    setFeedback('');
    setError('');
    if (next === 'on_leave') {
      const savedStart = server?.leaveStartDate?.slice(0, 10) ?? '';
      const savedEnd = server?.leaveEndDate?.slice(0, 10) ?? '';
      setStart(savedStart >= today ? savedStart : '');
      setEnd(savedEnd >= today ? savedEnd : '');
    }
  }

  async function save(next: Mode) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await partnerApi.updateSubscriptionAvailability({
        subscriptionAvailabilityStatus: next,
        ...(next === 'on_leave' ? { leaveStartDate: start, leaveEndDate: end } : {}),
      });
      setServer(result);
      setMode(null);
      setFeedback(result.message || 'Subscription availability updated.');
    } catch {
      setError('Availability couldn’t be updated. Review the dates and try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function confirm() {
    if (!mode || pending.current) return;
    if (mode === 'on_leave' && !validLeave(start, end)) {
      setError('Choose a start date from today onward and an end date on or after it.');
      return;
    }
    if (mode === 'available') { void save(mode); return; }
    Alert.alert(mode === 'on_leave' ? 'Save these leave dates?' : 'Mark unavailable today?',
      'This can reassign scheduled subscription deliveries.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', onPress: () => void save(mode) }]);
  }

  return <KitchenPage>
    {loading ? <KitchenState kind="loading" title="Loading availability" /> : !server ?
      <KitchenState kind="error" title="Availability couldn’t load" retry={() => void load()} /> :
      <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Subscription availability</Text>
        <StatusBadge label={availabilityLabel(server)} positive={server.subscriptionAvailabilityStatus === 'available'} />
        {server.leaveStartDate && server.leaveEndDate ? <Text style={ui.body}>
          {dateLabel(server.leaveStartDate)} – {dateLabel(server.leaveEndDate)}
        </Text> : null}
        <Text style={ui.body}>This controls subscription preparation assignments. Kitchen opening hours are managed on Home.</Text>
        {options.map(option => <KitchenButton key={option.mode} label={option.label} disabled={busy}
          secondary={mode !== option.mode} onPress={() => chooseMode(option.mode)} />)}
        {mode === 'on_leave' ? <View style={styles.dateFields}>
          <KitchenButton label={'Start · ' + dateLabel(start)} secondary disabled={busy} onPress={() => setPicker('start')} />
          <KitchenButton label={'End · ' + dateLabel(end)} secondary disabled={busy} onPress={() => setPicker('end')} />
        </View> : null}
        {mode ? <>
          <KitchenButton label="Save changes" busy={busy} onPress={confirm} />
          <KitchenButton label="Cancel edits" secondary disabled={busy} onPress={() => { setMode(null); setError(''); }} />
        </> : null}
        {error || feedback ? <Text accessibilityLiveRegion="polite" style={[ui.body, { color: error ? c.danger : c.success }]}>{error || feedback}</Text> : null}
      </KitchenCard>}
    {picker ? <Calendar title={picker === 'start' ? 'Leave start date' : 'Leave end date'} current={picker === 'start' ? start : end}
      minimum={picker === 'end' && start > today ? start : today} onClose={() => setPicker(null)} onChoose={date => {
        if (picker === 'start') {
          setStart(date);
          if (end < date) setEnd('');
        } else setEnd(date);
        setPicker(null);
      }} /> : null}
  </KitchenPage>;
}

const styles = StyleSheet.create({
  dateFields: { gap: 8 },
  overlay: { flex: 1, backgroundColor: '#20170fb0' },
  overlayContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  calendar: { backgroundColor: c.surface, borderRadius: 18, padding: 8, gap: 8 },
  monthButton: { alignItems: 'center', justifyContent: 'center', minWidth: 44, minHeight: 44 },
  arrow: { color: c.action, fontSize: 24, fontWeight: '800' },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { textAlign: 'center', color: c.muted, paddingVertical: 8, fontWeight: '700' },
  day: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
});
