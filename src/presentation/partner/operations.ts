import type { PartnerChefStatus, PartnerOrder, PartnerRotiSettings, PartnerSubscriptionAvailability, PartnerSubscriptionDelivery, PartnerSubscriptionDeliveriesResponse } from '../../core/api/partner.types';

export type OrderFilter = 'new' | 'preparing' | 'ready' | 'scheduled' | 'all';
const preparing = new Set(['accepted_by_chef', 'preparing', 'accepted_by_delivery']);
const terminal = new Set(['cancelled', 'rejected', 'completed', 'delivered']);
const serviceZone = 'Asia/Kolkata';

export function scheduled(order: PartnerOrder) {
  return Boolean(order.deliveryTime || order.deliveryDate);
}

// Keep actual customer text intact; empty notes produce no kitchen section.
export function cookingInstructions(order: Pick<PartnerOrder, 'items'>) {
  return (Array.isArray(order.items) ? order.items : []).flatMap((item,index) =>
    typeof item.specialInstructions === 'string' && item.specialInstructions.trim()
      ? [{key:String(item.id)+':'+index,label:item.name+(item.variantName?' · '+item.variantName:''),text:item.specialInstructions}]
      : []);
}

export function canAcceptOrder(order: PartnerOrder, settings: PartnerRotiSettings | null, now = Date.now()) {
  if (order.status !== 'confirmed' || order.paymentStatus !== 'confirmed') return false;
  if (!order.deliveryTime) return true;
  if (!order.deliveryDate) return false;
  const delivery = Date.parse(order.deliveryDate.slice(0, 10) + 'T' + order.deliveryTime.slice(0, 5) + ':00+05:30');
  return now >= delivery - (settings?.prepareWindowHours ?? 2) * 3_600_000;
}

export function matchesOrder(order: PartnerOrder, filter: OrderFilter, settings: PartnerRotiSettings | null, now = Date.now()) {
  switch (filter) {
    case 'new': return canAcceptOrder(order, settings, now);
    case 'preparing': return preparing.has(order.status) && !kitchenOrderReady(order);
    case 'ready': return kitchenOrderReady(order);
    case 'scheduled': return scheduled(order) && !terminal.has(order.status);
    case 'all': return true;
  }
}

// Refresh if a mobile connection silently drops.
export const ORDER_QUEUE_POLL_MS = 15_000;

const orderQueueEvents = new Set(['connected', 'new_order', 'order_update', 'PAYMENT_INITIATED', 'order_cancelled', 'order_reassigned']);

export function isOrderQueueEvent(type?: string) {
  return Boolean(type && orderQueueEvents.has(type));
}

export function confirmedOrderAlertIds(orders: PartnerOrder[], settings: PartnerRotiSettings | null, dismissed: ReadonlySet<string>, now = Date.now()) {
  const eligible = orders
    .filter(order => !dismissed.has(order.id) && canAcceptOrder(order, settings, now))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return [...new Set(eligible.map(order => order.id))];
}

export function canMarkOrderReady(order: PartnerOrder) {
  return preparing.has(order.status) && !kitchenOrderReady(order) && order.paymentStatus === 'confirmed';
}

export function kitchenStatus(chef: PartnerChefStatus | null) {
  if (typeof chef?.isCurrentlyOpen !== 'boolean') return { label: 'Status unavailable', detail: 'Refresh for the latest kitchen status.', action: undefined };
  const label = chef.isCurrentlyOpen ? 'Open' : 'Closed';
  switch (chef.currentScheduleStatus) {
    case 'admin_disabled': return { label: 'Unavailable', detail: 'Ordering is disabled for this kitchen.', action: 'open_now' as const };
    case 'manual_closed': return { label, detail: 'Closed by a manual override.', action: 'open_now' as const };
    case 'schedule_closed': return { label, detail: chef.nextOpeningTime ? 'Scheduled opening at ' + chef.nextOpeningTime : 'Closed outside scheduled hours.', action: 'open_now' as const };
    case 'schedule_open': return { label, detail: 'Open during scheduled hours.', action: 'close_for_today' as const };
    default: return { label, detail: chef.isCurrentlyOpen ? 'Customers can place eligible orders.' : 'New on-demand orders are paused.', action: chef.isCurrentlyOpen ? 'close_for_today' as const : 'open_now' as const };
  }
}

