import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { partnerApi } from '../../../core/api/partnerApi';
import type { PartnerOrder, PartnerRotiSettings } from '../../../core/api/partner.types';
import { PartnerWebSocketManager } from '../../../core/websocket/PartnerWebSocketManager';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, KitchenTabsStrip, ScreenHeading, StatusBadge, ui } from '../KitchenUI';
import { kitchenOrderReady, kitchenOrderLabel, canAcceptOrder, canMarkOrderReady, dateLabel, isOrderQueueEvent, matchesOrder, money, ORDER_QUEUE_POLL_MS, scheduled, type OrderFilter } from '../operations';
import type { KitchenTabs } from '../navigation/PartnerAppNavigator';
import { kitchen as c } from '../theme';
import { OrderDecisionButtons, useOrderActions } from '../OrderActions';
import { CookingInstructions } from '../CookingInstructions';
import { DeliveryPartnerInfo } from '../DeliveryPartnerInfo';
import { ManagedDeliverySection } from '../ManagedDeliverySection';

const filters: { key: OrderFilter; label: string }[] = [
  { key: 'new', label: 'Needs action' }, { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' }, { key: 'scheduled', label: 'Scheduled' }, { key: 'all', label: 'All / history' },
];

const statuses: Record<string, string> = {
  pending: 'Pending', confirmed: 'Confirmed', accepted_by_chef: 'Preparing', preparing: 'Preparing',
  accepted_by_delivery: 'Preparing · driver assigned', prepared: 'Ready for pickup', out_for_delivery: 'Out for delivery',
  delivered: 'Delivered', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled',
};

export function OrdersScreen({ route, navigation }: BottomTabScreenProps<KitchenTabs, 'Orders'>) {
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [settings, setSettings] = useState<PartnerRotiSettings | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deliveryRefresh, setDeliveryRefresh] = useState(0);
  const [deliveryMessage, setDeliveryMessage] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const { busyId, confirm } = useOrderActions();
  const reads = useRef(0);
  const focused = useRef(false);
  const target = route.params?.orderId;
  const event = route.params?.refreshKey;
  const filter = target ? 'all' : route.params?.filter ?? (event ? 'all' : 'new');

  const load = useCallback(async (refresh = false, quiet = false) => {
    const request = ++reads.current;
    if (!quiet) {
      if (refresh) setRefreshing(true);
      else setLoading(true);
    }
    setError(false);
    const [list, roti] = await Promise.allSettled([partnerApi.getOrders(), partnerApi.getRotiSettings()]);
    if (request !== reads.current) return;
    if (list.status === 'rejected') setError(true);
    else {
      setOrders([...list.value].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setDeliveryRefresh(value => value + 1);
    }
    if (roti.status === 'fulfilled') setSettings(roti.value);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    setDeliveryMessage(null);
    void load(true);
    const unsubscribe = PartnerWebSocketManager.getInstance().subscribe(message => {
      if (isOrderQueueEvent(message.type)) void load(true);
    });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(false, true); }, ORDER_QUEUE_POLL_MS);
    const resume = AppState.addEventListener('change', state => { if (state === 'active') void load(true); });
    return () => { focused.current = false; reads.current++; unsubscribe(); clearInterval(timer); resume.remove(); };
  }, [load]));

  useEffect(() => {
    if (target || event) {
      setExpanded(target ?? null);
      void load(true);
    }
  }, [target, event, load]);

  const refresh = useCallback(() => load(true), [load]);
  const showDeliveryMessage = useCallback((orderId: string, message: string | null) => {
    if (focused.current && AppState.currentState === 'active') {
      setDeliveryMessage(message ? `Order #${orderId.slice(0, 8)} · ${message}` : null);
    }
  }, []);

  const visible = orders.filter(order => matchesOrder(order, filter, settings));
  const shown = target ? [...visible.filter(order => order.id === target), ...visible.filter(order => order.id !== target)] : visible;

  return <KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[c.action]} />}>
      <ScreenHeading title="Orders" />
      {deliveryMessage && <Text style={styles.message} accessibilityLiveRegion="polite">{deliveryMessage}</Text>}
      <KitchenTabsStrip options={filters} active={filter} onChange={value => {
        setExpanded(null);
        navigation.setParams({ filter: value, orderId: undefined, refreshKey: undefined });
      }} />
      {loading ? <KitchenState kind="loading" title="Loading orders" /> : error ?
        <KitchenState kind="error" title="Orders couldn’t load" retry={() => void load(true)} /> : <>
        {target && !shown.some(order => order.id === target) ? <KitchenState kind="empty" title="Order unavailable"
          detail="This order may have been moved to another kitchen." /> : null}
        {shown.length ? shown.map(order => {
          const items = Array.isArray(order.items) ? order.items : [];
          const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
          const date = new Date(order.createdAt);
          const isExpanded = order.id === expanded;
          const managed = order.hybridDeliveryVersion === 1;
          const closed = ['delivered', 'completed', 'cancelled', 'rejected'].includes(order.status);
          const canRespond = order.status === 'confirmed' && order.paymentStatus === 'confirmed';
          const canAccept = canAcceptOrder(order, settings);
          const isBusy = busyId === order.id;
          const schedule = [order.deliveryDate && dateLabel(order.deliveryDate), order.deliveryTime].filter(Boolean);
          return <KitchenCard key={order.id}>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text accessibilityRole="header" style={ui.heading}>Order #{order.id.slice(0, 8)}</Text>
              <StatusBadge label={kitchenOrderLabel(order) ?? statuses[order.status] ?? 'Status unavailable'} positive={kitchenOrderReady(order) || order.status === 'delivered'} />
            </View>
            {!Number.isNaN(date.getTime()) ? <Text style={ui.body}>{date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text> : null}
            {order.orderSource === 'WHATSAPP' && <Text style={styles.note}>WhatsApp · RotiHai Direct</Text>}
            {schedule.length ? <Text style={styles.note}>Scheduled Delivery · {schedule.join(' · ')}</Text> : null}
            {items.length ? <Text numberOfLines={2} style={styles.summary}>{items.map(item => item.name + ' × ' + item.quantity).join(' · ')}</Text> : null}
            <Text style={ui.body}>{quantity} {quantity === 1 ? 'item' : 'items'} · Payment {order.paymentStatus.replaceAll('_', ' ')}</Text>
            {order.requiresChefConfirmation ? <Text style={styles.note}>Late preorder · kitchen confirmation required</Text> : null}
            {order.isReassigned ? <Text style={styles.note}>Reassigned to your kitchen</Text> : null}
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <KitchenButton label={isExpanded ? 'Hide details' : 'View details'} secondary onPress={() => setExpanded(isExpanded ? null : order.id)} />
              {!managed && <Text style={ui.heading}>{money(order.partnerTotal)}</Text>}
            </View>
            {isExpanded && items.map((item, index) => {
              const unitPrice = item.hotelPrice ?? item.price;
              return <View key={item.id + '-' + index} style={styles.detail}>
                <View style={[ui.row, { justifyContent: 'space-between' }]}>
                  <Text style={[styles.summary, { flexShrink: 1 }]}>{item.name}{item.variantName ? ' · ' + item.variantName : ''} × {item.quantity}</Text>
                  {!managed && typeof unitPrice === 'number' && <Text style={ui.body}>{money(unitPrice * item.quantity)}</Text>}
                </View>
              </View>;
            })}
            <CookingInstructions items={items} />
            <DeliveryPartnerInfo order={order} />
            {order.pickedUpAt && Number.isFinite(new Date(order.pickedUpAt).getTime()) ? (
              <Text style={ui.body}>Picked up {new Date(order.pickedUpAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text>
            ) : null}
            {managed ? (!closed || isExpanded) && <ManagedDeliverySection orderId={order.id} canAccept={canAccept}
              refreshOrder={refresh} refreshVersion={deliveryRefresh} showActionMessage={showDeliveryMessage} /> : <OrderDecisionButtons order={order} settings={settings} refresh={refresh} />}
            {canRespond && scheduled(order) && !canAccept ? <Text style={ui.body}>Acceptance opens {settings?.prepareWindowHours ?? 2} hours before delivery.</Text> : null}
            {order.status === 'confirmed' && order.paymentStatus !== 'confirmed' ? <Text style={ui.body}>Waiting for payment confirmation.</Text> : null}
            {!managed && order.status === 'accepted_by_chef' && !order.assignedTo ? <Text style={ui.body}>Waiting for a delivery partner.</Text> : null}
            {!managed && canMarkOrderReady(order) ? <KitchenButton label="Mark ready" busy={isBusy} disabled={busyId !== null}
              onPress={() => confirm(order, 'ready', settings, refresh)} /> : null}
          </KitchenCard>;
        }) : !target ? <KitchenState kind="empty" title={filter === 'new' ? 'You’re all caught up' : 'No orders in this view'}
          detail={filter === 'new' ? 'No orders need attention right now.' : undefined} /> : null}
      </>}
    </KitchenPage>;
}

const styles = StyleSheet.create({
  summary: { color: c.ink, fontSize: 14, fontWeight: '700' },
  note: { color: c.action, fontSize: 13, fontWeight: '700' },
  message: { color: c.danger, fontSize: 13, lineHeight: 19 },
  detail: { padding: 8, borderRadius: 8, backgroundColor: c.background, gap: 4 },
});
