import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { partnerApi } from '../../core/api/partnerApi';
import { subscribeIncomingKitchenPush } from '../../core/notifications/NotificationHandler';
import { orderAlarm } from '../../core/notifications/orderAlarm';
import { PartnerWebSocketManager } from '../../core/websocket/PartnerWebSocketManager';
import { confirmedOrderAlertIds, isOrderQueueEvent, ORDER_QUEUE_POLL_MS } from './operations';
import { kitchen as c } from './theme';
import { useOrderActions } from './OrderActions';

export function ConfirmedOrderAlert({ onOpen }: { onOpen: (orderId: string) => void }) {
  const { revision } = useOrderActions();
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const dismissed = useRef(new Set<string>());
  const announced = useRef<Set<string> | null>(null);
  const requested = useRef(new Map<string, number>());

  useEffect(() => () => orderAlarm.stop(), []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let pending = false;

    async function refresh() {
      if (!active || AppState.currentState !== 'active') return;
      if (inFlight) { pending = true; return; }
      inFlight = true;
      try {
        const [orders, settings] = await Promise.all([
          partnerApi.getOrders(), partnerApi.getRotiSettings().catch(() => null),
        ]);
        if (active && AppState.currentState === 'active') {
          const ids = confirmedOrderAlertIds(orders, settings, dismissed.current);
          const previous = announced.current;
          const received = new Map(requested.current);
          requested.current.clear();
          const incoming = ids.find(id => !previous?.has(id) &&
            (received.has(id) ? received.get(id)! > Date.now() : previous !== null));
          const seen = previous ?? new Set<string>();
          ids.forEach(id => seen.add(id));
          announced.current = seen;
          setOrderIds(ids);
          const current = orderAlarm.current();
          if (current && !ids.includes(current)) orderAlarm.stop(current);
          if (incoming) void orderAlarm.play(incoming, received.get(incoming));
        }
      } catch {
        // Keep the existing alert. A failed read cannot establish a new order state.
      } finally {
        inFlight = false;
        if (pending) { pending = false; void refresh(); }
      }
    }

    const unsubscribe = PartnerWebSocketManager.getInstance().subscribe(event => {
      const data = event.data as {id?: string; orderId?: string; status?: string} | undefined;
      const id = event.orderId ?? data?.id ?? data?.orderId;
      if (id && (event.type === 'order_cancelled' || event.type === 'order_reassigned' ||
          (event.type === 'order_update' && data?.status && data.status !== 'confirmed'))) {
        requested.current.delete(id);
        orderAlarm.stop(id);
      }
      if (isOrderQueueEvent(event.type)) void refresh();
    });
    const push = subscribeIncomingKitchenPush((id, expiresAt) => {
      requested.current.set(id, expiresAt);
      void refresh();
    });
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') {
        announced.current = null;
        void refresh();
      } else { requested.current.clear(); orderAlarm.stop(); }
    });
    const timer = setInterval(() => void refresh(), ORDER_QUEUE_POLL_MS);
    void refresh();
    return () => { active = false; unsubscribe(); push(); resume.remove(); clearInterval(timer); };
  }, [revision]);

  const orderId = orderIds[0];
  if (!orderId) return null;

  function dismiss() {
    orderAlarm.stop(orderId);
    dismissed.current.add(orderId);
    setOrderIds(previous => previous.filter(id => id !== orderId));
  }

  return <View style={styles.card}>
    <View style={styles.content}>
      <Text accessibilityLiveRegion="polite" style={styles.title}>
        {orderIds.length === 1 ? 'Order ready to accept' : orderIds.length + ' orders ready to accept'}
      </Text>
      <Text style={styles.detail}>Order #{orderId.slice(0, 8)}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={'View order ' + orderId.slice(0, 8)} style={styles.open}
      onPress={() => { dismiss(); onOpen(orderId); }}><Text style={styles.openText}>View order</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss order alert" style={styles.dismiss}
      onPress={dismiss}><Text style={styles.dismissText}>×</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, marginVertical: 4, borderRadius: 14, paddingLeft: 12, paddingVertical: 5, backgroundColor: c.dark, flexDirection: 'row', alignItems: 'center', gap: 6 },
  content: { flex: 1, gap: 2 },
  title: { color: c.surface, fontWeight: '800', fontSize: 14 },
  detail: { color: c.accent, fontSize: 12 },
  open: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9 },
  openText: { color: c.accent, fontWeight: '800', fontSize: 13 },
  dismiss: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dismissText: { color: c.surface, fontSize: 20 },
});
