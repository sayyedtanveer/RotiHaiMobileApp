import React, { useCallback, useRef, useState } from 'react';
import { Alert, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { partnerApi } from '../../../core/api/partnerApi';
import type { PartnerSubscriptionDelivery, PartnerSubscriptionDeliveriesResponse } from '../../../core/api/partner.types';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, StatusBadge, ui } from '../KitchenUI';
import { dateLabel, prepCounts, subscriptionAction } from '../operations';
import { kitchen as c } from '../theme';

const statuses: Record<string, string> = {
  scheduled: 'Scheduled', preparing: 'Preparing', prepared: 'Prepared',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
  skipped: 'Skipped', reassignment_pending: 'Reassignment pending',
};

export function SubscriptionDeliveriesScreen() {
  const [data, setData] = useState<PartnerSubscriptionDeliveriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const updating = useRef(false);
  const reads = useRef(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async (refresh = false) => {
    const request = ++reads.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(false);
    try {
      const result = await partnerApi.getSubscriptionDeliveries();
      if (request === reads.current) setData(result);
    } catch {
      if (request === reads.current) setError(true);
    } finally {
      if (request === reads.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function update(delivery: PartnerSubscriptionDelivery, next: 'preparing' | 'prepared') {
    if (updating.current) return;
    updating.current = true;
    setBusyId(delivery.id);
    try {
      await partnerApi.updateSubscriptionDeliveryStatus(delivery.subscriptionId, next, {
        occurrenceId: delivery.occurrenceId ?? undefined,
        serviceDate: delivery.serviceDate,
        deliverySlotId: delivery.deliverySlotId ?? undefined,
        assignmentRevision: delivery.assignmentRevision,
      });
    } catch (failure) {
      Alert.alert('Preparation status not confirmed', failure instanceof Error ? failure.message : 'Refresh and check the latest assignment before trying again.');
    } finally {
      await load(true);
      updating.current = false;
      setBusyId(null);
    }
  }

  const counts = data && prepCounts(data);
  return <KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} colors={[c.action]} />}>
    {loading ? <KitchenState kind="loading" title="Loading today’s prep" /> : error ?
      <KitchenState kind="error" title="Today’s prep couldn’t load" retry={() => void load()} /> : counts && data.deliveries.length ? <>
        <KitchenCard>
          <Text accessibilityRole="header" style={ui.heading}>Today’s preparation</Text>
          <Text style={ui.body}>{counts.scheduled} scheduled · {counts.preparing} preparing · {counts.prepared} prepared · {counts.remaining} remaining</Text>
        </KitchenCard>
        {data.deliveries.map(delivery => {
          const next = subscriptionAction(delivery);
          const label = next === 'preparing' ? 'Start preparing' : 'Mark prepared';
          const date = delivery.serviceDate ?? (delivery.nextDeliveryDate ? new Date(delivery.nextDeliveryDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }) : undefined);
          return <KitchenCard key={delivery.id}>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text accessibilityRole="header" style={[ui.heading, { flexShrink: 1 }]}>{delivery.planName || 'Meal subscription'}</Text>
              <StatusBadge label={statuses[delivery.status] ?? 'Status unavailable'} positive={['prepared', 'delivered'].includes(delivery.status)} />
            </View>
            <Text style={ui.body}>#{delivery.subscriptionId.slice(0, 8)} · {date ? dateLabel(date) : 'Today'}{delivery.nextDeliveryTime ? ' · ' + delivery.nextDeliveryTime : ''}</Text>
            <Text style={ui.body}>Assigned to your kitchen{delivery.isReassigned && delivery.chefName ? ' · Reassigned from ' + delivery.chefName : ''}</Text>
            {delivery.planItems?.length ? <View style={ui.stack}>
              {delivery.planItems.map((item, index) => <Text key={(item.id ?? item.name) + index} style={ui.body}>{item.name} × {item.quantity}</Text>)}
            </View> : null}
            {next ? <KitchenButton label={label} busy={busyId === delivery.id} disabled={busyId !== null} onPress={() => {
              if (next === 'preparing') void update(delivery, next);
              else Alert.alert('Mark delivery prepared?', 'Delivery operations can then act on this update.', [
                { text: 'Cancel', style: 'cancel' }, { text: label, onPress: () => void update(delivery, next) },
              ]);
            }} /> : delivery.isReassigned && ['scheduled', 'preparing'].includes(delivery.status) ?
              <Text style={ui.body}>Preparation is unavailable for this reassignment. Refresh to check the latest assignment.</Text> : null}
          </KitchenCard>;
        })}
      </> : <KitchenState kind="empty" title="No subscription preparation scheduled for today" />}
  </KitchenPage>;
}
