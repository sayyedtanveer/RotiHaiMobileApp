import React, { type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { kitchen as c } from './theme';

export function KitchenPage({ children, contentContainerStyle, ...props }: PropsWithChildren<ScrollViewProps>) {
  return <ScrollView style={ui.screen} keyboardShouldPersistTaps="handled" {...props} contentContainerStyle={[ui.page, contentContainerStyle]}>{children}</ScrollView>;
}

export function ScreenHeading({ title, detail }: { title: string; detail?: string }) {
  return <View style={ui.stack}><Text accessibilityRole="header" style={ui.title}>{title}</Text>{detail ? <Text style={ui.body}>{detail}</Text> : null}</View>;
}

export function KitchenCard({ children, dark = false }: PropsWithChildren<{ dark?: boolean }>) {
  return <View style={[ui.card, dark && ui.darkCard]}>{children}</View>;
}

export function KitchenButton({ label, onPress, secondary, danger, disabled, busy }: {
  label: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled || busy), busy }} disabled={disabled || busy}
    onPress={onPress} style={({ pressed }) => [ui.button, secondary && ui.secondary, danger && (secondary ? ui.dangerOutline : ui.danger), (pressed || disabled || busy) && ui.dim]}>
    {busy ? <ActivityIndicator color={secondary ? (danger ? c.danger : c.action) : c.surface} /> : null}
    <Text style={[ui.buttonLabel, secondary && (danger ? ui.dangerLabel : ui.secondaryLabel)]}>{label}</Text>
  </Pressable>;
}

export function StatusBadge({ label, positive = false }: { label: string; positive?: boolean }) {
  return <Text style={[ui.badge, positive && ui.positive]}>{label}</Text>;
}

export function KitchenState({ kind, title, detail, retry }: {
  kind: 'loading' | 'error' | 'empty'; title: string; detail?: string; retry?: () => void;
}) {
  return <View accessibilityLiveRegion="polite" style={[ui.card, kind === 'error' && ui.error]}>
    {kind === 'loading' ? <ActivityIndicator color={c.action} style={{ alignSelf: 'flex-start' }} /> : null}
    <Text style={ui.heading}>{title}</Text>
    {detail ? <Text style={ui.body}>{detail}</Text> : null}
    {retry ? <KitchenButton label="Try again" secondary onPress={retry} /> : null}
  </View>;
}

export function KitchenTabsStrip<Key extends string>({ options, active, onChange }: {
  options: readonly { key: Key; label: string }[]; active: Key; onChange: (key: Key) => void;
}) {
  return <View style={ui.chips} accessibilityRole="tablist">
    {options.map(({ key, label }) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === active }}
      onPress={() => onChange(key)} style={[ui.chip, key === active && ui.selected]}>
      <Text style={[ui.chipText, key === active && ui.selectedText]}>{label}</Text>
    </Pressable>)}
  </View>;
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  page: { alignSelf: 'center', width: '100%', maxWidth: 680, padding: 16, paddingBottom: 28, gap: 12 },
  stack: { gap: 4 },
  title: { color: c.ink, fontSize: 27, fontWeight: '800', letterSpacing: -0.65 },
  heading: { color: c.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  body: { color: c.muted, fontSize: 13, lineHeight: 19 },
  card: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 18, padding: 14, gap: 10 },
  darkCard: { backgroundColor: c.dark, borderColor: c.dark },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: c.action, borderRadius: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  secondary: { backgroundColor: c.pale },
  danger: { backgroundColor: c.danger },
  dangerOutline: { backgroundColor: c.surface, borderWidth: 1, borderColor: '#e4b0a7' },
  dangerLabel: { color: c.danger },
  buttonLabel: { color: c.surface, fontSize: 14, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  secondaryLabel: { color: c.action },
  dim: { opacity: 0.58 },
  badge: { overflow: 'hidden', alignSelf: 'flex-start', borderRadius: 8, backgroundColor: c.pale, color: c.action, paddingVertical: 5, paddingHorizontal: 8, fontSize: 12, fontWeight: '800' },
  positive: { backgroundColor: '#e4f2e8', color: c.success },
  error: { backgroundColor: '#fff1ea' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  selected: { backgroundColor: c.dark, borderColor: c.dark },
  chipText: { color: c.ink, fontWeight: '700', fontSize: 12 },
  selectedText: { color: c.surface },
});
