import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { apiClient } from '../../../core/api/ApiClient';
import { partnerApi } from '../../../core/api/partnerApi';
import type { PartnerChefStatus, PartnerDashboardMetrics, PartnerIncomeReport, PartnerOrder, PartnerRotiSettings, PartnerSubscriptionAvailability, PartnerSubscriptionDeliveriesResponse } from '../../../core/api/partner.types';
import { PartnerWebSocketManager } from '../../../core/websocket/PartnerWebSocketManager';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, StatusBadge, ui } from '../KitchenUI';
import { alertTitle, availabilityLabel, dateLabel, kitchenStatus, isOrderQueueEvent, matchesOrder, money, ORDER_QUEUE_POLL_MS, prepCounts, recentKitchenAlerts, relativeAlertTime, updateKitchenStatus, type KitchenAlert } from '../operations';
import { kitchen as c } from '../theme';
import { CookingInstructions } from '../CookingInstructions';
import { DeliveryPartnerInfo } from '../DeliveryPartnerInfo';
import { OrderDecisionButtons } from '../OrderActions';
import type { KitchenTabs } from '../navigation/PartnerAppNavigator';

type Dashboard = {
  chef: PartnerChefStatus | null;
  metrics: PartnerDashboardMetrics | null;
  income: PartnerIncomeReport | null;
  settings: PartnerRotiSettings | null;
  prep: PartnerSubscriptionDeliveriesResponse | null;
  availability: PartnerSubscriptionAvailability | null;
  alerts: KitchenAlert[] | null;
};

const value = <T,>(result: PromiseSettledResult<T>) => result.status === 'fulfilled' ? result.value : null;

function Counts({ entries }: { entries: { label: string; value: number }[] }) {
  return <View style={[ui.row, styles.metrics]}>{entries.map(entry => (
    <View key={entry.label} style={[styles.metric, entries.length > 3 && styles.prepMetric]}>
      <Text style={styles.number}>{entry.value}</Text><Text style={ui.body}>{entry.label}</Text>
    </View>
  ))}</View>;
}

function alertOrderId(payload: unknown) {
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch { return undefined; }
  }
  if (!payload || typeof payload !== 'object') return undefined;
  const event = payload as { orderId?: unknown; data?: { orderId?: unknown; id?: unknown }; payload?: { orderId?: unknown } };
  const id = event.orderId ?? event.payload?.orderId ?? event.data?.orderId ?? event.data?.id;
  return typeof id === 'string' ? id : undefined;
}

