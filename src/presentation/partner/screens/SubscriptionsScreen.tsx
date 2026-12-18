import { kitchen as c } from '../theme';
import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { partnerApi } from '../../../core/api/partnerApi';
import { KitchenButton, KitchenPage, KitchenState, StatusBadge, ui } from '../KitchenUI';
import { PartnerSubscription, PartnerSubscriptionDeliveryLog } from '../../../core/api/subscription.types';

function dateLabel(value?: string | Date | null) {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not set' : date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
}

export function SubscriptionsScreen() {
  const [subscriptions, setSubscriptions] = useState<PartnerSubscription[]>([]);
  const [logsBySubscription, setLogsBySubscription] = useState<Record<string, PartnerSubscriptionDeliveryLog[]>>({});
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loadingLogsId, setLoadingLogsId] = useState<string | null>(null);
  const [logErrors, setLogErrors] = useState<Record<string, boolean>>({});
  const logsInFlight = useRef(new Set<string>());

  const loadSubscriptions = useCallback(async (refresh = false) => {
    setLoadError('');
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      setSubscriptions(await partnerApi.getSubscriptions());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load subscriptions');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadSubscriptions(); }, [loadSubscriptions]));

  const toggleHistory = async (subscription: PartnerSubscription) => {
    if (expandedId === subscription.id) {
      setExpandedId(null);
      return;
    }

    setExpandedId(subscription.id);
    if (!logsBySubscription[subscription.id]) await fetchHistory(subscription.id);
  };

  async function fetchHistory(id: string) {
    if (logsInFlight.current.has(id)) return;
    logsInFlight.current.add(id);
    setLogErrors(current => ({ ...current, [id]: false }));
    setLoadingLogsId(id);
    try {
      const logs = await partnerApi.getSubscriptionLogs(id);
      setLogsBySubscription(current => ({ ...current, [id]: logs }));
    } catch {
      setLogErrors(current => ({ ...current, [id]: true }));
    } finally {
      logsInFlight.current.delete(id);
      setLoadingLogsId(current => current === id ? null : current);
    }
  }

  return (
    <KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadSubscriptions(true)} colors={[c.action]} />}>
      <Text accessibilityRole="header" style={ui.heading}>Assigned plans</Text>
      {loading ? <KitchenState kind="loading" title="Loading plans" /> : loadError ?
        <KitchenState kind="error" title="Subscription plans couldn’t load" retry={() => void loadSubscriptions(true)} /> : subscriptions.length ? subscriptions.map((subscription) => (
        <View key={subscription.id} style={styles.card}>
          <View style={styles.headingRow}>
            <View style={styles.headingText}>
              <Text style={styles.planName}>{subscription.planName || 'Meal subscription'}</Text>
              <Text style={styles.body}>{subscription.planFrequency || 'Plan'}</Text>
            </View>
            <StatusBadge label={subscription.status === 'active' ? 'Active' : subscription.status === 'paused' ? 'Paused' : 'Status unavailable'} positive={subscription.status === 'active'} />
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Next delivery</Text>
            <Text style={styles.infoValue}>{dateLabel(subscription.nextDeliveryDate)}{subscription.nextDeliveryTime ? ` · ${subscription.nextDeliveryTime}` : ''}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Deliveries remaining</Text>
            <Text style={styles.infoValue}>{subscription.remainingDeliveries ?? '—'} / {subscription.totalDeliveries ?? '—'}</Text>
          </View>
          {subscription.planItems?.length ? (
            <View style={styles.items}>
              {subscription.planItems.map((item, index) => (
                <Text key={`${item.id ?? item.name}-${index}`} style={styles.itemText}>{item.name} × {item.quantity}</Text>
              ))}
            </View>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: expandedId === subscription.id }} onPress={() => void toggleHistory(subscription)} style={styles.historyButton}>
            <Text style={styles.historyText}>{expandedId === subscription.id ? 'Hide delivery history' : 'View delivery history'}</Text>
          </Pressable>
          {expandedId === subscription.id && (
            <View style={styles.historyList}>
              {loadingLogsId === subscription.id || logsInFlight.current.has(subscription.id) ? <ActivityIndicator color={c.action} /> : logErrors[subscription.id] ?
                <><Text style={styles.body}>Delivery history couldn’t load.</Text><KitchenButton label="Retry history" secondary onPress={() => void fetchHistory(subscription.id)} /></> : (logsBySubscription[subscription.id] ?? []).length ?
                logsBySubscription[subscription.id].map((log) => (
                  <View key={log.id} style={styles.logRow}>
                    <View style={styles.headingText}>
                      <Text style={styles.infoValue}>{dateLabel(log.date)}{log.time ? ` · ${log.time}` : ''}</Text>
                      {log.notes ? <Text style={styles.body}>{log.notes}</Text> : null}
                    </View>
                    <Text style={styles.logStatus}>{log.status.replaceAll('_', ' ')}</Text>
                  </View>
                )) : <Text style={styles.body}>No delivery history found.</Text>}
            </View>
          )}
        </View>
      )) : <KitchenState kind="empty" title="No assigned plans" detail="New plans assigned to your kitchen will appear here." />}
    </KitchenPage>
  );
}

const styles = StyleSheet.create({
  body: { color: c.muted, fontSize: 13, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 12, elevation: 1 },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  headingText: { flex: 1, gap: 4 },
  planName: { color: c.ink, fontSize: 16, fontWeight: '800' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  infoLabel: { color: c.muted, fontSize: 12 },
  infoValue: { color: '#344054', fontSize: 12, fontWeight: '700' },
  items: { gap: 5, backgroundColor: '#f8faf9', padding: 10, borderRadius: 10 },
  itemText: { color: '#475467', fontSize: 12 },
  historyButton: { borderTopWidth: 1, borderColor: c.border, minHeight: 44, justifyContent: 'center' },
  historyText: { color: c.action, fontSize: 13, fontWeight: '800' },
  historyList: { gap: 10 },
  logRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderColor: '#f2f4f7' },
  logStatus: { color: '#344054', fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
});