export async function updateKitchenStatus(
  api: { updateChefStatus: (action: 'open_now' | 'close_for_today') => Promise<PartnerChefStatus>; getChefStatus: () => Promise<PartnerChefStatus> },
  action: 'open_now' | 'close_for_today',
) {
  const acknowledged = await api.updateChefStatus(action);
  const refreshed = await api.getChefStatus().catch(() => null);
  return { chef: refreshed ?? acknowledged, refreshed: Boolean(refreshed) };
}

export function prepCounts(data: PartnerSubscriptionDeliveriesResponse) {
  return {
    scheduled: data.todayCount,
    preparing: data.preparing,
    prepared: data.deliveries.filter(row => row.status === 'prepared').length,
    remaining: data.deliveries.filter(row => row.status === 'scheduled' || row.status === 'preparing').length,
  };
}

export function serviceDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: serviceZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return [value('year'), value('month'), value('day')].join('-');
}

export function validDate(value: string) {
  const time = new Date(value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(time.getTime()) && time.toISOString().slice(0, 10) === value;
}

export function validLeave(start: string, end: string, today = serviceDate()) {
  return validDate(start) && validDate(end) && start >= today && end >= start;
}

export function dateLabel(value?: string | null) {
  const day = value?.slice(0, 10);
  return day && validDate(day)
    ? new Date(day + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: serviceZone })
    : 'Choose date';
}

export function availabilityLabel(value: PartnerSubscriptionAvailability | null, today = serviceDate()) {
  if (!value) return 'Status unavailable';
  switch (value.subscriptionAvailabilityStatus) {
    case 'available': return 'Available';
    case 'unavailable_today': return 'Unavailable today';
    case 'on_leave': {
      const start = value.leaveStartDate?.slice(0, 10);
      const end = value.leaveEndDate?.slice(0, 10);
      if (end && end < today) return 'Leave period ended';
      if (start && start > today) return 'Leave scheduled';
      return 'On leave';
    }
    default: return 'Check availability';
  }
}

export function money(value?: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value)
    : '—';
}

export const earningsLabels = { total: 'Total confirmed order income', current: 'This month', previous: 'Last month', breakdown: 'Monthly breakdown' };

export type KitchenAlert = { id: string; eventType: string; payload?: unknown; createdAt: string };

export function recentKitchenAlerts(rows: KitchenAlert[]) {
  const seen = new Set<string>();
  return [...rows].reverse().filter(row => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function alertTitle(type: string) {
  switch (type.toLowerCase()) {
    case 'new_order': return 'New kitchen order';
    case 'order_update': return 'Order status changed';
    case 'payment_initiated': return 'Payment started';
    case 'order_cancelled': return 'Order cancelled';
    case 'order_reassigned': return 'Order assignment changed';
    default: return 'Kitchen update';
  }
}

export function relativeAlertTime(value: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return '';
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago';
  return dateLabel(new Date(value).toISOString());
}

export function subscriptionAction(delivery: PartnerSubscriptionDelivery) {
  if (delivery.isReassigned && !(delivery.occurrenceId && delivery.serviceDate && delivery.assignmentRevision)) return undefined;
  if (delivery.status === 'scheduled') return 'preparing';
  if (delivery.status === 'preparing') return 'prepared';
  return undefined;
}

export function kitchenOrderReady(order:PartnerOrder){
 const recorded=order.preparedAt instanceof Date?Number.isFinite(order.preparedAt.getTime()):typeof order.preparedAt==='string'&&Number.isFinite(Date.parse(order.preparedAt));
 return ['prepared','accepted_by_delivery'].includes(order.status)&&(order.status==='prepared'||recorded);
}
export function kitchenOrderLabel(order:PartnerOrder){
 if(order.status==='accepted_by_delivery')return kitchenOrderReady(order)?'Ready · driver accepted':'Driver accepted · awaiting kitchen ready';
 if(order.status==='prepared')return order.deliveryAcceptedAt?'Ready · driver accepted':'Ready for pickup';
 return undefined;
}
