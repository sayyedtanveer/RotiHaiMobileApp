import React, { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { partnerApi } from '../../core/api/partnerApi';
import { orderAlarm } from '../../core/notifications/orderAlarm';
import type { PartnerManagedAction, PartnerOrder, PartnerRotiSettings } from '../../core/api/partner.types';
import { TokenManager } from '../../core/auth/TokenManager';
import { ApiError } from '../../core/errors/ApiError';
import { KitchenButton, ui } from './KitchenUI';
import { canSubmitManagedAction, managedIntent, type ManagedIntent } from './managedDelivery';
import { canAcceptOrder, canMarkOrderReady } from './operations';
import { kitchen as c } from './theme';

type Refresh = () => Promise<void>;
type Action = 'accept' | 'ready' | 'reject';
type Rejection = { order: PartnerOrder; refresh: Refresh };
type OrderActions = {
  busyId: string | null;
  revision: number;
  confirm: (order: PartnerOrder, action: 'accept' | 'ready', settings: PartnerRotiSettings | null, refresh: Refresh) => void;
  reject: (order: PartnerOrder, refresh: Refresh) => void;
  submitManaged: (orderId: string, expectedRevision: number, action: PartnerManagedAction, active: () => boolean, refresh: Refresh) => Promise<string | null>;
};

const Context = createContext<OrderActions | null>(null);

function canRespond(order: PartnerOrder) {
  return order.status === 'confirmed' && order.paymentStatus === 'confirmed';
}

export function useOrderActions() {
  const actions = useContext(Context);
  if (!actions) throw new Error('Order actions require OrderActionsProvider');
  return actions;
}

export function OrderActionsProvider({ children }: PropsWithChildren) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejection, setRejection] = useState<Rejection | null>(null);
  const [reason, setReason] = useState('');
  const [revision, setRevision] = useState(0);
  const pending = useRef(false);
  const managedRequest = useRef<AbortController | null>(null);
  const intents = useRef(new Map<string, ManagedIntent>());
  const sequence = useRef(0);

  useEffect(() => {
    function invalidate() {
      managedRequest.current?.abort();
      intents.current.clear();
    }
    const unsubscribe = TokenManager.onLogout(invalidate);
    return () => { unsubscribe(); invalidate(); };
  }, []);

  async function act(order: PartnerOrder, action: Action, settings: PartnerRotiSettings | null, refresh: Refresh, rejectionReason = '') {
    if (pending.current) return;
    pending.current = true;
    setBusyId(order.id);
    if (action === 'accept' || action === 'reject') orderAlarm.stop(order.id);
    try {
      const current = (await partnerApi.getOrders()).find(row => row.id === order.id);
      if (!current || current.status !== order.status || current.paymentStatus !== order.paymentStatus) {
        if (action === 'reject') setRejection(null);
        throw new Error('The order changed. Review its latest status.');
      }
      if (current.hybridDeliveryVersion === 1) throw new Error('Open the order in Orders to choose a delivery option.');
      if (action === 'accept') {
        if (!canAcceptOrder(current, settings)) throw new Error('This order is outside its acceptance window.');
        await partnerApi.acceptOrder(current.id);
      } else if (action === 'ready') {
        if (!canMarkOrderReady(current)) throw new Error('This order is no longer in preparation.');
        await partnerApi.updateOrderStatus(current.id, 'prepared');
      } else {
        if (!canRespond(current) || !rejectionReason) throw new Error('This order cannot be rejected.');
        await partnerApi.rejectOrder(current.id, rejectionReason);
        setRejection(null);
        setReason('');
      }
    } catch (error) {
      Alert.alert('Order update not confirmed', error instanceof Error ? error.message : 'Check the latest order status before trying again.');
    } finally {
      try {
        await refresh();
      } finally {
        pending.current = false;
        setBusyId(null);
        setRevision(value => value + 1);
      }
    }
  }

  async function submitManaged(orderId: string, expectedRevision: number, action: PartnerManagedAction, active: () => boolean, refresh: Refresh) {
    if (pending.current || !active()) return 'Refresh the order before trying again.';
    pending.current = true;
    setBusyId(orderId);
    if (action.type === 'accept' || action.type === 'reject') orderAlarm.stop(orderId);
    const controller = new AbortController();
    managedRequest.current = controller;
    const { signal } = controller;
    try {
      const current = await partnerApi.getManagedDelivery(orderId, signal);
      if (signal.aborted || !active()) return 'Refresh the order before trying again.';
      if (current.expectedRevision !== expectedRevision || !canSubmitManagedAction(current, action)) {
        intents.current.delete(orderId);
        return 'This order changed. Review the latest delivery options before trying again.';
      }
      const intent = managedIntent(intents.current.get(orderId), expectedRevision, action,
        () => `partner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${++sequence.current}`);
      intents.current.set(orderId, intent);
      const request = { expectedRevision: intent.expectedRevision, operationId: intent.operationId };
      switch (action.type) {
        case 'accept': await partnerApi.acceptOrder(orderId, { ...request, deliveryRoute: action.deliveryRoute }, signal); break;
        case 'reject': await partnerApi.rejectOrder(orderId, action.reason, request, signal); break;
        case 'ready': await partnerApi.updateOrderStatus(orderId, 'prepared', request, signal); break;
        default: await partnerApi.updateManagedDelivery(orderId, action, request, signal);
      }
      intents.current.delete(orderId);
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.status && error.status < 500 && error.status !== 408 && error.status !== 429) {
        intents.current.delete(orderId);
        if (error.status === 409) return `${error.message} Review the refreshed order before trying again.`;
        if (error.status === 401 || error.status === 403) return 'Your kitchen account cannot update this delivery. Check your sign-in and refresh.';
        return error.message;
      }
      return 'Delivery update could not be confirmed. Check the refreshed order before retrying.';
    } finally {
      try {
        if (!signal.aborted && active()) await refresh();
      } finally {
        managedRequest.current = null;
        pending.current = false;
        if (!signal.aborted) {
          setBusyId(null);
          setRevision(value => value + 1);
        }
      }
    }
  }

  function confirm(order: PartnerOrder, action: 'accept' | 'ready', settings: PartnerRotiSettings | null, refresh: Refresh) {
    if (pending.current || order.hybridDeliveryVersion === 1) return;
    const label = action === 'accept' ? 'Accept order' : 'Mark ready';
    Alert.alert(label + '?', action === 'accept'
      ? 'Order #' + order.id.slice(0, 8) + ' will move into preparation.'
      : 'Delivery operations can then act on this update.', [
      { text: 'Cancel', style: 'cancel' },
      { text: label, onPress: () => void act(order, action, settings, refresh) },
    ]);
  }

  function reject(order: PartnerOrder, refresh: Refresh) {
    if (pending.current || order.hybridDeliveryVersion === 1) return;
    setReason('');
    setRejection({ order, refresh });
  }

  function closeRejection() {
    if (!pending.current) setRejection(null);
  }

  return <Context.Provider value={{ busyId, revision, confirm, reject, submitManaged }}>
    {children}
    <Modal visible={Boolean(rejection)} transparent animationType="fade" onRequestClose={closeRejection}>
      <View style={styles.overlay}>
        <ScrollView style={styles.modal} contentContainerStyle={ui.card} keyboardShouldPersistTaps="handled" accessibilityViewIsModal>
          <Text accessibilityRole="header" style={ui.heading}>Reject order #{rejection?.order.id.slice(0, 8)}</Text>
          <TextInput accessibilityLabel="Reason for rejection" placeholder="Reason for rejection" placeholderTextColor={c.muted}
            value={reason} onChangeText={setReason} editable={!busyId} multiline maxLength={500} style={styles.input} />
          <KitchenButton label="Confirm rejection" danger busy={Boolean(busyId)} disabled={!reason.trim()}
            onPress={() => { if (rejection && reason.trim()) void act(rejection.order, 'reject', null, rejection.refresh, reason.trim()); }} />
          <KitchenButton label="Cancel" secondary disabled={Boolean(busyId)} onPress={closeRejection} />
        </ScrollView>
      </View>
    </Modal>
  </Context.Provider>;
}

export function OrderDecisionButtons({ order, settings, refresh }: {
  order: PartnerOrder; settings: PartnerRotiSettings | null; refresh: Refresh;
}) {
  const { busyId, confirm, reject } = useOrderActions();
  if (order.hybridDeliveryVersion === 1 || !canRespond(order)) return null;
  return <View style={ui.row}>
    <View style={styles.action}>
      <KitchenButton label="Accept order" disabled={Boolean(busyId) || !canAcceptOrder(order, settings)}
        busy={busyId === order.id} onPress={() => confirm(order, 'accept', settings, refresh)} />
    </View>
    <View style={styles.action}>
      <KitchenButton label="Reject order" secondary danger disabled={Boolean(busyId)} onPress={() => reject(order, refresh)} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  action: { flexGrow: 1, flexBasis: 106 },
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#20170fb0' },
  modal: { flexGrow: 0 },
  input: { minHeight: 82, padding: 10, textAlignVertical: 'top', borderWidth: 1, borderColor: c.muted, borderRadius: 10, color: c.ink },
});
