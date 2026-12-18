const { test } = require('node:test');
const assert = require('node:assert/strict');

const rules = import('../src/presentation/partner/operations.ts');
const order = { id: 'order', status: 'confirmed', paymentStatus: 'confirmed' };

test('kitchen control reads server schedule and manual override', async () => {
  const { kitchenStatus } = await rules;
  assert.equal(kitchenStatus(null).action, undefined);
  assert.equal(kitchenStatus({}).label, 'Status unavailable');
  assert.deepEqual(kitchenStatus({ isCurrentlyOpen: false, currentScheduleStatus: 'manual_closed' }), {
    label: 'Closed', detail: 'Closed by a manual override.', action: 'open_now',
  });
  assert.equal(kitchenStatus({ isCurrentlyOpen: true, currentScheduleStatus: 'schedule_open' }).action, 'close_for_today');
  assert.deepEqual(kitchenStatus({ isCurrentlyOpen: false, currentScheduleStatus: 'schedule_closed', nextOpeningTime: '18:00' }), {
    label: 'Closed', detail: 'Scheduled opening at 18:00', action: 'open_now',
  });
  assert.equal(kitchenStatus({ isCurrentlyOpen: false, currentScheduleStatus: 'admin_disabled' }).label, 'Unavailable');
});

test('kitchen status mutation rereads server and can stay closed after opening', async () => {
  const { updateKitchenStatus } = await rules;
  const calls = [];
  const refreshed = { isCurrentlyOpen: false, currentScheduleStatus: 'schedule_closed' };
  const result = await updateKitchenStatus({
    async updateChefStatus(action) { calls.push(action); return { isCurrentlyOpen: true }; },
    async getChefStatus() { calls.push('GET'); return refreshed; },
  }, 'open_now');
  assert.deepEqual(calls, ['open_now', 'GET']);
  assert.deepEqual(result, { chef: refreshed, refreshed: true });
});

test('failed kitchen status write rejects and refresh failure preserves the acknowledged result', async () => {
  const { updateKitchenStatus } = await rules;
  const failure = new Error('offline');
  await assert.rejects(updateKitchenStatus({
    async updateChefStatus() { throw failure; },
    async getChefStatus() { assert.fail('Failed mutation should not return an acknowledged status'); },
  }, 'close_for_today'), failure);
  const chef = { isCurrentlyOpen: false, currentScheduleStatus: 'manual_closed' };
  assert.deepEqual(await updateKitchenStatus({
    async updateChefStatus() { return chef; },
    async getChefStatus() { throw failure; },
  }, 'close_for_today'), { chef, refreshed: false });
});

test('Home and Orders share actionable, preparing, ready and scheduled filters', async () => {
  const { matchesOrder, canMarkOrderReady } = await rules;
  const slot = { ...order, deliveryDate: '2026-11-25', deliveryTime: '18:00' };
  const early = Date.parse('2026-11-25T15:59:59+05:30');
  const inWindow = Date.parse('2026-11-25T16:00:00+05:30');
  const settings = { prepareWindowHours: 2 };
  assert.equal(matchesOrder(order, 'new', settings), true);
  assert.equal(matchesOrder({ ...order, paymentStatus: 'pending_verification' }, 'new', settings), false);
  assert.equal(matchesOrder(slot, 'new', settings, early), false);
  assert.equal(matchesOrder(slot, 'new', settings, inWindow), true);
  assert.equal(matchesOrder(slot, 'scheduled', settings, early), true);
  assert.equal(matchesOrder({ ...slot, status: 'cancelled' }, 'scheduled', settings), false);
  assert.equal(matchesOrder({ ...slot, status: 'cancelled' }, 'all', settings), true);
  assert.equal(matchesOrder({ ...order, status: 'accepted_by_delivery' }, 'preparing', settings), true);
  assert.equal(canMarkOrderReady({ ...order, status: 'preparing' }), true);
  assert.equal(matchesOrder({ ...order, status: 'prepared' }, 'ready', settings), true);
});