export function PartnerHomeScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<KitchenTabs>>();
  const [data, setData] = useState<Dashboard | null>(null);
  const [orders, setOrders] = useState<PartnerOrder[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingAction, setPendingAction] = useState<'open_now' | 'close_for_today' | null>(null);
  const [kitchenError, setKitchenError] = useState('');
  const [ackError, setAckError] = useState('');
  const [acknowledging, setAcknowledging] = useState(false);
  const [allAlerts, setAllAlerts] = useState(false);
  const reads = useRef(0);
  const orderReads = useRef(0);
  const changing = useRef(false);
  const kitchenRevision = useRef(0);
  const marking = useRef(false);
  const acknowledgedIds = useRef(new Set<string>());

  const load = useCallback(async (manual = false) => {
    const request = ++reads.current;
    const orderRequest = ++orderReads.current;
    const revision = kitchenRevision.current;
    if (manual) setRefreshing(true);
    const [chef, metrics, income, orderResult, settings, prep, availability, alerts] = await Promise.allSettled([
      partnerApi.getChefStatus(), partnerApi.getDashboardMetrics(), partnerApi.getIncomeReport(), partnerApi.getOrders(), partnerApi.getRotiSettings(),
      partnerApi.getSubscriptionDeliveries(), partnerApi.getSubscriptionAvailability(),
      apiClient.get<KitchenAlert[]>('/api/partner/notifications/pending'),
    ]);
    if (request !== reads.current) return;
    if (orderRequest === orderReads.current) setOrders(value(orderResult));
    setData(previous => ({
      chef: (changing.current || revision !== kitchenRevision.current) ? previous?.chef ?? null : value(chef),
      metrics: value(metrics), income: value(income), settings: value(settings), prep: value(prep), availability: value(availability),
      alerts: value(alerts)?.filter(row => !acknowledgedIds.current.has(row.id)) ?? null,
    }));
    setRefreshing(false);
  }, []);

  const refreshOrders = useCallback(async () => {
    const request = ++orderReads.current;
    const result = await partnerApi.getOrders().catch(() => null);
    if (request === orderReads.current) setOrders(result);
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    const resume = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    const unsubscribe = PartnerWebSocketManager.getInstance().subscribe(event => {
      if (isOrderQueueEvent(event.type)) void load();
    });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refreshOrders(); }, ORDER_QUEUE_POLL_MS);
    return () => { reads.current++; orderReads.current++; resume.remove(); unsubscribe(); clearInterval(timer); };
  }, [load, refreshOrders]));

  const state = kitchenStatus(data?.chef ?? null);
  const isOpen = state.label === 'Open';
  const toggleDisabled = !state.action || Boolean(pendingAction);
  const toggleColor = state.label === 'Unavailable' || !state.action ? '#765d4d' : isOpen ? c.success : c.danger;
  async function changeKitchen(action: 'open_now' | 'close_for_today') {
    if (changing.current) return;
    changing.current = true;
    kitchenRevision.current++;
    setPendingAction(action);
    setKitchenError('');
    try {
      const result = await updateKitchenStatus(partnerApi, action);
      setData(previous => previous && { ...previous, chef: result.chef });
      if (!result.refreshed) setKitchenError('The server responded. Refresh to confirm the latest status.');
    } catch {
      setKitchenError('Could not confirm the change. Refresh kitchen status before trying again.');
      const chef = await partnerApi.getChefStatus().catch(() => null);
      setData(previous => previous && { ...previous, chef });
    } finally {
      kitchenRevision.current++;
      changing.current = false;
      setPendingAction(null);
    }
  }

  function confirmKitchen(action: 'open_now' | 'close_for_today') {
    if (pendingAction) return;
    const closing = action === 'close_for_today';
    Alert.alert(closing ? 'Close kitchen for today?' : 'Reopen kitchen?',
      closing ? 'This pauses new on-demand orders. Continue preparing existing orders and subscriptions.' : 'This clears any manual closure. Your kitchen schedule still applies.',
      [{ text: 'Cancel', style: 'cancel' }, { text: closing ? 'Close kitchen' : 'Reopen kitchen', onPress: () => void changeKitchen(action) }]);
  }

  async function acknowledge(ids: string[]) {
    if (marking.current) return;
    marking.current = true;
    setAcknowledging(true);
    setAckError('');
    try {
      await apiClient.post('/api/partner/notifications/mark-delivered', { ids });
      ids.forEach(id => acknowledgedIds.current.add(id));
      setData(previous => previous && { ...previous, alerts: previous.alerts?.filter(row => !ids.includes(row.id)) ?? null });
    } catch {
      setAckError('Could not mark the alerts as read. Try again.');
    } finally {
      marking.current = false;
      setAcknowledging(false);
    }
  }

  const alerts = recentKitchenAlerts(data?.alerts ?? []);
  const displayed = alerts.slice(0, 4);
  function renderAlert(row: KitchenAlert) {
    const orderId = alertOrderId(row.payload);
    const order = orders?.find(item => item.id === orderId);
    return <View key={row.id} style={styles.alertRow}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.alertTitle}>{alertTitle(row.eventType)}</Text>
        <Text style={ui.body}>{[order && 'Order #' + order.id.slice(0, 8), relativeAlertTime(row.createdAt)].filter(Boolean).join(' · ')}</Text>
      </View>
      {order ? <Pressable accessibilityRole="button" accessibilityLabel={'View order ' + order.id.slice(0, 8)} style={styles.headerAction}
        onPress={() => {
          setAllAlerts(false);
          navigation.navigate('Orders', { orderId: order.id, refreshKey: row.id, filter: undefined });
        }}><Text style={styles.headerActionText}>View order</Text></Pressable> : null}
    </View>;
  }

  const counts = data?.prep ? prepCounts(data.prep) : null;
  const actionable = orders?.filter(order => matchesOrder(order, 'new', data?.settings ?? null))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) ?? [];

  return <><KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setKitchenError(''); void load(true); }} colors={[c.action]} />}>
    <View style={styles.header}>
      <Image source={require('../../../../assets/partner-logo.png')} style={styles.logo} accessible={false} />
      <View style={{ flex: 1 }}>
        <Text style={styles.brand}>RotiHai Partner</Text>
        <Text accessibilityRole="header" numberOfLines={2} style={ui.title}>{data?.chef?.name || 'Kitchen dashboard'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Notification settings" style={styles.headerAction}
        onPress={() => navigation.navigate('More', { section: 'alerts' })}><Text style={styles.headerActionText}>Alerts</Text></Pressable>
    </View>
    {!data ? <KitchenState kind="loading" title="Loading kitchen dashboard" /> : <>
      <KitchenCard dark>
        <Text style={styles.darkLabel}>Kitchen availability</Text>
        <Pressable accessibilityRole="switch" accessibilityLabel="Kitchen availability"
          accessibilityHint={state.action === 'close_for_today' ? 'Close kitchen for today' : state.action === 'open_now' ? 'Open kitchen' : undefined}
          accessibilityState={{ checked: isOpen, disabled: toggleDisabled, busy: Boolean(pendingAction) }}
          disabled={toggleDisabled} onPress={() => { if (state.action) confirmKitchen(state.action); }}
          style={({ pressed }) => [styles.switchRow, pressed && styles.switchPressed]}>
          <View style={styles.switchLabel}>
            <View style={[styles.statusDot, { backgroundColor: isOpen ? '#8ed2a7' : state.label === 'Closed' ? '#f0a49a' : c.accent }]} />
            <Text accessibilityLiveRegion="polite" style={styles.switchStatus}>{state.label}</Text>
          </View>
          <View style={[styles.switchTrack, { backgroundColor: toggleColor, alignItems: isOpen ? 'flex-end' : 'flex-start' }]}>
            <View style={styles.switchThumb}>
              {pendingAction ? <ActivityIndicator size="small" color={toggleColor} /> : null}
            </View>
          </View>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.darkTitle}>{state.detail}</Text>
        {kitchenError ? <Text accessibilityLiveRegion="polite" style={styles.darkLabel}>{kitchenError}</Text> : null}
        {(!data.chef || kitchenError) ? <KitchenButton label="Refresh status" secondary disabled={Boolean(pendingAction)}
          onPress={() => { setKitchenError(''); void load(true); }} /> : null}
      </KitchenCard>
      <KitchenCard>
        <View style={[ui.row, styles.orderHeading]}>
          <Text accessibilityRole="header" style={[ui.heading, { flexShrink: 1 }]}>Orders needing attention</Text>
          {actionable.length ? <StatusBadge label={actionable.length + ' to accept'} /> : null}
        </View>
        {actionable.slice(0, 2).map(order => {
          const items = Array.isArray(order.items) ? order.items : [];
          const schedule = [order.deliveryDate && dateLabel(order.deliveryDate), order.deliveryTime].filter(Boolean).join(' · ');
          return <View key={order.id} style={styles.orderPreview}>
            <View style={[ui.row, styles.orderHeading]}>
              <Text accessibilityRole="header" style={ui.heading}>Order #{order.id.slice(0, 8)}</Text>
              {order.hybridDeliveryVersion !== 1 && <Text style={styles.orderAmount}>{money(order.partnerTotal)}</Text>}
            </View>
            <Text style={styles.orderSummary} numberOfLines={2}>
              {items.length ? items.map(item => item.name + ' × ' + item.quantity).join(' · ') : 'Order items unavailable'}
            </Text>
            <Text style={ui.body}>{schedule ? 'Scheduled Delivery · ' + schedule : 'On demand'} · Payment confirmed</Text>
            <CookingInstructions items={items} />
            <DeliveryPartnerInfo order={order} />
            <OrderDecisionButtons order={order} settings={data.settings} refresh={refreshOrders} />
            <Pressable accessibilityRole="button" accessibilityLabel={'Order details ' + order.id.slice(0, 8)}
              style={styles.orderDetails} onPress={() => navigation.navigate('Orders', { orderId: order.id, refreshKey: String(Date.now()) })}>
              <Text style={styles.headerActionText}>View details →</Text>
            </Pressable>
          </View>;
        })}
        {orders && !actionable.length ? <Text style={ui.body}>No orders need acceptance right now.</Text> : null}
        {orders ? <Counts entries={[
          { label: 'Needs action', value: actionable.length },
          { label: 'Preparing', value: orders.filter(order => matchesOrder(order, 'preparing', data.settings)).length },
          { label: 'Ready for pickup', value: orders.filter(order => matchesOrder(order, 'ready', data.settings)).length },
        ]} /> : <Text style={ui.body}>Order counts couldn’t load.</Text>}
        <KitchenButton label={actionable.length > 2 ? 'View all ' + actionable.length + ' orders to accept' : 'View orders'} secondary onPress={() => navigation.navigate('Orders', { filter: 'new', orderId: undefined, refreshKey: undefined })} />
      </KitchenCard>
      <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Today’s subscription prep</Text>
        {counts?.scheduled ? <Counts entries={[
          { label: 'Scheduled', value: counts.scheduled }, { label: 'Preparing', value: counts.preparing },
          { label: 'Prepared', value: counts.prepared }, { label: 'Remaining', value: counts.remaining },
        ]} /> : <Text style={ui.body}>{counts ? 'No subscription preparation scheduled for today.' : 'Today’s prep couldn’t load.'}</Text>}
        <KitchenButton label="Open today’s prep" secondary onPress={() => navigation.navigate('Subscriptions', { section: 'prep' })} />
      </KitchenCard>
      <KitchenCard>
        <View style={ui.row}>
          <Text accessibilityRole="header" style={[ui.heading, { flexGrow: 1 }]}>Subscription availability</Text>
          <StatusBadge label={availabilityLabel(data.availability)} positive={data.availability?.subscriptionAvailabilityStatus === 'available'} />
        </View>
        {data.availability?.leaveStartDate && data.availability.leaveEndDate ? <Text style={ui.body}>{dateLabel(data.availability.leaveStartDate)} – {dateLabel(data.availability.leaveEndDate)}</Text> : null}
        <KitchenButton label="Manage availability" secondary onPress={() => navigation.navigate('Subscriptions', { section: 'availability' })} />
      </KitchenCard>
      <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Earnings</Text>
        <Text style={ui.body}>Confirmed order income this month</Text>
        <Text style={styles.number}>{money(data.income?.thisMonth)}</Text>
        {data.metrics ? <Text style={ui.body}>{data.metrics.completedOrders} completed orders · all time</Text> : null}
        <KitchenButton label="View earnings" secondary onPress={() => navigation.navigate('More', { section: 'earnings' })} />
      </KitchenCard>
      <KitchenCard>
        <Text accessibilityRole="header" style={ui.heading}>Kitchen alerts</Text>
        {!data.alerts ? <Text style={ui.body}>Alerts couldn’t load. Pull down to refresh.</Text> : displayed.length ? displayed.map(renderAlert) : <Text style={ui.body}>No unread kitchen alerts.</Text>}
        {alerts.length > 4 ? <KitchenButton label={'View all alerts (' + alerts.length + ')'} secondary onPress={() => setAllAlerts(true)} /> : null}
        {displayed.length ? <KitchenButton label="Mark shown alerts as read" secondary busy={acknowledging}
          onPress={() => void acknowledge(displayed.map(row => row.id))} /> : null}
        {ackError ? <Text accessibilityLiveRegion="polite" style={ui.body}>{ackError}</Text> : null}
      </KitchenCard>
    </>}
  </KitchenPage>
    <Modal visible={allAlerts} onRequestClose={() => setAllAlerts(false)} animationType="slide">
      <SafeAreaView style={ui.screen} accessibilityViewIsModal>
        <KitchenPage>
          <Text accessibilityRole="header" style={ui.title}>Unread kitchen alerts</Text>
          <KitchenButton label="Back to dashboard" secondary onPress={() => setAllAlerts(false)} />
          {alerts.length ? <KitchenCard>{alerts.map(renderAlert)}</KitchenCard> : <KitchenState kind="empty" title="No unread kitchen alerts" />}
          {alerts.length ? <KitchenButton label="Mark all listed alerts as read" secondary busy={acknowledging}
            onPress={() => void acknowledge(alerts.map(row => row.id))} /> : null}
          {ackError ? <Text accessibilityLiveRegion="polite" style={ui.body}>{ackError}</Text> : null}
        </KitchenPage>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  logo: { width: 44, height: 44, borderRadius: 11 },
  brand: { color: c.action, fontSize: 12, fontWeight: '800' },
  headerAction: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 10, backgroundColor: c.pale },
  headerActionText: { color: c.action, fontSize: 12, fontWeight: '800' },
  darkTitle: { color: c.surface, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  darkLabel: { color: c.accent, fontSize: 13, fontWeight: '700' },
  switchRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: '#4c382c', borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8 },
  switchLabel: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center' },
  switchStatus: { color: c.surface, fontSize: 22, fontWeight: '800', flexShrink: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  switchTrack: { width: 64, height: 36, borderRadius: 18, justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1, borderColor: '#ffffff45' },
  switchThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  switchPressed: { opacity: 0.8 },
  metrics: { alignItems: 'stretch' },
  metric: { flexGrow: 1, flexBasis: '28%', minWidth: 72, padding: 8, borderRadius: 10, backgroundColor: c.background },
  prepMetric: { flexBasis: '43%' },
  number: { color: c.ink, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  orderHeading: { justifyContent: 'space-between', alignItems: 'baseline' },
  orderPreview: { borderRadius: 13, backgroundColor: c.background, borderWidth: 1, borderColor: c.border, padding: 12, gap: 7 },
  orderSummary: { color: c.ink, fontSize: 14, fontWeight: '700' },
  orderAmount: { color: c.action, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  orderDetails: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: c.border, paddingTop: 8 },
  alertTitle: { color: c.ink, fontWeight: '800' },
});