test('foreground order alerts follow the confirmed kitchen queue and suppress duplicates', async () => {
  const { confirmedOrderAlertIds, isOrderQueueEvent } = await rules;
  const now = Date.parse('2026-11-25T16:00:00+05:30');
  const current = { ...order, id: 'confirmed', createdAt: '2026-11-25T10:00:00Z' };
  const earlier = { ...current, id: 'earlier', createdAt: '2026-11-25T09:00:00Z', deliveryDate: '2026-11-25' };
  const pending = { ...current, id: 'pending', paymentStatus: 'pending_verification' };
  const scheduled = { ...current, id: 'locked', deliveryDate: '2026-11-25', deliveryTime: '20:00' };
  const accepted = { ...current, id: 'accepted', status: 'accepted_by_chef' };
  const cancelled = { ...current, id: 'cancelled', status: 'cancelled' };
  const rows = [earlier, pending, current, current, accepted, scheduled, cancelled];
  assert.deepEqual(confirmedOrderAlertIds(rows, { prepareWindowHours: 2 }, new Set(), now), ['confirmed', 'earlier']);
  assert.deepEqual(confirmedOrderAlertIds(rows, null, new Set(['confirmed']), now), ['earlier']);
  assert.equal(isOrderQueueEvent('order_update'), true);
  assert.equal(isOrderQueueEvent('new_order'), true);
  assert.equal(isOrderQueueEvent('subscription_update'), false);
});

test('daily prep counts use server-attested occurrence states and reassigned actions require target identity', async () => {
  const { prepCounts, subscriptionAction } = await rules;
  const rows = ['scheduled', 'preparing', 'prepared', 'delivered', 'skipped'].map(status => ({ status }));
  assert.deepEqual(prepCounts({ todayCount: rows.length, preparing: 1, deliveries: rows }), {
    scheduled: 5, preparing: 1, prepared: 1, remaining: 2,
  });
  assert.equal(subscriptionAction({ status: 'scheduled' }), 'preparing');
  assert.equal(subscriptionAction({ status: 'preparing' }), 'prepared');
  assert.equal(subscriptionAction({ status: 'prepared' }), undefined);
  assert.equal(subscriptionAction({ status: 'scheduled', isReassigned: true }), undefined);
  assert.equal(subscriptionAction({
    status: 'preparing', isReassigned: true, occurrenceId: 'row', serviceDate: '2026-11-25', assignmentRevision: 'revision',
  }), 'prepared');
});

test('subscription status distinguishes active, future and expired leave across the service-day boundary', async () => {
  const { serviceDate, availabilityLabel } = await rules;
  assert.equal(serviceDate(new Date('2026-11-24T19:00:00Z')), '2026-11-25');
  const leave = { subscriptionAvailabilityStatus: 'on_leave', leaveStartDate: '2026-11-25', leaveEndDate: '2026-11-26' };
  assert.equal(availabilityLabel(null), 'Status unavailable');
  assert.equal(availabilityLabel({ subscriptionAvailabilityStatus: 'unavailable_today' }), 'Unavailable today');
  assert.equal(availabilityLabel(leave, '2026-11-24'), 'Leave scheduled');
  assert.equal(availabilityLabel(leave, '2026-11-25'), 'On leave');
  assert.equal(availabilityLabel(leave, '2026-11-27'), 'Leave period ended');
});

test('leave dates must exist on the calendar and begin today or later', async () => {
  const { validLeave } = await rules;
  const today = '2026-11-25';
  assert.equal(validLeave(today, today, today), true);
  assert.equal(validLeave('2026-11-24', '2026-11-26', today), false);
  assert.equal(validLeave('2026-11-26', today, today), false);
  assert.equal(validLeave('2026-11-31', '2026-12-02', today), false);
});

test('earnings labels preserve server reporting periods and distinguish missing values from zero', async () => {
  const { earningsLabels, money } = await rules;
  assert.equal(earningsLabels.total, 'Total confirmed order income');
  assert.equal(earningsLabels.current, 'This month');
  assert.equal(earningsLabels.previous, 'Last month');
  assert.equal(earningsLabels.breakdown, 'Monthly breakdown');
  assert.equal(money(undefined), '—');
  assert.match(money(0), /₹\s*0/);
});

test('alerts show readable event labels while retaining unique broadcast ids', async () => {
  const { recentKitchenAlerts, alertTitle, relativeAlertTime } = await rules;
  const rows = [{ id: 'order', eventType: 'new_order' }, { id: 'pay', eventType: 'PAYMENT_INITIATED' }, { id: 'order', eventType: 'new_order' }];
  assert.deepEqual(recentKitchenAlerts(rows).map(row => row.id), ['order', 'pay']);
  assert.equal(alertTitle('PAYMENT_INITIATED'), 'Payment started');
  assert.equal(alertTitle('order_cancelled'), 'Order cancelled');
  assert.equal(alertTitle('undocumented_payload'), 'Kitchen update');
  assert.equal(relativeAlertTime('2026-11-25T12:00:00Z', Date.parse('2026-11-25T12:03:00Z')), '3 min ago');
});
